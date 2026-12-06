import Lean
import BenchmarkMethodologyFormal

open Lean Elab Command

run_cmd do
  let env ← getEnv
  for (name, info) in env.constants do
    let some idx := env.getModuleIdxFor? name | continue
    unless (`BenchmarkMethodologyFormal).isPrefixOf env.header.moduleNames[idx.toNat]! do continue
    if let .axiomInfo _ := info then
      throwError "formal spec declares custom axiom {name}"
    if info.type.hasSorry || (info.value? (allowOpaque := true)).any Expr.hasSorry then
      throwError "formal spec declaration {name} uses sorry"
