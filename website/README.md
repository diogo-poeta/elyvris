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
node --test website/scripts/check-accounts.cjs
python website/scripts/check_accounts_sql.py
python website/scripts/run_browser_checks.py
```

These run on every pull request. The Meep checks (`check_studio_*meep.py`) need Meep and are run by hand.

`check-accounts.cjs` runs the real vendored Supabase client against a local mock of the accounts project (`scripts/accounts_mock_server.py`). `check_accounts_sql.py` runs the migration and its Row Level Security tests on a throwaway PostgreSQL (it reports "skipped" when no PostgreSQL server programs are installed). `check-accounts-ui.mjs` drives the account page and the tools in Chromium against the mock; it needs Node Playwright and is run by hand: `node website/scripts/check-accounts-ui.mjs`.

On localhost the pages talk to the mock: start it with `python website/scripts/accounts_mock_server.py`, or add `?accounts=live` to use the real project. Update only the public URL, publishable key and Turnstile site key with `python website/scripts/set_accounts_project.py --url ... --key ... --turnstile ...`.

The floating Notes panel also has a focused browser check. With Python Playwright and its Chromium browser installed, run `python website/scripts/check-studio-notes.py` from the repository root. Use `--browser /path/to/chromium` for an existing browser. It uses an isolated browser profile and checks saved-note retention, moving and closing the panel, TXT/PNG downloads, mobile layout and offline access.

## Studio finishes

Classic and per-shape display colours are free. The optional `tint` field in a project is a six-digit hex colour. It changes the drawing and the PNG legend only. Lustre is an illustrative WebGL finish with soft shadows and a reflection on the widest box. It does not model optical propagation.

The hosted interface starts in Classic. Guests and free accounts can compare two labelled stills of their current view, capped at 840 × 600. A verified paid account can apply Lustre and export the result. The finish is never saved as a project permission.

To grant paid access after confirming payment, set the boolean `studio_lustre` to `true` in the user's **app_metadata** in the Elyvris accounts project using a trusted administrator. Preserve the existing metadata. Remove the flag or set it to `false` to revoke access. The next verification picks up the change. Studio checks when applying the finish, on figure export, when returning to an active view and at least every five minutes during use.

The planned one-time price is €1.99. Checkout and donations are paused. The public browser renderer remains available in source form. The account check controls the hosted interface and cannot prevent screen capture or reuse of the renderer in a modified client.

Paper and transparent figures can frame the whole structure independently of the editor camera. The export can omit orientation axes, material colours and scale for a clean cutout. Flush, vertical cylindrical air holes in non-overlapping rows inside a slab get open walls. Other intersections keep the original material representation.

## Pages

| Page | Main files |
| --- | --- |
| All pages | `theme.css`, `theme.js` (shared design system, see `docs/DESIGN.md`) |
| Talking to Nu (Home, Studio, Coatings, Atlas, Research) | `nu-figure.js` (the drawing of Nu and its poses, also used by `nu.js`), `nu-chat.js` (the conversation), `nu-chat-words.js` (what Nu says), `nu-smalltalk.js` (small talk), `nu-tools.js` (the only things Nu can do on a page, and the simple reader of sentences), `nu-goal.js` (searches the Atlas data for the sphere that does what you ask), `nu-why.js` (explains the peaks and dips of a sphere and calculates where they go), `nu-equations.js` (twelve equations from five papers, with symbols, limits, page and DOI, and a calculation for each), `nu-coating.js` (designs a coating, tests it against fabrication errors and improves it, in one request), `nu-working.js` ("how did you get that?": method, formula, numbers and assumptions of a coating answer), `nu-sphere.js` (the same for a sphere answer: exact Mie theory step by step, with the numbers of that sphere), `nu-next.js` (one suggestion for the next step after an answer, with a reason calculated from that result), `nu-note.js` (a short note about the last answer or the design on the page, saved as PNG, JPG or text), `nu-eyes.js` (colours, comments on what is in the Studio, and the calculated scattering of one sphere), `nu-build.js` (sculptures and words made of nanostructures), `nu-knowledge.js` (physics answers, small calculations and measured refractive indices), `nu-mind.js` (optional: the small language model built into desktop Chrome, on the visitor's own computer) |
| What Nu knows about the articles and theses | `nu-papers.json` (the texts, each with its PDF pages), `nu-papers.js` (which text fits a question), `nu-papers-index.json` (which word is on which page). After a change, or when a PDF is replaced, run `python website/scripts/check-nu-papers.py --index`: it looks for every number on the page named as its source, and builds the word index again. It needs `pdftotext`, which comes with Git for Windows |
| [Home](index.html) | `home.css`, `nu.js` (the mascot), `nu-words.js` (its lines and the page guide), static tool previews in `assets/home/` |
| [Research](research.html) | `research-reader.js`, `papers.css`, `documents/` |
| [Atlas](atlas.html) | `atlas.js`, `atlas.css`, `atlas-mie.js`, `atlas-validation.js`, `atlas-guide.js` (resonance types: the spectrum that follows the text; its numbers are checked by `scripts/check-atlas-guide.mjs`), `atlas-data/` |
| [Studio](studio.html) | `studio.js`, `studio-code.js`, `studio-py.js`, `studio-view3d.js`, `studio-finish.js`, `studio-lustre.js`, `materials-data.json` |
| [Coatings](coating.html) | `coating-engine.js` (optics, design, fabrication errors, design for yield), `coating-chart.js`, `coating.js`, `coating-worker.js`, `coating-own.js` and `coating-own-form.js` (the visitor's own refractive index), `coating.css`, `coating-materials.json` (built by `scripts/make_coating_materials.py`), `coating-processes.json` and `coating-processes.js` (fabrication records and interface matching) |
| [Coating report](coating-report.html) | `coating-report.js`, `coating-report.css`; opened from the designer with the design in the link |
| [Calculated against measured](coating-validation.html) | `case.css`, `coating-validation.json`; chart and table are written by `scripts/make_coating_validation.cjs`; second calculation in `scripts/check_coating_validation.py`; linked from Coatings and Work with me |
| [Case study: UV-C coating](case-uvc-coating.html) | `case.css`; static page, the chart is inline SVG; linked from Work with me |
| [Case study: TiO₂ anapole](case-tio2-anapole.html) | `case.css`; static page, the chart is inline SVG; linked from Work with me |
| [Metal films](metal-films.html) | `case.css`, `metal-films.css`, `assets/research/`; static page of simulation images; linked from Research |
| [Work with me](services.html) | `services.css` and an inline TiO₂ thickness diagram. The [example CSV](documents/tio2-optical-constants.csv) and diagram use Tables 1 and 2, respectively, of [Poeta et al. (2026)](https://doi.org/10.1364/OME.611814) |
| [Sponsor](sponsor.html) | `sponsor.css` (also the heart in the header of Home); linked from every footer |
| [Account](account.html), [Privacy](privacy.html) | `account.js`, `account.css`; on every page `account-config.js` (public settings), `account-core.js`, `account-menu.js`, `account-ui.css`; on the tools `account-client.js`, `account-work.js`, `account-exports.js` and `account-crypto.js`; `vendor/supabase.js` (supabase-js 2.119.2, MIT, pinned and hash-checked); SQL in `../supabase/`. Design: `docs/ACCOUNTS-DESIGN.md` |
| [Grid](play.html) | `grid.js`, `grid-api.js`, `grid-lab.js`, `grid-coating-lab.js` |

Optical constants: [refractiveindex.info database](https://github.com/polyanskiy/refractiveindex.info-database) (CC0); sources are listed in `materials-data.json` and `coating-materials.json`.
