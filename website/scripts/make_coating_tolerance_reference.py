"""Independent reference for the fabrication-error simulation in website/coating-engine.js.

Rouard's recursion with N = n + ik in vectorised NumPy, with NumPy's own random numbers. The engine uses characteristic
matrices and its own random numbers, so the two agree only within the statistics of the runs: the test allows for that.
Errors are normal, 1 sigma: "spread" per layer, "run" shared by all layers, "index" added to n per material.

Run (needs NumPy): python website/scripts/make_coating_tolerance_reference.py
"""
import json
from pathlib import Path

import numpy as np

from make_coating_reference import MATERIALS, cos_in, fresnel, index

OUT = Path(__file__).resolve().parent / "fixtures" / "coating-tolerance-reference.json"
SEED, RUNS, CHUNK = 20261223, 40_000, 2_000
MATS = {m["id"]: m for m in MATERIALS}
AR = {"kind": "ar", "from": 420, "to": 680, "angle": 0, "substrate": "NBK7", "spec": {"mean": 0.005, "worst": 0.01},
      "layers": [["MgF2", 94.6], ["Ta2O5", 127.8], ["MgF2", 33.1], ["Ta2O5", 14.3]]}
HR = {"kind": "hr", "from": 600, "to": 660, "angle": 45, "substrate": "NBK7", "spec": {"mean": 0.94, "worst": 0.92},
      "layers": [["Ta2O5", 78.0], ["SiO2", 122.0]] * 5 + [["Ta2O5", 78.0]]}
CASES = [(AR, 0.02, 0, 0), (AR, 0, 0.02, 0), (AR, 0, 0, 0.02), (AR, 0.02, 0.02, 0.02), (HR, 0.02, 0.01, 0.01)]


def reflectance(d, n, sub, nms, angle, pol):
    """d: (runs, layers) in nm; n: (runs, layers, wavelengths); returns (runs, wavelengths)."""
    s0 = np.sin(np.radians(angle))
    N = [np.ones((1, len(nms)), complex)] + [n[:, j] for j in range(d.shape[1])] + [sub[None, :]]
    C = [np.vectorize(cos_in)(x, s0) if x.shape[0] == 1 else np.sqrt(1 - (s0 / x) ** 2 + 0j) for x in N]  # weakly absorbing films: principal root
    r, _ = fresnel(N[-2], C[-2], N[-1], C[-1], pol)
    for j in range(d.shape[1], 0, -1):
        rj, _ = fresnel(N[j - 1], C[j - 1], N[j], C[j], pol)
        phase = np.exp(4j * np.pi * N[j] * C[j] * d[:, j - 1:j] / nms)
        r = (rj + r * phase) / (1 + rj * r * phase)
    return abs(r) ** 2


def simulate(case, spread, run, dindex, rng):
    nms = np.arange(case["from"], case["to"] + 1, 4.0)
    names = [m for m, _ in case["layers"]]
    films = sorted(set(names))
    base = np.array([[index(MATS[m], nm) for nm in nms] for m in names])
    sub = np.array([index(MATS[case["substrate"]], nm) for nm in nms])
    d0 = np.array([t for _, t in case["layers"]])
    means, worsts = [], []
    for _ in range(RUNS // CHUNK):
        scale = 1 + spread * rng.standard_normal((CHUNK, len(d0))) + run * rng.standard_normal((CHUNK, 1))
        dn = dindex * rng.standard_normal((CHUNK, len(films)))[:, [films.index(m) for m in names]]
        args = (d0 * np.maximum(scale, 0), base[None] + dn[:, :, None], sub, nms, case["angle"])
        R = reflectance(*args, "s") if case["angle"] == 0 else (reflectance(*args, "s") + reflectance(*args, "p")) / 2
        means.append(R.mean(1))
        worsts.append(R.min(1) if case["kind"] == "hr" else R.max(1))
    a, b, spec = np.concatenate(means), np.concatenate(worsts), case["spec"]
    ok = (a >= spec["mean"]) & (b >= spec["worst"]) if case["kind"] == "hr" else (a <= spec["mean"]) & (b <= spec["worst"])
    return {"pass": float(ok.mean()), "mean": [float(x) for x in np.percentile(a, [10, 50, 90])], "worst": [float(x) for x in np.percentile(b, [10, 50, 90])]}


def main():
    rng = np.random.default_rng(SEED)
    cases = [{**c, "spread": s, "run": r, "index": i, "result": simulate(c, s, r, i, rng)} for c, s, r, i in CASES]
    OUT.write_text(json.dumps({"about": "Fabrication-error reference for coating-engine.js; see make_coating_tolerance_reference.py",
                               "seed": SEED, "runs": RUNS, "step_nm": 4, "cases": cases}, indent=1) + "\n", encoding="utf-8")
    for c in cases:
        print(c["kind"], c["spread"], c["run"], c["index"], c["result"])


if __name__ == "__main__":
    main()
