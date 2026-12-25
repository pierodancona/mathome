import Mathlib
open Lean
-- Generate types in precisely the same order as Extract.lean.
set_option maxHeartbeats 0 in
run_meta do
  let env ← getEnv
  let dest := (← IO.getEnv "ATLAS_TYPES").getD "types"
  let part := ((← IO.getEnv "ATLAS_PART").getD "0").toNat!
  let parts := ((← IO.getEnv "ATLAS_PARTS").getD "1").toNat!
  let out ← IO.FS.Handle.mk (dest ++ s!"-{part}.jsonl") .write
  let mut keep : NameSet := {}
  for (n, ci) in env.constants do
    unless ci matches .thmInfo _ do continue
    let some idx := env.getModuleIdxFor? n | continue
    unless env.header.moduleNames[idx.toNat]!.getRoot == `Mathlib do continue
    if n.isInternalDetail || n.isInternal || isPrivateName n then continue
    if (← n.isBlackListed) then continue
    keep := keep.insert n
  let mut i := 0
  for n in keep do
    i := i + 1
    if (i-1) % parts != part then continue
    let some ci := env.find? n | throwError "expected theorem"
    let fmt ← Meta.ppExpr ci.type
    out.putStrLn (toJson (n.toString, fmt.pretty 76)).compress
    if (i-1)/parts % 1000 == 0 then out.flush
  out.flush
