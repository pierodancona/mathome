import Mathlib
open Lean
set_option maxHeartbeats 0 in
run_cmd do
  let env ← getEnv
  let dest := (← IO.getEnv "ATLAS_FILE").getD "mathlib.jsonl"
  let out ← IO.FS.Handle.mk dest .write
  let progress ← IO.FS.Handle.mk (dest ++ ".progress") .write
  progress.putStrLn "begin"
  progress.flush
  let mut keep : NameSet := {}
  for (n, ci) in env.constants do
    unless ci matches .thmInfo _ do continue
    let some idx := env.getModuleIdxFor? n | continue
    unless env.header.moduleNames[idx.toNat]!.getRoot == `Mathlib do continue
    if n.isInternalDetail || n.isInternal || isPrivateName n then continue
    if (← n.isBlackListed) then continue
    keep := keep.insert n
  let mut ids : NameMap Nat := {}
  for n in keep do
    ids := ids.insert n ids.size
  let mut count := 0
  progress.putStrLn s!"{ids.size} theorems"
  progress.flush
  let mut edges := 0
  for n in keep do
    let some (.thmInfo info) := env.find? n | throwError "expected theorem"
    let some idx := env.getModuleIdxFor? n | throwError "missing module"
    let mod := env.header.moduleNames[idx.toNat]!
    let ty := info.type.getUsedConstants
    let mut refs := #[]
    for p in info.value.getUsedConstants do
      if let some j := ids.find? p then
        if !ty.contains p && p != n then refs := refs.push j
    let mut stmt := #[]
    for p in ty do
      if let some j := ids.find? p then stmt := stmt.push j
    let line := toJson (count, n.toString, mod.toString, refs, stmt)
    out.putStrLn line.compress
    edges := edges + refs.size
    count := count + 1
    if count % 10000 == 0 then
      progress.putStrLn s!"{count} rows, {edges} edges"
      progress.flush
  out.flush
  progress.putStrLn s!"done {count} rows, {edges} edges"
  progress.flush
