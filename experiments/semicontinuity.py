"""Inspect a normalized Laplacian eigenpair and identify contributing proofs."""

from pathlib import Path
import numpy as np
from graphs import normalized


def check(B, names, mods, z, factors, dest):
    F, d, diag, _, I = factors
    u = z["u"].astype(float)
    u /= np.linalg.norm(u)
    lam = float(z["eigenvalue"])
    A = normalized("together", F, d, diag, I)
    residual = np.linalg.norm(A @ u - (1 - lam) * u)
    assert abs(lam - 0.0025019893) < 1e-8 and residual < 1e-6
    top = np.argsort(-abs(u))[:5]
    J = I[top]
    mass = u[top] @ u[top]
    assert mass > 0.9999
    expected = {
        "IsOpen.upperSemicontinuous_indicator",
        "IsClosed.upperSemicontinuous_indicator",
    }
    expected.update(
        "UpperSemicontinuous.upperSemicontinuous" + s for s in ("On", "At", "WithinAt")
    )
    assert {names[t] for t in J} == expected
    shared = np.asarray(B[:, J].sum(axis=1)).ravel()
    sizes = np.diff(B.indptr)
    internal = np.flatnonzero(shared >= 2)
    boundary = np.flatnonzero((shared > 0) & (sizes > shared))
    assert len(boundary) == 1
    link = boundary[0]
    assert (
        names[link] == "MeasureTheory.SimpleFunc.exists_upperSemicontinuous_le_lintegral_le"
    )
    assert mods[link].endswith(".VitaliCaratheodory")
    assert len(internal) == 6 and all(sizes[internal] == 2)
    pairs = [tuple(B[t].indices) for t in internal]
    assert len(set(pairs)) == 6
    assert {names[t] for t in internal} == {
        f"Is{kind}.upperSemicontinuous{place}_indicator"
        for kind in ("Open", "Closed")
        for place in ("At", "WithinAt", "On")
    }
    lines = [
        f"First positive eigenvalue  {lam:.12f}",
        f"Residual of stored mode    {residual:.3g}",
        f"Squared mass on five       {mass:.10%}",
        "",
    ]
    lines += [f"{u[i]**2:.10f}  {names[I[i]]}" for i in top]
    lines += ["", "Internal edges and the proofs that generate them"]
    for t, (a, b) in zip(internal, pairs):
        lines += [names[t], f"  {names[a]}  +  {names[b]}"]
    lines += [
        "",
        "Only proof crossing the boundary",
        names[link],
        mods[link],
        f"{shared[link]} premise inside, {sizes[link]-shared[link]} outside.",
        "For the source of the six dual proofs, see METHODS.md.",
    ]
    (dest / "semicontinuity.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"First mode {mass:.7%} on five vertices, one boundary proof")
