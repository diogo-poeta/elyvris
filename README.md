<a href="https://diogo-poeta.github.io/elyvris/"><img src="docs/elyvris-banner.jpg" alt="Elyvris: optics and photonics tools that run in your browser. A beam of light passes through the four parts of the site: Studio, a metasurface of pillars; Coatings, a stack of thin films; Atlas, a resonating nanosphere; Research, a page where the light opens into a spectrum and a measured curve."></a>

<p align="center">
  <a href="https://diogo-poeta.github.io/elyvris/"><b>Open Elyvris</b></a> ·
  <a href="https://diogo-poeta.github.io/elyvris/studio.html">Studio</a> ·
  <a href="https://diogo-poeta.github.io/elyvris/coating.html">Coatings</a> ·
  <a href="https://diogo-poeta.github.io/elyvris/atlas.html">Atlas</a> ·
  <a href="https://diogo-poeta.github.io/elyvris/research.html">Research</a>
</p>

<p align="center">
  <a href="https://doi.org/10.5281/zenodo.24310867"><img src="https://zenodo.org/badge/DOI/10.5281/zenodo.24310867.svg" alt="DOI 10.5281/zenodo.24310867"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-A38CD9" alt="Code licence: MIT"></a>
  <a href="https://diogo-poeta.github.io/elyvris/"><img src="https://img.shields.io/badge/runs_in-the_browser-EFB653" alt="Runs in the browser"></a>
</p>

Elyvris is a set of optics and photonics tools that run in your browser, with nothing to install. Build nanostructures and export simulation code, design thin-film coatings from measured optical constants, and map the resonances of small spheres. Alongside them, the published research, free to read in full.

**Try it and tell us how it went.** [Open a tool](https://diogo-poeta.github.io/elyvris/), then [send feedback](https://github.com/diogo-poeta/elyvris/issues/new?template=feedback.yml) (two minutes, any level of detail). If Elyvris is useful to you, a ⭐ star on this repository helps other people in optics find it.

<a href="https://diogo-poeta.github.io/elyvris/"><img src="docs/elyvris-tools.jpg" alt="The four tools. Studio: a TiO₂ anapole metasurface on a membrane in the 3D view. Coatings: a four-layer anti-reflection coating on N-BK7 and its reflectance. Atlas: the resonance map of a silicon sphere in air. Research: the list of articles and theses with the PhD thesis open."></a>

## Studio

[Studio](https://diogo-poeta.github.io/elyvris/studio.html) turns 3D shapes into a [gdsfactory](https://github.com/gdsfactory/gdsfactory) layout script, a GDS file and a [Meep](https://github.com/NanoComp/meep) geometry list, and draws pasted code. It runs in the browser. Nothing is uploaded unless you sign in and choose to save your work to your account. It draws; it does not simulate.

## Coatings

The [coating designer](https://diogo-poeta.github.io/elyvris/coating.html) designs anti-reflection coatings and mirrors from measured optical constants, then checks how the design holds up to layer thickness errors. Exact thin-film optics with absorption, oblique incidence and s and p light, checked against an independent calculation. It runs in the browser. Nothing is uploaded unless you sign in and choose to save your work to your account.

26 materials: dielectric films (evaporated, sputtered and ALD oxides, fluorides for the UV, silicon nitride and AlN), Al, Ag, Au and Cr for mirrors, and N-BK7, fused silica, CaF2, sapphire and silicon substrates. Every interface of a design is checked against sourced fabrication records (`website/coating-processes.json`): which film has been grown on which surface, by what technique and at what temperature, with the paper it comes from. Published designs with every thickness given can be loaded as a starting point.

## Atlas

The [Atlas explorer](https://diogo-poeta.github.io/elyvris/atlas.html) maps the optical resonances of homogeneous spheres: nine optical-constant datasets (Si, Ge, GaP, TiO₂, Ag, Au, Al) in air, water and silica. Each map shows the strongest multipole by colour, with resonances, anapoles and Kerker points marked by written labelling rules, and exact Mie spectra are calculated in the browser. It is the first, published part of the Resonance Atlas, which is in development.

### Silicon rings

The [silicon microring designer](website/atlas.html#rings) screens 147 passive rib geometries per target wavelength, from 1530 to 1570 nm. A precomputed effective-index model estimates how width and etch errors shift each resonance. Inspect the error map, check possible higher modes and export a Studio project, GDS footprint or CSV. These pass fractions describe a discrete grid of perturbations. Measured yield and full-vector device validation remain open. See [model and build notes](docs/SILICON-RINGS.md).

## Python package

[elyvris-multipoles](https://github.com/diogo-poeta/elyvris-multipoles) reads the electric field inside a particle, from Meep, Lumerical or exact Mie theory, splits the scattered light into multipoles and tells you whether there is an anapole. It runs on your own computer, on the CPU or an NVIDIA GPU. It is built on MENP, by Tatsuki Hinamoto and Minoru Fujii. New to Python? Start with the [beginner's guide](https://github.com/diogo-poeta/elyvris-multipoles/blob/main/GETTING-STARTED.md).

## Research

Articles and theses, each readable in full on the [research page](https://diogo-poeta.github.io/elyvris/research.html).

| Year | Work | Links |
| --- | --- | --- |
| 2021 | *Extraordinary transparency in continuous metallic thin films.* MSc thesis, University of Minho | [Thesis](https://zenodo.org/records/6346240) |
| 2024 | *Optical anapoles excited by UV-A illumination.* Optics Letters 49, 7198 | [Paper](https://doi.org/10.1364/OL.536925) · [Supplement](https://doi.org/10.6084/m9.figshare.27648525.v5) |
| 2025 | *Volatile organic compound photoionization utilizing tunable quasi-monochromatic vacuum ultraviolet down to 120 nm obtained by third harmonic generation from a suspended dielectric nanomembrane.* Optics Express 33, 26342 (co-author) | [Paper](https://doi.org/10.1364/OE.564577) |
| 2026 | *Real-time molecular specific BTEX detection at TLV-TWA concentration levels.* Environmental Technology & Innovation 42, 104895 (co-author) | [Paper](https://doi.org/10.1016/j.eti.2026.104895) |
| 2026 | *Energy velocity as an optical design indicator for the ultraviolet nonlinear response of ALD-grown TiO₂ thin films.* Optical Materials Express 16, 3342 | [Paper](https://doi.org/10.1364/OME.611814) · [Supplement](https://doi.org/10.6084/m9.figshare.33781774.v2) |
| 2026 | *Tunable VUV photoionization and slow-light enhanced third-harmonic generation in TiO₂ for selective VOC sensing.* PhD thesis, Bielefeld University | [Thesis](https://doi.org/10.4119/unibi/3020621) |

## Accounts

Explore the tools without signing in. The hosted export buttons require a free [account](https://diogo-poeta.github.io/elyvris/account.html) and an online session check. Your local drafts stay on the device. Optionally save an encrypted copy of a Studio project, coating design, Atlas view or note, and open it on another device with the work passphrase. Create a company, invite colleagues as admins, members or viewers, and transfer ownership when needed. Share the company passphrase separately. File labels and company details remain visible to the service. GitHub stars are voluntary. Read the [privacy notice](https://diogo-poeta.github.io/elyvris/privacy.html) and [account design](docs/ACCOUNTS-DESIGN.md).

## Work with me

**Why doesn’t your spectrum match the model?** I offer [thin-film reviews](https://diogo-poeta.github.io/elyvris/services.html) for R&D teams and individual researchers. I compare your ellipsometry or spectral data with optical simulations and check how thickness, refractive index and absorption affect the result.

You get a short report, CSV data and a recommendation for what to change or measure before the next deposition. Your lab or coating supplier handles fabrication and measurements. [Read a sample report](https://diogo-poeta.github.io/elyvris/services.html#proof) based on my TiO₂ research or [request a quote](https://diogo-poeta.github.io/elyvris/services.html#contact-me).

## Run it locally

No build step and no dependencies: the site is plain HTML, CSS and JavaScript.

```sh
git clone https://github.com/diogo-poeta/elyvris.git
cd elyvris/website
python -m http.server 8000
```

Then open http://localhost:8000. The checks that run on every pull request are listed in [`website/README.md`](website/README.md#checks).

## Contributing

Feedback from people who tried a tool is the most useful help right now: [feedback form](https://github.com/diogo-poeta/elyvris/issues/new?template=feedback.yml). For code, see [CONTRIBUTING.md](CONTRIBUTING.md). Good places to start: [`good first issue`](https://github.com/diogo-poeta/elyvris/labels/good%20first%20issue).

## Licence

- **Code:** [MIT](LICENSE).
- **Text and figures by Diogo Poeta:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Atlas explorer data** (`website/atlas-data/`, and the CSV and PNG files that `atlas.html` makes): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); credit "Elyvris Resonance Atlas, D. Poeta". The optical constants in it come from the [refractiveindex.info database](https://github.com/polyanskiy/refractiveindex.info-database) (CC0); each file names the original paper. The rest of the Resonance Atlas (solver, full data store, predictor) is not published.
- **Not covered:** PDFs and `website/documents/` (publishers' or authors' terms); the Elyvris name and logo (`website/favicon.svg`, `website/assets/brand/`, `website/assets/app/`), all rights reserved.

## Citing

> Poeta, D. (2026). *Elyvris Studio* (Version 0.1.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.24310867

## Contact

Diogo Poeta · [LinkedIn](https://pt.linkedin.com/in/diogo-poeta) · [Google Scholar](https://scholar.google.com/citations?user=9GATdmUAAAAJ) · [ORCID](https://orcid.org/0009-0002-1451-5147)

<sub>This project is made with the assistance of artificial intelligence.</sub>
