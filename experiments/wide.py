from graphs import *


def robust(g, kind):
    z = np.load(P / f"{g}-{kind}.npz")
    U = z["vectors"].astype(float)
    I = z["ids"]
    # Coordinates of the random walk eigenfunctions. Compress heavy tails coordinatewise.
    V = U[:, 1:] / U[:, 0, None]
    V -= np.median(V, axis=0)
    V = np.arcsinh(V / np.maximum(np.median(abs(V), axis=0), 1e-14))
    V -= V.mean(axis=0)
    ev, axes = np.linalg.eigh(V.T @ V)
    A = axes[:, -2:][:, ::-1]
    PC = V @ A
    PC *= np.sign(PC[np.argmax(abs(PC), axis=0), np.arange(2)])
    return I, PC, ev[-2:][::-1] / ev.sum()
