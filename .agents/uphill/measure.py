import os
import subprocess

with open(os.environ["UPHILL_METRICS"], "a") as metrics:
    for metric, command in [
        ("stale-audit", ["scripts/check-safety-audit.py"]),
        ("stale-models", ["verify/smt/run_smt_suite.py", "--check"]),
    ]:
        status = subprocess.run(["python3", *command]).returncode
        print(metric, int(status != 0), file=metrics)
