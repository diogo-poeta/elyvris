<h1 align="center">
  <img src="website/assets/brand/elyvris-avatar.svg" width="34" align="absmiddle" alt="">
  Elyvris
</h1>

<p align="center">Build nanostructures, design thin-film coatings and map optical resonances in your browser.</p>

<p align="center">
  <a href="https://diogo-poeta.github.io/elyvris/studio.html"><img src="website/assets/home/studio.webp" width="32%" alt="Open Studio — a 3D array of titanium dioxide blocks"></a>
  <a href="https://diogo-poeta.github.io/elyvris/coating.html"><img src="website/assets/home/coatings.webp" width="32%" alt="Open Coatings — a stack of thin films"></a>
  <a href="https://diogo-poeta.github.io/elyvris/atlas.html"><img src="website/assets/home/atlas.webp" width="32%" alt="Open Atlas — an optical resonance map"></a>
</p>

<p align="center">
  <a href="https://diogo-poeta.github.io/elyvris/"><strong>Open Elyvris</strong></a> &nbsp; · &nbsp;
  <a href="#explore-the-tools">Tools</a> &nbsp; · &nbsp;
  <a href="#check-the-physics">Validation</a> &nbsp; · &nbsp;
  <a href="#run-it-locally">Local&nbsp;setup</a> &nbsp; · &nbsp;
  <a href="https://github.com/diogo-poeta/elyvris/issues/new?template=feedback.yml">Feedback</a>
</p>

https://github.com/user-attachments/assets/33b8615a-6d67-46bc-b112-755f978e4d6f

## Why I built it

Ever found exactly the graph you needed in a paper, except for one thing? The particle was the wrong size.

I built Elyvris for that moment. You can change the radius, switch materials and see what happens to the spectrum in your browser. It’s free to try, with no sign-up.

If this saves even one researcher an afternoon, all the work I’ve put into it will have been worth it.

## Explore the tools

Studio, Coatings and Atlas run in your browser. You can try all three without an account. Sign in to [export files](https://diogo-poeta.github.io/elyvris/account.html) from the hosted site.

| Tool | Use |
| :--- | :--- |
| [**Studio**](https://diogo-poeta.github.io/elyvris/studio.html) | Draw a 3D structure and export a GDS layout, a [gdsfactory](https://github.com/gdsfactory/gdsfactory) script or [Meep](https://github.com/NanoComp/meep) geometry. Run the simulation in your own solver. |
| [**Coatings**](https://diogo-poeta.github.io/elyvris/coating.html) | Design anti-reflection coatings, mirrors, beam splitters and edge filters of up to 60 layers, and test thickness errors. See how [two layers on each face of a UV window](https://diogo-poeta.github.io/elyvris/case-uvc-coating.html) raise modelled transmission from 92.35% to 99.60% over 255–285 nm, and how [18 published coatings](https://diogo-poeta.github.io/elyvris/coating-validation.html) compare with their measurements. |
| [**Atlas**](https://diogo-poeta.github.io/elyvris/atlas.html) | Calculate Mie spectra for spheres in air, water or silica. Find resonances, anapoles and Kerker points on a [radius map](https://diogo-poeta.github.io/elyvris/atlas.html#d=%7B%22p%22%3A%22Si_Green2008%22%2C%22m%22%3A%22air%22%2C%22r%22%3A75%2C%22v%22%3A%22map%22%7D). |
| [**Python**](https://github.com/diogo-poeta/elyvris-multipoles) | Analyse electric fields from Meep, Lumerical or Mie theory. Separate scattered light into multipoles on your CPU or NVIDIA GPU. [Get started](https://github.com/diogo-poeta/elyvris-multipoles/blob/main/GETTING-STARTED.md). |
| [**Research**](https://diogo-poeta.github.io/elyvris/research.html) | Read four papers and two theses in full, from transparent metal films to ultraviolet nanophotonics. |

<details>
<summary>See screenshots of Studio, Coatings, Atlas and Research</summary>

<a href="https://diogo-poeta.github.io/elyvris/"><img src="docs/elyvris-tools.jpg" width="100%" alt="Studio shows a 3D metasurface on a membrane. Coatings plots the reflectance of a four-layer anti-reflection coating. Atlas maps the resonances of a silicon sphere in air. Research displays a PhD thesis alongside the publication list."></a>

</details>

<details>
<summary>Materials, models and file formats</summary>

- **Studio** also draws geometry from pasted code. The example library includes a TiO₂ metasurface.
- **Coatings** uses measured optical constants for 26 materials, including dielectrics, metals and substrates. It accounts for absorption, angle of incidence and s and p polarisation. Each interface is checked against [fabrication records](website/coating-processes.json) that include the growth technique, temperature and source paper. You can start from published stacks with known layer thicknesses.
- **Atlas** covers nine optical datasets for Si, Ge, GaP, TiO₂, Ag, Au and Al. The sphere model assumes plane-wave illumination in a uniform medium. The map colour identifies the dominant multipole. [Explore a TiO₂ sphere under ultraviolet light](https://diogo-poeta.github.io/elyvris/case-tio2-anapole.html).
- **Python** runs locally. The package builds on [MENP](https://doi.org/10.1364/OSAC.425189) by Tatsuki Hinamoto and Minoru Fujii.

</details>

<details>
<summary>Atlas example · Silicon spheres in air</summary>

The [resonance guide](https://diogo-poeta.github.io/elyvris/atlas.html#resonances) moves through the spectrum of a silicon sphere, from the magnetic dipole to the anapole and the Kerker point.

![Resonance guide: the scattering spectrum of a 100 nm radius silicon sphere split into multipoles, with the far-field pattern and the share of each channel at 771 nm](docs/atlas-resonances.png)

Increasing the radius from 75 to 80 nm shifts the peak in total scattering efficiency from **610 to 642 nm** with Green’s 2008 optical constants. For the 75 nm sphere, more power scatters backwards at 565 nm. At 659 nm, the forward hemisphere receives about 7.5 times as much power as the rear hemisphere.

**[Open the 75 nm sphere in Atlas →](https://diogo-poeta.github.io/elyvris/atlas.html#d=%7B%22p%22%3A%22Si_Green2008%22%2C%22m%22%3A%22air%22%2C%22r%22%3A75%7D)**

</details>

## Run it locally

The site uses plain HTML, CSS and JavaScript. Serve the website directory with Python 3.

```sh
git clone https://github.com/diogo-poeta/elyvris.git
cd elyvris/website
python -m http.server 8000
```

Then open [localhost:8000](http://localhost:8000). The checks that run on every pull request are listed in [`website/README.md`](website/README.md#checks).

## Check the physics

In [Atlas](https://diogo-poeta.github.io/elyvris/atlas.html), open **Method & checks → Validation → Run again**. The browser reruns 14 reference cases and six comparisons with published simulations.

| Reference calculation | Published | Elyvris |
| :--- | :--- | :--- |
| Peak forward/backward scattering ratio for a silicon sphere of radius 75 nm · [Fu et al., Fig. 1](https://doi.org/10.1038/ncomms2538) | ≈8 at 660 nm | 7.51 at 658.7 nm |
| Sphere diameter at which electric dipole scattering vanishes, with refractive index 4 and 550 nm illumination · [Miroshnichenko et al., Fig. 2](https://doi.org/10.1038/ncomms9069) | ≈204 nm | 204.03 nm |

These comparisons test the model against other calculations. For the first case, Elyvris uses Green’s silicon data and integrates over each hemisphere. For the second, it assumes air around the sphere. [Inspect the solver](website/atlas-mie.js) · [See the reference values and tolerances](website/atlas-validation.js)

## Research

<details>
<summary>Four articles, two theses and supplementary data</summary>

Articles and theses, each readable in full on the [research page](https://diogo-poeta.github.io/elyvris/research.html).

| Year | Work | Links |
| --- | --- | --- |
| 2021 | *Extraordinary transparency in continuous metallic thin films.* MSc thesis, University of Minho | [Thesis](https://zenodo.org/records/6346240) |
| 2024 | *Optical anapoles excited by UV-A illumination.* Optics Letters 49, 7198 | [Paper](https://doi.org/10.1364/OL.536925) · [Supplement](https://doi.org/10.6084/m9.figshare.27648525.v5) |
| 2025 | *Volatile organic compound photoionization utilizing tunable quasi-monochromatic vacuum ultraviolet down to 120 nm obtained by third harmonic generation from a suspended dielectric nanomembrane.* Optics Express 33, 26342 (co-author) | [Paper](https://doi.org/10.1364/OE.564577) |
| 2026 | *Real-time molecular specific BTEX detection at TLV-TWA concentration levels.* Environmental Technology & Innovation 42, 104895 (co-author) | [Paper](https://doi.org/10.1016/j.eti.2026.104895) |
| 2026 | *Energy velocity as an optical design indicator for the ultraviolet nonlinear response of ALD-grown TiO₂ thin films.* Optical Materials Express 16, 3342 | [Paper](https://doi.org/10.1364/OME.611814) · [Supplement](https://doi.org/10.6084/m9.figshare.33781774.v2) |
| 2026 | *Tunable VUV photoionization and slow-light enhanced third-harmonic generation in TiO₂ for selective VOC sensing.* PhD thesis, Bielefeld University | [Thesis](https://doi.org/10.4119/unibi/3020621) |

</details>

## Accounts

<details>
<summary>Saving projects, sharing work and privacy</summary>

Drafts stay in your browser unless you save a copy to a personal or company account. Reopening encrypted work on another device requires the work passphrase. File labels and company details remain visible to the service.

[Privacy notice](https://diogo-poeta.github.io/elyvris/privacy.html) · [Account design](docs/ACCOUNTS-DESIGN.md)

</details>

## Contributing

I’m working on extending Atlas beyond spheres. A disk on glass is one example where the substrate and illumination matter. To [suggest a geometry](https://github.com/diogo-poeta/elyvris/issues/new?template=idea.yml), include the material and the quantity you want to calculate. A published spectrum would help with validation.

[Report a problem](https://github.com/diogo-poeta/elyvris/issues/new?template=problem.yml) · [Contributing](CONTRIBUTING.md)

Please keep confidential designs out of public issues.

## Licence

- **Code:** [MIT](LICENSE).
- **Text and figures by Diogo Poeta:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Atlas explorer data** (`website/atlas-data/`, and the CSV and PNG files that `atlas.html` makes): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); credit "Elyvris Resonance Atlas, D. Poeta". The optical constants in it come from the [refractiveindex.info database](https://github.com/polyanskiy/refractiveindex.info-database) (CC0); each file names the original paper. The [browser Mie solver](website/atlas-mie.js) is part of the MIT code. The separate Atlas data-generation solver, full data store and predictor remain unpublished.
- **Not covered:** PDFs and `website/documents/` (publishers' or authors' terms); the Elyvris name and logo (`website/favicon.svg`, `website/assets/brand/`, `website/assets/app/`), all rights reserved.

## Citing

> Poeta, D. (2026). *Elyvris Studio* (Version 0.1.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.24310867

## Contact

Diogo Poeta · [LinkedIn](https://pt.linkedin.com/in/diogo-poeta) · [Google Scholar](https://scholar.google.com/citations?user=9GATdmUAAAAJ) · [ORCID](https://orcid.org/0009-0002-1451-5147)

For help comparing measured and simulated film spectra, see my [thin-film review and sample report](https://diogo-poeta.github.io/elyvris/services.html#proof).

<sub>This project is made with the assistance of artificial intelligence.</sub>
