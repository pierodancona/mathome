# How the maps were constructed

[Overview](README.md) · [Numerical reports](results/) · [Code](experiments/)

## Which results count?

[Extract.lean](lean/Extract.lean) imports mathlib 4.37.1 and iterates over
the theorem declarations owned by its modules. It excludes private and
internal names and names blacklisted by Lean. Definitions and axioms are
outside the sample. Generated lemmas, aliases and proof-valued instances
may occur. The 277,134 vertices count declarations, not distinct
mathematical propositions.

Each row of **B** describes one proof. A column is present when the
corresponding retained theorem occurs in the elaborated proof term.
References in the statement and self-references are removed. A name counts
once, even if it occurs repeatedly. There is no unfolding or transitive
closure. This leaves 1,121,339 entries, 75,306 empty rows and 55,174 rows
with just one premise. An empty row does not imply a trivial proof.

[Statements.lean](lean/Statements.lean) separately pretty-prints the types
for the viewer. Some implicit arguments and proofs are elided. Neither
statement text nor source directory enters the numerical layout.

## Three graphs on one index

Write $m_t=\sum_i B_{ti}$. The following three symmetric matrices give the
edge weights **after setting their diagonals to zero**.

| Graph | Matrix | Interpretation |
|---|---|---|
| Direct dependence | $B+B^\top$ | One theorem occurs in a proof of the other. |
| Joint use | $B^\top A B$ | A proof cites both theorems. |
| Shared premises | $RBB^\top R$ | The two proofs cite some of the same results. |

The diagonal entries of $A$ are $2/[m_t(m_t-1)]$ for $m_t\ge 2$ and
zero otherwise. Each eligible proof contributes total weight one across
its unordered pairs. The diagonal entries of $R$ are $1/\sqrt{m_t}$ for
nonempty rows and zero otherwise. The third matrix measures the cosine
of two binary premise vectors.

We use sparse factors to apply the two projected matrices. This avoids
forming large cliques in memory. The components are recovered from the
corresponding bipartite incidence graphs.
[The small test](experiments/test_small.py) compares all three operators
and their components against explicit dense calculations.

| Graph | Largest component | Isolated declarations |
|---|---:|---:|
| Direct dependence | 221,776 | 51,388 |
| Joint use | 134,036 | 139,248 |
| Shared premises | 182,420 | 87,447 |

Each map depicts only its own largest component. The atlas retains the
complete directed proof index, so a search or a proof link may lead to a
theorem outside the current map.

## From the graph to the plane

For each largest component, let $W$ be its weight matrix and $D$ the
diagonal matrix of its row sums $d_i$. The normalized Laplacian is

$$
L=I-D^{-1/2}WD^{-1/2}.
$$

The first positive eigenvalue is the minimum of

$$
\sum_{i \lt j} W_{ij}|f_i-f_j|^2
\quad\text{subject to}\quad
\sum_i d_i f_i=0,\qquad \sum_i d_i f_i^2=1.
$$

A minimizer gives a unit eigenvector $u=D^{1/2}f$. This criterion can
select a tiny, weakly attached set.

1. [low.py](experiments/low.py) computes the 101 largest algebraic
   eigenvalues of $I-L$ by SciPy's symmetric Lanczos solver. Subtracting
   them from one yields the zero mode and 100 low positive modes.
   For this run the seed is 142, the Krylov space has dimension 204 and
   the requested tolerance is $10^{-8}$. Residuals are measured in double
   precision before the eigenvectors are stored in single precision.
2. Divide each positive mode pointwise by the zero mode, proportional
   to $\sqrt{d_i}$. Subtract each column's median, divide by its median
   absolute deviation with a floor of $10^{-14}$, apply the inverse
   hyperbolic sine, then subtract its mean.
3. [wide.py](experiments/wide.py) projects the resulting cloud onto the
   two leading principal axes. In the first graph the entry of largest
   absolute value on each axis is oriented positively. [project.py](experiments/project.py)
   chooses the signs in the other maps for positive Spearman correlation
   with the direct map over pairwise common vertices. No subjects are used.
4. The dashed line in Figure 2 is zero on the first centred principal
   axis. Its orientation is conventional. In the supplementary table
   ties among the 1,000 rightmost points are resolved by increasing ID.
   The correlation table uses all 107,949 vertices common to the three maps.

The viewer also offers two raw low modes, the same pair compressed by
the inverse hyperbolic sine after division by median absolute magnitude,
and a separate 16-mode projection. The latter uses a regularized matrix
$W+(\tau/n)\mathbf 1\mathbf 1^\top$ on each largest component of size $n$,
including diagonal entries, with $\tau$ the median degree. Neither essay
figure uses regularization.

Contours in the viewer are descriptive. A grid receives the visible
points by bilinear interpolation. Three separable box-filter passes
smooth the grid. The two thresholds aim to enclose 50% and 85% of its
mass for each group. They change with the viewing window.

## Checking the examples

**Jacobi.** [The scan](experiments/jacobi.py) compares the target with
every other retained proof. Empty comparisons score zero. The Gaussian
is the unique maximum. The calculation of joint use is separate.
Only the second comparison of these two proofs removes the 1,535
premises cited in at least 78 proofs, including all ties. Recompute
both lengths after this removal. The cosines are $95/\sqrt{134\cdot128}$
and $1/\sqrt{13\cdot11}$. The [table](results/jacobi-premises.csv)
lists the union of the premises so that a reader can inspect the overlap.

The two-dimensional **Shared premises** projection gives a different
ordering. [The rank calculation](experiments/analysis.py) uses Euclidean
distance from Jacobi in the two principal coordinates, before either axis
is rescaled for the screen. Excluding Jacobi itself, 976 of the other
182,419 points are strictly closer than the Gaussian. There is no tie.
The Gaussian ranks 977th both in the supplied coordinates and after
rounding them to single precision for the viewer. This rank describes
the projection, and can change if the spectral layout is recomputed.

**Upper semicontinuity.** [The audit](experiments/semicontinuity.py)
renormalizes the stored eigenvector, checks its residual and ranks its
squared entries. It searches every proof for pairs inside the leading
five and for any connection to the complement. The six internal proofs
come from duality. See the attributes on the three open-set and three
closed-set lemmas in
[Basic.lean, lines 141–179](https://github.com/leanprover-community/mathlib4/blob/58f6e1abecd1dd1ec62c854c5c1d0aa266502bcf/Mathlib/Topology/Semicontinuity/Basic.lean#L141-L179).
The crossing proof is in
[VitaliCaratheodory.lean, line 307](https://github.com/leanprover-community/mathlib4/blob/58f6e1abecd1dd1ec62c854c5c1d0aa266502bcf/Mathlib/MeasureTheory/Integral/Bochner/VitaliCaratheodory.lean#L307).
The origin of a generated proof is a source-level observation. The matrix
alone records which names occur in it.

**Elliptic curves.** [analysis.py](experiments/analysis.py) uses the
module prefix Mathlib.AlgebraicGeometry.EllipticCurve within
Mathlib.AlgebraicGeometry. It checks direct citations to all retained
theorems in Mathlib.CategoryTheory, even those outside the plotted
component. In Figure 2 the two groups contain 720 and 2,307 theorems.
None of the former and 1,056 of the latter cite category theory by this
criterion. This does not rule out indirect dependencies.

## Data and limits of replication

- **theorems.csv.gz** has zero-based ID, theorem name and module.
  **B.npz** is a SciPy CSR matrix indexed by these IDs in both directions.
- **direct.npz**, **together.npz** and **similar.npz** each contain
  an ID array and a two-column array named **xy** in matching order.
  **together.npz** also contains **u** and **eigenvalue**. The first
  positive mode is for the normalized Laplacian on that component.
- The standalone HTML embeds all statements and proof links. The main
  map coordinates there are 32-bit display copies. The tables and plots
  use the 64-bit coordinates in the numerical snapshots.
- The quick check verifies the stored eigenpair and coordinates against
  the reported observations. Recomputing the spectrum tests the ordering
  of the modes. A small residual alone cannot certify this ordering.
- Numerical estimates are exploratory. Close eigenvalues can lead to
  changes of basis. Median scaling can magnify small entries, and sign
  counts near zero can change across numerical environments. A discrepancy
  in the two published sign counts is reported explicitly. Compare the
  generated table, solver residuals and plots. The supplied PDFs are the
  essay originals. The plotting code reconstructs the views from data and
  small differences in styling and file metadata are expected.
- The three operators reuse the same proof data. Their agreement does not
  provide three independent tests. None of these experiments tests
  stability under genuine changes of proof.
