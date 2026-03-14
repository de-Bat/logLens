import random
import datetime

templates = [
    "User {user} logged in from {ip}",
    "Failed login attempt for user {user} from {ip}",
    "Database connection {status} after {ms}ms",
    "Processing payment {txn_id} for amount {amt}",
    "File {filename} uploaded successfully",
    "Timeout while calling external API {api_name}"
]

users = ["admin", "alice", "bob", "system", "unknown"]
ips = ["192.168.1.1", "10.0.0.5", "172.16.0.2", "8.8.8.8"]
levels = ["INFO", "INFO", "INFO", "WARN", "ERROR"]

start_time = datetime.datetime.utcnow() - datetime.timedelta(days=1)

with open("c:\\web.projects\\lo-lense\\sample.log", "w") as f:
    for i in range(1000):
        ts = start_time + datetime.timedelta(minutes=i)
        ts_str = ts.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
        
        level = random.choice(levels)
        module = random.choice(["AuthService", "DB", "PaymentGateway", "Storage", "API"])
        thread = f"sys-thread-{random.randint(1, 20)}"
        
        # Base normal behavior
        tmpl = random.choice(templates)
        
        # Inject anomalies
        if i > 800 and i < 850:
            level = "ERROR"
            tmpl = "Timeout while calling external API {api_name}"
            
        if i == 500:
            tmpl = "CRITICAL MEMORY LEAK IN {module} module"
            level = "FATAL"
            
        msg = tmpl.format(
            user=random.choice(users),
            ip=random.choice(ips),
            status=random.choice(["established", "lost", "retry"]),
            ms=random.randint(5, 500),
            txn_id=f"TXN-{random.randint(1000, 9999)}",
            amt=f"${random.randint(10, 5000)}",
            filename=f"doc_{random.randint(1, 100)}.pdf",
            api_name=random.choice(["Stripe", "Twilio", "AWS", "SendGrid"]),
            module="CoreEngine"
        )
        
        f.write(f"[{ts_str}] , [{level}],  [{thread}],  {module} - {msg}\n")

print("Generated sample.log")
