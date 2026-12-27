# Exploring the Mathome

Numerical experiments for Section 4 of Piero D’Ancona’s essay *Exploring the Mathome*.

**[Interactive atlas](https://pierodancona.github.io/mathome/explore.html)** · [Methods](METHODS.md) · [Data](data/) · [Results](results/) · [Reproduction instructions](#reproduction)

Open the atlas online or download [`explore.html`](explore.html) and open it
in a recent browser to work offline. It opens on **Joint use**, the map in both
figures. The three examples above the map take you to the relevant graph
and proof records. Return to the **Example** tab after following a link.
Choose **Advanced** to compare projections.

## Development

The project was conceived and directed by Piero D’Ancona. All
programming, data extraction, numerical computations and development of
the interactive atlas were carried out by OpenAI Codex. The experiments
were designed and their results interpreted in dialogue with Codex.

## How to cite

If you use the atlas, code or results in your research, please cite

> Piero D’Ancona. *A spectral atlas of mathlib* (2026).
> [Zenodo DOI 10.5281/zenodo.25639898](https://doi.org/10.5281/zenodo.25639898) (reserved).

See [CITATION.cff](CITATION.cff) for citation metadata. If you discuss the
essay, please also cite Piero D’Ancona, *Exploring the Mathome*.

## Licences

- The original code, including the viewer, uses [Apache 2.0](LICENSE).
- Original figures, documentation, coordinates and numerical results use
  [CC BY 4.0](LICENSE-CC-BY-4.0.txt). Credit Piero D’Ancona.
- Material extracted from mathlib retains its [upstream licence](LICENSE.mathlib).
- The essay is separate and is outside these grants.

See [attribution notices](NOTICE) and [scope and provenance](NOTICE.md).
The standalone atlas includes both licence texts under **Citation and licences**.

## What does a map of proofs show?

Each point represents one theorem declaration. Positions depend entirely on
the proof graph. We add the colours afterwards, using the directories in
which the theorems occur.

[![A map of mathlib. Category theory extends to the right. Five results on upper semicontinuity almost coincide in the small circle.](figures/figure-1.png)](figures/figure-1.pdf)

**Figure 1.** Join two theorems if some proof uses both. Of the 277,134
declarations in our sample, 134,036 belong to the largest connected component
shown here. The first nonconstant mode of the normalized Laplacian
concentrates 99.9957% of its squared norm on just five theorems.
[Inspect the five theorems, six internal edges and one connecting proof.](results/semicontinuity.txt)

[![The same map with elliptic curves in orange and the rest of algebraic geometry in green.](figures/figure-2.png)](figures/figure-2.pdf)

**Figure 2.** On this same map, 700 of 720 theorems on elliptic curves are
to the left of the dashed line. Of the other 2,307 theorems in algebraic
geometry, 2,223 are to its right. The line marks zero on the first principal
axis. The split may reflect choices made when formalizing the subject.
[Compare the counts on all three maps.](results/algebraic_geometry.csv)

**Jacobi and the Gaussian.** Which proof has most in common with the
proof of Jacobi’s transformation formula? In the unfiltered comparison it
is the Fourier transform of the Gaussian. Their proofs share 95 premises.
After discounting the most frequently used theorems, the only common
premise is $i^2=-1$. The closest proof by cosine similarity is only
the **977th nearest neighbour** in the two-dimensional **Shared premises**
map. [Check the rank](results/comparison.txt) using the principal
coordinates before display scaling.
[Read the calculation](results/jacobi.txt) or [inspect each premise](results/jacobi-premises.csv).

## Explore the three maps

![Direct dependence, joint use and shared premises](figures/three-maps.png)

- **Fields** overlays several subjects. Try adding `Analysis.Fourier` and
  `NumberTheory.ModularForms`. **Contours** estimates where the visible
  points of each selected group concentrate.
- **Circle** and **Lasso** report the contents of a region. **Clear region**
  or Escape removes the boundary. **Reset** clears all selections.
- **Theorem** shows Lean’s rendering of a statement. Follow a premise or
  application, or select **All levels** to trace longer chains.
- The three maps have different vertex sets. The [correlations](results/comparison.txt)
  use the 107,949 declarations that occur in all three.

## Reproduction

The first two runs need Python only. From the repository root, create an
environment with Python 3.13. The commands below use a macOS or Linux shell.

```sh
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python reproduce.py --check
```

| Command | Starting point | What it does |
|---|---|---|
| `python reproduce.py --check` | Supplied data | Checks file hashes, the graph operators, numerical claims, the first eigenpair and the embedded atlas. |
| `python reproduce.py --compute` | Theorem index and proof incidence matrix | Recomputes the spectra, coordinates, reports and figures. Rebuilds the atlas using its existing statement text. |
| `python reproduce.py --extract` | Pinned Lean and mathlib installation | Regenerates the index, proof matrix and all statement text, then performs the numerical run. |

Each command writes to its own subdirectory of `build/`. The supplied data,
figures and viewer are left intact. The quick check takes seconds on the
reference machine. The spectral computations take several minutes. Use
`--jobs 2` to run two of the large eigensolves concurrently if memory permits.

To export a single table with theorem names, modules and the six principal
coordinates, run `python experiments/coordinates.py`. The output is
`build/coordinates.csv.gz`.

### Optional extraction from Lean

The [Lake project](lean/) pins Lean 4.37.1 and
[mathlib v4.37.1](https://github.com/leanprover-community/mathlib4/tree/58f6e1abecd1dd1ec62c854c5c1d0aa266502bcf).
With elan and Git installed, prepare the dependencies once. This step
downloads the Lean packages and compiled mathlib cache.

```sh
(cd lean && lake exe cache get)
python reproduce.py --extract
```

Alternatively use `python reproduce.py --extract --lean-project /path/to/project`
with an existing Lake project at the same revision. The script checks the
Lean version and mathlib commit before running the extractors.

### Optional browser test

With Playwright for Node.js and Google Chrome installed, run
`node viewer/test_viewer.cjs` from the repository root. This exercises the
standalone page with networking disabled. No browser automation is needed
to use the atlas.

See [METHODS.md](METHODS.md) for formulas, conventions and limitations.
[Provenance and attribution](NOTICE.md) identify upstream material and
the role of AI in these experiments.
