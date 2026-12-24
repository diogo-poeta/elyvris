"""Second calculation of the published coatings. Shares no code and no built data with the website.

It reads the original database files and adds up reflections with Airy's recursion (Fresnel coefficients at each
interface); the site uses characteristic matrices. This checks the arithmetic, not the optical constants.
Convention N = n - ik. Units nm. Run: python website/scripts/check_coating_validation.py (needs numpy and PyYAML)
"""
import json
from pathlib import Path
import numpy as np, yaml
HERE = Path(__file__).resolve().parent
FIX = HERE / "fixtures/materials"
FILES = {"SiO2": "main_SiO2_nk_Lemarchand", "TiO2": "main_TiO2_nk_Sarkar", "TiO2_ALD": "main_TiO2_nk_Zhukovsky", "Al2O3": "main_Al2O3_nk_Boidin",
         "Al2O3_ALD": "main_Al2O3_nk_Zhukovsky", "MgF2": "main_MgF2_nk_Dodge-o", "Ta2O5": "main_Ta2O5_nk_Gao", "MgF2_film": "main_MgF2_nk_Rodriguez-de Marcos",
         "NBK7": "specs_schott_optical_N-BK7", "FusedSilica": "main_SiO2_nk_Malitson", "Si": "main_Si_nk_Schinke"}

def reader(name):
    n = k = None
    for b in yaml.safe_load((FIX / f"{name}.yml").read_text(encoding="utf-8"))["DATA"]:
        if b["type"].startswith("tabulated"):
            t = np.array([[float(x) for x in l.split()] for l in b["data"].strip().splitlines()]); w = t[:, 0] * 1000
            f = lambda j, w=w, t=t: (lambda x: np.interp(x, w, t[:, j]))
            if b["type"] == "tabulated nk": n, k = f(1), f(2)
            elif b["type"] == "tabulated k": k = f(1)
            else: n = f(1)
        else:
            c = [float(x) for x in str(b["coefficients"]).split()]; kind = b["type"]
            def n(x, c=c, kind=kind):
                L = np.asarray(x, float) / 1000; s = np.full_like(L, 1 + c[0])
                for a, q in zip(c[1::2], c[2::2]): s = s + a * L**2 / (L**2 - (q**2 if kind == "formula 1" else q))
                assert kind in ("formula 1", "formula 2"), kind
                return np.sqrt(s)
    return lambda x: n(x) - 1j * (k(x) if k and name not in (FILES["NBK7"], FILES["FusedSilica"]) else 0 * np.asarray(x, float))
LIB = {m: reader(f) for m, f in FILES.items()}; LIB["PMMA"] = lambda x: np.full(np.shape(x), 1.49 + 0j)

def shifted(m, pn):
    n0, w0 = pn
    if not w0: return lambda x: np.full(np.shape(x), n0 + 0j)
    d = n0 - LIB[m](np.array([float(w0)]))[0].real
    return lambda x: LIB[m](x) + d

def airy(N, d, nm, s0, pol):
    """R and T from the first to the last medium; s0 = n sin(angle), the same in every layer."""
    cos = [np.sqrt(1 - (s0 / n) ** 2 + 0j) for n in N]
    if pol == "s": fr = lambda a, b: ((N[a]*cos[a] - N[b]*cos[b]) / (N[a]*cos[a] + N[b]*cos[b]), 2*N[a]*cos[a] / (N[a]*cos[a] + N[b]*cos[b]))
    else: fr = lambda a, b: ((N[b]*cos[a] - N[a]*cos[b]) / (N[b]*cos[a] + N[a]*cos[b]), 2*N[a]*cos[a] / (N[b]*cos[a] + N[a]*cos[b]))
    r, t = fr(len(N) - 2, len(N) - 1)
    for j in range(len(d) - 1, -1, -1):
        p = np.exp(-2j * np.pi * N[j+1] * cos[j+1] * d[j] / nm); a, b = fr(j, j + 1); q = 1 + a * r * p**2
        r, t = (a + r * p**2) / q, b * t * p / q
    f = (lambda n, c: (n * c).real) if pol == "s" else (lambda n, c: (n * np.conj(c)).real)
    return abs(r)**2, f(N[-1], cos[-1]) / f(N[0], cos[0]) * abs(t)**2

def sample(c, films, d, sub, nm):
    air = np.ones_like(nm) + 0j; g = sub(nm); s0 = np.sin(np.radians(c["angle"])); avg = lambda N, d: [sum(x) / 2 for x in zip(airy(N, d, nm, s0, "s"), airy(N, d, nm, s0, "p"))]
    N = [air, *[f(nm) for f in films], g]; R, T = avg(N, d)
    if c["faces"] == 1: return R, T
    Rg = avg(N[::-1], d[::-1])[0]; Rb, Tb = (Rg, T) if c["faces"] == 2 else avg([g, air], [])
    q = 1 - Rg * Rb; return R + T**2 * Rb / q, T * Tb / q

cs = json.loads((HERE.parent / "coating-validation.json").read_text(encoding="utf-8"))["coatings"]
worst, count = 0, 0
for c in cs:
    stack = c["pair"] * c["pairs"] if "pair" in c else c["layers"]; d = [x for _, x in stack]; sub = LIB[c["substrate"]]
    for key in ("library", "paperIndex", "other"):
        if (key == "paperIndex" and not c["paper_n"]) or (key == "other" and "alt" not in c): continue
        pick = {**c["lib"], **(c["alt"] if key == "other" else {})}
        films = [shifted(pick[m], c["paper_n"][m]) if key == "paperIndex" else LIB[pick[m]] for m, _ in stack]
        for row in c["measured"]:
            nm = np.arange(row["band"][0], row["band"][1] + 1.0) if "band" in row else np.array([float(row["at"])])
            R, T = sample(c, films, d, sub, nm); v = 100 * (R.min() if row["q"] == "Rmin" else (R if row["q"] == "R" else T).mean())
            e = abs(v - row[key]); worst = max(worst, e); count += 1
            if e > 2e-4: print(f"{c['id']:18s} {key:10s} {row['q']} {row.get('band') or row['at']}: site {row[key]:.4f}, here {v:.4f}")
print(f"{count} values compared; largest difference {worst:.1e} percentage points")
assert worst < 2e-4
