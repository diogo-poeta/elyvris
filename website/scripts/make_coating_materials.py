"""Build website/coating-materials.json, the optical constants used by the Coating designer.

Source: the refractiveindex.info database (public domain, CC0 1.0), files kept unchanged in
website/scripts/fixtures/materials/. Formulas keep their published coefficients; tabulated n and k keep
their published points between 250 and 2000 nm (nothing is resampled or smoothed).

Run: python website/scripts/make_coating_materials.py
"""
import json
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
SRC = HERE / "fixtures" / "materials"
OUT = HERE.parent / "coating-materials.json"
KEEP = (250.0, 2000.0)  # nm

# id, label, role, file, what was measured, reference, DOI
MATERIALS = [
    ("MgF2", "MgF₂", "layer", "main_MgF2_nk_Dodge-o",
     "Crystal, ordinary ray, 19 °C (bulk data; evaporated films are often slightly lower).",
     "M. J. Dodge, Refractive properties of magnesium fluoride, Appl. Opt. 23, 1980 (1984)", "10.1364/AO.23.001980"),
    ("SiO2", "SiO₂", "layer", "main_SiO2_nk_Lemarchand",
     "580 nm film, magnetron sputtered on BK7.",
     "F. Lemarchand, private communication (2013); method in L. Gao, F. Lemarchand, M. Lequime, Opt. Express 20, 15734 (2012)",
     "10.1364/OE.20.015734"),
    ("Al2O3", "Al₂O₃", "layer", "main_Al2O3_nk_Boidin",
     "Amorphous film, pulsed laser deposition; n only (k taken as 0).",
     "R. Boidin et al., Pulsed laser deposited alumina thin films, Ceram. Int. 42, 1177 (2016)", "10.1016/j.ceramint.2015.09.048"),
    ("HfO2", "HfO₂", "layer", "main_HfO2_nk_Al-Kuhaili",
     "Film, electron-beam evaporated; Cauchy fit, n only (k taken as 0).",
     "M. F. Al-Kuhaili, Optical properties of hafnium oxide thin films, Opt. Mater. 27, 383 (2004)", "10.1016/j.optmat.2004.04.014"),
    ("Ta2O5", "Ta₂O₅", "layer", "main_Ta2O5_nk_Gao",
     "400 nm film, ion-assisted electron-beam deposition on BK7.",
     "L. Gao, F. Lemarchand, M. Lequime, Opt. Express 20, 15734 (2012)", "10.1364/OE.20.015734"),
    ("Nb2O5", "Nb₂O₅", "layer", "main_Nb2O5_nk_Lemarchand",
     "500 nm film, magnetron sputtered on BK7.",
     "F. Lemarchand, private communication (2013); method in L. Gao, F. Lemarchand, M. Lequime, Opt. Express 20, 15734 (2012)",
     "10.1364/OE.20.015734"),
    ("TiO2", "TiO₂", "layer", "main_TiO2_nk_Sarkar",
     "200 nm film on glass.",
     "S. Sarkar et al., ACS Appl. Mater. Interfaces 11, 13752 (2019)", "10.1021/acsami.8b20535"),
    ("NBK7", "N-BK7", "substrate", "specs_schott_optical_N-BK7",
     "SCHOTT catalogue glass: Sellmeier n, tabulated k.",
     "SCHOTT optical glass catalogue (Zemax AGF, 2017-01-20b)", None),
    ("FusedSilica", "Fused silica", "substrate", "main_SiO2_nk_Malitson",
     "Bulk fused silica, Sellmeier fit (k taken as 0).",
     "I. H. Malitson, J. Opt. Soc. Am. 55, 1205 (1965)", "10.1364/JOSA.55.001205"),
]


def table(text, columns):
    rows = []
    for line in text.strip().splitlines():
        parts = [float(x) for x in line.split()]
        nm = parts[0] * 1000
        if KEEP[0] - 1e-9 <= nm <= KEEP[1] + 1e-9:
            rows.append([round(nm, 4)] + [parts[c] for c in columns])
    return rows


def build(spec):
    mid, label, role, name, note, reference, doi = spec
    data = yaml.safe_load((SRC / f"{name}.yml").read_text(encoding="utf-8"))["DATA"]
    out = {"id": mid, "label": label, "role": role, "note": note, "reference": reference,
           "doi": doi, "source": "refractiveindex.info database, " + name.replace("_", "/", 3) + " (CC0)"}
    n = k = None
    lo, hi = KEEP
    for block in data:
        kind = block["type"]
        if kind.startswith("formula"):
            a, b = (float(x) * 1000 for x in str(block["wavelength_range"]).split())
            n = {"formula": int(kind.split()[1]), "c": [float(x) for x in str(block["coefficients"]).split()]}
            lo, hi = max(lo, a), min(hi, b)
        elif kind == "tabulated nk":
            rows = table(block["data"], [1, 2])
            n = {"table": [[r[0], r[1]] for r in rows]}
            k = {"table": [[r[0], r[2]] for r in rows]}
            lo, hi = max(lo, rows[0][0]), min(hi, rows[-1][0])
        elif kind == "tabulated n":
            rows = table(block["data"], [1])
            n = {"table": rows}
            lo, hi = max(lo, rows[0][0]), min(hi, rows[-1][0])
        elif kind == "tabulated k":
            k = {"table": table(block["data"], [1])}
    out.update({"range": [lo, hi], "n": n, "k": k})
    return out


def main():
    materials = [build(spec) for spec in MATERIALS]
    doc = {"about": "Optical constants for the Elyvris Coating designer. Wavelengths in nm. "
                    "Formulas use wavelength in micrometres, as in the refractiveindex.info database. "
                    "Built by website/scripts/make_coating_materials.py.",
           "materials": materials}
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    for m in materials:
        print(f"{m['id']:12} {m['range'][0]:7.1f}-{m['range'][1]:7.1f} nm  n:{'formula' if 'formula' in m['n'] else len(m['n']['table'])}  k:{len(m['k']['table']) if m['k'] else 0}")
    print(OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
