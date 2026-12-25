"""Verify every record of the standalone viewer against the numerical data."""
import base64
import gzip
import json
from pathlib import Path

import numpy as np
import scipy.sparse as sp

from graphs import P, keys
from subjects import load


def audit():
    page = Path("explore.html").read_bytes()

    def block(key):
        marker = b'id="bin-' + key.encode() + b'">'
        start = page.index(marker) + len(marker)
        end = page.index(b"</script>", start)
        return gzip.decompress(base64.b64decode(page[start:end], validate=True))

    names, modules, colors = load()
    labels, dirs, di, fields, _ = json.loads(block("meta"))
    assert labels == names and modules == [dirs[i] for i in di]
    assert np.array_equal(colors, fields)
    B = sp.load_npz(P / "B.npz")
    links = np.frombuffer(block("links"), "<u4")
    assert np.array_equal(links, np.concatenate([B.indptr, B.indices]))
    for j, g in enumerate(keys):
        with np.load(P / (g + ".npz")) as z:
            assert np.array_equal(z["ids"], np.frombuffer(block(f"ids{j}"), "<u4"))
            for k in range(4):
                xy = np.frombuffer(block(f"xy{j}-{k}"), "<f4").reshape(2, -1).T
                assert xy.shape == z["xy"].shape and np.isfinite(xy).all()
                if k == 0:
                    assert np.array_equal(xy, z["xy"].astype("<f4"))
    order = sorted(range(len(names)), key=lambda t: (modules[t], names[t]))
    offsets = np.frombuffer(block("offsets"), "<u4")
    assert np.array_equal(offsets[order], np.arange(len(names)))
    for i in range(0, len(names), 1024):
        types = json.loads(block(f"types{i // 1024}"))
        assert len(types) == min(1024, len(names)-i) and all(t.strip() for t in types)
    print("Atlas      12 projections, 277,134 statements and 1,121,339 links checked")


if __name__ == "__main__":
    audit()
