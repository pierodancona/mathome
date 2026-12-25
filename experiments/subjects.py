from graphs import *
import csv, gzip, json
from collections import Counter

# Labels are applied after all choices of operator and coordinates.
palette = [
    (
        "Algebra",
        "#468bff",
        "Algebra GroupTheory RingTheory FieldTheory RepresentationTheory",
    ),
    ("Linear algebra", "#25c9ed", "LinearAlgebra"),
    ("Analysis", "#ff9f3b", "Analysis"),
    ("Topology", "#ed4f77", "Topology AlgebraicTopology"),
    ("Measure & probability", "#eac749", "MeasureTheory Probability"),
    ("Geometry", "#ad81ff", "Geometry AlgebraicGeometry DifferentialGeometry"),
    ("Number theory", "#85d44f", "NumberTheory"),
    ("Category theory", "#26c99b", "CategoryTheory"),
    ("Combinatorics", "#fb77d3", "Combinatorics"),
    ("Order & sets", "#b99568", "Order SetTheory"),
    ("Data & logic", "#95a7c7", "Data Logic Computability ModelTheory"),
    ("Other", "#737b8f", ""),
]


def load():
    with gzip.open(P / "theorems.csv.gz", "rt") as f:
        rows = list(csv.reader(f))[1:]
    names = [r[1] for r in rows]
    mods = [r[2] for r in rows]
    mapping = {s: i for i, (_, _, dirs) in enumerate(palette) for s in dirs.split()}
    labels = np.array([mapping.get(m.split(".")[1], len(palette) - 1) for m in mods])
    return names, mods, labels
