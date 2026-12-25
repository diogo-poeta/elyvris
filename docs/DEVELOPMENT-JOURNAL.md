# Development journal

## 2026-12-25 — Nu's cards: sources read in the books, one sentence corrected

- Corrected: the card "how do you know what it is?" said that the rule for ε is exact only for a very small sphere. Size is not enough: the loss has to be small too (Maier, p. 68). With the Atlas data, tiny spheres in air peak at Re ε = −2.0 for silver, but −3.9 for gold (Johnson and Christy) or −3.8 (McPeak). The names do not change, because the Atlas accepts every value below the limit.
- The card now says what is not from Maier: rule 2, |Im ε| < |Re ε|, is a choice of the Atlas. It also says that Maier prints rule 1 for the dipole only. For a higher order l it follows from Eqs. 5.1 to 5.4, and from Eq. 5.28 for a sphere without a core.
- Corrected: the same card called every multipole "strongest". For a silver sphere of radius 53 nm at 354 nm it said so of the electric quadrupole, which gives 15.1 % of the scattering there. It now says "this multipole", and names the strongest one in the next line. The width card names the multipole it measures.
- Pages added, all read for this entry: Maier (2007), Eq. 5.8, p. 68, Eqs. 5.1 to 5.4, p. 67, Eq. 5.28, p. 86; Macleod, 4th ed. (2010), Eq. 2.103, pp. 46 to 47, Eqs. 2.113 and 2.115, p. 50. The formulas of the coating card agree with Macleod.
- Only texts and sources changed, no calculation. New tests in `check-nu-answers.mjs`; they fail with the old texts.
- Cache keys: nu-sphere 2, nu-working 2, sw.js v27.

## 2026-12-25 — Nu writes notes, and says that it can be wrong

- New line at the bottom of the chat, always visible: "Nu can make mistakes. Check important results." The same words are in every saved note, and Nu's own help says it too.
- New: `nu-note.js`. "Write me a note", the page button in the chat, or a job that ends with "and write me a note" gives a short note: title, date, what was asked, the result, sources, the layers of a coating, and the chart of the page with its legend below it. The text can be changed before saving. Three buttons, PNG, JPG and text; "save it as a jpg" makes the file at once. "Note: ..." keeps the visitor's own words. No PDF.
- The note repeats answers and figures that are already on the page and adds no claim. If the page shows another design than the last answer, the note is about the page.
- Coatings and Atlas have a chart. A Studio note is text only, because the Studio exports its own figures.
- On the tool pages a file needs a free account, like every download there. Home and Research have no connection to the accounts; their notes save at once.
- Found while testing: the Coatings chart was copied during its 0.45 s change to a new design, so the picture showed about 32 % where the text said 91.78 %. `coating.js` has a new `settle()` that finishes the drawing first.
- `check-nu-questions.mjs` came close to its time limit, so parts 6 to 9 moved to `check-nu-answers.mjs` and `check-nu-coating-steps.mjs`. The 1366 checks are the same.
- `check-nu-notes.mjs`: 45 checks. Deliberate faults (no `settle()`, an answer about another design, the line hidden) were all found.
- Limits: not tried with a real signed-in account; the step after the sign-in check was tested alone.

## 2026-12-25 — Nu suggests a next step

- New: `nu-next.js`. After an answer Nu shows at most one suggestion, with a reason calculated from that result and, where Nu can do it, one button. If no calculation says that something matters, it suggests nothing. "What next?" asks for it directly, "yes" does it. After three suggestions in a row that nobody took, Nu waits until it is asked. The same suggestion does not come back by itself.
- Spheres, in this order: the peak of the best material; a purer multipole; a material that absorbs less; a sphere about 5 % larger, if the peak then moves by at least a quarter of its width (without a clear width: 10 nm); water, if the peak moves by at least 10 nm or becomes at least 1.3 times as broad; then the Studio, because the Atlas knows one sphere alone. For a Kerker point or an anapole: what is left of it at the same light when the sphere is 5 % larger.
- Coatings: a mirror or anti-reflection coating below the usual limit is made stronger; a design is tested before it is trusted; a failing one gets more layers, an easier limit that at least 90 % of the same simulated coatings meet, or better thickness control; a design that passes is checked for tilted light in 5 degree steps up to 60 degrees; last, the advice to coat a test film, because the errors of the test are examples.
- Corrected on the way: the tilt angle of one request stayed in the form for the next design; after "what if it is 5 nm larger" the suggestion spoke about the larger sphere instead of the one before; a tilted filter was judged without the last nanometre of its band, where it leaks most.
- Checked with separate programs. Spheres: SciPy with its own peak search, 312 suggestions for seven materials in air, water and silica, all agree with the printed digits. Coatings: Fresnel coefficients, eight designs, three of them with a tilt suggestion and one with an easier limit; the angles and the pass share agree. Every button sentence was read back and does what the button says.
- `check-nu-questions.mjs`, part 9: 1366 checks in all. Five deliberate faults were all found.
- Diogo Poeta confirmed the physics of the sphere cards of the entry below on 25 December 2026.
- Limits: fixed rules, not a judgement of what a project needs. 5 % is an example for the size, not a measured spread. The thresholds are choices, not physics. Simulation, not measurement. The checks that need Node were not run on this computer.
- Cache keys: nu-next 1; nu-chat and nu-chat-words 16, nu-tools 17 (not published yet).

## 2026-12-25 — Nu shows its working for sphere answers

- New: `nu-sphere.js`. After an Atlas answer, "how did you get that?" gives a card with the Mie formulas, the numbers of that sphere, the assumptions and the sources. Follow-ups: how the peak was found, how we know what it is, its width, how it was followed when the size or the surrounding changes, how the search chose a sphere, which refractive indices, what is assumed, and what a symbol means. "The maths of the peak at 577 nm" works too.
- The main card follows one multipole: size parameter x, relative index m, the waves ψ and ξ at the surface, the coefficient, its part of Q_sca, then the total. The coefficients are calculated in `nu-sphere.js` itself and shown only if they agree with `atlas-mie.js`. Numbers get enough digits to give the printed result again by hand.
- The name card gives the reasons for "plasmon" or "Mie resonance" with the label rules of the Atlas, version 1.5. In 1620 random samples from the Atlas lists its verdict was the Atlas label every time. A dip gets no name.
- Checked with a separate SciPy program that solves the conditions at the surface directly: 104 random spheres (nine data sets; air, water, silica), about 20 numbers each, all agree within the printed digits. An earlier round found two faults, now corrected: a flat peak was printed with three equal numbers, and one Q differed by 0.001 when repeated by hand.
- `check-nu-questions.mjs`, part 8: 1209 checks in all. Five deliberate faults were all found.
- Sources: V. E. Cachorro and L. L. Salcedo, J. Electromagn. Waves Appl. 5, 913 (1991), arXiv:physics/0103052, Eqs. 1 to 3 (read for this entry; other sign of i); S. A. Maier, Plasmonics (2007), ch. 5, for the plasmon rule (not opened for this entry); Kerker et al. (1983) and Miroshnichenko et al. (2015) as on the equation cards.
- Limits: one uniform sphere, plane wave, index data of bulk material or films. Simulation, not measurement. The search card explains the method and the result, not every sphere that was compared.
- Cache keys: nu-sphere 1; the others as in the entries below.

## 2026-12-25 — Nu shows its working for coating answers

- New: `nu-working.js`. After a coating answer, "how did you get that?" gives a card with the method, the formula, the numbers of that design and the assumptions. Follow-ups: how R is calculated, how the errors were tested, how the layers were found, why this limit, which refractive indices, what is assumed.
- The numbers are calculated when the question comes, for the design on the page. If that is no longer the design of the answer, the card says so. Asked from another page, Coatings first brings back the design of the answer.
- The reflectance card follows one wavelength, the one that sets the worst value of the design: index of each film, phase of the first layer, the fields B and C, then R. The matrices are multiplied in `nu-working.js` itself and shown only if they agree with `coating-engine.js`. Numbers get enough digits to give the printed R again by hand.
- The test card repeats the same random coatings as the answer (same seed), with its statistical uncertainty. If none fails, it says how many could still fail (3/N, 95 % confidence).
- Checked with a separate GPU program (Fresnel coefficients, 40 000 random coatings): seven designs, among them silicon, a silver film, 45 degrees with s and p light, a beam splitter and a filter. The only difference, 0.02 points in one mean R, comes from the 1 nm steps of the page; with the same steps both programs agree.
- Corrected on the way: the value that one coating in ten passes was printed with false precision ("47.52 %", where the sample allows 20 to 81 %). It now has two digits and "about".
- `check-nu-questions.mjs`, part 7: 855 checks in all.
- Sources: H. A. Macleod, Thin-Film Optical Filters, ch. 2, as on the Coatings page; S. J. Byrnes, arXiv:1603.02720, pp. 6 to 9 (read for this entry; other notation); A. V. Tikhonravov et al., Appl. Opt. 35, 5493 (1996) for the needle method.
- Limits: only coating answers. The search card explains the method and the result, not every step of the search.
- Cache key: nu-working 1.

## 2026-12-25 — Nu designs, tests and improves a coating in one request

- New: `nu-coating.js`. "Design a mirror for 500 to 600 nm, test it against thickness errors, and improve it if it is weak" runs the design, the tolerance test and "Design for yield" of the Coatings page, one after the other, and tells the result of each step while it works. It also does anti-reflection coatings, beam splitters and edge filters, and "test and improve this" for the design on the page.
- Weak: fewer than 90 % of the simulated coatings meet the limit, or the share in the request. The limit is the one in the request, then the one typed on the page, then a usual one. For a mirror that is R of at least 99 % everywhere in the band: the page suggests a mirror's limit from the design itself, so every mirror would pass its own limit. Diogo Poeta confirmed both limits, 99 % and 90 %, on 25 December 2026.
- Improve: first new thicknesses for the same layers. If that is not enough and the request does not fix the number, more layers, up to 40. It stops after a minute of searching or when two more tries do not help, and says which. The last number always comes from 1000 new random coatings.
- The example: 8, 12 and 16 layers are too weak, 20 layers of Ta2O5 and MgF2 on N-BK7 give mean R 99.92 %, lowest 99.79 %, and 97 % of the simulated coatings pass (errors 1 sigma: 2 % each layer, 1 % whole run, 0.01 index; examples, not values of a real machine).
- Checked with a separate program (Fresnel coefficients, 40 000 random coatings on the GPU): eight designs, also at 45 degrees and in the ultraviolet. Reflectances agree to the digits shown, pass rates within the stated uncertainty.
- Corrected on the way: "a coating for silicon" was designed on glass; a mirror for 300 to 400 nm was refused because of the old layers; a layer changed during a test showed the old result beside the new layers; after a change of page a second message could interrupt a running request.
- `check-nu-questions.mjs`, part 6: 776 checks in all. Three deliberate faults were all found.
- Limits: normal random errors only. No stress, roughness, drift during the run, or doubt about the index data. A better design may exist: the search does not prove that it is the best. The coating checks that need Node were not run on this computer; `coating-engine.js` is unchanged.
- Cache keys: nu-coating 1, coating 28, coating-worker 15, coating-report 19.

## 2026-12-25 — Nu: twelve equation cards

- New: `nu-equations.js`. "What is the Kerker condition?" shows the equation, each symbol with its unit, and the page it is on. "When does it fail?" gives the limits. "Does it hold for this sphere?" calculates it for the sphere on the Atlas page, or for a sphere in the question; "Fano q = 2" uses given numbers.
- The cards: zero light straight back, dipoles of a very small sphere, light straight ahead, ahead/back ratio (Kerker, Wang and Giles 1983); Fano line shape, width and lifetime (Fano 1961); sum of multipoles, anapole condition (Miroshnichenko et al. 2015); leaky resonance and Q, Fabry–Pérot and Friedrich–Wintgen bound states in the continuum (Hsu et al. 2016); size rule of the magnetic dipole (Kuznetsov et al. 2016).
- How they were checked: each equation was read on the page of the paper, not from the text layer, and tested with a separate SciPy program. The five DOIs were compared with Crossref. The words are our own; the papers are linked, not copied.
- Found while testing: Kerker et al. print 9.2 × 10⁻³ for the ahead/back ratio at μ = 1.2, m = 1 (p. 767). Their Eq. 24 gives 9.2 × 10⁻⁴. The card says "probably a misprint".
- For index 4 at 550 nm: the approximate anapole condition P = −ikT is met at a diameter of 204.7 nm, the exact a₁ = 0 at 204.0 nm. The rule 2R ≈ λ/n gives diameters 3 to 4 % above the exact magnetic dipole for n from 2.5 to 5 in air.
- `check-nu-questions.mjs`, part 5: numbers for five spheres from SciPy, every button of every card, follow-up questions, and sentences that must not reach a card (among them all questions about the papers of Diogo Poeta). Three deliberate faults in the physics were all found.
- Limits: the sphere calculations are for one homogeneous sphere in air, water or silica. The bound-state cards use the given numbers only, not a real structure. Diogo Poeta checked the physics of the 12 cards on 25 December 2026 and kept the note about the misprint.
- Cache keys: nu-equations 1; the others as in the entries below.

## 2026-12-24 — Nu explains the spectrum of a sphere

- New: "why is there a peak at 642 nm?", "why is there a dip here?", "explain this spectrum", "how narrow is this peak?", "what happens if the sphere is bigger?" and "how does it move in water?". On the Atlas page Nu takes the sphere on the screen; on other pages the sphere must be in the question. Buttons lead to the next question or show the new sphere in the Atlas.
- Calculated with the Mie code of the Atlas page: the share of each multipole, the wavelength inside the material against the diameter, the width at half height and the quality factor, and the new place of a peak. A peak is followed in steps of 1 nm of radius, or 24 steps of the surrounding index, so that it stays the same resonance.
- The names come from the labels of the Atlas: Mie resonance, plasmon, "not a plasmon", anapole. The sentences about the cause are written by hand and use the usual pictures. For a metal sphere Nu compares with a sphere of 5 nm radius: gold of 20 nm peaks at 515 nm and of 5 nm at 514 nm, so there the metal sets the place; at 90 nm it is 589 nm, and size does matter.
- Corrected: with the second gold or silver data (McPeak 2015) on the page, "radius 120 nm" changed the sphere to silicon.
- `check-nu-questions.mjs` now has 446 checks. 94 moved peaks are compared with the resonance lists of the Atlas, which were made in Python, followed from radius to radius. When a moved peak is too weak for those lists (3 of 272 tried), Nu says so.
- Bug hunt on the same day. Wrong explanations corrected: a named multipole was ignored ("why is the electric dipole so broad?" explained the magnetic one); strongly absorbing germanium was explained with a wave that fits inside; a broad gold peak was put down to radiation where absorption takes most of the energy; dips with Q_sca up to 4 were called "little light"; "simple patterns fit first" was said where the order is different. "Higher order" now needs a longer resonance of the same multipole and a node of the field inside; the count agrees with scipy for all 12,342 dipole, quadrupole and octupole entries of Si, TiO2, Ge and GaP in air.
- Misread sentences corrected: "20 nm bigger" was read as 20 nm, "but not gold" as gold, a range as its last number, "500 THz" as 500 nm, and "a 100 nm sphere" as a wavelength. Questions about the sun or hydrogen are no longer answered with the sphere on the page. On Coatings, "skin depth of silver at 500 nm" no longer starts a design. On the Atlas, "make it 50 nm bigger" always added 20 %; this one is in the published version too.
- Limits: one homogeneous sphere in air, water or silica. The effect of another material is a comparison, not an explanation. Nu does not suggest what to try next yet.
- Cache keys: nu-why 1; the others as in the entry below.

## 2026-12-24 — Nu: from a wish to a sphere

- New: Nu works backwards. "Which silicon sphere has a magnetic dipole at 600 nm?" gives a radius (73 nm, peak at 598 nm, 87 % of the scattering there). Also without a material, for a colour, for electric anapoles and first Kerker points, with a largest radius, and "which material scatters most at 400 nm, radius 60 nm?". Works on every page with Nu; two buttons show the sphere in the Atlas or build it in the Studio.
- Method: the resonance lists in atlas-data/ (radii from 5 to 300 nm, steps of 1 nm) are searched within 1 % of the wavelength, and the smallest matching sphere is taken, because its resonance is the simplest one. Shares and efficiencies come from the Mie code of the Atlas page. Materials are ordered by the scattering of that multipole. Nothing is estimated.
- Limits, which Nu says: one homogeneous sphere in air, water or silica; no substrate, arrays or other shapes. Data end at 1200 nm (Si, metals) or 826 nm (TiO₂, Ge, GaP). A colour is taken as one wavelength, for example red as 650 nm.
- Corrected: "compare silicon and tio2 spheres" compared silicon with silicon; on the Atlas page "skin depth of gold at 600 nm" and "a coating for a 1064 nm laser" were read as the radius of a sphere. The skin depth is now calculated from the measured index, and for a coating without a goal Nu asks whether the light should go through or be reflected.
- New check `check-nu-questions.mjs` with the other browser checks: 136 checks, among them the questions above and five peaks compared with a scan of the spectrum.
- Not answered yet: why a peak is there, what changes with the radius, and what to try next.
- Cache keys: nu-goal 1, nu-tools 17, nu-chat and nu-chat-words 16, nu-knowledge 11, sw.js v26.

## 2026-12-24 — Coatings: what a coating company sees first

- A beam splitter has to keep its limits for R and for T. Before, only R was tested: a 26.4 nm gold film (R 50.0 %, T 34.6 %) passed in 100 % of simulated runs, and now it passes in 0 %. Seven splitters without absorption keep their yield to 0.1 points. When only T fails, the page and the report say that the films absorb light.
- From 1 % of lost light, the note says that the loss comes from published films and that the visitor's own n and k are better. A 60-layer SiO2 / Ta2O5 filter loses 0.5 % on average from 400 to 450 nm.
- Private index values: the Export panel says that the page address, the Report link and possibly the JSON file contain them. The report leaves out its printed link in that case. If the browser prints its own header, Chrome cuts the address before the values; other browsers were not tested.
- Work with me: the sample report is corrected. The dip near 380 nm of the 98 nm TiO2 film is thin-film interference (calculated 382 nm, measured 384 nm at 45°, nothing fitted to the reflectance), not mainly absorption. The website engine and a separate Python program give the same numbers.
- Checks: 48 engine tests; all 20 deliberate faults are found.

## 2026-12-24 — Coatings: a better design search

- The search changed one layer at a time and stopped where two layers have to change together. An independent optimiser found better designs for most beam splitters and filters.
- New: the exact slope of the merit with respect to all thicknesses in one pass (checked against small steps), a quasi-Newton descent (BFGS) with it, up to 100 starts, and three kinds of random change to the best designs: many thicknesses a little, one or two anew, or one layer moved into another. Then every layer is tried a half wave thicker and thinner: this changes nothing at one wavelength but does change the rest of the spectrum. The older search still runs, and its design competes.
- Merit before and now (lower is better), 450 to 650 nm at 45°, MgF₂ and TiO₂: 80/20 splitter with 10 layers 2.1 × 10⁻³ and 2.6 × 10⁻⁴; 50/50 with 4 layers 2.1 × 10⁻³ and 5.0 × 10⁻⁴. A 24-layer long-pass: 1.08 × 10⁻³ and 6.6 × 10⁻⁴. Where the older design was the best one already (for example 4 anti-reflection layers), it stays the same.
- Of the designs within 5 % of the lowest merit, the one with the best worst wavelength is taken. Without this rule a tilted anti-reflection design gained 0.02 points on the mean and lost 10 points of yield.
- The price: usual designs take 0.4 to 4 s on a laptop instead of 0.1 to 1 s (phones not measured), and some are thicker. 60 layers at 45° take about 20 s (18 s before). With metal films only the older search runs.
- The same inputs still give the same design, but the page can now give another design than before. Saved designs and links keep their layers.
- Engine 1.5.0. Cache keys: engine 9, worker 11, coating.js 24, report.js 16.

## 2026-12-24 — Coatings: fair limits for beam splitters

- The suggested limits for a beam splitter had the same two faults as those for filters. Too strict for good designs: a 50/50 splitter for 450 to 650 nm at 45° (8 layers, MgF₂ and TiO₂) got ± 1 point on the mean and ± 2 points anywhere, and 12 % of simulated runs passed. Useless for poor designs: with 2 layers allowed, 24 points off, got ± 50 points and 100 % passed.
- The suggestion now stays between ± 3 and ± 5 points on the mean, and between ± 7.5 and ± 10 points anywhere in the band, at 50/50. Uneven splits get smaller limits (10/90: ± 2 and ± 5). The same 8-layer splitter: 96 % of runs. The poor one misses its suggestion, and the page and the report say what usually helps: more layers or a narrower band. The numbers are Elyvris's choice of a starting point; Edmund Optics states about ± 10 % over the visible for its splitters.
- When s and p differ by more than 5 points, the page and the report now say in a sentence that the split is for unpolarised light only. The two numbers were already shown; the sentence makes them hard to miss.
- New checks: a wanted share other than 50 % (a deliberate fault there went unnoticed before), the suggested limits, and the sentence.
- Cache key: coating.css 16.
- Only the suggestion and the texts change. Designs, typed limits, saved designs and links with a specification stay the same.

## 2026-12-24 — Coatings: a realistic starting specification for filters

- The suggested filter specification was about twice the losses of the perfect design. For a very good filter that is stricter than fabrication allows: a 24-layer long-pass (550 to 750 nm passed, 420 to 500 nm blocked) got "at least 99.9 %, at most 0.75 %", and 0 % of simulated runs met it with the example errors.
- The suggestion is now never stricter than 98 % passed on average and 2 % leaked at most. The same filter: 98 % of runs.
- It is also never looser than 90 % passed and 10 % leaked. Before, an 8-layer filter that leaks up to 21 % got "at most 50 %" and 100 % of runs passed. It now misses the suggestion, and the page and the report say what usually helps: more layers or a wider gap (highest leak 21 % with 8 layers, 7.6 % with 12, 2.5 % with 16; 14 % with 8 layers and the pass band starting at 600 nm). TiO₂ instead of Ta₂O₅ made little difference in two cases, so it is not suggested. Between the two, the suggestion is about twice the losses. The four limits are Elyvris's choice of a starting point, not a standard.
- Only the suggestion changes. Designs, typed limits, saved designs and links with a specification stay the same, and so do the other goals.
- Engine 1.4.1. Cache keys: engine 8, worker 10, coating.js 23, report.js 15.

## 2026-12-24 — Coatings: beam splitters, edge filters and up to 60 layers

- Two new goals. A beam splitter brings R and T to wanted shares, for example 50 and 50 %; it lowers (R − R₀)² + (T − T₀)², so absorbed light counts as an error. An edge filter passes one band and blocks another (long-pass, short-pass, dichroic); it lowers the mean of 1 − T in the pass band plus the mean of T in the blocked band. Narrow band-pass and notch filters are not included.
- At an angle a beam splitter treats s and p light differently: a 50 % splitter at 45° for 520 to 545 nm reflects about 57 % of s and 43 % of p. The page and the report show both.
- Up to 60 layers (before 16). A trial change of one layer now costs the same for any number of layers. Filters and thick mirrors start from quarter-wave stacks. Anti-reflection and beam-splitter designs with more than 4 layers also grow from thinner designs with the needle method (Tikhonravov, Trubetskov and DeBell, Appl. Opt. 35, 5493, 1996).
- **Older fault, fixed:** more layers could give a worse anti-reflection design. N-BK7, 400 to 1100 nm, MgF₂ and TiO₂: 8 layers 0.57 %, 12 layers 4.43 %, 16 layers 4.97 %. Growing the thinner designs removes this. Pressing Design again can therefore give other, usually better layers than before; in 230 random cases of up to 8 layers the largest step back was 1.4 % of an already small value. Saved designs and links are unchanged.
- Thick stacks can hide a reflection dip narrower than the sampling. A 60-layer mirror showed a dip to 64 % between two sampled wavelengths. Filters and stacks of more than 16 layers are now designed, ranked and shown on a finer grid.
- Tolerance, design for yield, the report, links (new keys `b` and `r`), exports and Nu know the new goals. A link with a damaged goal is refused with a reason. The simulated runs are about ten times faster, with the same numbers to 13 digits.
- Checks: twelve designs of 6 to 60 layers agree with a separate Python calculation (Rouard's recursion) to better than 4 × 10⁻¹⁴; quarter-wave mirrors of 7 to 59 layers agree with the textbook formula; the stop band of a 60-layer stack is 478 to 647 nm, theory for endless layers 477 to 649 nm. A different optimiser (L-BFGS, SciPy), started from these designs, lowered the pass-plus-leak value of the filters by at most 0.02 percentage points. They are local optima.
- Not checked: no published filter or beam splitter with all layer thicknesses and a measured spectrum was found, so these goals are compared with theory, not with a measurement.
- Engine 1.4.0, 40 of 40 checks. Cache keys: engine 7, own 2, chart 5, worker 9, coating.js 22, coating.css 15, report.js 14, nu-tools 16, nu-mind 14, nu-chat-words 15, Studio cache v25.

## 2026-12-24 — Coatings: the anti-reflection goal counts absorption

- Diogo's decision. An anti-reflection design now lowers R + A = 1 − T, the light that does not enter the substrate. Before, it lowered R alone and could choose films that absorb. Mirrors, saved designs, links and the fabrication records are unchanged.
- Fused silica, 255 to 285 nm, four layers allowed, MgF₂ and Nb₂O₅: before R 0.012 %, A 68 %, T 32 %; now one MgF₂ layer with R 1.76 %, A 0 %, T 98.2 %. With HfO₂ (ALD) as a third choice: T 99.97 % (before 14.7 %).
- N-BK7, 420 to 680 nm, SiO₂ and TiO₂, or silicon at 1500 to 1600 nm: the same layers as before, because these films do not absorb there.
- When an anti-reflection design ends with fewer layers than asked, the search runs once more from new starting points and keeps the better result. The message names a chosen film that is not used because it absorbs.
- "Design for yield" still counts how many runs meet the reflectance limits. In six low-absorption designs it changed the absorption by less than 0.06 percentage points. Starting from an absorbing design it can add more (17 % to 21 % in one case); the warning about absorbed light is then shown.
- Case study in the UV-C: the same two layers and numbers. The other candidates in its table were found with the old goal, and the page says so.
- Engine checks: 33 of 33.

## 2026-12-23 — Coatings: the visitor's own refractive index

- The comparison with published coatings showed that the index of the film causes most of the difference. The designer now accepts the visitor's own index, for a film or a substrate ("Add your own index").
- Two or more values: a measured curve with straight lines between the values and no result outside them. One value with a library material: that material's curve, moved up or down to pass through the value. One value alone: the same index at every wavelength.
- `coating-own.js` reads and checks the values (nm or µm, decimal points or commas, spreadsheet columns, text files, refractiveindex.info's two lists) and is shared by the page, the worker, the report and the checks. `coating-own-form.js` is the window, with a plot of n beside the library curve.
- Limits: films n 1 to 5 and k up to 1; substrates n 0.5 to 8 and k up to 8. Metal films are not supported here. A long table is shortened to at most 120 values; the window shows the largest change in n.
- The values travel in the design link (key `o`), because a link must reproduce the design. The window says that anyone with the link can read them. A link carries only the materials the design uses or has ticked.
- Own materials are always marked "(own)", in the report also "not checked by Elyvris". A link with a damaged or missing own material is refused, not opened without the layer.
- Fabrication records follow the closest library material, if the visitor chose one. "Records cover every film" is no longer said when a film has no known chemistry.
- The comparison page has a second link per coating that opens it with the index of its publication. Its sentence on thickness errors was corrected: all 17 measurements lie outside the range, two of them by less than the precision of the measurement.
- Cache keys: coating.js 20, coating.css 14, worker 7, processes.js 5, report.js 12, own 1, own-form 1, nu-tools 14.

**Review before publishing: faults found and fixed**

- Noisy tables were thinned to a few single noisy values (701 values became 5, n off by up to 0.02). They are now averaged in 120 groups, and the window says so.
- One value with k = 0 used the library's k. It now uses 0; without k the library's is used, as the window says.
- A mistyped first line was taken for a heading and dropped; columns in the order k, n or a dielectric function (e1, e2) were read as n and k; a k missing on some lines became 0. All are refused with a reason.
- Older: with more than three materials ticked, the design search used only three of them (highest n, second highest, lowest). It can now use all. Designs with up to three materials are unchanged.
- Older: several thick metal layers gave "NaN". They now reflect like one opaque layer, and T is 0.
- Older: a link with an unknown material, substrate or thickness opened without that layer, or on N-BK7. It is refused.
- The label of a design saved to an account no longer contains the name of an own substrate, because the account service can read labels.
- Nu chose SiO₂ with MgF₂ for ultraviolet bands, two films with almost the same index. It now adds the material whose index differs most: HfO₂ (ALD) for 255 to 285 nm. Nb₂O₅ is left out below 400 nm, because it absorbs there.
- Older, and the most misleading: the anti-reflection goal looks only at R. With MgF₂ and Nb₂O₅ at 255 to 285 nm it found R = 0.012 %, but the films absorb 68 % and only 32 % enters the substrate. The designer and the report now say so when absorption reaches 1 % in the band.

**Validation**

- 1500 random stacks with own materials, absorbing films, metals and substrates, 0 to 89°, s, p and unpolarised: a separate Python calculation with scattering matrices, which decodes the design links itself, agrees to 1e-14 in R and T.
- 80 damaged or extreme links in the designer and the report: a clear message or a valid result, no script errors.
- Engine checks: 32 of 32, nine new. Entering the index of each publication as one value gives the published comparison again to within 0.0001 points. A pasted table of a library film gives that film's reflectance to within 0.01 points.
- In Chrome at 1366 and 375 px: add, replace, reload, edit, remove, design, tolerance, report, damaged links and a name containing HTML. All 34 links of the comparison page open. Safari and Firefox not tested.

## 2026-12-23 — Coatings: calculated against measured

- New page `coating-validation.html`: 18 published coatings from 9 publications, calculated with the site's engine and compared with the reflectance or transmittance their authors measured. The results that disagree are shown too. Linked from Coatings, Work with me and the README.
- Rules, set before calculating: every layer thickness and the measured number must be in the full text; nothing is read from graphs; the library film is the one whose process is closest; nothing is fitted.
- Each coating is calculated with the library index, and with the index stated in the publication where there is one. Of the 15 coatings with both and a measured value, 12 are closer with the stated index.
- Largest miss: a two-pair TiO₂/SiO₂ mirror on silicon at 980 nm, 74.8 % with the library's evaporated TiO₂ (n = 2.08) against 83.0 % measured. With the thesis's index (2.28) it is 83.3 %; with the library's ALD TiO₂ (2.32) it is 83.5 %.
- All five ultraviolet coatings reflect more than calculated, by 0.3 to 1.3 points. The cause is not known.
- Left out, with the reason on the page: Szindler 2022 (its value for bare silicon is not plausible), the three-layer coatings of Marszałek 2014 (outside the library range), Alam 2023 (no measured number), protected silver (incomplete data).
- `coating-validation.json` holds the layers, the measured values and the results. `scripts/make_coating_validation.cjs` calculates them and writes the chart, table, layer list and sources of the page. PMMA (n = 1.49) is used only here; it is not a library substrate.
- `case.css` has cache key 3.

**Validation**

- A second program (`scripts/check_coating_validation.py`, Airy's recursion, reading the original database files) agrees on all 59 values to within 0.0001 percentage points. With the thesis's indices the engine repeats that thesis's own simulated mirrors to within 0.025 points.
- Engine checks: 23 of 23, one new (it recalculates the page). It fails if the page, its data file or its links no longer match the engine.
- Viewed in Chrome at 1366 and 375 px: no sideways scrolling and no console errors. Safari and Firefox not tested.
- The measured values come from the publications. No coating was made or measured for this page.

## 2026-12-23 — Coatings: clearer material notes, HfO₂ from 300 nm, corrected 355 nm comparison

- The optical constants of MgF₂, SiO₂, TiO₂, Ta₂O₅ and HfO₂ were compared with their sources and with other published films. No number in the library was wrong. Three notes were unclear:
  - `MgF2_film` is now labelled "MgF₂ (far-UV film)". It is a 44 nm film made for the far ultraviolet, not for visible coatings: n is 1.42 at 550 nm, where the crystal has 1.38.
  - `TiO2` (Sarkar 2019) now states the method given in the paper: electron-beam evaporation at 0.2 nm/s.
  - `HfO2` (Al-Kuhaili 2004) now says that it is a low-index film and that its source gives no absorption.
- `HfO2` is used from 300 nm (before: 250 nm). `make_coating_materials.py` has a `START` table for such limits.
- A design link, saved design or band outside the data now gets a message, and no result for the band. Before, the pages used the formula outside its range without saying so. This holds for every material, in the designer and the report.
- New library entry `HfO2_ALD`, "HfO₂ (ALD)": a 220 nm film grown by plasma-enhanced ALD at 100 °C on fused silica (Siefke et al. 2026, open access), used from 252 to 620 nm. The database lists k = 0 in this range; the paper reports negligible absorption down to 230 nm. It counts as HfO₂ in the fabrication records.
- The UV-C case study is calculated again with it, because it rested on the removed range:
  - The design is SiO₂ 57.3 / HfO₂ 13.2 nm (before: 57.0 / 13.9). Mean R 0.148 %, highest R 0.413 %, window transmission 99.60 %.
  - A four-layer SiO₂/HfO₂ stack reaches 99.75 % if HfO₂ absorbs nothing, but the two-layer design is better once k is above about 0.0002. It was not among the earlier candidates.
  - With an evaporated HfO₂ film that absorbs (Franta et al. 2015, k 0.007 to 0.009), the same layers give a mean R of 0.89 % and 96.76 % transmission; designed again, 0.20 % and 98.40 %. These data are used only for this comparison and are not in the library.
- Correction to the entry of 2026-12-14 on Alam et al. 2023: 1.93 (HfO₂) and 1.45 (SiO₂), listed in the paper's Table 4, are the values its text gives for 1064 nm. At 355 nm the text gives 2.01 and 1.47. With these, the published coating reflects 0.15 % per face at 355 nm and about 0.31 % for both faces (target below 0.35 %). The earlier explanation of the 405 nm minimum was wrong: with the paper's indices the calculated minimum is near 390 nm, not at 355 nm. The record, its design note and section 5 of the UV-C case study are corrected.
- `coating-engine.js` is version 1.3.1 (two helpers for the range check; the optics are unchanged). Cache keys: `coating-materials.json` 4, `coating-processes.json` 9, `coating-engine.js` 5, `coating-stack.js` 3, `coating.js` 19, `coating-worker.js` 6, `coating-report.js` 11, `coating-report.css` 4.

**Validation**

- Engine checks: 22 of 22 pass, three of them new (the HfO₂ range and its message; the Alam 2023 coating at 355 nm with both sets of indices; the link and main numbers of the UV-C case study). Fabrication records 8 of 8, Grid optics 13 of 13, accounts 14 of 14. `check-site.py` and `check-private-data.py` pass.
- In the browser, at 1366 and 375 px: the default design and its report, the published 355 nm design, the old UV-C links in the designer and the report, a mirror from 280 to 420 nm, and the case study. No console errors and no sideways scrolling.
- UV-C case study: the script first reproduced the published design and numbers with the old data. A second calculation (Airy's recursion in Python, reading the database files directly) agrees for all stacks on the page to within the rounding of the saved results.
- The Grid page does not load the coating materials file.
- These are calculations and comparisons with published values, not measurements.

## 2026-12-23 — Support section and Sponsor button

- Home has a section (`index.html#support`) that says what the goal is, where the money goes and that supporting is optional. Its button opens GitHub Sponsors. A link beside the title and the footer link on the other pages lead to this section.
- When the section comes into view (`website/support.js`), the layers of the mark open and light follows the drawn path twice. Pointing at the button opens them further. With `prefers-reduced-motion` nothing moves. The drawing is decorative, not a calculation.
- `.github/FUNDING.yml` adds the Sponsor button to the repository page.
- The sponsor page is still under review at GitHub, so the section says that the button leads to the GitHub profile for now. Remove `#support-pending` in `index.html` when the page opens.

## 2026-12-23 — Talking to Nu

- Nu can now be spoken to on Home, Studio, Coatings, Atlas and Research (`website/nu-chat.js`). Nu stands on the lower edge of the page, speaks in the same bubble as on Home, and the page stays visible.
- It is the same Nu everywhere. The drawing is shared (`website/nu-figure.js`); each page has a pose: a wave on Home, a helmet in the Studio, layers that drift apart in Coatings, a glowing sphere in the Atlas, glasses and a book in Research.
- Nu can add, change, move, copy, stack, scale, name and remove shapes in the Studio, build arrays, small sculptures and words (`website/nu-build.js`), load the examples and change the view. In Coatings it runs the design, refinement and tolerance of the page itself; in the Atlas it shows and compares spheres. It can also undo, open pages and papers, do several jobs from one sentence, and set a timer. This is a fixed list in `website/nu-tools.js`: every value is checked, each change can be undone, and the line with a tick or a cross reports what the page did. Nu cannot export, sign in, delete saved work or run code.
- Nu has eyes (`website/nu-eyes.js`). It understands colours (“an orange sphere”, “make it green”, “remove the blue one”), and comments on what is in the Studio: colour, shape, size, material, arrays and its own sculptures. It reads the list of shapes, not the picture. Colour is only paint, and Nu says so.
- For one sphere of a material in the Atlas, radius 5 to 300 nm, the comment includes a calculated fact: where in visible light (380 to 750 nm) the sphere scatters most, alone in air. It uses the Mie code and the optical constants of the Atlas. Other shapes get only a comparison of size, and no optical claim.
- Nu knows the four articles and two theses (`website/nu-papers.json`, `nu-papers.js`): 55 subjects, and for each work a simple version, why it matters, the method, the result, the limits, what comes next and the authors. Every answer names its source and links to the page in the PDF. Follow-up questions such as “simpler” or “how was it made?” use the last answer. For other words Nu searches an index of pages. The texts are summaries in new words; simulation and measurement are kept apart. `scripts/check-nu-papers.py` checks that each number is on the page named as its source; whether a sentence is a fair summary has to be read by a person.
- Nu asks when something important is missing: radius or diameter, or the period of an array.
- Physics answers and small calculations are written by hand in `website/nu-knowledge.js`. Sums are read letter by letter, never run as code. Refractive indices come from the measured tables of the Studio (`website/materials-data.json`), and only inside their range. Outside all this Nu says that it does not know.
- Small talk has its own file, `website/nu-smalltalk.js`: short, dry answers in street style. Letters decode from noise while Nu types; with reduced motion they appear at once. Serious subjects (a crisis, an accident, abuse, lasers and eyes, acids) are recognised first and answered in plain words, without jokes or effects.
- A message that looks like a password or a card number is hidden and not kept.
- Checked with about 350 sentences: right subject, nothing built or deleted by accident.
- Optional: desktop Chrome has a small language model that runs on the visitor's computer (`website/nu-mind.js`). Nu asks before Chrome downloads it. Its answers carry a warning, and it cannot clear a design. Tested with a stand-in, not yet with the real model.
- No server and no cost: nothing is sent anywhere.

## 2026-12-23 — Header on phones

- On phones around 375 px wide, the name "Elyvris" ran over "Studio" in the header: the five links and the account icon left too little room for it. Up to 420 px the shared header now shows the logo alone, as Atlas and Studio already did. The home page has fewer links there and keeps the name.
- The logo and name no longer shrink, and the compact link spacing starts at 480 px instead of 420 px. Cache key: `theme.css` 5.
- Measured in Chromium, signed out, on 13 pages from 320 to 760 px in steps of 5 px: no overlap in the shared header. On the smallest phones the link row in Studio scrolls sideways, as before. Safari and Firefox not tested.
- Nu starts closed on phones, on every visit, as the small ν button in the corner. It opens only when the button is tapped. The button is 44 px on touch screens, and the × that closes Nu moves to its left side when the window edge would cut it. On larger screens Nu still starts open. Cache key: `nu.js` 3.

## 2026-12-23 — Coatings: fabrication errors and design for yield

- Tolerance now tests a specification with two limits, the mean R and the highest R in the band (lowest R for a mirror), and reports the share of simulated runs that meet both. The second limit can be left empty.
- Three kinds of error, each normal: thickness of each layer, thickness of the whole run (for example a calibration error) and refractive index of each material. The panel also shows the share for each kind alone, so the one that costs the most is visible. The starting values (2 %, 1 %, 0.01) are examples, not measurements of a process.
- New "Design for yield": keeps the materials, their order and the number of layers, and changes the thicknesses so that more simulated runs meet the specification. It searches with one set of random errors and is measured with another. "Back to the earlier design" undoes it.
- New "Thinnest layer" in the set-up. When a design needs a layer below it, the designer compares leaving that layer out with holding it at the limit, and keeps the better one.
- The report gains the second limit, the two new errors, a table of each error alone and a table of angles from 0 to 60°.
- Example, the four-layer MgF₂/Ta₂O₅ coating on N-BK7 that the page opens with (420 to 680 nm, mean R at most 0.5 %, highest R at most 1 %, starting errors): 67.0 % of runs meet the specification. Designed for yield (114.3, 26.8, 43.4, 20.5 nm): 96.6 %. The price is a mean R of 0.284 % instead of 0.098 % with perfect layers. Shares from 200,000 runs of the independent calculation.
- Links made earlier open the same reports with the same numbers. New design links also carry the thinnest layer, the specification, the errors and the number of runs. `coating-engine.js` is version 1.3.0. Cache keys: `coating.js` 18, `coating.css` 13, `coating-engine.js` 4, `coating-chart.js` 4, `coating-worker.js` 5, `coating-report.js` 10, `coating-report.css` 3.

**Validation**

- `check-coating-engine.cjs`: 19 tests pass, 8 of them new. The error simulation agrees with a separate NumPy calculation (Rouard's recursion, its own random numbers, 40,000 runs, five cases; `make_coating_tolerance_reference.py`) within the statistics of the runs. Values from version 1.2 are pinned.
- An old report link gives the same summary, error budget and layer table as the live site. Fabrication records, Grid optics, account tests (14) and account browser checks (94), site structure and private-data scan: passed.
- Viewed in Chromium at 1366 and 375 px: no horizontal overflow, no console errors. Safari and Firefox not tested. The simulation is not compared with measured coatings.

## 2026-12-22 — Resonance types, redesigned

- The guide (`atlas.html#resonances`) is now built around one figure: the spectrum of a silicon sphere in air, calculated in the page. It stays in view while the text scrolls, and each section (magnetic dipole, electric dipole, quadrupoles, anapole, Kerker point) moves the wavelength. The far-field pattern and the share of each channel follow. The wavelength can also be dragged, stepped with the arrow keys or set from the wavelengths in the text.
- The anapole section uses a radius of 130 nm, because the stored labels place no anapole on the 100 nm sphere. The A and K marks are read from those labels.
- Channel colours now match the Atlas plots everywhere on the page. The Fano line shape has a control for q. The long table is split into resonances of a single sphere and those that need another structure, and reads as a list on phones. Citations link to their DOI.
- Corrected: |a1| at A for silicon radii of 115 to 185 nm is between 0.004 and 0.03 at the longest-wavelength A. The earlier text said 0.06 without that restriction; over all A marks in that range the largest value is 0.11.
- The guide now loads one data file, silicon in air. Cache keys: `atlas.js` 22, `atlas.css` 21, `atlas-guide.js` 3.

**Validation**

- `check-atlas-guide.mjs` (new) compares the numbers in the text with the calculation and the stored labels: 171 checks pass. The Mie and validation checks pass. Viewed in Chromium from 320 to 1440 px wide. Safari and Firefox not tested.

## 2026-12-22 — Atlas without interface sounds

- Removed the optional interface sounds from the Atlas page: the speaker button, the sound code in `website/atlas-fx.js` and its check (`website/scripts/check-atlas-sound.mjs`). The page no longer reads or writes the saved sound choice. The calculations and plots are unchanged.
- Raised the cache keys to `atlas.js` 21 and `atlas.css` 20.

## 2026-12-22 — Nu, a mascot on the home page

- Added Nu (`website/nu.js`), an animated character made from the three layers and the amber path of the Elyvris mark. The name is the Greek letter ν, the frequency of light. It walks along the tool images and the page lines, can be petted, dragged and thrown, and fetches a ball of light after a double-tap.
- It rests only where it hides no main text when such a place is free, stays below the header, and can be hidden (the browser remembers this; the privacy page says so). With `prefers-reduced-motion` it stands still.
- It greets by the clock of the visitor's own device (late, early, weekend), remembers past visits in the browser, offers a guided tour once, helps to choose a tool and makes a few remarks about what happens on the page. These are fixed rules, not a language model. All its lines and the page guide are in `website/nu-words.js`.
- Home page only. No library, no network requests. The movement is decorative, not a physical simulation.
- After the first release: Nu always starts on the right, and its speech bubble takes the side that hides the least text, so neither covers the page title.

## 2026-12-22 — Link previews and README screenshots

- The link preview image (`website/assets/brand/elyvris-social.png`) still showed the earlier hero drawing. It now shows the three tool images from the current home page. `docs/elyvris-social-preview.png` is the same file, for the repository's social preview, which can only be set in the repository settings.
- The home page's preview text no longer says that Atlas is in development. Studio, Coatings and Atlas now have a preview image when shared.
- Retook the README screenshots of Studio, Coatings, Atlas and Research from the live site.

## 2026-12-22 — Atlas link fixes

- A double-click on the map restored the earlier radius on screen but left the first click's radius in the link, so a copied link opened the wrong radius (seen: 102 nm on screen, 206 nm in the link). The link is now written again after the radius is restored.
- The address is written 250 ms after the controls rest, not on every slider step: browsers limit how often a page may rewrite its address (Safari refuses writes that come too fast), which could leave the link one value behind after a long drag. The Prediction link updates at once; a delayed write is skipped if Multipoles or Resonances is open by then.
- Raised the `atlas.js` cache key to 20.

**Validation**

- Site structure and links, private-data scan, Node checks, Studio browser checks: passed. In Chromium: Atlas Mie, validation and sound checks pass; the link holds the restored radius after a double-click and the last value after 300 fast slider steps; `#multipoles` stays in the address; copied links and the TiO₂ case study button reopen the right sphere; no console errors. Safari not tested.

## 2026-12-21 — PyPI link for the Python package

- Linked the elyvris-multipoles 0.1.0 release on PyPI from the [Atlas analysis panel](https://diogo-poeta.github.io/elyvris/atlas.html#multipoles).
- Preview at desktop width and 375 px: the three links fit on one row, no console errors.

## 2026-12-16 — Account exports and encrypted project storage

- Combined the company account changes with the feedback links and sitemap on main.
- Added session and second-factor checks to file exports, copy controls and the report print button. Visitors can continue working locally.
- Added browser encryption for personal and company saves, including imported notes. Clarified administrator visibility and recovery limits in the privacy notice. Account login and GitHub stars are independent.
- Registered the GitHub OAuth application. Production provider configuration and a live round trip are separate release steps. Browser tests use an isolated mock.

## 2026-12-16 — Feedback form, a section for companies and a sitemap

- Feedback: a new "Feedback" issue form (`.github/ISSUE_TEMPLATE/feedback.yml`, label `feedback`) and a footer line on the main pages: "Free and open. Send feedback · Star it on GitHub". The README asks for feedback and a star near the top. The issue chooser links "Work with me" for companies.
- Companies: a "For companies" section in the README pointing to `services.html`.
- Published the page list in `website/sitemap.xml` for indexing.

**Validation**

- Site structure and links, private-data scan: passed. The Node and Studio checks run on GitHub.

## 2026-12-16 — Business accounts, and the live accounts project

- Provisioned the Supabase project `elyvris-accounts` in Frankfurt (organisation "Elyvris", free plan; the Grid project unchanged) and the Turnstile widget "Elyvris accounts" for `diogo-poeta.github.io`. Only the widget's public site key was read; its secret stays in Cloudflare.
- Database (`supabase/migrations/20261216*`): companies with owner, admin, member and viewer roles; invitations whose secret is shown once and stored only as a SHA-256 hash, valid 7 days, once, and only for the invited confirmed email; company work next to private work; optional two-factor per company; a company never loses its last owner; deleting an account keeps the work it saved in companies and deletes companies where nobody else is left. All company rows are created through three database functions, never inserted directly.
- Site: a Companies section on the account page (create, profile, members and roles, invitation links with Copy, open invitations, leave, delete with the name typed); the invitation secret travels in the address fragment and is removed from the address at once; tools' "Save to account" asks "My work" or a company; "From account" and the saved-work list say where each item lives; "Download my data" includes companies.
- Updated `account-config.js` and the content security policies of the five account-enabled pages.

**Validation**

- SQL, local throwaway PostgreSQL: 56 tests (22 personal, 34 company), including a test that pins each role's exact table privileges. Deliberately broken versions of the company rules (invite for anyone, viewers writing, no last-owner rule, members list open, company two-factor ignored, invitations reusable or never expiring, no 10-company limit, last owner deleting their account, members deleting any item, the 500-item limit) were each caught.
- SQL, live project: both suites ran inside a rolled-back transaction and passed, leaving no rows. The first live run failed: Supabase grants all privileges on new tables to `authenticated`, which the migrations had not revoked, so invitation hashes were readable by company admins and `TRUNCATE` was granted. Fixed with `20261216000200_exact_grants.sql`; the local stand-in now copies Supabase's default grants so the local run reproduces it. Supabase security advisor: the one real finding fixed; eight expected warnings explained in the design.
- `check-accounts.cjs`: 11 tests, including companies with the real client against the mock. `check-accounts-ui.mjs`: 55 checks in Chromium, including creating a company, an invitation link opened in a second browser, sign-up and joining with the invited address, the secret leaving the address and never sent in a request, and a design saved from Coatings into the company and seen by the owner. Companies section at 1280 and 390 px: no overflow.
- Live provider sign-in, email confirmation and Turnstile remained untested in this run. The browser checks used a mock.

## 2026-12-16 — Metal films, a page of simulation images

- New page `metal-films.html` with `case.css` and a small `metal-films.css`: the transmission spectrum, then the lithography test mask, grid convergence, electromagnetic field maps and transmission maps, each with its tool and a caption. It was first drafted as a section of the old Research page; after that page was redesigned it became a page of its own.
- The "in development" entry on Research now links to it by its title. It is not a PDF, so it is not an `a.paper` link and `research-reader.js` is unchanged. `papers.css` cache key 6.
- The images (`assets/research/`) are drawn outside this repository from finished calculations, in the theme's colours. All values are calculated; the mask has not been fabricated. The page says both.

**Validation**

- Site structure and links, private-data scan: passed. Preview at 1280, 375 and 320 px: no horizontal overflow, no console errors. The Research list still has its six works.
- Node and Studio checks were left to deployment CI for this change.

## 2026-12-16 — Python package on the Atlas page

- Linked the Python package from Atlas at `atlas.html#multipoles` for analysis of fields from non-spherical particles.
- Paired the internal field with the dipole spectrum. A minimum alone cannot distinguish weak excitation from cancellation in the electric-dipole channel.
- Both drawings are static inline SVG of a calculation with exact Mie fields and the package's toroidal split: a sphere in air, radius 102 nm, refractive index 4. p and T are equal at 548 nm with opposite phase (the split is an approximation, 7 % error here); the exact electric dipole is zero at 550 nm. The electric-dipole part of the field (Mie order 1) is up to 2.4 times the incoming field inside, and its scattered part is below 0.3 % of it outside. The anapole mark uses the cyan of the map's anapole points. `atlas.css` cache key 13.
- The README has a short Python package section.

**Validation**

- Site structure and links, private-data scan: passed. Chromium at 1440, 1100, 1000, 768, 390 and 320 px: the panel follows the spectrum, labels and optical constants at every size, no horizontal overflow, no console errors, no chart text past the edge of the drawing. Both GitHub links open without signing in.

## 2026-12-16 — Accounts merged and deployed

- Account changes merged from `materials-processes` after CI passed (`9a28d65`).

**Validation**

- CI on the pull request: every step passed, including the two new account steps. `check_accounts_sql.py` ran on GitHub's Ubuntu runner (PostgreSQL is installed there) and passed all 22 tests instead of skipping; `check-accounts.cjs` passed 10 tests.
- Deploy of the merge commit: checks, build and deploy passed.
- Live site, checked in Chromium: `account.html`, `privacy.html` and `vendor/supabase.js` load, and the published client is byte-for-byte the pinned file. With no accounts project set yet (`account-config.js` is empty), the home page, Studio, Coatings and Atlas show no sign-in link and no account buttons, make no request to an accounts service and show no page errors; the account page says accounts are not open yet.
- The remaining deployment steps were provider setup, a privacy contact and a sending domain.

## 2026-12-15 — Optional accounts (Google, GitHub, email and password)

- Initial account design (`docs/ACCOUNTS-DESIGN.md`) used Supabase Auth in a new project in the EU (Frankfurt), separate from the Grid's invitation-only project; Cloudflare Turnstile as the CAPTCHA.
- `account.html`: sign in or create an account with Google, GitHub (OAuth with PKCE) or email and password (confirmation by email, at least 12 characters, generic error messages); forgotten password; optional two-factor (TOTP); sign out, or sign out everywhere; ways to sign in; saved work (open, rename, delete); download my data; delete my account (needs a sign-in under 10 minutes old). The page refuses to work inside another site's frame.
- Saving is opt-in: signing in sends nothing. After "Save my work to my Elyvris account" is turned on, Studio, Coatings, Atlas and Notes show "Save to account" and "From account"; only what is saved with them is sent. The first time, the page offers to copy the Studio project and notes kept in this browser (they also stay there). Signed-out visitors see only a "Sign in" link in the header; the tools are unchanged and download nothing new beyond a few kB.
- Database: `saved_work` and `account_settings`, with forced Row Level Security on both (each person only their own rows, nothing for anon), the opt-in and two-factor enforced by restrictive policies, at most 500 items of 1 MB each, revisions against overwriting a change made on another device.
- The official supabase-js (2.119.2, MIT) is kept in `website/vendor/`, pinned by hash and loaded with an integrity check, from the site itself. The session is kept in sessionStorage (or localStorage with "Keep me signed in"), never in cookies.
- Documented optional saving in the README, Studio help and privacy notice. Updated `SECURITY.md` to cover accounts.
- Sign-in stayed hidden pending provider configuration.

**Validation**

- `check_accounts_sql.py` (new, in CI): the migration and 22 SQL tests on a throwaway PostgreSQL 16 with a stand-in for Supabase's auth schema: anon reaches nothing, A cannot read, change, take or delete B's rows, saving needs the opt-in, a two-factor account needs aal2, 1 MB and 500 items, revisions, deletion. Four deliberately broken versions of the migration were each caught.
- `check-accounts.cjs` (new, in CI): return pages (13 hostile forms), password rule, email links, local-work import, error wording, the pinned client file and its integrity hash, no secrets in the config, no HTML from outside data; and the real vendored client against the mock: PKCE with S256, a stolen code is useless, sign-up and confirmation, opt-in, conflicts, repeated import, another person's access, two-factor, deletion. 10 tests passed.
- `check-accounts-ui.mjs` (new, by hand, Node Playwright): the real pages in Chromium against the mock, 43 checks passed, including no request to the account service and no client download for signed-out visitors, no cookies, sessionStorage only, save and open in Studio, Coatings and Atlas, export, two-factor at sign-in, GitHub sign-in, an outside return address ignored, the frame guard, and no overflow at 390 px on six pages. It found that hidden elements on the account page still showed (the theme's `display` rules won over `hidden`); fixed and now checked.
- Site structure and links (with new rules on the pages' security policies), private-data scan (with Google and Turnstile secret patterns), Grid optics, coating engine and fabrication records, Studio browser checks (code 11, py 578, gds 11, ui 104): passed.
- Not run: `check-studio-notes.py` (needs Python Playwright). Not tested: anything against the real Supabase project, Google, GitHub, Turnstile or email, which do not exist yet; Notes saving to the account in the browser (covered only by the import path and the shared widget); Safari and Firefox.

## 2026-12-14 — Shareable links in the Atlas

- `atlas.js` keeps the choice in the address, like the coating designer: `#d={"p":…,"m":…,"r":…}` for sphere A's dataset, medium and radius, plus `"bp"` and `"bm"` when sphere B is compared. The address updates as the material, medium, radius or sphere B changes, so the address bar is always a link to what is on screen.
- On load (and when a new link is pasted into an open page) every value is checked against the Atlas index and the 5 to 300 nm radius range; anything unknown or malformed is ignored and the defaults apply. Browsers that refuse to update the address (Safari limits how often) keep working.
- The TiO₂ case study's button now opens TiO₂ (Jolivet 2023) in air at 102 nm directly. `check-site.py` accepts `#d=` links to `atlas.html`. `atlas.js` cache key 12.

**Validation**

- In Chromium: the case-study link opens the right material, medium and radius; changing the radius and adding sphere B update the address; reopening that address restores both spheres; a pasted link switches the open page; unknown datasets, an out-of-range radius and malformed JSON fall back to the defaults; a plain visit is unchanged. No console errors. Atlas Mie check against stored Atlas points: 120 cases passed (worst relative Q error 2.5e-14). Site structure and links, private-data scan: passed.

## 2026-12-14 — TiO₂ anapole case study page

- New page `case-tio2-anapole.html`, sharing `case.css` with the first case study: three key figures, the problem, the design (Atlas anapole line, the multipole chart, larger spheres), four checks (independent Mie calculation, size tolerance, film-index tolerance, the 2024 Optics Letters design), what a client receives with the limits, and the sources.
- The chart is static inline SVG drawn from the Atlas Mie engine: total scattering, electric dipole (amber), electric quadrupole and, in grey, the magnetic dipole and quadrupole, with the anapole and the absorbing range marked. `case.css` gains the line styles for it and keeps the series names readable on phones (cache key 2, also on the UV-C case study page).
- The Atlas has no deep links, so the page tells the reader which material, medium and radius to choose.
- Work with me lists the new case study under the first one.

**Validation**

- Site structure and links, private-data scan: passed. Chromium at 1440, 390 and 320 px: no horizontal overflow, no console errors, no chart text past the edge of the drawing.

## 2026-12-14 — UV-C coating case study page

- New page `case-uvc-coating.html` with `case.css`: the plain-language result and three key figures, then the problem, the design (candidates compared, the spectrum chart, angles, window transmission), five checks (independent calculation, thickness tolerance, fabrication records, HfO₂ absorption, reproduction of the Alam et al. 2023 coating), what a client receives with the limits, and the sources.
- The chart is static inline SVG drawn from the engine's results (design line, band of 80 % of 400 simulated runs, 0.5 % target), coloured with theme tokens; no script. On phones its labels are drawn larger and the axis titles are left to the caption.
- "Open this design in the coating designer" and "Open its report" carry the design in the link (`#d=`), so a visitor can check every number; the designer shows the same mean (0.146 %), highest (0.408 %) and bare (3.98 %) reflectance.
- The Work with me page links to the case study above its publication list (`services.css` key 3).
- `check-site.py` now accepts `#d=` design links to `coating.html` and `coating-report.html`; they carry a design, not an anchor.

**Validation**

- Site structure and links (216), private-data scan: passed. Chromium at 1440, 390 and 320 px: no horizontal overflow, no console errors; the design link loads the stack and the figures above.

## 2026-12-14 — Alam et al. 2023 record read in full

- Updated the fabrication records for Alam et al., Coatings 13, 278 (2023), using the full paper.
- `coating-processes.json`, record `alam2023-hfo2-sio2`: evidence raised from "abstract" to "full text". The substrate is now fused silica (it was "not stated"), the layers are the paper's four-layer anti-reflection stack from the substrate up (HfO₂, SiO₂, HfO₂, SiO₂), and the record gains the temperature (100 °C), the reactor, the precursors, the paper's results at 355 nm and its HfO₂ absorption edge (near 230 nm). `checked` stays false: only the maintainer sets it.
- The record now carries a design, so the designer's Published menu offers "UV anti-reflection at 355 nm, 4 layers". Its note says that the designer's SiO₂ and HfO₂ constants are denser films than the paper's PEALD films (n about 1.49 and 1.96 against 1.45 and 1.93 at 355 nm), so the loaded design's minimum lands near 405 nm: the paper's coating needs its own constants. The 345 to 365 nm band is chosen around the paper's 355 nm design wavelength.
- With this record, both interfaces of an SiO₂ on HfO₂ coating on fused silica match as "direct" evidence.
- Cache keys raised: `coating-processes.json` 7, `coating.js` 13, `coating-report.js` 7.

**Validation**

- Fabrication records and coating engine checks, site structure and links, private-data scan: passed. Chromium: the Published menu lists the new design, loading it shows its note, no console errors.

## 2026-12-14 — Work with me page

- New page `services.html` with `services.css`, in the shared design: four services (thin-film coating design, nanostructure and metasurface layouts, Mie resonance analysis, courses and workshops), each with what the client receives; four steps (problem, call and written quote, work, delivery); who the client works with; and a quote request.
- The revised page leads with "Ultraviolet optics, designed and checked", explains why the ultraviolet is hard (few clear materials, film constants depend on deposition, thickness errors cost more at short wavelengths), and offers four services: ultraviolet coatings from 250 to 400 nm (the coating designer's data range), ALD oxide films for UV and nonlinear optics, ultraviolet nanostructures and resonances, and VUV and photoionization feasibility studies. Training is one line. A new section lists the five publications behind the offer, linked to the research page.
- Contact goes through LinkedIn, the public profile already linked in every footer. No email address is published. Projects are quoted individually; no prices are shown.
- The page states what is not offered (fabrication and measurement) and that the tools, the code and the research stay free.
- A "Work with me" link is the first item in the footer links of Home, Studio, Atlas, Coatings and Research. The header is unchanged.

**Validation**

- Site structure and links, private-data scan: passed. Chromium at 1440, 390 and 320 px: no horizontal overflow, no console errors.

## 2026-12-10 — Cleanroom feasibility removed from Studio

- The button in the Studio header and the dialog it opened are gone: `studio-intro.js` and `studio-intro.css` are deleted and no longer loaded by `studio.html`. The Studio header now holds only Notes.
- The Studio browser check no longer opens the dialog, and the Notes check no longer looks for its button. The Studio offline cache is renamed (`elyvris-studio-v6`) so an installed copy drops the old files.

**Validation**

- Site structure and links, private-data scan: passed. Studio browser checks: passed (code 11, py 578, gds 11, ui 104). Studio at 1440 and 390 px: no overflow, no console errors. Not run: `check-studio-notes.py`, which needs Python Playwright (not installed here).

## 2026-12-10 — GitHub page and a steadier deploy

- Deploy failures: after PR 20 and PR 22 the Pages deploy failed with "No artifacts named github-pages". The upload had succeeded; deploy-pages asked for the artifact 0.36 s after it was finalized and the list was still empty. `pages.yml` now packs the files in a separate `build` job and deploys in a `deploy` job that waits for it, as GitHub's own Pages templates do. This leaves more time for the artifact to appear and lets a failed deploy be re-run alone without uploading a second artifact. Whether it removes the failure completely can only be seen over the next deploys.
- The logo file's comment still named the removed site tour; corrected.
- README: a new banner (the hero scene from the home page with the name and one line), links to each tool, a picture of the four tools as they look now, and a short section for each tool, including the Atlas explorer, which was missing. The motto "Light, unfolded." is gone. A "Run it locally" section. The old overview picture (with the motto and outdated screenshots) and an unused Studio picture are removed.
- Link previews: the site's preview image (`assets/brand/elyvris-social.png`) said "Layered optics. In development."; it now shows the name, one line and the hero scene. The same picture is in `docs/elyvris-social-preview.png` for the repository's social preview, which can only be set in the repository settings.
- `CITATION.cff`: the abstract now describes Coatings and the Atlas explorer as well as Studio. The preferred citation (Elyvris Studio 0.1.0 on Zenodo) is unchanged.

**Validation**

- Site structure and links, private-data scan: passed. The README was rendered locally to check the layout; badges from shields.io and Zenodo could not be loaded here.

## 2026-12-10 — Hero animation refined

- Coatings: the beam now visibly lands on the top face, crosses the films (each interface glows as it passes) and leaves through the bottom towards Atlas. A clearer reflected ray leaves the top face, and a soft glow marks where the light lands.
- Atlas: the outlined lobes and the two rings are replaced by two soft glows along the beam (forwards and back, as a small sphere scatters) and a single wavefront that grows and fades.
- Research: the page is larger and plainer. The light opens into a spectrum strip under the title, which lights from the left, and below it a measured curve with two resonances draws itself on clean axes. The spectrum no longer crosses the plot.
- Flow: the beam now fades in out of the dark inside the scene, at a shallower angle, instead of starting at the header line. The four tools sit a little closer together.

**Validation**

- Chromium at 1440 × 900, 1333 × 630, 390 px and with reduced motion: no overflow, no console errors on any page. Site structure and links, private-data scan: passed. Not checked: Safari and Firefox.

## 2026-12-10 — A plainer home hero

- Removed the video tour and Explore button.
- The hero is now the eyebrow, the name and one paragraph: "Optics and photonics tools that run in your browser. Build nanostructures and export simulation code, design thin-film coatings from measured optical constants, and map the resonances of small spheres. Alongside them, the published research, free to read in full." Each clause matches what its door says. The page description for search and link previews says the same. The paragraph is a little larger (18 px).
- The tour dialog, `tour.js` and its styles are removed. The scene uses more of the hero's height on wide screens, so on laptops each tool keeps its short line of what it does.

**Validation**

- Chromium at 1440 × 900, 1333 × 630 and 390 px: no overflow, no console errors. Site structure and links, private-data scan: passed.

## 2026-12-10 — Home without the intro, and a hero that shows every tool

- Removed the session intro to reduce the time to first interaction.
- The intro is gone (`intro-loader.css` and `intro-loader.js` removed); the home page shows at once.
- The new hero scene (`home-scene.js`, canvas) is one beam of light that runs through the four tools, in the order of the doors and zigzagging down as the beam in the mark does: 01 Studio, a metasurface of nine pillars that sends out wavefronts and steers the beam on; 02 Coatings, a thin-film stack on a substrate whose top face shimmers with interference colour and which reflects a little of the light; 03 Atlas, a nanosphere that resonates and scatters the light in two lobes (forwards and back, as a small sphere does) with wavefronts leaving it; 04 Research, a page on which the light unfolds into a spectrum and a measured curve with two resonances draws itself. Each tool is named, with a short line on what it does on wide screens.
- A pulse of light runs down the path every 7 s and wakes each tool in turn; the first leaves at once and draws the beam in about 2.4 s. The pointer shifts the scene slightly. About 30 frames a second, paused off screen or in a hidden tab; with reduced motion, one still frame with every tool partly lit.

**Validation**

- Chromium at 1440 × 900, 1333 × 630 and 390 px: no overflow, no console errors; drawing a frame takes about 0.6 ms (95th percentile 0.9 ms), no long tasks. Reduced motion: a single frame.
- Site structure and links, private-data scan: passed. Not checked: Safari and Firefox.

## 2026-12-10 — Faster pages

- Measured first (Chromium, cold cache, plain and with a simulated 4G connection). The files are small and arrive quickly (first paint 0.1 to 0.6 s), but each page then spent 1.1 to 1.8 s animating its panels in, and up to 2.4 s on 4G. That wait, not the download, was the slowness.
- Entrances are shorter everywhere: a shared `--enter` time of 0.36 s (from 0.6 to 0.7 s), half the stagger between panels, 8 px of rise instead of 12 to 14 px. The Research beam draws in 0.6 s instead of 1.75 s; choosing a work, the reader and the home tour open in about 0.25 to 0.3 s. The home intro (once per session) lasts about 0.55 s instead of 0.95 s. The look and the motion are the same, only quicker.
- Coatings: both data files are requested from the page head and download together (they were fetched one after the other, after the scripts); the chart's opening move takes 0.45 s instead of 0.7 s and the layer drawing grows in at most about 0.6 s.
- Chrome and Edge prepare a tool's page while the pointer rests on a link to it (speculation rules, `prerender` with moderate eagerness), so it opens at once. Only Studio, Atlas, Coatings, Research and Notes are prepared: the home page would mark its intro as seen, and the Grid signs in. The pages' security policy allows only these inline rules (`'inline-speculation-rules'`), not inline scripts. Other browsers ignore them.
- `theme.js` now has the same address on every page, so the browser keeps one copy. Cache keys raised for every changed file.
- Research: the page itself downloads no PDF (seven requests, about 74 kB; the preview is a 15 kB image). A PDF downloads only when it is opened, and five of the six (2.9 to 9.2 MB) were not arranged for the web, so the viewer needed the whole file before showing page 1. They are now linearized ("fast web view", as the MSc thesis already was): the first page comes first and the rest can follow in pieces. Content is unchanged: same pages, text, metadata and first-page image, size within 15 kB.

**Validation**

- Time until a page has finished arriving (local, cold cache): home 1.53 to 0.82 s, Studio 1.55 to 0.72 s, Atlas 1.11 to 0.52 s, Coatings 1.28 to 0.77 s, Research 1.83 to 0.67 s, Notes 1.10 to 0.69 s. Coatings on 4G: chart shown at 0.95 s instead of 1.4 s.
- The prerender rules are accepted and match the tool links; Chrome queued the pages on hover. The prerender itself could not be confirmed in the test browser (automated Chromium refuses it), so its effect on a real visit is unmeasured.
- No console errors on any page. Site structure and links, private-data scan, Studio browser checks, Atlas Mie, validation and sound, coating engine and fabrication records, grid optics: passed.

## 2026-12-10 — Research page redesign

- On windows at least 1001 px wide the page is now one room in the same panel style: the works on the left (the beam timeline, more compact, scrolling inside its panel under a "Works" bar) and the chosen work on the right, with its first page, venue, title, citation, role, funding, Read, the journal page or thesis record, Copy citation and the licence notice. The newest work, the PhD thesis, is chosen when the page opens. On windows at least 560 px tall the room fills the window under the title.
- A click chooses a work and the right side changes with a short slide; a second click on the chosen work, or Read, opens the PDF in the existing full-screen reader. The arrow keys move the choice through the list. Closing the reader returns to Read. A link to a work (research.html#ol-2024) chooses and opens it and keeps the page at the top, with only the list scrolled to the work.
- The first pages (`assets/papers/`, WebP, 640 px wide, about 345 KB for all six) were drawn from the PDFs already on the site. The MSc PDF opens on its cover spread, so only the front cover was kept.
- Windows from 760 to 1000 px, phones, browsers without a PDF viewer and pages without JavaScript keep the previous layout and behaviour: the timeline, where a click opens the reader or the PDF. With reduced motion nothing slides.
- `papers.css` cache key raised to 4, `research-reader.js` to 3.

**Validation**

- Chromium at 1333 × 630, 1440 × 900 and 1920 × 1080: the room fits the window and nothing overflows. At 390 px the phone timeline is unchanged.
- Choosing, the second click, Read, closing the reader (Esc and the button), the arrow keys, Copy citation and the deep links behave as described. Headless Chromium has no PDF viewer, so the reader was checked with one simulated; without it the works stay plain links to the PDFs, as designed.
- 1000 px: no room, a click opens the reader. Reduced motion: no running animations. Without JavaScript the previous layout shows.
- Site structure and links (172) and the private-data scan passed.
- Not checked: Safari and Firefox.

## 2026-12-10 — Scroll bars that show

- The Studio inspector scrollbar had too little contrast against the panel.
- `theme.css` now gives every scroll bar on the site a violet thumb (the mark's violet at 65 %) on a faint light track, for Firefox and Chrome (`scrollbar-color`) and for Safari (`::-webkit-scrollbar`, brighter on hover). Violet, not white: white would compete with the text, and amber is kept for actions and data. The per-page grey overrides were removed; inner boxes stay thin.
- Boxes that scroll inside the page (Studio inspector and scene list, Atlas side column and labels list) fade at their foot while more is below (`.scroll-more`). The fade follows the box's own scrolling and disappears at the end; it takes no space and is never shown when nothing is hidden. Coatings already has its pinned Design bar there. Browsers without scroll-driven animations (Firefox) show only the coloured bar.
- `theme.css` cache key raised to 3 on every page.

**Validation**

- Chromium with visible scroll bars: violet thumbs on the inspector and the scene list; fade shown at the top of the scroll and gone at the end. Site structure and links, private-data scan, Studio browser checks: passed.
- Not checked: Safari and Firefox.

## 2026-12-10 — Studio, Atlas and Coatings fit a laptop screen

- Each page now has a first screen (`.screen-1`) and a second part (`.screen-2`). On windows at least 1001 px wide and 560 px tall, the first screen is exactly the window's height under the header (at most 1080 px): the title, then the controls and the display side by side. The controls scroll inside their own column when they are taller; the display takes the height that is left. Smaller windows and phones keep the normal page flow.
- Studio: shape inspector and viewport on the first screen (the inspector scrolls under its title bar; the viewport's toolbar stays visible); code editor and help below. On laptop heights the title row is shorter and the quick start is one line.
- Atlas: sphere inputs and a new "Map key" panel (the map's colour legend and label switches, moved out of the map panel) beside the resonance map, which fills its box (`atlas.js` sizes the map to it and redraws when the window's height changes). The scattering drawing and readout moved to the second part, beside the spectrum it follows; the optical constants beside the labels. On laptop heights the title, method line and kicker share one row. Phone order: inputs, map, key, drawing, spectrum, labels, optical constants, notes, validation.
- Coatings: set up beside the reflectance chart, which fills its box (`coating-chart.js` takes a height); the layer count, Design and the status stay at the foot of the set-up while it scrolls. Layers, tolerance, export and fabrication below. The report page draws as before.
- Scrolling (`screens.js`, `screens.css`): one wheel or touchpad movement down from the first screen glides (650 ms, ease in and out) to the second part, which lands just under the header; one movement up from the top of the second part glides back. Inside the second part the page scrolls normally. A wheel over something that scrolls by itself (a column, a list, the code box), or over the Studio's 3D view while it zooms, scrolls that instead. As the second part arrives it rises in and the first screen settles back slightly (scroll-driven animations, where the browser has them). A small label at the foot of the first screen names the part below and links to it. Keyboard, touch and scroll bars are not changed. With reduced motion there is no glide and nothing animates. Built-in CSS scroll snapping was tried first: in Chromium one wheel step snapped back to the top, so it was not kept.

**Validation**

- Chromium at 1333 × 630, 1440 × 900 and 1920 × 1080: the first screen ends at the window's bottom edge on all three pages; one wheel step down puts the second part 76 px from the top (under the header), one step up returns to the top; a fast burst of small steps lands in the same place. A wheel over the inspector, the Atlas side column or the set-up scrolls them and not the page. Map hover and click, Design and chart hover, adding a shape: work. Phones (390 px) and 1000 px: no overflow, order as above. Reduced motion: no glide, no running animations. Site structure and links, private-data scan, Studio browser checks, Atlas Mie, validation and sound, coating engine and fabrication records, grid optics: passed.
- Not checked: Safari and Firefox (Firefox has no scroll-driven animations by default, so there the second part simply appears), and real touchpads (tested with synthetic wheel events).

## 2026-12-10 — Studio page redesign

- Layout: the Shape inspector is now first in the page and sits in the left column, the viewport in the right column, the code editor across the page below. On screens narrower than 900 px the viewport comes first, then the inspector, then the code.
- The panels and "How it works" share the Coatings and Atlas panel look (a faint light at the top) and fade up in turn when the page opens. The quick start cards lift on hover and their drawings move: the pillars rise, the code brackets open, the new shape's marker turns. The seven add-shape buttons fill their rows (four, then three wider) instead of leaving an empty slot, and their icons lift on hover.
- With reduced motion nothing animates.

**Validation**

- Chromium at 1440 and 390 px: no page errors, no horizontal overflow; reduced motion leaves no running animations. Studio browser checks (code, Python reader, GDS, UI), site structure and links, private-data scan: passed.
- Not checked: Safari and Firefox.

## 2026-12-10 — Atlas page redesign

- Layout: the sphere's inputs, a new drawing with the readout, and the optical constants sit in a side column; the resonance map, the spectrum and the labels in the main column, so the map is visible on arrival. Notes and validation run across the page. On a phone: inputs, drawing, map, spectrum, labels, optical constants.
- New drawing (`atlas-sphere.js`): the sphere and the wavelength of the light to one scale (0.2 px per nm), the wave in its approximate colour (named ultraviolet or infrared outside 380 to 780 nm), and around the sphere its exact far-field pattern in the plane of E and k, |S2(θ)|² from the Mie coefficients of `atlas-mie.js` (Bohren & Huffman eq. 4.74). Checked against the small-sphere limit, cos²θ (0.4996 at 45°, 0 at 90° for r = 10 nm, n = 1.5). It shows the strongest scattering, or the wavelength under the pointer on the spectrum; its colour is the strongest multipole there. The wave travels and rings leave the sphere, brighter when it scatters more; with reduced motion nothing moves.
- The map legend and the curve list became rows of chips under their plots (the separate legend and curves panels were mostly empty space). Sphere B moved into the input panel and opens when ticked. The long map and spectrum captions, with their sources, are under "Caption and sources". The header is shorter: the introduction paragraph is gone, the statement that everything is simulation, not measurement, stays.

**Validation**

- Chromium at 1440 and 390 px: no page errors, no horizontal overflow; hover on the spectrum updates the drawing; radius 300 nm and sphere B; reduced motion leaves no running animations. Site structure and links, private-data scan, Atlas Mie and validation tests: passed.
- Not checked: Safari and Firefox.

## 2026-12-10 — Coating designer page redesign

- A cross-section of the stack (`coating-stack.js`) sits beside the layer table: air, each layer to scale (at least 7 units so thin layers show), shaded by its index, the substrate, and the light. The incoming beam bends through every layer by Snell's law; the reflected beam's brightness follows the mean R in the band and is labelled with it; the beam into the substrate follows the mean T. At normal incidence the beams are drawn at 14° so the incoming and reflected beams can both be seen. Each interface carries the fabrication evidence dot (reported, same stack, other surfaces, no record). Hovering a layer in the drawing, a table row or a fabrication item highlights the same layer in the others; clicking a layer focuses its thickness.
- The chart gains band edges, light under the design curve, a soft glow, and a crosshair with points on both curves. A new or edited design animates: the curve moves from the old spectrum to the new one at a fixed scale, and the drawing reshapes (same layer count) or grows from the substrate. The page opens on the bare substrate and brings the reflection down. Designing shows a sweep across the chart and a shimmering button. These effects are options of `coating-chart.js`; the report does not use them and looks as before.
- Materials are toggle chips with n at the band centre; a material without data for the band is dimmed with its data range in the tooltip. The figures add context (how many times below bare, number of layers). Export shows the stack as text. The fabrication list uses two or three columns on wide screens.
- Layout: set up on the left (kept in view on screens tall enough to show all of it), results on the right, tolerance and export side by side, fabrication across the page. On a phone the chart comes first. The table headers are now n and λ/4, with full names in tooltips.
- With reduced motion nothing animates: no curve or drawing transitions, no flowing beams.

**Validation**

- Chromium at 1440 and 390 px: no page errors, no horizontal overflow; frames during the opening animation, layer hover, chart crosshair, a 12-layer mirror at 45° while designing and after; reduced motion leaves no running animations. The report page draws as before. Site structure and links, private-data scan, coating engine and fabrication records tests: passed.
- Not checked: Safari and Firefox. The chips use CSS `:has()` and the layout uses container queries.

## 2026-12-10 — Door drawings that show what each tool does

- Redrew the tool previews while preserving motion and hover behaviour.
- Studio: the pillar metasurface in 3D flows into a code panel that types the gdsfactory layout, then the Meep geometry, switching tabs (layout.py, sim.py).
- Coatings: the designer's default anti-reflection coating is deposited layer by layer on N-BK7. The reflectance shown at each stage is computed by the coating engine for the partly grown stack (it rises to about 25 % half way, then falls to near zero), and the reflected beam fades with it. Each interface gets the mark the designer would give it from the fabrication records: a check for Ta₂O₅ on N-BK7 (reported in one stack), a ring where the film is only reported on other surfaces.
- Atlas: a resonance map of wavelength against radius for a sphere with n = 3.5 in air, computed with `atlas-mie.js` and embedded as a 94 × 44 px PNG, with the magnetic and electric dipole ridges. A cursor sweeps the radius from 60 to 140 nm; the spectrum beside it (total, MD, ED) is the exact Mie spectrum at 17 radii, interpolated between them; a sphere grows with the radius.
- Research: light at ω enters a TiO₂ membrane and its third harmonic 3ω leaves, the subject of the thesis and the 2026 OME paper, beside a paper whose figure draws itself.
- Grid: what it is, a private space by invitation: the key is typed at the gate, the lock opens, and the curved wall of the user's entries appears (one of them the coating lab).
- Shapes that change (curves, layer heights, the cursor) use SMIL; `home-doors.js` pauses them off screen and, with reduced motion, holds a finished frame (the full coating, r = 90 nm). The home page grows from 28 to 87 kB, mostly computed spectra.

**Validation**

- Chromium at 1440 and 390 px, frames at 1.5, 3.5, 6.5 and 8.8 s, hover on each door, reduced motion: no page errors, no horizontal overflow, nothing animated with reduced motion. Site structure and links, private-data scan: passed.
- Not checked: Safari and Firefox. The typing effect uses CSS clip-path on SVG text; where that is not supported the code shows in full.

## 2026-12-10 — Animated home page doors

- The heading and its "Explore" label are gone; the section keeps "Explore" as its accessible name and its `#explore` anchor.
- Always running, in CSS on the inline drawings: light flows along every beam; the Studio pillars rise in a ripple and rings spread where the light lands; the high-index coating layers shimmer and a glint runs along the computed reflectance; waves scatter from the Atlas sphere and a glint runs along its Mie spectrum; the article pages float and the figure draws itself while a line runs down the text; the Grid floor runs toward the viewer under a pulsing sun.
- On hover: a light follows the pointer and the drawing leans toward it (`home-doors.js`); the card lifts; beams brighten and speed up; the coating layers lift apart to show the stack; the article pages fan out; the Grid sun rises and the floor speeds up.
- Titles line up across a row (descriptions keep two lines of room on wide screens).
- `scripts/make_home_art.mjs --write` now writes the five drawings straight into `index.html`; the curves are still computed (Mie theory, the coating engine).
- Motion pauses while a door is off screen, and stops for visitors who ask for reduced motion (a still drawing is shown).

**Validation**

- Chromium at 1440 and 390 px: no page errors, no horizontal overflow; no door animation runs with reduced motion; doors off screen are paused. Site structure and links: passed.

## 2026-12-10 — Second pass for mistakes

- Look for more mistakes. The full-text records (Zheng 2026, Chen 2016, Fryauf 2021, Bulkin 2019, Tornøe 2023, Hennessy 2017) were read again against the papers, the abstract records against the abstracts in their DOI metadata, and the publication list against its DOI records.
- Pfeiffer 2017: the anti-reflection coatings were made on a fused silica lens, but the record gave the substrate as SiO₂, so it was not counted for fused silica substrates (Al₂O₃ and TiO₂ on fused silica showed only "Other surfaces"). Now "fused silica", which gives "Same stack". The result tied R < 0.6 % to 400 to 750 nm, but the abstract gives that band for the TiO₂ design, not the measurement; now "at normal incidence", and each design's band is in the process.
- Fryauf 2021: "reflectivity equal to or above" changed to "comparable to or above", as the paper says.
- Notes made out of date by the DOI check removed (Groner 2004, Pfeiffer 2017); Rodríguez de Marcos 2018 now lists all eight authors.
- Optical Materials Express 2026: the research page and `publications.bib` shortened the six authors to five and "et al.", leaving out only P. A. A. De Beule; all six now.
- CONTRIBUTING.md listed the checks without the two coating test files that CI runs; added.

**Validation**

- Coating engine, fabrication records (Al₂O₃ on fused silica now tested), site structure and links, private-data scan, browser checks (Grid, Atlas, Studio): passed.
- Unverified bibliographic fields included the DataCite records for theses and supplements and the final page numbers of three Optica papers.

## 2026-12-10 — Reference check of the coating data

- Fill in the missing authors of the 2013 Key Engineering Materials paper on LaF3/MgF2 mirrors at 193 nm, and look for other mistakes.
- Every DOI in `coating-processes.json` and `coating-materials.json` (30) was resolved at doi.org, and its title, authors, journal, volume, page and year compared with what is stored. The four arXiv records were compared with arXiv's own metadata.
- Kem 2013: authors Y. H. Chang, C. S. Jin, C. Li, J. C. Jin and DOI 10.4028/www.scientific.net/KEM.552.252 added to its three records. The abstract also states that the HR coating on CaF2 reflects more than 98 % at 193 nm at normal incidence; added. The layer order is still not stated.
- Habteyes 2012: DOI 10.1021/nn301885u confirmed and added ("DOI not confirmed" removed). Boccas 2004: page 239 added. Fryauf 2013, Pfeiffer 2017 and Todeschini 2017 now give author initials like the other records.
- The four arXiv preprints (Fryauf 2021, Bulkin 2019, Tornøe 2023, Hennessy 2017) were later published in journals. Each record still cites the preprint, which is what was read, and now names the journal version (`journal_version`) with its DOI. The designer shows it as a link; the report lists it after the preprint.
- Materials: two titles were shortened (Al-Kuhaili 2004 on HfO2, Johnson and Christy 1974) and the fused-silica reference (Malitson 1965) had none; full titles now. Only the reference strings changed in `coating-materials.json`.
- Bug: the design worker fetched `coating-materials.json?v=1` while the pages fetched `v=2`, so a browser holding the old copy could give the worker a library without the materials added on 2026-12-05. All three now use `v=3`. `check-site.py` now fails when any file is loaded with two different cache keys.

**Validation**

- Coating engine, fabrication records (now also checks `journal_version`), Grid optics, site structure and links, private-data scan: passed. In Chromium: journal links in the designer, the Kem record, the report with fabrication sources, the worker with LaF3 and ZnO, no page errors, no horizontal overflow at 390 px.

## 2026-12-09 — Home page doors and README figure with Coatings

- Home page: five doors (Studio and Coatings on the first row, Atlas, Research and Grid on the second). Each illustration now shows what the tool shows: the Studio's TiO2 pillar metasurface on a silica slab with its axes; a coating's layer stack with its reflectance against bare glass; a sphere with its exact Mie spectrum split into the magnetic and electric dipoles; an article page with a figure; the Grid on a screen. The Atlas and Coatings curves are computed, not drawn: `scripts/make_home_art.mjs` draws all five from `atlas-mie.js` (n = 3.5 sphere, radius 90 nm, in air) and `coating-engine.js` (the designer's default four-layer coating on N-BK7).
- README figure (`docs/elyvris-overview.png`): the logo and Atlas card row redrawn as before, with current screenshots of the Studio (TiO2 anapole example) and the Coating designer (default design) side by side below it; rendered at twice the resolution (3200 px wide) so it stays sharp on high-density screens. The old Studio screenshot showed an outdated header. The Atlas card now says the first Atlas (spheres of 7 materials in air, water and silica) can be explored in the browser, as the Atlas page does, instead of "being computed".

**Validation**

- Home page in Chromium at 1280 and 390 px: no page errors, no horizontal overflow. Site structure and links, private-data scan: passed.

## 2026-12-05 — More coating materials and fabrication records

- Initial coverage included ALD oxides, UV materials, mirror metals, nitrides and silicon. The browser matches interfaces against local fabrication records.
- 17 new materials from the refractiveindex.info database (CC0), source files kept unchanged: Al2O3 and TiO2 (ALD), ZnO, MgF2 and LaF3 films, Sc2O3, Y2O3, Si3N4, PECVD SiNx, AlN; Al, Ag, Au (McPeak) and Cr (Johnson and Christy); CaF2, sapphire and silicon substrates. 26 in all. AlF3, ALD HfO2 and ZrO2 films are not in the database and were left out.
- Metals have their own role: they can be used in any stack and refined, but the automatic design uses transparent films only.
- Engine 1.2.0: an absorbing substrate (silicon) keeps its k; T is the light entering the substrate.
- `coating-processes.json` holds 25 records: 12 from the deposition notes of the optical constants used in the designer, 13 from paper abstracts (ALD Al2O3 at low temperature and on silicon, ALD anti-reflection on curved lenses, PEALD HfO2/SiO2 for laser optics, PEALD Al2O3 on silver mirrors, ALD AlF3 and hot MgF2 on aluminium for the far UV, LaF3/MgF2 at 193 nm, Ti and Cr adhesion layers under gold). Each record holds only what its source states; anything not stated is null; every record is marked not yet checked pending full-text review.
- `coating-processes.js` grades each interface of a stack: reported directly, in one reported stack (order not read), film reported on other surfaces, or no record yet. Matching is by chemistry. It also lists the techniques that have a record for every film in the stack. The designer has a Fabrication panel; the report has a "Fabrication evidence" section with numbered sources; the design record (JSON) includes the evidence.
- Aligned the interface with Studio and Grid using title only, no intro or explanatory panel text, short labels and status lines, compact tolerance result, method and sources folded away. The private preview is now built from the real page.
- Second batch, 9 records (34 in all), with the layer order stated so each interface is graded: an ion-assisted 7-layer broadband anti-reflection coating on glass with every thickness and the coater (Zheng 2026), sputtered Nb2O5 on glass from room temperature to 400 °C (Chen 2016), protected silver mirrors (Fryauf 2021: two stacks on glass; Bulkin 2019: ALD Al2O3 on silver on silicon; Tornoe 2023: ALD AlOx with water or ozone, before and after humidity cycling), ALE-made AlF3 on aluminium (Hennessy 2017), ion-beam SiO2/Ta2O5 mirrors on fused silica (Pinard 2017) and the Gemini protected-silver coating (Boccas 2004). Seven were read in full text, so the evidence levels now include "full text".
- Published designs: three records whose papers give every layer and thickness carry a design the Layers panel can load from a "Published" menu: Zheng 2026's 7-layer anti-reflection coating on glass, Fryauf 2021's Y2O3/Ag/Al2O3 mirror on glass and Bulkin 2019's ALD Al2O3 on Ag on silicon. Loading sets goal, band, substrate and layers, and the status line names the source and the substitutions: K9 or plain glass as N-BK7, and the designer's measured constants in place of the paper's own films (evaporated Ag for sputtered Ag; the designer's TiO2, SiO2, Al2O3 and MgF2 film data for Zheng's ion-assisted films). The spectra are therefore the designer's prediction for that stack, not the paper's measurement. Each loaded design has every interface reported by its own record. The data file's cache key had not been bumped since the first batch; fixed.
- Review fixes: a stack that mixes techniques now gives each film its own (`layer_techniques`), so sputtered or evaporated films are no longer credited to ALD; short citations keep hyphenated initials out ("Chen et al."); fused silica is its own substrate chemistry, the same material as a SiO2 film but not evidence for it, so Ta2O5 on fused silica is "Same stack" (Pinard 2017 does not say which film touches the glass); Chen 2016 shows both working pressures the paper gives and "up to 400 °C" instead of an invented 20 °C; Zheng's most sensitive layer is named as the designer counts; loading a design sets the layer count; editing layers clears the source line; thicknesses keep 0.01 nm.
- The initial literature search relied on indexed abstracts. Records distinguish abstract-only evidence from full-text review.

### Scope and assistance

Optics unchanged apart from the absorbing substrate.

**Validation**

- `check-coating-engine.cjs`: 11 tests, all passing; the Rouard reference now includes metals and absorbing substrates (240 cases, 124 with metals), agreement to 1e-12; catalogue checks for silicon n(633 nm) 3.88, CaF2 nd 1.4338 and sapphire no 1.768.
- `check-coating-processes.cjs`, 8 tests (the eighth checks short citations; the seventh: each published design matches its record's layers read from the air side, uses designer materials whose data cover its band, and grades every interface as reported), added to CI and updated for the second batch (Nb2O5 on glass now reported; "no record" tested on a pair no record holds): every designer material maps to a chemistry; records are complete, use known chemistries and evidence levels, have a DOI or URL, and a bibliographic record carries no results; records from the optical constants cite the same papers as the materials; interface grades and technique summaries on known cases.
- Site structure and links, private-data scan, Grid optics: passed. Designer and report in Chromium at 1280 and 390 px: no page errors, no horizontal overflow; ALD anti-reflection design and tolerance on silicon; MgF2-protected Al mirror; report printed to A4 PDF.

### Limitations

34 records are a seed, not a survey: many common pairs (evaporated Ta2O5 on MgF2, Y2O3 on sapphire) have no direct record yet, so "no record" says nothing about feasibility. Records from abstracts hold less than those read in full. Some full texts could not be read here: MDPI pages returned 403 and PubMed Central served a browser check, which was not bypassed. Stacks with NiO, YF3 or YbF3 are recorded but cannot be loaded in the designer, which has no optical constants for them. Adhesion, stress and durability are not graded.

## 2026-12-04 — Coating tolerance report

- Next step of the 90-day plan after the Coating designer went live: the tolerance report, the deliverable a coating company would pay for and the sample to show in first conversations.
- `coating-report.html` opens from the designer's "Tolerance report" link with the design in the link, and prints as an A4 sheet (or PDF from the browser's print dialog).
- Contents: summary (design mean R, specification, share of simulated runs meeting it, the largest thickness error at which 90 % of runs still pass), the spectrum with the spread from thickness errors, the layer table with the effect of an error in each layer alone and the most sensitive layers, an error budget at 0.5, 1, 2, 3 and 5 % errors, conditions, method and limits, material references, a link that reproduces the report, and an offer of a report on the reader's own process.
- Default specification: twice the design's own loss, rounded to a usual value; editable, as are the error and the number of runs.
- Engine 1.1.0 adds `passRate`, `maxSpread` (bisection on the error with fixed random draws, so the answer is reproducible) and `layerImpact`. The chart moved to `coating-chart.js`, shared by the designer and the report.

### Scope and assistance

Existing optics unchanged.

**Validation**

- `check-coating-engine.cjs`: 11 tests, all passing; new: pass rates, a design that misses its own spec gives 0, a tight spec allows less error than a loose one, at the returned error at least 90 % of runs pass and at 1.2 times it fewer do; single-layer errors of zero reproduce the design and errors in either direction do not improve an optimised design.
- Site structure and links (8 pages), private-data scan, Grid optics: passed. Designer and report in Chromium at 1440 and 390 px: no page errors, no horizontal overflow; report printed to A4 PDF and checked; anti-reflection and mirror designs, and a link with no design.

### Limitations

Thickness errors are independent between layers; correlated drifts and index changes are not modelled. Chromium only.

## 2026-12-03 — Coating designer

- Adapted the Grid coating lab into a standalone thin-film designer (`coating.html`).
- Physics: characteristic-matrix method with complex indices, any angle, s and p light. Front face only, light from air, non-absorbing substrate; these limits are stated on the page.
- Materials: MgF2, SiO2, Al2O3, HfO2, Ta2O5, Nb2O5, TiO2 films and N-BK7 and fused silica substrates, from the refractiveindex.info database (CC0). The source files are kept unchanged in `website/scripts/fixtures/materials/`; `make_coating_materials.py` builds `coating-materials.json` (250 to 2000 nm) and every material on the page shows its reference.
- Design: seeded multi-start pattern search on thicknesses, so the same inputs give the same design; layers under 5 nm are removed and the rest refined. Tolerance: Monte Carlo with an independent normal thickness error per layer, reported as 10th, 50th and 90th percentiles.
- Results can be kept as a JSON design record (inputs, layers, materials with sources, results, engine version), a CSV spectrum, or a shareable link.
- Navigation: Coatings added to every page; the header tightens at 420 px and below, and the Studio header scrolls sideways on small phones.

### Scope and assistance

No existing physics, solver or data code changed. The Grid world work stays on its own branch.

**Validation**

- `check-coating-engine.cjs`, 9 tests, added to CI: agreement with an independent Rouard-recursion calculation (`make_coating_reference.py`, 240 cases with absorbing layers, 0 to 75 degrees, s and p) to 1e-12 (observed about 2e-15); Fresnel and Brewster cases; ideal quarter-wave layer; energy conservation for lossless stacks; agreement with the Grid coating lab; catalogue indices of N-BK7 (1.5168) and fused silica (1.4585) at 587.56 nm; reproducible designs that beat bare glass; zero-error tolerance equal to the nominal spectrum.
- Site structure and links, private-data scan, Grid optics and Studio browser suites: passed.
- Page checked at 1440, 390 and 320 px wide: no page errors, no horizontal overflow.

### Limitations

Published optical constants describe particular deposition processes. Comparison with in-house measurements was still pending.

## 2026-12-03 — One design for the whole site

- Goal: immersive, clean, simple, for every page. One shared design system (`website/theme.css`, `website/theme.js`, rules in `docs/DESIGN.md`): a dark stage, amber for light and the single primary action, violet for layers, a serif for titles, sans for reading, mono for numbers.
- Same sticky header and footer on every page; Grid uses the overlay variant over its full-screen scene.
- Home: a live hero (a beam through three layers that unfolds into a spectrum, static under reduced motion) and four doors. Research: a timeline and a full-screen reader. Atlas: the cyberpunk styling replaced by a calm instrument; data colours unchanged; sound now opt-in. Studio and Notes: one dark workspace; `styles.css` and `brand.css` removed. Grid: scene recoloured to amber and violet, panels as glass.

### Scope and assistance

No physics, solver or data code changed; colour constants in plotting and 3D code only.

**Validation**

- Site structure and local links: passed (6 pages, 116 links). Private-data scan: passed. Grid optics: 13 of 13.
- Studio browser suites: code 11, py 578, gds 11, ui 106, all passed. Studio notes check: 10 of 10. Atlas checks run in the browser: Mie 120 cases, validation, sound, all passed.
- Every page screenshotted at 1440, 390 and 320 wide: no page errors, no horizontal overflow.

## 2026-11-26 — Studio notes and Atlas navigation

- Remove the visible home slogan and Studio title, and the Research reading instruction.
- Describe Atlas as in development. Inspection of its roadmap, predictor notes and latest log supports a completed sphere dataset and ongoing predictor evaluation, not a deployed general predictor.
- Replace the main Notes navigation item with an inactive Atlas placeholder.
- Keep Notes inside Studio in a compact movable panel. Reuse the existing notebook and IndexedDB store to preserve existing notes and drawing, text, image and calculation tools.
- Keep JSON backup/import and add plain-text note and PNG drawing downloads. Closing the panel keeps its state and requests a save.
- Rename the guide to Cleanroom feasibility and introduce fabrication constraints before design and simulation. Existing scientific examples and citations remain unchanged.
- Cache the embedded notebook with Studio so notes can open offline after an online visit.

### Scope and assistance

**Validation**

- Site structure and local links: passed (5 pages, 89 links).
- Private-data scan, modified JavaScript syntax checks and Git whitespace check: passed.
- Existing Grid optics suite: all 13 tests passed.
- Existing Studio browser suites through Playwright: all 706 checks passed (code generation 11, Python/Meep parsing fixtures 578, GDS 11, UI 106). These are software checks, not new physical simulations or scientific validation results.
- Added `website/scripts/check-studio-notes.py`: all 10 scenarios passed, covering existing IndexedDB notes, immediate close/save/reopen, mouse and keyboard movement, Unicode TXT with calculation results, actual PNG ink, undo/redo, images and JSON backups, reload retention, mobile layout, offline use and legacy Notes links.
- Home and Research checked at widths of 1440, 390 and 320 pixels: no horizontal overflow or JavaScript errors; Atlas is inert and requested text is absent. A narrow-screen header wrap fixes a one-pixel overflow.
- Studio Notes desktop and phone screenshots were visually reviewed. The panel is 440 by 470 pixels on desktop and constrained to the available phone viewport.
- The Chromium headless-shell runner returned no results. The same suites passed through Playwright.

### Limitations

- Atlas is a placeholder only; no Atlas website integration or prediction is exposed.
- Notes remain private to the browser and origin. Clearing site data removes local notes; TXT/PNG downloads and JSON backups are user-controlled copies.
- Local preview uses a different origin from GitHub Pages and therefore has its own empty notes database.
- Browser verification was local. Native Firefox remained untested.
