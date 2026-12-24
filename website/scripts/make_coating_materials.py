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
# Entries used only from a longer wavelength than their file covers.
# HfO2: the file is a fit without absorption, so k = 0 would be assumed in the UV, where HfO2 starts to absorb.
START = {"HfO2": 300.0}  # nm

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
     "Film, electron-beam evaporated; Cauchy fit, n only (k taken as 0), so used from 300 nm. Low index: about 1.90 at 550 nm, where other HfO₂ films reach 2.1.",
     "M. F. Al-Kuhaili, Optical properties of hafnium oxide thin films and their application in energy-efficient windows, Opt. Mater. 27, 383 (2004)", "10.1016/j.optmat.2004.04.014"),
    ("Ta2O5", "Ta₂O₅", "layer", "main_Ta2O5_nk_Gao",
     "400 nm film, ion-assisted electron-beam deposition on BK7.",
     "L. Gao, F. Lemarchand, M. Lequime, Opt. Express 20, 15734 (2012)", "10.1364/OE.20.015734"),
    ("Nb2O5", "Nb₂O₅", "layer", "main_Nb2O5_nk_Lemarchand",
     "500 nm film, magnetron sputtered on BK7.",
     "F. Lemarchand, private communication (2013); method in L. Gao, F. Lemarchand, M. Lequime, Opt. Express 20, 15734 (2012)",
     "10.1364/OE.20.015734"),
    ("TiO2", "TiO₂", "layer", "main_TiO2_nk_Sarkar",
     "200 nm film on glass, electron-beam evaporated at 0.2 nm/s (substrate temperature not stated).",
     "S. Sarkar et al., ACS Appl. Mater. Interfaces 11, 13752 (2019)", "10.1021/acsami.8b20535"),
    # ALD oxides
    ("Al2O3_ALD", "Al₂O₃ (ALD)", "layer", "main_Al2O3_nk_Zhukovsky",
     "20 nm film on Si, atomic layer deposition at 120 °C.",
     "S. V. Zhukovsky et al., Experimental demonstration of effective medium approximation breakdown in deeply subwavelength all-dielectric multilayers, Phys. Rev. Lett. 115, 177402 (2015)",
     "10.1103/PhysRevLett.115.177402"),
    ("TiO2_ALD", "TiO₂ (ALD)", "layer", "main_TiO2_nk_Zhukovsky",
     "20 nm film on Si, atomic layer deposition at 120 °C.",
     "S. V. Zhukovsky et al., Experimental demonstration of effective medium approximation breakdown in deeply subwavelength all-dielectric multilayers, Phys. Rev. Lett. 115, 177402 (2015)",
     "10.1103/PhysRevLett.115.177402"),
    ("HfO2_ALD", "HfO₂ (ALD)", "layer", "main_HfO2_nk_Siefke",
     "220 nm film on fused silica, plasma-enhanced atomic layer deposition at 100 °C. k is listed as 0 across this range: the paper reports negligible absorption down to 230 nm.",
     "T. Siefke et al., Atomic layer deposition for hafnium oxide-based meta-optics in the ultraviolet spectral range, J. Eur. Opt. Society-Rapid Publ. 22, 33 (2026)",
     "10.1051/jeos/2026036"),
    ("ZnO", "ZnO", "layer", "main_ZnO_nk_Stelling",
     "40 nm film on Si (see the paper's supplementary information for its preparation).",
     "C. Stelling et al., Plasmonic nanomeshes: their ambivalent role as transparent electrodes in organic solar cells, Sci. Rep. 7, 42530 (2017)",
     "10.1038/srep42530"),
    # UV materials
    ("MgF2_film", "MgF₂ (far-UV film)", "layer", "main_MgF2_nk_Rodriguez-de Marcos",
     "44 nm film made for the far ultraviolet, evaporated from a tungsten boat at 250 °C. Not for visible coatings: n is 1.42 at 550 nm, where the crystal has 1.38, and the small k there comes from a fit.",
     "L. V. Rodríguez-de Marcos et al., Self-consistent optical constants of MgF2, LaF3, and CeF3 films, Opt. Mater. Express 7, 989 (2017)",
     "10.1364/OME.7.000989"),
    ("LaF3", "LaF₃", "layer", "main_LaF3_nk_Rodriguez-de Marcos",
     "48 nm film, evaporated from a tungsten boat at 250 °C.",
     "L. V. Rodríguez-de Marcos et al., Self-consistent optical constants of MgF2, LaF3, and CeF3 films, Opt. Mater. Express 7, 989 (2017)",
     "10.1364/OME.7.000989"),
    ("Sc2O3", "Sc₂O₃", "layer", "main_Sc2O3_nk_Belosludtsev",
     "Stoichiometric 270 nm film on SiO₂, reactive magnetron sputtering.",
     "A. Belosludtsev et al., Correlation between stoichiometry and properties of scandium oxide films prepared by reactive magnetron sputtering, Appl. Surf. Sci. 427, 312 (2018)",
     "10.1016/j.apsusc.2017.08.068"),
    ("Y2O3", "Y₂O₃", "layer", "main_Y2O3_nk_Nigara",
     "Bulk yttrium oxide, Sellmeier fit (k taken as 0); films are usually somewhat lower.",
     "Y. Nigara, Measurement of the optical constants of yttrium oxide, Jpn. J. Appl. Phys. 7, 404 (1968)", "10.1143/JJAP.7.404"),
    # Nitrides
    ("Si3N4", "Si₃N₄", "layer", "main_Si3N4_nk_Luke",
     "340 nm film on thermal SiO₂ on Si, Sellmeier fit (k taken as 0).",
     "K. Luke et al., Broadband mid-infrared frequency comb generation in a Si3N4 microresonator, Opt. Lett. 40, 4823 (2015)", "10.1364/OL.40.004823"),
    ("SiN_PECVD", "SiN (PECVD)", "layer", "main_Si3N4_nk_Beliaev",
     "100 nm film, plasma-enhanced CVD (one recipe from the paper; other recipes differ).",
     "L. Yu. Beliaev et al., Optical, structural and composition properties of silicon nitride films deposited by reactive radio-frequency sputtering, low pressure and plasma-enhanced chemical vapor deposition, Thin Solid Films 763, 139568 (2022)",
     "10.1016/j.tsf.2022.139568"),
    ("AlN", "AlN", "layer", "main_AlN_nk_Beliaev1",
     "303 nm film, reactive sputtering.",
     "L. Yu. Beliaev et al., Thickness-dependent optical properties of aluminum nitride films for mid-infrared wavelengths, J. Vac. Sci. Technol. A 39, 043408 (2021)",
     "10.1116/6.0000884"),
    # Metals
    ("Al", "Al", "metal", "main_Al_nk_McPeak",
     "Thermally evaporated at 150 Å/s, template stripped from a Si wafer.",
     "K. M. McPeak et al., Plasmonic films can easily be better: rules and recipes, ACS Photonics 2, 326 (2015)", "10.1021/ph5004237"),
    ("Ag", "Ag", "metal", "main_Ag_nk_McPeak",
     "Thermally evaporated at 50 Å/s, base pressure 3e-8 Torr, template stripped from a Si wafer.",
     "K. M. McPeak et al., Plasmonic films can easily be better: rules and recipes, ACS Photonics 2, 326 (2015)", "10.1021/ph5004237"),
    ("Au", "Au", "metal", "main_Au_nk_McPeak",
     "Thermally evaporated at 10 Å/s, base pressure 3e-8 Torr, template stripped from a Si wafer.",
     "K. M. McPeak et al., Plasmonic films can easily be better: rules and recipes, ACS Photonics 2, 326 (2015)", "10.1021/ph5004237"),
    ("Cr", "Cr", "metal", "main_Cr_nk_Johnson",
     "Evaporated film, room temperature; often used as a thin adhesion layer.",
     "P. B. Johnson and R. W. Christy, Optical constants of transition metals: Ti, V, Cr, Mn, Fe, Co, Ni, and Pd, Phys. Rev. B 9, 5056 (1974)", "10.1103/PhysRevB.9.5056"),
    ("NBK7", "N-BK7", "substrate", "specs_schott_optical_N-BK7",
     "SCHOTT catalogue glass: Sellmeier n, tabulated k.",
     "SCHOTT optical glass catalogue (Zemax AGF, 2017-01-20b)", None),
    ("FusedSilica", "Fused silica", "substrate", "main_SiO2_nk_Malitson",
     "Bulk fused silica, Sellmeier fit (k taken as 0).",
     "I. H. Malitson, Interspecimen comparison of the refractive index of fused silica, J. Opt. Soc. Am. 55, 1205 (1965)", "10.1364/JOSA.55.001205"),
    ("CaF2", "CaF₂", "substrate", "main_CaF2_nk_Malitson",
     "Bulk crystal, 24 °C, Sellmeier fit (k taken as 0).",
     "I. H. Malitson, A redetermination of some optical properties of calcium fluoride, Appl. Opt. 2, 1103 (1963)", "10.1364/AO.2.001103"),
    ("Sapphire", "Sapphire", "substrate", "main_Al2O3_nk_Malitson-o",
     "Synthetic sapphire, ordinary ray, 20 °C, Sellmeier fit (k taken as 0).",
     "I. H. Malitson and M. J. Dodge, J. Opt. Soc. Am. 62, 1405 (1972) (talk abstract); formula from M. J. Dodge, Refractive index, in Handbook of Laser Science and Technology, Vol. IV, CRC Press (1986)", None),
    ("Si", "Silicon", "substrate", "main_Si_nk_Schinke",
     "Crystalline silicon, 295 K; absorbing below about 1100 nm.",
     "C. Schinke et al., Uncertainty analysis for the coefficient of band-to-band absorption of crystalline silicon, AIP Adv. 5, 067168 (2015)",
     "10.1063/1.4923379"),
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
    lo, hi = max(KEEP[0], START.get(mid, 0)), KEEP[1]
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
