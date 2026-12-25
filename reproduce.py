"""Reproduce the mathlib experiments in Section 4 of Exploring the Mathome."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "experiments"
REVISION = "58f6e1abecd1dd1ec62c854c5c1d0aa266502bcf"
sys.path.insert(0, str(SRC))


def verify():
    for line in (ROOT / "SHA256SUMS").read_text().splitlines():
        sha, name = line.split("  ", 1)
        if hashlib.sha256((ROOT / name).read_bytes()).hexdigest() != sha:
            raise ValueError(f"Checksum failed for {name}")
    print("Reference files verified.", flush=True)


def script(work, name, *args):
    subprocess.run(
        [sys.executable, "-B", str(SRC / (name + ".py")), *args], cwd=work, check=True
    )


def extract(work, project):
    lib = project / ".lake/packages/mathlib"
    if not lib.is_dir():
        raise SystemExit("Prepare the Lean dependencies first. See README.md.")
    rev = subprocess.check_output(
        ["git", "-C", str(lib), "rev-parse", "HEAD"], text=True
    ).strip()
    if rev != REVISION:
        raise SystemExit(f"Expected mathlib {REVISION}, found {rev}")
    version = subprocess.check_output(
        ["lake", "env", "lean", "--version"], cwd=project, text=True
    )
    if "version 4.37.1," not in version:
        raise SystemExit("Expected Lean 4.37.1, found " + version)
    for name, key, out in [
        ("Extract", "ATLAS_FILE", "export.jsonl"),
        ("Statements", "ATLAS_TYPES", "types"),
    ]:
        print("Running", name + ".lean", flush=True)
        env = dict(os.environ, ATLAS_PART="0", ATLAS_PARTS="1")
        env[key] = str(work / "data" / out)
        with (ROOT / "lean" / (name + ".lean")).open("rb") as src:
            subprocess.run(
                ["lake", "env", "lean", "--stdin"],
                stdin=src,
                cwd=project,
                env=env,
                check=True,
            )
    script(work, "prepare")


def compute(work, jobs):
    # The jobs operate on disjoint files. Each solver has two BLAS threads.
    def low(g):
        script(work, "low", g, "100")

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        list(pool.map(low, ["direct", "together", "similar"]))
    for name in ("regularized", "project", "snapshot"):
        script(work, name)


def main():
    if not __debug__:
        raise SystemExit("Use Python without -O so that numerical checks are enabled.")
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument(
        "--check",
        dest="mode",
        action="store_const",
        const="check",
        help="Audit the supplied data",
    )
    modes.add_argument(
        "--compute",
        dest="mode",
        action="store_const",
        const="compute",
        help="Recompute all spectral maps",
    )
    modes.add_argument(
        "--extract",
        dest="mode",
        action="store_const",
        const="extract",
        help="Run the entire pipeline from Lean",
    )
    parser.add_argument(
        "--lean-project", type=Path, default=ROOT / "lean", help="Prepared Lake project"
    )
    parser.add_argument(
        "--jobs", type=int, choices=(1, 2, 3), default=1, help="Concurrent 100-mode solves"
    )
    args = parser.parse_args()
    project = args.lean_project.resolve()
    out = ROOT / "build" / args.mode
    out.mkdir(exist_ok=True, parents=True)
    for key in ("OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OMP_NUM_THREADS"):
        os.environ[key] = "2"
    os.environ.setdefault("MPLCONFIGDIR", str(ROOT / "build" / "mpl"))
    os.environ.setdefault("XDG_CACHE_HOME", str(ROOT / "build" / "cache"))
    if args.mode == "check":
        verify()
    work = ROOT if args.mode == "check" else out
    script(work, "test_small")
    if work != ROOT:
        (work / "data").mkdir(exist_ok=True)
        if args.mode == "extract":
            extract(work, project)
        else:
            for name in ("B.npz", "theorems.csv.gz"):
                shutil.copyfile(ROOT / "data" / name, work / "data" / name)
        compute(work, args.jobs)
    os.chdir(work)
    import analysis

    maps = analysis.run(out / "results", frozen=args.mode == "check")
    if work != ROOT:
        import figures

        figures.run(out / "figures", *maps)
        script(work, "viewer", *(["--reuse-types"] if args.mode == "compute" else []))
    script(work, "verify_viewer")
    print("Checks passed. Output in", out)


if __name__ == "__main__":
    main()
