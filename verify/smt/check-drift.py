"""Exercise --check against a modified source in a disposable copy."""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory() as tmp:
    checkout = Path(tmp)
    for folder in ("verify/smt", "src", "bench"):
        shutil.copytree(root / folder, checkout / folder)
    command = [sys.executable, str(checkout / "verify/smt/run_smt_suite.py"), "--check"]
    subprocess.run(command, check=True)
    stats = checkout / "src/stats.ts"
    stats.write_text(stats.read_text().replace("const alpha = 1 - confidenceLevel;",
                                               "const alpha = confidenceLevel;"))
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode == 0 or "bootstrap: source drift" not in result.stderr:
        raise SystemExit("bootstrap mutation was not detected as source drift")
print("bootstrap source mutation rejected")
