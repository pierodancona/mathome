"""Small, portable snapshot of just the published PCA maps and first mode."""

from pathlib import Path
import numpy as np
from graphs import keys


def save(source, dest):
    for g in keys:
        with np.load(source / f"{g}-map.npz") as z:
            fields = dict(ids=z["ids"].astype("int32"), xy=z["wide"])
        if g == "together":
            with np.load(source / "together-100.npz") as z:
                assert np.array_equal(fields["ids"], z["ids"])
                fields.update(u=z["vectors"][:, 1], eigenvalue=z["values"][1])
        np.savez_compressed(dest / f"{g}.npz", **fields)


if __name__ == "__main__":
    save(Path("data"), Path("data"))
