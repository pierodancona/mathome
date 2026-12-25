"""Exact graphs stored in factorized form, with no truncation of high-degree cliques."""

import numpy as np
from pathlib import Path
import scipy.sparse as sp
from scipy.sparse.linalg import LinearOperator

P = Path("data")
keys = ["direct", "together", "similar"]


def inv(x):
    return np.divide(1.0, x, out=np.zeros_like(x, dtype=float), where=x > 0)


def make(kind):
    B = sp.load_npz(P / "B.npz").astype("float64")
    n = B.shape[0]
    m = np.diff(B.indptr).astype("float64")
    if kind == "direct":
        F = B + B.T
        assert F.nnz == 2 * B.nnz
        diag = np.zeros(n)
        d = F @ np.ones(n)
        _, labs = sp.csgraph.connected_components(F, directed=False)
    else:
        if kind == "together":
            F = (sp.diags(np.sqrt(2 * inv(m * (m - 1)))) @ B).T.tocsr()
        else:
            assert kind == "similar"
            F = (sp.diags(np.sqrt(inv(m))) @ B).tocsr()
        F.eliminate_zeros()
        diag = np.asarray(F.multiply(F).sum(axis=1)).ravel()
        d = F @ (F.T @ np.ones(n)) - diag
        # A star of k edges connects the k points of each projected clique.
        G = sp.bmat([[None, F], [F.T, None]], format="csr")
        _, labs = sp.csgraph.connected_components(G, directed=False)
        labs = labs[:n]
    sizes, cc = np.unique(labs, return_counts=True)
    gig = np.flatnonzero(labs == sizes[cc.argmax()])
    isolate = cc[np.searchsorted(sizes, labs)] == 1
    assert np.max(abs(d[isolate]), initial=0) < 1e-8 and np.min(d[~isolate]) > 0
    d[isolate] = 0
    return F, d, diag, labs, gig


def normalized(kind, F, d, diag, ids):
    # Return normalized adjacency. L = I - A on the giant component.
    scale = sp.diags(np.sqrt(inv(d[ids])))
    if kind == "direct":
        H = (scale @ F[ids][:, ids] @ scale).tocsr()
        return H
    R = (scale @ F[ids]).tocsr()
    # Restrict unused columns. A normalized incidence and its transpose give a fast matvec.
    R = R[:, np.unique(R.indices)].tocsr()
    C = R.T.tocsr()
    sub = diag[ids] * inv(d[ids])

    def mv(x):
        return R @ (C @ x) - (sub if x.ndim == 1 else sub[:, None]) * x

    return LinearOperator(
        (len(ids), len(ids)), matvec=mv, matmat=mv, rmatvec=mv, dtype="float64"
    )
