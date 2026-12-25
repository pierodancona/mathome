"""Convert the Lean export to a common table and two binary incidence matrices."""

from pathlib import Path
import numpy as np, scipy.sparse as sp, json, csv, gzip, hashlib
from collections import Counter

data = Path("data")
p = data / "export.jsonl"


def incidence(js, ptr):
    n = len(ptr) - 1
    B = sp.csr_matrix(
        (
            np.ones(len(js), dtype=np.int8),
            np.array(js, dtype=np.int32),
            np.array(ptr, dtype=np.int32),
        ),
        shape=(n, n),
    )
    B.sort_indices()
    assert B.has_canonical_format and not B.diagonal().any()
    return B


r = []
s = []
pr = [0]
ps = [0]
names = set()
mods = Counter()
with p.open() as f, gzip.open(data / "theorems.csv.gz", "wt", newline="") as out:
    table = csv.writer(out)
    table.writerow(["id", "name", "module"])
    for line in f:
        i, (name, (mod, (proof, stmt))) = json.loads(line)
        assert i == len(names) and name not in names and not set(proof).intersection(stmt)
        names.add(name)
        mods[mod.split(".")[1]] += 1
        table.writerow([i, name, mod])
        r.extend(proof)
        pr.append(len(r))
        s.extend(stmt)
        ps.append(len(s))
assert len(names) == 277134
B = incidence(r, pr)
T = incidence(s, ps)
sp.save_npz(data / "B.npz", B)
sp.save_npz(data / "statements.npz", T)
assert (
    sp.csgraph.connected_components(B, directed=True, connection="strong")[0] == B.shape[0]
)
print("B", B.shape, B.nnz, "type references", T.nnz)
for k in [np.diff(B.indptr), np.bincount(B.indices, minlength=B.shape[1])]:
    print(
        "zero, single, max, total pairs",
        sum(k == 0),
        sum(k == 1),
        max(k),
        k.astype("int64") @ (k - 1) // 2,
    )
print(mods)
print("sha256", hashlib.sha256(p.read_bytes()).hexdigest())
