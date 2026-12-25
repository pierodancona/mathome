from graphs import *
from scipy.sparse.linalg import eigsh, aslinearoperator
import time, sys, csv

g = sys.argv[1]
k = int(sys.argv[2]) if len(sys.argv) > 2 else 100
t0 = time.time()
F, d, diag, labs, I = make(g)
sizes = np.sort(np.unique(labs, return_counts=True)[1])[::-1]
print(
    g,
    "components",
    len(sizes),
    "giants",
    sizes[:10],
    "isolates",
    sum(sizes == 1),
    "mass",
    d.sum() / 2,
)
np.savez_compressed(
    P / (g + "-graph.npz"), component=labs, giant=I, degree=d, diagonal=diag
)
A = aslinearoperator(normalized(g, F, d, diag, I))
s = np.sqrt(d[I])
s /= np.linalg.norm(s)
assert np.linalg.norm(A @ s - s) < 1e-10
n = len(I)
calls = 0


def mv(x):
    global calls
    calls += 1
    if calls % 200 == 0:
        print("step", calls, "elapsed", round(time.time() - t0))
    return A @ x


op = LinearOperator((n, n), matvec=mv, dtype="float64")
e, U = eigsh(
    op,
    k=k + 1,
    which="LA",
    ncv=max(54, 2 * k + 4),
    tol=1e-8,
    v0=np.random.default_rng(42 + k).normal(size=n),
    maxiter=3000,
)
e = 1 - e[::-1]
U = U[:, ::-1]
res = np.array([np.linalg.norm((A @ v) - (1 - l) * v) for l, v in zip(e, U.T)])
ip = 1 / np.sum(U**4, axis=0)
print(
    "lambda",
    e[:14],
    "last",
    e[-1],
    "residual",
    res.max(),
    "trivial",
    abs(s @ U[:, 0]),
    "PR",
    ip[:12],
    calls,
    time.time() - t0,
)
assert abs(e[0]) < 1e-9 and abs(s @ U[:, 0]) > 0.999999 and max(res) < 1e-6
with (P / f"{g}-{k}.csv").open("w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["mode", "lambda", "residual", "participation", "peak_theorem_id"])
    w.writerows(zip(range(k + 1), e, res, ip, I[np.abs(U).argmax(axis=0)]))
np.savez(
    P / f"{g}-{k}.npz",
    values=e,
    residuals=res,
    participation=ip,
    vectors=U.astype("float32"),
    ids=I,
)
