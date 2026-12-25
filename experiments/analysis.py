"""Audit the claims in Section 4, using either frozen or fresh coordinates."""

import csv
from pathlib import Path
import numpy as np
from scipy.stats import spearmanr
from graphs import keys, make, sp, P
from subjects import load
import jacobi
import semicontinuity

sizes = {"direct": 221776, "together": 134036, "similar": 182420}


def projected_rank(names, ids, xy):
    """Euclidean rank of the Gaussian around Jacobi in the displayed PCA plane."""
    j, f = (
        np.flatnonzero(ids == names.index(name)).item()
        for name in ("jacobiTheta₂_functional_equation", "fourier_gaussian_pi'")
    )
    d = np.linalg.norm(xy - xy[j], axis=1)
    assert np.count_nonzero(d == d[f]) == 1
    d[j] = np.inf
    return 1 + np.count_nonzero(d < d[f])


def run(dest, frozen=False):
    dest.mkdir(exist_ok=True, parents=True)
    names, mods, _ = load()
    B = sp.load_npz(P / "B.npz")
    assert B.shape == (277134, 277134) and B.nnz == 1121339
    assert len(set(names)) == B.shape[0] == len(mods)
    assert B.has_canonical_format and (B.data == 1).all() and not B.diagonal().any()
    assert sp.csgraph.connected_components(B, directed=True, connection="strong")[0] == len(
        names
    )
    jacobi.check(B, names, mods, dest)
    ag, ec, cat = [
        np.array([s.startswith("Mathlib." + p + ".") for s in mods])
        for p in ("AlgebraicGeometry", "AlgebraicGeometry.EllipticCurve", "CategoryTheory")
    ]
    cites = B[:, cat].getnnz(1) > 0
    maps = np.full((len(names), 3, 2), np.nan)
    table = [
        [
            "graph",
            "component",
            "elliptic",
            "elliptic_left",
            "other_AG",
            "other_AG_right",
            "elliptic_citing_category",
            "other_AG_citing_category",
            "category_total",
            "category_among_rightmost_1000",
        ]
    ]
    differences = []
    for j, g in enumerate(keys):
        factors = make(g)
        I = factors[-1]
        z = np.load(P / (g + ".npz"))
        assert len(I) == sizes[g] and np.array_equal(I, z["ids"])
        xy = z["xy"]
        assert xy.shape == (len(I), 2) and np.isfinite(xy).all()
        maps[I, j] = xy
        if g == "similar":
            rank = projected_rank(names, I, xy)
            # Browser storage rounds to float32. JS arithmetic uses doubles.
            viewer_rank = projected_rank(names, I, xy.astype("f4").astype(float))
            if frozen:
                assert rank == viewer_rank == 977
            print(f"Gaussian   rank {rank} in the PCA plane, {viewer_rank} in the atlas")
        if g == "together":
            semicontinuity.check(B, names, mods, z, factors, dest)
        del factors
        x = xy[:, 0]
        a = ec[I]
        b = ag[I] & ~a
        assert not np.any((x == 0) & ag[I])
        # Ties at the cutoff are broken by increasing declaration ID.
        top = np.argsort(-x, kind="stable")[:1000]
        row = [
            g,
            len(I),
            a.sum(),
            (a & (x < 0)).sum(),
            b.sum(),
            (b & (x > 0)).sum(),
            cites[I[a]].sum(),
            cites[I[b]].sum(),
            cat[I].sum(),
            cat[I[top]].sum(),
        ]
        table.append(row)
        print(f"{g:10s} {row[3]}/{row[2]} elliptic left, {row[5]}/{row[4]} other AG right")
        if g == "together":
            assert [row[i] for i in [2, 4, 6, 7]] == [720, 2307, 0, 1056]
            if [row[3], row[5]] != [700, 2223]:
                differences.append("The two sign counts differ from the published PCA map.")
    with (dest / "algebraic_geometry.csv").open("w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows(table)
    common = np.isfinite(maps).all(axis=(1, 2))
    assert common.sum() == 107949
    text = [f"{common.sum()} common declarations", "Order: direct, together, similar"]
    for axis in (0, 1):
        text += [
            "",
            f"Spearman correlation, PC{axis+1}",
            str(spearmanr(maps[common, :, axis]).statistic),
        ]
    text += [
        "",
        "Shared premises, Euclidean distance from Jacobi in the PCA plane",
        f"Gaussian rank among {sizes['similar'] - 1} other points: {rank}",
        f"Rank with the coordinates stored in the viewer: {viewer_rank}",
    ]
    (dest / "comparison.txt").write_text("\n".join(text) + "\n")
    if differences:
        raise ValueError(
            " ".join(differences) + " Inspect algebraic_geometry.csv and METHODS.md."
        )
    if frozen:
        for name in ("algebraic_geometry.csv", "jacobi-premises.csv"):
            assert (dest / name).read_text() == (Path("results") / name).read_text(), name
    return maps, cat, ag, ec
