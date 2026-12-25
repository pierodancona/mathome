"""Replot the essay maps from coordinates. No image files are used as input."""

from pathlib import Path
import numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from subjects import load, palette
from graphs import keys, P


def canvas(height):
    fig, ax = plt.subplots(figsize=(5.65, height))
    fig.subplots_adjust(left=0, right=1, top=1, bottom=0)
    ax.set_axis_off()
    ax.set_rasterization_zorder(2)
    return fig, ax


def save(fig, root, key, dpi):
    fig.savefig(
        root / (key + ".pdf"), dpi=dpi, facecolor="white", metadata={"CreationDate": None}
    )
    fig.savefig(root / (key + ".png"), dpi=230, facecolor="white")
    plt.close(fig)


def run(dest, maps, cat, ag, ec):
    dest.mkdir(parents=True, exist_ok=True)
    data = np.load(P / "together.npz")
    I = data["ids"]
    xy = maps[I, 1]
    fig, ax = canvas(2.52)
    ax.set_xlim(-39, 50)
    ax.set_ylim(-29, 24)
    ax.scatter(*xy[~cat[I]].T, s=0.32, lw=0, color="#164c73", alpha=0.46, zorder=0)
    ax.scatter(*xy[cat[I]].T, s=0.45, lw=0, color="#d44212", alpha=0.80, zorder=1)
    centre = xy[np.argsort(-abs(data["u"]))[:5]].mean(axis=0)
    ax.plot(*centre, marker="o", ms=7.8, mfc="none", mec="#14233a", mew=0.7, zorder=3)
    style = dict(
        fontfamily="cmr10", fontsize=10, xycoords="data", textcoords="axes fraction"
    )
    ax.annotate(
        "Upper semicontinuity",
        centre,
        xytext=(0.335, 0.906),
        color="#14233a",
        arrowprops=dict(
            arrowstyle="-",
            lw=0.55,
            color="#14233a",
            shrinkB=5,
            connectionstyle="angle,angleA=180,angleB=34",
        ),
        **style,
    )
    ax.text(
        0.775,
        0.742,
        "Category theory",
        transform=ax.transAxes,
        fontfamily="cmr10",
        fontsize=10,
        color="#bc3709",
    )
    ax.plot([34, 36.3, 39.6], [1.7, 7.8, 7.8], color="#a13a15", lw=0.57)
    save(fig, dest, "figure-1", 420)

    fig, ax = canvas(2.60)
    ax.set_xlim(-39, 52)
    ax.set_ylim(-29, 23)
    ax.scatter(*xy.T, s=0.31, lw=0, color="#164c73", alpha=0.21, zorder=0)
    ax.scatter(*xy[ag[I] & ~ec[I]].T, s=1.75, lw=0, color="#007446", alpha=0.87, zorder=1)
    ax.scatter(*xy[ec[I]].T, s=2.25, lw=0, color="#e34c04", alpha=0.93, zorder=1)
    ax.axvline(0, ymin=0.015, ymax=0.985, color="#5d7480", lw=0.5, ls=(0, (3, 3)), zorder=2)
    save(fig, dest, "figure-2", 540)

    _, _, labels = load()
    colors = np.array([s[1] for s in palette])
    bg = "#0b1321"
    fig, axes = plt.subplots(1, 3, figsize=(14, 5.15), facecolor=bg)
    fig.subplots_adjust(left=0.025, right=0.975, bottom=0.22, top=0.81, wspace=0.10)
    titles = ["Direct dependence", "Joint use", "Shared premises"]
    for j, ax in enumerate(axes):
        valid = np.isfinite(maps[:, j, 0])
        x = maps[valid, j]
        ax.set_axis_off()
        ax.scatter(*x.T, s=0.42, lw=0, c=colors[labels[valid]], alpha=0.57)
        ax.set_title(titles[j], color="white", fontsize=14, loc="left", pad=21)
        ax.text(
            0,
            1.005,
            f"{len(x):,} theorems",
            transform=ax.transAxes,
            color="#9fb0c6",
            fontsize=10,
        )
    marks = [Line2D([], [], color=c, marker="o", ls="", label=t) for t, c, _ in palette]
    fig.legend(
        handles=marks,
        loc="lower center",
        ncol=6,
        frameon=False,
        labelcolor="white",
        bbox_to_anchor=(0.5, 0.025),
        handletextpad=0.2,
    )
    fig.savefig(dest / "three-maps.png", dpi=150)
    plt.close(fig)
