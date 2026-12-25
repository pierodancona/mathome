"""Export the main coordinates to one table. Run from the repository root."""
import csv
import gzip
from pathlib import Path
import numpy as np
from graphs import keys, P
from subjects import load

names, modules, _ = load()
coords = np.full((len(names), 2 * len(keys)), np.nan)
for j, graph in enumerate(keys):
    with np.load(P / f"{graph}.npz") as z:
        coords[z["ids"], 2 * j : 2 * j + 2] = z["xy"]
out = Path("build/coordinates.csv.gz")
out.parent.mkdir(exist_ok=True)
with gzip.open(out, "wt", encoding="utf-8", newline="", compresslevel=4) as f:
    rows = csv.writer(f)
    rows.writerow(["id", "name", "module"] + [g + "_" + a for g in keys for a in "xy"])
    for i, row in enumerate(coords):
        rows.writerow([i, names[i], modules[i]] + [x if np.isfinite(x) else "" for x in row])
print(out)
