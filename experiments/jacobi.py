"""Find the nearest proof by a full scan, without making a dense Gram matrix."""

import csv
from pathlib import Path
import numpy as np


def check(B, names, mods, dest):
    j = names.index("jacobiTheta₂_functional_equation")
    f = names.index("fourier_gaussian_pi'")
    size = np.diff(B.indptr)
    freq = np.bincount(B.indices, minlength=len(names))
    # Cast before multiplication. Some proofs cite more than 127 premises.
    overlap = (B @ B[j].astype(float).T).toarray().ravel()
    score = overlap / np.sqrt(size[j] * np.maximum(size, 1))
    score[j] = -1
    assert score.argmax() == f and np.sum(score == score[f]) == 1
    p, q = (set(B[t].indices) for t in (j, f))
    used = B[:, j].nonzero()[0]
    via = p & set(B[:, f].nonzero()[0])
    joint = set(used) & set(B[:, f].nonzero()[0])
    assert len(used) == 3 and all(mods[t].startswith("Mathlib.NumberTheory.") for t in used)
    assert not joint and f not in p and j not in q
    assert {names[t] for t in via} == {"Complex.tsum_exp_neg_quadratic"}
    assert (len(p), len(q), len(p & q)) == (134, 128, 95)
    assert ((freq > 0).sum(), (freq >= 78).sum()) == (151270, 1535)
    filtered = [{t for t in S if freq[t] < 78} for S in (p, q)]
    a, b = filtered
    assert (len(a), len(b)) == (13, 11)
    assert {names[t] for t in a & b} == {"Complex.I_sq"}
    after = len(a & b) / np.sqrt(len(a) * len(b))
    assert round(score[f], 3) == 0.725 and round(after, 3) == 0.084
    lines = [
        f"Target                {names[j]}",
        f"Unique nearest proof  {names[f]}",
        f"Intermediate result   {names[next(iter(via))]}",
        f"Joint uses            {len(joint)}",
        "",
        "Direct applications of the target",
        *[f"  {names[i]}  ({mods[i]})" for i in used],
        "",
        "                         Jacobi   Gaussian   Shared   Cosine",
        f"All premises             {len(p):6}   {len(q):8}   {len(p & q):6}   {score[f]:.9f}",
        f"After filtering          {len(a):6}   {len(b):8}   {len(a & b):6}   {after:.9f}",
        "",
        "The filter omits 1,535 of 151,270 cited names (frequency >= 78).",
        "Only Complex.I_sq survives in the intersection. See jacobi-premises.csv.",
    ]
    (dest / "jacobi.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    with (dest / "jacobi-premises.csv").open("w", newline="", encoding="utf-8") as fp:
        w = csv.writer(fp, lineterminator="\n")
        w.writerow(
            ["premise", "module", "in_jacobi", "in_gaussian", "frequency", "retained"]
        )
        for i in sorted(p | q, key=names.__getitem__):
            w.writerow(
                [names[i], mods[i], int(i in p), int(i in q), freq[i], int(freq[i] < 78)]
            )
    print(f"Jacobi     {score[f]:.6f} -> {after:.6f}   {names[f]}")
