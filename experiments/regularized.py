"""Secondary maps with an explicit uniform background on each giant component."""

from graphs import *
from scipy.sparse.linalg import eigsh

for g in keys:
    F, d, diag, labs, I = make(g)
    n = len(I)
    tau = np.median(d[I])
    A = normalized(g, F, d + tau, diag, I)
    h = np.sqrt(tau / n) / np.sqrt(d[I] + tau)

    def mv(x):
        return A @ x + h * (h @ x)

    op = LinearOperator((n, n), matvec=mv, dtype="float64")
    e, U = eigsh(
        op,
        k=17,
        ncv=54,
        which="LA",
        tol=1e-8,
        v0=np.random.default_rng(42).standard_normal(n),
    )
    e = 1 - e[::-1]
    U = U[:, ::-1]
    res = np.array([np.linalg.norm(mv(v) - (1 - l) * v) for l, v in zip(e, U.T)])
    assert abs(e[0]) < 1e-9 and max(res) < 1e-6
    U *= np.sign(U[np.argmax(abs(U), axis=0), np.arange(U.shape[1])])
    print(
        g,
        "tau",
        tau,
        "gap",
        e[1:5],
        "res",
        max(res),
        "PR",
        1 / np.sum(U[:, 1:5] ** 4, axis=0),
    )
    np.savez(
        P / f"{g}-reg.npz",
        ids=I,
        values=e,
        vectors=U.astype("float32"),
        tau=tau,
        residuals=res,
    )
