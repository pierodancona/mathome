"""Build the standalone atlas. All data stay local, including theorem types."""

from html import escape
import base64, json, os, gzip, sys
from pathlib import Path
import numpy as np
import scipy.sparse as sp
from subjects import load, palette, keys, P


def pack(raw):
    return base64.b64encode(gzip.compress(raw, compresslevel=3, mtime=0)).decode("ascii")


def as_json(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()


SOURCE = Path(__file__).resolve().parents[1]
ASSETS = SOURCE / "viewer"


def blocks():
    names, modules, y = load()
    dirs = sorted(set(modules))
    index = {s: i for i, s in enumerate(dirs)}
    yield "meta", as_json(
        [names, dirs, [index[m] for m in modules], y.tolist(), [r[:2] for r in palette]]
    )
    for j, g in enumerate(keys):
        z = np.load(P / f"{g}-map.npz")
        yield f"ids{j}", z["ids"].astype("<u4").tobytes()
        raw = z["raw"]
        for k, view in enumerate(
            [z["wide"], np.arcsinh(raw / np.median(abs(raw), axis=0)), raw, z["extra"]]
        ):
            assert np.isfinite(view).all()
            yield f"xy{j}-{k}", view.T.astype("<f4").tobytes()
    B = sp.load_npz(P / "B.npz")
    assert B.shape == (len(names), len(names)) and B.nnz == 1121339
    yield "links", np.concatenate((B.indptr, B.indices)).astype("<u4").tobytes()
    # The numerical run keeps the same names in the same order. Only
    # reuse pretty-printed statements in that case, never coordinates.
    if "--reuse-types" in sys.argv:
        old = (SOURCE / "explore.html").read_bytes()

        def data_block(key):
            marker = b'id="bin-' + key.encode() + b'">'
            start = old.index(marker) + len(marker)
            return gzip.decompress(
                base64.b64decode(old[start : old.index(b"</script>", start)])
            )

        assert json.loads(data_block("meta"))[0] == names
        yield "offsets", data_block("offsets")
        for j in range((len(names) + 1023) // 1024):
            yield f"types{j}", data_block(f"types{j}")
        return
    # Group by module for better compression and quick random access.
    by_name = {}
    with (P / "types-0.jsonl").open(encoding="utf-8") as f:
        for line in f:
            name, statement = json.loads(line)
            if name in by_name or not statement.strip():
                raise ValueError(f"Bad statement for {name}")
            by_name[name] = statement
    assert len(by_name) == len(names)
    order = sorted(range(len(names)), key=lambda i: (modules[i], names[i]))
    yield "offsets", np.argsort(order).astype("<u4").tobytes()
    for i in range(0, len(names), 1024):
        yield f"types{i//1024}", as_json([by_name[names[t]] for t in order[i : i + 1024]])


def build():
    template = (ASSETS / "viewer.template.html").read_text()
    template = template.replace("@@CSS@@", (ASSETS / "viewer.css").read_text())
    template = template.replace("@@JS@@", (ASSETS / "viewer.js").read_text())
    # Include the terms in the HTML itself so that a single file can travel offline.
    root = SOURCE
    notice = (root / "NOTICE").read_text(encoding="utf-8")
    for key, text in {
        "CITATION": notice.splitlines()[0],
        "DOI_URL": notice.splitlines()[1],
        "NOTICE": notice,
        "APACHE": (root / "LICENSE").read_text(encoding="utf-8"),
        "CCBY": (root / "LICENSE-CC-BY-4.0.txt").read_text(encoding="utf-8"),
    }.items():
        template = template.replace("@@" + key + "@@", escape(text, quote=False))
    head, tail = template.split("@@DATA@@")
    dest = Path("explore.html")
    pending = dest.with_suffix(".tmp")
    with pending.open("w") as f:
        f.write(head)
        for key, block in blocks():
            f.write(
                f'<script type="application/octet-stream" id="bin-{key}">{pack(block)}</script>\n'
            )
        f.write(tail)
    os.replace(pending, dest)
    print(f"{dest}  {dest.stat().st_size/1e6:.1f} MB")


if __name__ == "__main__":
    build()
