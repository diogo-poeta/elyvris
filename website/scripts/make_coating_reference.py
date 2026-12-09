"""Independent reference values for the Coating designer engine (website/coating-engine.js).

The engine uses the characteristic-matrix method with N = n - ik. This script uses a different formulation:
Rouard's recursion of Fresnel coefficients with N = n + ik (the convention of S. J. Byrnes, arXiv:1603.02720),
written separately in NumPy. Both read the same optical constants (coating-materials.json), so agreement
checks the optics, not the data.

Run (needs NumPy): python website/scripts/make_coating_reference.py
"""
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
MATERIALS = json.loads((HERE.parent / "coating-materials.json").read_text(encoding="utf-8"))["materials"]
OUT = HERE / "fixtures" / "coating-reference.json"
SEED, CASES = 20261203, 240


def value(spec, nm):
    if spec is None:
        return 0.0
    if "table" in spec:
        x, y = zip(*spec["table"])
        return float(np.interp(nm, x, y))
    c, L2 = spec["c"], (nm / 1000) ** 2
    if spec["formula"] in (1, 2):
        s = 1 + c[0]
        for i in range(1, len(c) - 1, 2):
            s += c[i] * L2 / (L2 - (c[i + 1] ** 2 if spec["formula"] == 1 else c[i + 1]))
        return float(np.sqrt(s))
    if spec["formula"] == 5:
        return float(c[0] + sum(c[i] * (nm / 1000) ** c[i + 1] for i in range(1, len(c) - 1, 2)))
    raise ValueError(spec["formula"])


def index(mat, nm):
    return value(mat["n"], nm) + 1j * max(0.0, value(mat["k"], nm))


def cos_in(N, s0):
    c = np.sqrt(1 - (s0 / N) ** 2 + 0j)
    return c if (N * c).imag >= -1e-15 else -c   # forward wave decays for N = n + ik


def fresnel(Ni, ci, Nj, cj, pol):
    if pol == "s":
        return (Ni * ci - Nj * cj) / (Ni * ci + Nj * cj), 2 * Ni * ci / (Ni * ci + Nj * cj)
    return (Nj * ci - Ni * cj) / (Nj * ci + Ni * cj), 2 * Ni * ci / (Nj * ci + Ni * cj)


def rouard(layers, substrate, nm, angle, pol):
    s0 = np.sin(np.radians(angle))           # ambient is air, n = 1
    Ns = [1.0 + 0j] + [index(m, nm) for m, _ in layers] + [index(substrate, nm)]   # absorbing substrates keep k
    cs = [cos_in(N, s0) for N in Ns]
    r, t = fresnel(Ns[-2], cs[-2], Ns[-1], cs[-1], pol)
    for j in range(len(layers), 0, -1):
        rj, tj = fresnel(Ns[j - 1], cs[j - 1], Ns[j], cs[j], pol)
        phase = np.exp(1j * 2 * np.pi * Ns[j] * cs[j] * layers[j - 1][1] / nm)
        den = 1 + rj * r * phase ** 2
        r, t = (rj + r * phase ** 2) / den, tj * t * phase / den
    R = abs(r) ** 2
    n0c0, nscs = Ns[0] * cs[0], Ns[-1] * cs[-1]
    if pol == "s":
        T = abs(t) ** 2 * nscs.real / n0c0.real
    else:
        T = abs(t) ** 2 * (Ns[-1] * np.conj(cs[-1])).real / (Ns[0] * np.conj(cs[0])).real
    return float(R), float(T)


def main():
    rng = np.random.default_rng(SEED)
    layers_ = [m for m in MATERIALS if m["role"] in ("layer", "metal")]
    subs = [m for m in MATERIALS if m["role"] == "substrate"]
    cases = []
    while len(cases) < CASES:
        count = int(rng.integers(0, 9))
        chosen = [layers_[int(rng.integers(0, len(layers_)))] for _ in range(count)]
        substrate = subs[int(rng.integers(0, len(subs)))]
        lo = max([m["range"][0] for m in chosen + [substrate]] + [300.0])
        hi = min([m["range"][1] for m in chosen + [substrate]] + [1600.0])
        nm = round(float(rng.uniform(lo, hi)), 3)
        angle = round(float(rng.choice([0, 0, rng.uniform(0, 75)])), 3)
        pol = "s" if rng.random() < 0.5 else "p"
        layers = [(m, round(float(rng.uniform(0, 300)), 3)) for m in chosen]
        R, T = rouard(layers, substrate, nm, angle, pol)
        cases.append({"layers": [[m["id"], d] for m, d in layers], "substrate": substrate["id"],
                      "nm": nm, "angle": angle, "pol": pol, "R": R, "T": T})
    doc = {"about": "Rouard-recursion reference for coating-engine.js; see make_coating_reference.py",
           "seed": SEED, "cases": cases}
    OUT.write_text(json.dumps(doc, indent=0) + "\n", encoding="utf-8")
    print(len(cases), "cases ->", OUT)


if __name__ == "__main__":
    main()
