# Silicon rings in Atlas

Open `atlas.html#rings` on a local web server. The first request loads the selected target only. The site uses the existing account checks for downloads. No design data or replies are submitted by this tool. Share links carry the committed numeric settings and selected design in the URL fragment. Changes apply when the user selects Find designs.

## What the first version searches

At each integer target from 1530 to 1570 nm, 49 rib widths (360 to 600 nm in 5 nm steps) combine with nominal etches of 100, 120 and 140 nm. The nominal centre-line radius is chosen for optical order 52 in 220 nm silicon. The radius then stays fixed while width and etch vary independently over all integer offsets from −10 through +10 nm. Positive etch error removes more silicon. The browser selects a rectangular subset of that grid, counts samples within the specified shift (inclusive), and can reject a design if any selected sample raises a possible higher-mode flag. It ranks by descending pass count, ascending maximum absolute shift, ascending flagged count, then increasing geometry ID. All candidates use the same sample count.

For the initial 1550 nm target, ±3 nm wavelength budget and ±5 nm width and etch bounds, the top unflagged candidate has a 455 nm rib, 100 nm etch and 4.881315 µm centre-line radius. It passes 77 of 121 cases. The unfiltered leader has a 600 nm rib, 100 nm etch and 118 of 121 cases in band, but all 121 cases raise a possible higher-mode flag. Neither passes every case. The results are conditional on model assumptions. There is no measured process distribution.

## Approximation and limits

The GPU calculation treats the guide as straight, with constant silicon and oxide indices 3.476 and 1.444. Vertical fundamental TE slab solutions at the full silicon thickness and residual slab thickness give the lateral core and side indices. A fundamental TM slab solve across the width then estimates the quasi-TE effective index. Slab roots use bisection. The nominal radius follows from 2π R n_eff = 52 λ. For every error pair the generator brackets the root in target ±30 nm, applies 36 bisections with wavelength-dependent modal confinement, then checks the phase-path residual, nominal point and storage range. The largest absolute phase-path residual in this run was below 6.1 × 10⁻⁸ nm. This is a numerical consistency check only.

A sample is flagged when π w sqrt(n_core² − n_side²) / λ ≥ π/2 for the effective lateral slab, evaluated at that sample's resonance. This is a warning to perform a vector-mode analysis. It cannot certify single-mode operation.

In a separate fixed-radius test at 5 µm radius, 450 nm width and an etch change from 120 to 115 nm, the same approximation gave +4.57 nm. [Figure 1 of the reference study](https://arxiv.org/abs/2204.03591) reported about 4.7 nm absolute shift from a simulation including a 200 nm bus gap. A lateral scalar variant gave +2.07 nm at another order. These comparisons do not validate the rest of the table. The retuned 1550 nm, 450/120 design in this app has a different radius (4.966315 µm), so its −5 nm etch case gives +4.501 nm.

Bend losses, coupling, higher-order interactions, dispersion of the constituent materials, stress, sidewall angle, temperature, free carriers and electrical modulation are absent. Test candidate geometries against a converged vector mode calculation and a coupled ring simulation before interpreting their ordering. Use withheld wafer measurements to assess real process variation.

## Independent vector calculation at 1550 nm

Select **Vector check** to inspect six reference cross-sections. Their 121 error pairs each span ±5 nm in 1 nm steps. Both views keep the same lateral slab exclusion rule for a controlled comparison. Turn the filter off and select Find designs to see all six. VEC1 exports use the vector radius and vector shifts. The flag column in both exports always represents the approximate lateral slab test.

The second calculation uses the [magnetic-field Maxwell eigenproblem](https://mpb.readthedocs.io/en/latest/Developer_Information/) in a straight, lossless guide. It discretises curl, inverse permittivity and adjoint curl on a periodic staggered grid with a positive divergence penalty, an FFT preconditioner and a local subspace eigensolve. It checks the eigenpair residual and divergence. The nominal propagation constant β is adjusted until the fundamental mode reaches 1550 nm. R = 52 / β then fixes the radius for that geometry, and β stays fixed during perturbations. The branch is checked by overlap with the unperturbed field. The sweep uses a 5 nm mesh in a 2.4 × 1.6 µm window with fractionally filled interfaces.

The numbers below refer to the ±3 nm half-band, ±5 nm width and ±5 nm etch test with the filter disabled. The last column is the largest change in the predicted shift over eight axis and corner perturbations between the 5 and 2.5 nm meshes. It is not a bound for all samples.

| Rib / etch (nm) | Vector radius (µm) | Inside band | Largest absolute shift (nm) | Mesh change (nm) |
|---|---:|---:|---:|---:|
| 455 / 100 | 4.9410 | 65 / 121 | 6.451 | 0.083 |
| 600 / 100 | 4.7987 | 112 / 121 | 3.666 | 0.048 |
| 450 / 120 | 5.0412 | 66 / 121 | 6.991 | 0.090 |
| 400 / 120 | 5.1399 | 52 / 121 | 8.902 | 0.112 |
| 425 / 120 | 5.0885 | 58 / 121 | 7.720 | 0.101 |
| 500 / 120 | 4.9611 | 85 / 121 | 5.534 | 0.073 |

On the eight cases, changing the window from 2.4 × 1.6 to 4.8 × 2 µm at 10 nm resolution changed the shifts by at most 0.007 nm. The slab reference at three propagation constants differed from the analytic answer by up to 1.104 nm at 20 nm mesh spacing and 0.274 nm at 10 nm. These checks cover only transverse modes. Both ring models share the straight-guide phase assumption.

For the independent nominal odd-mode diagnostic, the propagation constant is set at the residual slab's analytic continuum edge at 1550 nm. The lowest odd-sector mode is compared with a numerical slab solution at that propagation constant. A longer wavelength than the slab can indicate a bound mode. For the 600/100 geometry, the differences at transverse widths of 2.4, 4.8 and 9.6 µm are −1.77, +3.89 and +4.35 nm respectively at 10 nm mesh spacing. The 500/120 geometry changes sign only at the widest window. Do not use this as a mode-count certificate. No bend, bus, active modulator or experimentally measured device is included.

## Data and files

Each file in `website/ring-data/` is 138,942 bytes. There are 41 target wavelengths, 147 geometries each and 441 perturbations per geometry, totalling 2,657,907 cases. The header starts with ASCII RNG1, followed by a little-endian uint32 wavelength. Then come 147 little-endian float64 radii in nm, 64,827 signed little-endian int16 shifts in pm and 64,827 flags packed most significant bit first with zero padding. Rows increase by nominal depth, width, etch offset and width offset, with width offset varying fastest. Rounding occurs before the pass test. Numerical storage resolution does not describe physical accuracy.

- **Rankings CSV** includes all retained geometries and filter assumptions.
- **Samples CSV** includes the selected design's individual perturbations, detuning, pass and flag values.
- **Studio project** uses two silicon objects, a finite residual slab and a rib. Studio expects the outer radius, which is the centre radius plus half the width. Use Open project in Studio. In Meep set an oxide background and override the air hole with oxide. Check materials and finite domain before running.
- **GDS** contains only the rib mask as two half-annuli on layer 1/0 with a 1 nm database unit. The nominal radius in the sweep is continuous. Quantisation and polygonisation affect the physical edge. Recheck the snapped geometry and foundry rules before any fabrication.

## Checks and standalone file

Use a recent Node version with ES module syntax detection. Run from the repository root.

```sh
node website/scripts/check-rings.mjs
node website/scripts/check-rings-ui.mjs
node website/scripts/check-atlas-ui.mjs
node website/scripts/build-rings.mjs Elyvris-Rings.html
```

The two browser tests use Playwright and optionally PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH. The standalone research build embeds all 41 tiles, the vector table and the shared Studio GDS writer, opens directly from disk and writes local exports without hosted services. Use its design code as the fragment on a second copy of the same offline file. No HTTP server or GPU is needed to explore the generated data.

The compact vector table can be regenerated from a local results directory via `node website/scripts/pack-rings-vector.mjs path/to/Elyvris-Atlas-vector`. The packer checks sample coverage, field overlaps, divergence and residual thresholds before writing the browser data.
