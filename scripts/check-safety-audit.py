"""Compare every shipped TypeScript source file against the reviewed SAFETY inventory."""
import hashlib
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
files = sorted(p for folder in ("src", "smithers") for p in (root / folder).rglob("*")
               if p.suffix in (".ts", ".tsx", ".mts", ".cts"))
expected = {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
rows = re.findall(r"^\| `([^`]+)` \| `([0-9a-f]{64})` \| \[(?:FV|FUZZ|TEST|ARG)\] .+ \|$",
                  (root / "SAFETY.md").read_text(), re.M)
actual = dict(rows)
drift = sorted(k for k in expected.keys() | actual.keys() if expected.get(k) != actual.get(k))
if not rows or drift or len(rows) != len(actual):
    raise SystemExit(f"audit drift or duplicate entries: {drift}")
print(f"{len(files)} audited production files, zero drift")
