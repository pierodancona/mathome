"""Project the giant components using eigenvectors alone. Names and folders stay hidden."""

from wide import *
from scipy.stats import spearmanr

n = sp.load_npz(P / "B.npz").shape[0]
C = np.full((n, 3, 2), np.nan)
for j, g in enumerate(keys):
    I, xy, v = robust(g, "100")
    J, extra, w = robust(g, "reg")
    assert np.array_equal(I, J)
    z = np.load(P / f"{g}-100.npz")
    raw = z["vectors"][:, 1:3].astype(float)
    raw *= np.sign(raw[np.argmax(abs(raw), axis=0), np.arange(2)])
    assert np.array_equal(z["ids"], I)
    # Choose PC signs by positive rank correlation with the first panel.
    if j:
        common = np.isfinite(C[I, 0, 0])
        for a in range(2):
            xy[:, a] *= np.sign(spearmanr(C[I[common], 0, a], xy[common, a]).statistic)
    for a in range(2):
        extra[:, a] *= np.sign(spearmanr(xy[:, a], extra[:, a]).statistic)
    C[I, j] = xy
    print(
        g,
        "limits",
        np.round(np.quantile(xy, [0, 0.0007, 0.9993, 1], axis=0), 2),
        "explained",
        v,
        "reg",
        w,
    )
    np.savez_compressed(
        P / f"{g}-map.npz",
        ids=I,
        raw=raw,
        wide=xy,
        extra=extra,
        explained=v,
        reg_explained=w,
    )
ok = np.isfinite(C[:, :, 0]).all(1)
print("common vertices", sum(ok))
for a in range(2):
    print("rank correlation for PC", a + 1, spearmanr(C[ok, :, a]).statistic)
