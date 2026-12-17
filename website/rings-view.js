export const markup = `
<div class="rg-banner">
  <div><h2>Silicon microrings</h2><p>Find a passive ring that keeps its resonance near your target as fabrication varies.</p></div>
  <div class="rg-actions"><button id="rg-method">Model &amp; limits</button><button id="rg-test">Try a task</button></div>
</div>
<div class="rg-line rg-wrap rg-switch">
  <div class="rg-actions" role="group" aria-label="Resonance model">
    <button id="rg-fast" aria-pressed="true">Fast screen · 147</button>
    <button id="rg-vector" aria-pressed="false">Vector check · 6</button>
  </div>
  <span class="rg-sub" id="rg-model"></span>
</div>
<div class="rg-grid">
  <section class="panel rg-controls" aria-labelledby="rg-title">
    <div class="rg-line"><h3 id="rg-title">Design target</h3><button class="text-btn" id="rg-reset">Reset</button></div>
    <div class="rg-pair">
      <label>Wavelength <small>nm</small><input type="number" id="rg-target" min="1530" max="1570" step="1" required></label>
      <label>Allowed shift <small>± nm</small><input type="number" id="rg-band" min="0.1" max="20" step="0.1" required></label>
    </div>
    <p class="rg-sub" id="rg-domain">1530–1570 nm · fixed order 52</p>
    <label>Nominal etch depth<select id="rg-depth"><option value="0">Compare all depths</option><option value="100">100 nm</option><option value="120">120 nm</option><option value="140">140 nm</option></select></label>
    <div class="rg-rule"></div>
    <label for="rg-dw" class="rg-line">Width error <output for="rg-dw" id="rg-dw-label"></output></label>
    <input type="range" min="1" max="10" step="1" id="rg-dw">
    <label for="rg-dh" class="rg-line">Etch error <output for="rg-dh" id="rg-dh-label"></output></label>
    <input type="range" min="1" max="10" step="1" id="rg-dh">
    <label class="rg-check"><input type="checkbox" id="rg-guard">Exclude possible higher modes</label>
    <p id="rg-range" class="rg-sub"></p>
    <button id="rg-find">Find designs</button>
    <p id="rg-status" role="status"></p>
  </section>
  <div class="panel rg-view" id="rg-view">
    <div id="rg-empty" role="status">Loading the GPU sweep…</div>
    <div id="rg-detail" hidden>
      <div class="rg-line rg-focus"><h3 id="rg-selected">Selected ring</h3><button type="button" id="rg-best">Show top result</button></div>
      <div class="rg-readings">
        <div><span>Within target</span><strong id="rg-rate"></strong><small id="rg-count"></small></div>
        <div><span>Worst shift</span><strong id="rg-worst"></strong><small id="rg-bounds"></small></div>
        <div><span>Ring radius</span><strong id="rg-radius"></strong><small>Centre line</small></div>
      </div>
      <div class="rg-scenes">
        <section class="rg-shape"><h4>Ring geometry</h4>
          <svg id="rg-drawing" viewBox="0 0 260 262" role="img" aria-label="Ring plan and enlarged rib cross-section"></svg>
        </section>
        <section class="rg-field">
          <h4>Resonance shift <span>· dots pass</span></h4>
          <svg id="rg-map" viewBox="0 0 328 266" tabindex="0" role="group" aria-label="Shift versus width and etch errors. Use the arrow keys to inspect samples."></svg>
          <div class="rg-key"><span>Blue shift</span><i></i><span>Red shift</span></div>
          <div class="rg-read" id="rg-read" aria-live="polite"></div>
        </section>
      </div>
      <div class="rg-verdict"><p id="rg-flag"></p><p id="rg-compare"></p><p id="rg-odd"></p></div>
      <details id="rg-audit" hidden><summary>Mesh and window checks</summary><p id="rg-audit-note"></p></details>
    </div>
  </div>
</div>
<div class="rg-disclaimer">Straight-guide phase estimate · Equal weight per 1 nm grid point. A pass fraction is not measured fabrication yield.</div>
<section id="rg-list" class="panel" hidden>
  <div class="rg-line rg-wrap"><h3>Ranked designs <span id="rg-num"></span></h3>
    <div class="rg-actions"><button id="rg-share">Copy design link</button><button id="rg-csv">Rankings CSV</button><button id="rg-grid">Samples CSV</button><button id="rg-studio">Studio project</button><button id="rg-gds">Selected GDS</button></div>
  </div>
  <p class="rg-sub" id="rg-ranknote"></p>
  <div class="rg-table" role="region" aria-label="Design ranking" tabindex="0">
    <table><thead><tr><th>Rank</th><th>Rib width</th><th>Etch</th><th>Radius</th><th>In band</th><th>Worst shift</th><th>Mode flags</th></tr></thead>
    <tbody id="rg-rows"></tbody></table>
  </div>
  <div class="rg-line rg-page"><span class="rg-sub" id="rg-page"></span><div class="rg-actions"><button id="rg-prev">Previous</button><button id="rg-next">Next</button></div></div>
  <p class="rg-sub" id="rg-download">GDS contains the selected rib footprint on layer 1/0, rounded to 1 nm. For the slab and rib together, download the project and choose Open project in <a href="studio.html">Studio</a>. For Meep, set the background to oxide and replace the air in the ring hole with oxide. No bus or electrodes.</p>
  <p id="rg-notice" role="status"></p>
</section>
<dialog id="rg-info" class="atlas-dialog" aria-label="Model and limits">
  <div class="dialog-head"><h3>Model &amp; limits</h3><button type="button" data-close>Close</button></div>
  <div class="dialog-body">
    <h3>What is being designed?</h3>
    <p>Each of 147 circular ribs has a width from 360 to 600 nm in 5 nm steps and an etch of 100, 120 or 140 nm in 220 nm silicon. For order 52, the nominal centre-line radius is R = 52λ / (2πn<sub>eff</sub>). Each design keeps that radius under every perturbation.</p>
    <p>The fundamental vertical TE slab solutions inside and outside the rib define a lateral TM slab. Silicon and oxide have fixed illustrative indices 3.476 and 1.444. A GPU solves the same-order phase equation again for every combination of errors, with each shift stored to 0.001 nm. This precision describes storage only.</p>
    <h3>Vector check at 1550 nm</h3>
    <p>For six geometries the second model solves the vector magnetic field on a 5 nm staggered grid across a straight waveguide. It retunes the nominal radius for order 52 before testing width and etch offsets of up to ±5 nm. A 1 nm offset changes the silicon fractions inside grid cells. This is a separate numerical estimate, not a measured spectrum.</p>
    <p>Both models use the same conservative lateral slab flag. The independent odd-mode check compares the nominal odd mode to the residual slab at the continuum edge in three window sizes. A mode staying above the slab wavelength in wider windows may be guided. Results that move across the edge need more testing. A negative result cannot prove single-mode operation.</p>
    <h3>How to read the map</h3>
    <p>Width error is horizontal. Positive etch error means a deeper etch. White dots mark samples inside the allowed shift, including the boundary. The outline marks the sample under inspection. Use the arrow keys or select a cell.</p>
    <p>Each integer pair inside the error bounds counts once. Pass fractions depend on these bounds and weights. They assume no measured distribution or process correlation. Ties are settled by smaller worst shift, fewer flagged samples, then geometry ID.</p>
    <h3>When to reject a candidate</h3>
    <p>A mode flag means the lateral slab may support a higher mode (V ≥ π/2 for the half-width convention). With the filter enabled, one flagged sample excludes the entire design. An unflagged ring still needs a vector mode check.</p>
    <p>The model omits bend and bus coupling, material dispersion, loss, sidewall angle, temperature, stress and electrical effects. It cannot predict loaded Q, modulation bandwidth, extinction or production yield. Validate with a bent-waveguide solver, a coupled full-wave model and withheld measurements.</p>
    <p>For a separate 5 µm radius, 450 nm width and 120 to 115 nm etch test, this approximation gave +4.57 nm. A <a href="https://arxiv.org/abs/2204.03591" target="_blank" rel="noopener noreferrer">published simulation, Fig. 1</a> reported about 4.7 nm with a bus. A simpler lateral approximation gave 2.07 nm. This single comparison cannot validate the design space.</p>
  </div>
</dialog>
<dialog id="rg-feedback" class="atlas-dialog" aria-label="Five minute test">
  <div class="dialog-head"><h3>Five-minute test</h3><button type="button" data-close>Close</button></div>
  <div class="dialog-body">
    <p>Find a 1550 nm ring with ±5 nm width and etch errors. Allow a ±3 nm shift. Compare the top design with and without the higher-mode filter. Which would you send for a full simulation, and why?</p>
    <p lang="pt">Procure um anel para 1550 nm com erros de ±5 nm na largura e no ataque e um desvio máximo de ±3 nm. Compare os resultados com e sem o filtro de modos superiores. Qual escolheria para uma simulação completa?</p>
    <label>What worked, what was confusing, and what would you check next?
      <textarea id="rg-answer" rows="4" maxlength="1200" placeholder="English or Portuguese · Public examples only"></textarea>
    </label>
    <p>Nothing is sent automatically. Copy your reply into the invitation, or use the public GitHub form. Keep confidential data out of both.</p>
    <div class="rg-actions"><button id="rg-reply">Copy reply</button>
      <a href="https://github.com/diogo-poeta/elyvris/issues/new?template=feedback.yml" target="_blank" rel="noopener noreferrer">GitHub feedback ↗</a></div>
    <p role="status" id="rg-reply-status"></p>
  </div>
</dialog>`;
