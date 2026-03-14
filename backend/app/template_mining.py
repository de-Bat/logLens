"""
LogLens — Drain3 template mining integration.
"""
import uuid
from datetime import datetime
from drain3 import TemplateMiner
from drain3.template_miner_config import TemplateMinerConfig
from pathlib import Path
from app.database import get_db, DATA_DIR

DRAIN_STATE_PATH = DATA_DIR / "drain3_state.bin"


class LogTemplateMiner:
    """Wraps Drain3 for log template extraction."""

    def __init__(self, sim_th: float = 0.4, depth: int = 4):
        config = TemplateMinerConfig()
        config.drain_sim_th = sim_th
        config.drain_depth = depth
        config.profiling_enabled = False
        self.miner = TemplateMiner(config=config)
        self._template_map: dict[int, str] = {}  # cluster_id → template_id
        
        # In-memory batching for templates
        self._template_counts: dict[str, int] = {}
        self._new_templates: dict[str, dict] = {}
        self._last_seen_ts: dict[str, str] = {}

    def process_message(self, raw_message: str) -> tuple[str | None, list[str] | None]:
        """
        Process a single log message through Drain3.
        Returns (template_id, extracted_params) or (None, None) on failure.
        """
        try:
            result = self.miner.add_log_message(raw_message)
            cluster = result.get("cluster_id") if isinstance(result, dict) else getattr(result, "cluster_id", None)

            if cluster is None:
                # Drain3 v0.9+ returns a result object
                cluster_id = result.cluster_id if hasattr(result, "cluster_id") else None
                if cluster_id is None:
                    return None, None
            else:
                cluster_id = cluster

            # Map drain cluster_id to our UUID template_id
            is_new = False
            if cluster_id not in self._template_map:
                self._template_map[cluster_id] = str(uuid.uuid4())
                is_new = True

            template_id = self._template_map[cluster_id]

            # Get the template text
            matched_cluster = self.miner.drain.id_to_cluster.get(cluster_id)
            if matched_cluster:
                template_text = matched_cluster.get_template()
                params = self._extract_params(raw_message, template_text)
            else:
                template_text = raw_message
                params = []

            # Update template in memory
            self._upsert_template(template_id, template_text, params, raw_message, is_new)

            return template_id, params

        except Exception:
            return None, None

    def _extract_params(self, raw_message: str, template_text: str) -> list[str]:
        """Extract parameter values by comparing raw message to template."""
        params = []
        template_tokens = template_text.split()
        message_tokens = raw_message.split()

        for i, t_token in enumerate(template_tokens):
            if t_token == "<*>" and i < len(message_tokens):
                params.append(message_tokens[i])

        return params

    def _upsert_template(self, template_id: str, template_text: str,
                         params: list[str], raw_message: str, is_new: bool = False):
        """Batch template updates in memory."""
        now = datetime.utcnow().isoformat()
        
        self._template_counts[template_id] = self._template_counts.get(template_id, 0) + 1
        self._last_seen_ts[template_id] = now
        
        if is_new and template_id not in self._new_templates:
            import json
            param_names = [f"param_{i}" for i in range(len(params))]
            self._new_templates[template_id] = {
                "template_text": template_text,
                "param_names": json.dumps(param_names),
                "first_seen_ts": now,
                "example_line": raw_message
            }
            
    def flush_templates(self):
        """Flush in-memory template batch to DuckDB."""
        if not self._template_counts and not self._new_templates:
            return
            
        db = get_db()
        
        # Insert new templates
        if self._new_templates:
            insert_data = [
                (tid, info["template_text"], info["param_names"],
                 self._template_counts.get(tid, 1), info["first_seen_ts"],
                 self._last_seen_ts.get(tid, info["first_seen_ts"]), info["example_line"])
                for tid, info in self._new_templates.items()
            ]
            # Use chunks for large inserts
            for i in range(0, len(insert_data), 1000):
                chunk = insert_data[i:i+1000]
                db.executemany("""
                    INSERT INTO templates (template_id, template_text, param_names,
                                           match_count, first_seen_ts, last_seen_ts, example_line)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                """, chunk)
        
        # Update existing templates that weren't just created
        update_data = [
            (count, self._last_seen_ts[tid], tid)
            for tid, count in self._template_counts.items()
            if tid not in self._new_templates
        ]
        
        if update_data:
            for i in range(0, len(update_data), 1000):
                chunk = update_data[i:i+1000]
                db.executemany("""
                    UPDATE templates
                    SET match_count = match_count + ?,
                        last_seen_ts = CASE WHEN ? > last_seen_ts THEN ? ELSE last_seen_ts END
                    WHERE template_id = ?
                """, [(c, ts, ts, tid) for c, ts, tid in chunk])
                
        # Clear in-memory caches
        self._template_counts.clear()
        self._new_templates.clear()
        self._last_seen_ts.clear()

    def get_stats(self) -> dict:
        """Return mining statistics."""
        return {
            "total_clusters": len(self._template_map),
            "drain_clusters": len(self.miner.drain.id_to_cluster) if hasattr(self.miner, 'drain') else 0
        }

    def save_state(self):
        """Persist Drain3 state to disk."""
        try:
            import pickle
            DATA_DIR.mkdir(parents=True, exist_ok=True)
            with open(DRAIN_STATE_PATH, "wb") as f:
                pickle.dump({
                    "miner": self.miner,
                    "template_map": self._template_map
                }, f)
        except Exception:
            pass

    def load_state(self):
        """Load persisted Drain3 state from disk."""
        try:
            import pickle
            if DRAIN_STATE_PATH.exists():
                with open(DRAIN_STATE_PATH, "rb") as f:
                    state = pickle.load(f)
                    self.miner = state["miner"]
                    self._template_map = state["template_map"]
        except Exception:
            pass
