import BenchmarkMethodologyFormal

open BenchmarkMethodologyFormal

/-- Whether adjacent integers are in nondecreasing order. -/
def isNondecreasing : List Int → Bool
  | x :: y :: rest => decide (x ≤ y) && isNondecreasing (y :: rest)
  | _ => true

example : isNondecreasing [3, 1, 2] = false := by decide
example : isNondecreasing [1, 1, 2] = true := by decide
example : isNondecreasing [-2, -1, 0] = true := by decide
example : isNondecreasing [7] = true := by decide

/-- Read one sorted integer sample per line and emit its exact rational median. -/
def main : IO Unit := do
  let input ← IO.getStdin
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let some values := (line.trimAscii.toString.splitOn " ").mapM String.toInt?
      | throw (IO.userError "invalid integer sample")
    unless isNondecreasing values do
      throw (IO.userError "unsorted integer sample")
    match values with
    | [] => throw (IO.userError "empty sample")
    | x :: xs =>
      let value := median (Q.ofInt x :: xs.map Q.ofInt) (by simp)
      IO.println s!"{value.num} {value.den}"
