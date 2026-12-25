"""Independent dense test of all three operators on a tiny directed acyclic example."""

from graphs import *
from unittest.mock import patch

B = np.zeros((12, 12))
for i, J in {
    2: [0, 1],
    3: [0],
    4: [1, 3],
    5: [1, 2, 3],
    6: [2, 4, 5],
    9: [7, 8],
    10: [7, 8, 9],
}.items():
    B[i, J] = 1
m = B.sum(axis=1)
for g in keys:
    with patch.object(sp, "load_npz", return_value=sp.csr_matrix(B)):
        F, d, diag, labs, I = make(g)
    W = B + B.T if g == "direct" else np.zeros_like(B)
    for i in range(len(B)):
        for j in range(len(B)):
            if i == j:
                continue
            if g == "together":
                W[i, j] = sum(
                    row[i] * row[j] * 2 / (k * (k - 1)) for row, k in zip(B, m) if k >= 2
                )
            elif g == "similar" and m[i] * m[j]:
                W[i, j] = (B[i] @ B[j]) / np.sqrt(m[i] * m[j])
    assert np.allclose(W.sum(1), d)
    roots = np.sqrt(inv(d))
    X = W * roots[None, :] * roots[:, None]
    cc = sp.csgraph.connected_components(sp.csr_matrix(W), directed=False)[1]
    assert np.all((cc[:, None] == cc) == (labs[:, None] == labs))
    A = normalized(g, F, d, diag, np.arange(len(B)))
    assert np.allclose(A @ np.eye(len(B)), X)
    assert np.allclose(normalized(g, F, d, diag, I) @ np.eye(len(I)), X[I][:, I])
    print(g, "passed")
