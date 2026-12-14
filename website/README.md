# Elyvris website

Static site published by GitHub Pages from this folder on `main`.

## Preview

```sh
python -m http.server 8000
```

Open http://localhost:8000.

## Checks

From the repository root:

```sh
python website/scripts/check-private-data.py
python website/scripts/check-site.py
node --test website/scripts/check-grid-optics.cjs
node --test website/scripts/check-coating-engine.cjs
node --test website/scripts/check-coating-processes.cjs
python website/scripts/run_browser_checks.py
```

These run on every pull request. The Meep checks (`check_studio_*meep.py`) need Meep and are run by hand.

The floating Notes panel also has a focused browser check. With Python Playwright and its Chromium browser installed, run `python website/scripts/check-studio-notes.py` from the repository root. Use `--browser /path/to/chromium` for an existing browser. It uses an isolated browser profile and checks saved-note retention, moving and closing the panel, TXT/PNG downloads, mobile layout and offline access.

## Pages

| Page | Main files |
| --- | --- |
| All pages | `theme.css`, `theme.js` (shared design system, see `docs/DESIGN.md`) |
| [Home](index.html) | `home.css`, `home-scene.js`, `home-doors.js` |
| [Research](research.html) | `research-reader.js`, `papers.css`, `documents/` |
| [Atlas](atlas.html) | `atlas.js`, `atlas.css`, `atlas-mie.js`, `atlas-validation.js`, `atlas-data/` |
| [Studio](studio.html) | `studio.js`, `studio-code.js`, `studio-py.js`, `studio-view3d.js`, `materials-data.json` |
| [Coatings](coating.html) | `coating-engine.js` (optics, design, tolerance), `coating-chart.js`, `coating.js`, `coating-worker.js`, `coating.css`, `coating-materials.json` (built by `scripts/make_coating_materials.py`), `coating-processes.json` and `coating-processes.js` (fabrication records and interface matching) |
| [Coating report](coating-report.html) | `coating-report.js`, `coating-report.css`; opened from the designer with the design in the link |
| [Case study: UV-C coating](case-uvc-coating.html) | `case.css`; static page, the chart is inline SVG; linked from Work with me |
| [Case study: TiO₂ anapole](case-tio2-anapole.html) | `case.css`; static page, the chart is inline SVG; linked from Work with me |
| [Work with me](services.html) | `services.css`; linked from the footer of every page with a footer |
| [Grid](play.html) | `grid.js`, `grid-api.js`, `grid-lab.js`, `grid-coating-lab.js` |

Optical constants: [refractiveindex.info database](https://github.com/polyanskiy/refractiveindex.info-database) (CC0); sources are listed in `materials-data.json` and `coating-materials.json`.
