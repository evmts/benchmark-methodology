"""Check reviewed production spans and require both a witness and no counterexample."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SUITE = ROOT / "verify/smt"
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true", help="only check inventory and source pins")
args = parser.parse_args()
pins = json.loads((SUITE / "model_pins.json").read_text())
required = {"bootstrap", "geomean", "rank", "outlier", "interleave", "parity"}
if set(pins) != required or {f.stem for f in (SUITE / "proofs").glob("*.smt2")} != required:
    raise SystemExit("incomplete proof inventory")
for name, pin in pins.items():
    source = (ROOT / pin["file"]).read_text()
    start, end = pin["start"], pin["end"]
    if source.count(start) != 1:
        raise SystemExit(f"{name}: ambiguous or missing start")
    offset = source.index(start)
    span = source[offset:source.index(end, offset) + len(end)]
    if hashlib.sha256(span.encode()).hexdigest() != pin["sha256"]:
        raise SystemExit(f"{name}: source drift")
    if not args.check:
        run = subprocess.run(["z3", str(SUITE / "proofs" / (name + ".smt2"))],
                             capture_output=True, text=True, timeout=30, check=True)
        if run.stdout.split() != ["sat", "unsat"] or run.stderr:
            raise SystemExit(f"{name}: unexpected solver result {run.stdout} {run.stderr}")
print(f"{len(pins)} model pins checked" + ("" if args.check else "; all proofs witnessed and discharged"))
