import BenchmarkMethodologyFormal

open BenchmarkMethodologyFormal

/-- Read one sorted integer sample per line and emit its exact rational median. -/
def main : IO Unit := do
  let input ← IO.getStdin
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let some values := (line.trimAscii.toString.splitOn " ").mapM String.toInt?
      | throw (IO.userError "invalid integer sample")
    match values with
    | [] => throw (IO.userError "empty sample")
    | x :: xs =>
      let value := median (Q.ofInt x :: xs.map Q.ofInt) (by simp)
      IO.println s!"{value.num} {value.den}"
