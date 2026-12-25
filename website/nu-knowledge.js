/*
 * What Nu knows by heart: short physics answers, small calculations, and the measured
 * refractive indices of the materials in materials-data.json.
 * Edit the text freely, but keep it true: this is the part visitors will quote.
 *
 *   NuKnowledge.answer('what is an anapole?')            -> { say, sure } or null
 *   NuKnowledge.answer('quarter wave at 550 nm, n 1.38') -> a calculated answer
 *   await NuKnowledge.look('index of TiO2 at 370 nm')    -> from the measured tables, or null
 *
 * Every entry is [words to look for, answer]. The first entry that fits is used.
 */
(() => {
  'use strict';
  const FACTS = [
    [/einstein/, "Albert Einstein. For optics: in 1905 he explained the photoelectric effect with portions of light, and that is what the Nobel Prize was for. Not relativity. Great hair, too."],
    [/newton\b/, "Isaac Newton split sunlight with a prism and showed that white is a mix of colours. He also thought light was particles. Half right, rounded up."],
    [/faraday|\bhertz\b.*\bwho|who.*\bhertz\b/, "Michael Faraday brought the idea of fields, Maxwell wrote the equations, and Heinrich Hertz made the waves in his lab. Good team. They never shared a group chat."],
    [/feynman/, "Richard Feynman: quantum electrodynamics, drawings for particles, and a 1959 talk about how much room there is at the bottom. Nano people quote it at every conference."],
    [/marie curie|\bcurie\b/, "Marie Curie won Nobel Prizes in physics and in chemistry. Two sciences. I have one antenna."],
    [/nikola tesla|\btesla\b/, "Nikola Tesla: alternating current, big sparks. The unit of magnetic field is named after him."],
    [/huygens/, "Christiaan Huygens said every point of a wave front starts a new little wave. A particle that sends light only forwards is called a Huygens source. Same idea as the Kerker effect."],
    [/hawking/, "Stephen Hawking showed that black holes should radiate a little. Nobody has measured it from a real one yet."],
    [/sextupole/, "A sextupole has three pairs of poles. In accelerators, sextupole magnets correct the focus for particles of different energy. In light scattering the names go dipole, quadrupole, octupole."],
    [/toroidal/, "A toroidal dipole is a loop of loops: currents that flow over the surface of a ring, like a doughnut. From far away it radiates exactly like an electric dipole, which is why the two can cancel and make an anapole."],
    [/quadrupole|octupole/, "A quadrupole is the next pattern after the dipole: two opposite dipoles side by side. Its light leaves in more lobes. Bigger particles and shorter wavelengths wake it up."],
    [/\bfano\b/, "A Fano resonance is a lopsided peak. It appears when a narrow resonance interferes with a broad background: on one side they help each other, on the other side they cancel. The Atlas has a small Fano plot to play with."],
    [/purcell/, "The Purcell effect: an emitter shines faster when it sits in a good cavity or next to a resonator. High Q and small mode volume help. The atom didn't change, its surroundings did."],
    [/third[- ]harmonic/, "Third-harmonic generation: three photons go in, one photon with three times the energy comes out. So 1110 nm becomes 370 nm. It needs strong light, and resonances help. There is a PhD thesis about it on the Research page."],
    [/second[- ]harmonic/, "Second-harmonic generation: two photons go in, one with twice the energy comes out. 1064 nm in, 532 nm out: that's how many green laser pointers work. In the bulk it needs a crystal without inversion symmetry."],
    [/non-?linear/, "Nonlinear optics starts when light is so strong that the material's answer is no longer proportional to it. Then light can make new colours, like second and third harmonics."],
    [/slow light|group velocity/, "Slow light is a pulse whose group velocity is much smaller than c, usually near the edge of a photonic band. The light has more time to talk to the material, so weak effects get stronger."],
    [/speed of light|how fast is light|faster than light/, "Light in vacuum: 299 792 458 metres per second, exactly, by definition. Nothing carries information faster. In glass the crests move at about two thirds of that."],
    [/wave or (?:a )?particle|particle or (?:a )?wave|wave[- ]particle/, "Both, and neither. Light travels and interferes like a wave, and it is detected in single portions, photons. The right description is quantum. It refuses to pick a side. Icon."],
    [/double slit|\byoung\b/, "The double slit: light goes through two narrow slits and makes stripes, because the two paths interfere. It works even with one photon at a time. The stripes are λ × distance ÷ slit separation apart."],
    [/quantum entangle|entanglement/, "Entangled particles share one quantum state, so their measurements are correlated more strongly than any classical trick allows. It cannot send a message faster than light. Everybody tries."],
    [/quantum dot/, "A quantum dot is a semiconductor crystal a few nanometres wide. Its electrons are squeezed, so its size sets the colour: smaller dots shine bluer. The 2023 Nobel Prize in Chemistry was for them."],
    [/quantum/, "Quantum physics in one line: energy can come in portions, and before you measure you get probabilities. For most of this website classical waves are enough. Relax."],
    [/schrodinger/, "Schrödinger's cat was a complaint: he wanted to show how odd it is to apply quantum rules to big things. The cat in the Studio is fine. I checked. It is drinking tea."],
    [/snell|refraction\b(?! index)|light bend/, "Snell's law: n₁ sin θ₁ = n₂ sin θ₂. Light bends towards the straight line out of the surface when it enters a denser material. That's why a straw looks broken in water."],
    [/fresnel/, "The Fresnel equations say how much light a flat surface reflects, for each angle and polarisation. Straight onto glass with n = 1.5 it is 4 % per surface. A window has two."],
    [/\bsilicon\b.*\b(?:transparent|absorb(?:s|ing)?)\b|\b(?:transparent|absorb(?:s|ing)?)\b.*\bsilicon\b/, "Silicon absorbs visible light, more towards the blue, and becomes transparent beyond about 1100 nm. That edge is its band gap, about 1.12 eV. Very thin silicon still lets some red light through."],
    [/beer[- ]lambert|\babsorption\b|\babsorb/, "Absorption is light that turns into something else, mostly heat. In a uniform material the intensity falls as exp(−αd), with α = 4πk/λ. The k is the imaginary part of the refractive index."],
    [/extinction|cross[- ]section|efficiency q|\bq ?sca\b/, "Extinction = scattering + absorption. Divide the cross-section by the real area of the particle and you get the efficiency Q. It can be bigger than 1: at a resonance a particle catches more light than its shadow. Greedy. Legal."],
    [/near[- ]field/, "The near field is the light that stays within a fraction of a wavelength of a structure. It can be much stronger than the incoming light, and it carries details that never reach your lens."],
    [/far[- ]field/, "The far field is what's left many wavelengths away: waves that really travel. A camera sees only this."],
    [/(?:fib(?:re|er)s?|telecom).*\b(?:1550|1310|why)\b|\bwhy\b.*\b(?:1550|1310)\b/, "Glass fibres lose the least light near 1550 nm, about 0.2 dB per kilometre. Near 1310 nm an ordinary fibre has almost no dispersion, so pulses keep their shape. That's why telecom lives there."],
    [/waveguide|optical fib|fibre|fiber/, "A waveguide keeps light in a core with a higher refractive index than its surroundings. A fibre is the long round version. A chip has the flat version. Try the ring and waveguide example in the Studio."],
    [/ring resonator|whispering/, "A ring resonator is a waveguide that bites its tail. Light builds up when a whole number of wavelengths fits around: m × λ = n_eff × circumference."],
    [/hologra/, "A hologram stores the interference of light from an object with a reference beam. Light it again and you get the phase back too, so it looks 3D. A photo keeps only the brightness."],
    [/\brainbows?\b/, "A rainbow: sunlight enters a drop, reflects once inside and comes out near 42° from the point opposite the Sun, each colour at a slightly different angle. Everybody sees their own. Cute, right?"],
    [/why is gold|gold (?:yellow|golden|colou?r)/, "Gold looks yellow because it absorbs blue light: its electrons can jump between bands there. The remaining light is reflected. In a small gold sphere the plasmon changes the story, and the liquid looks red."],
    [/butterfl|morpho|structural colou?r/, "A blue Morpho butterfly has no blue pigment. Tiny ridges on its scales interfere and scatter the blue back. Structural colour: it doesn't fade as long as the structure survives."],
    [/why is (?:the )?(?:sea|ocean|water) blue/, "Water is slightly blue because it absorbs red light a bit more. You need metres of it to notice. The sky's reflection helps."],
    [/why (?:is|are) (?:the )?(?:clouds?|milk|snow|paper) white/, "Clouds and milk are white because their particles are about as big as the wavelength or bigger, and scatter all colours about equally."],
    [/sunset|why is the sun (?:red|orange)/, "At sunset the light crosses a lot more air. The blue is scattered out on the way, and the reds arrive. Same physics as the blue sky, other end."],
    [/black hole/, "A black hole bends space so much that inside the horizon every path leads inwards, also for light. The best absorber in the business. Not available in Coatings."],
    [/infrared/, "Infrared is light with longer wavelengths than red: from about 750 nm to 1 mm. Silicon is transparent beyond about 1100 nm, so silicon chips can guide the 1310 and 1550 nm light that glass fibres use."],
    [/ultraviolet|\buv\b|\bvuv\b/, "Ultraviolet is light with shorter wavelengths than violet: 10 to 400 nm. UV-A is 315 to 400, UV-B 280 to 315, UV-C 100 to 280. Below about 200 nm air absorbs it, so you need vacuum: VUV."],
    [/\bcoheren/, "Coherence says how well a wave remembers its own phase. A laser remembers over metres, a light bulb over about a micrometre. Interference needs that memory."],
    [/\bled\b|\bleds\b/, "In an LED, electrons and holes meet in a semiconductor and give their energy away as light. The band gap sets the colour: E = hν. Blue took decades and earned a Nobel Prize in 2014."],
    [/black ?-?body|planck/, "Anything warm glows. Planck explained the colours by letting energy come in portions of hν, and accidentally started quantum physics. The peak is at about 2898 µm·K ÷ temperature: around 500 nm for the Sun."],
    [/optical tweezer|tweezer/, "Optical tweezers hold a tiny particle in the focus of a laser: the gradient of the light pulls it to the brightest spot. Arthur Ashkin shared the 2018 Nobel Prize for it."],
    [/cloak|invisib/, "Invisibility: guide light around an object, or cancel its scattering. It works in the lab for small objects, narrow bands or chosen angles. Not for people. Sorry, Harry."],
    [/chiral|circular(?:ly)? polari/, "Chiral things differ from their mirror image, like your hands. They answer differently to left and right circularly polarised light. Many molecules do that, so optics can tell the two hands apart."],
    [/negative (?:refractive )?index/, "A negative refractive index bends light to the 'wrong' side. No natural material does it for visible light; metamaterials have done it, usually with a lot of loss."],
    [/energy velocity/, "Energy velocity is how fast the energy of a wave moves: energy flow divided by stored energy. In a lossless structure it equals the group velocity. One of Diogo's papers on the Research page uses it as a design tool."],
    [/\brcwa\b/, "RCWA calculates periodic structures: it splits the field and the pattern into Fourier orders, layer by layer. Fast for gratings and metasurfaces. Metals make it work harder."],
    [/finite element|\bfem\b/, "The finite element method splits a structure into small triangles or tetrahedra and solves the field on them. Good for curved shapes and sharp details, usually one frequency at a time."],
    [/\bpml\b|perfectly matched/, "A PML is a perfectly matched layer: the border of a simulation that swallows waves almost without reflection. Without it, your light comes back from the wall and ruins the plot."],
    [/converge/, "Convergence: make the mesh finer and see if the answer still moves. If it does, it was not an answer yet. Boring, essential, skip it and reviewer 2 will know."],
    [/transfer[- ]matrix/, "The transfer-matrix method multiplies one small matrix per layer and gives the exact reflection of a flat stack. It's what you need for coatings, because every layer is flat and uniform."],
    [/e-?beam|electron[- ]beam lith/, "Electron-beam lithography draws nanostructures with a thin beam of electrons on a resist. Very fine, not very fast. Great for one sample, painful for a million."],
    [/\bald\b|atomic layer/, "Atomic layer deposition grows a film one self-limiting step at a time, about 0.1 nm per cycle. Slow, very uniform, covers everything. The patience of coatings."],
    [/sputter/, "Sputtering: ions hit a target and knock atoms off, and those land on your sample as a film. Works for metals and oxides."],
    [/ellipsomet/, "Ellipsometry measures how reflection changes the polarisation of light. With a model of the layers you get their thickness and refractive index. The model does half the work, so choose it well."],
    [/\bsem\b|electron microscop/, "An SEM scans a beam of electrons over a surface and counts what comes back. It sees nanometres because electrons have a much shorter wavelength than light. It is black and white. Any colour was added later."],
    [/clean ?room/, "A cleanroom filters its air, because one speck of dust is a mountain for a nanostructure. The yellow light protects the resist. Everybody looks the same. I'd fit right in."],
    [/\bvocs?\b|btex|gas sens/, "VOCs are volatile organic compounds, such as benzene and toluene. Diogo's research detects them with light that ionises some molecules and leaves others alone. The papers are on the Research page."],
    [/photoioni[sz]/, "Photoionisation: one photon with enough energy kicks an electron out of a molecule. Tune the photon energy and you choose which molecules can answer. Benzene needs about 9.24 eV, which is about 134 nm."],
    [/photolithograph|lithograph/, "Lithography copies a pattern into a resist, with light or with electrons. After that you etch or deposit, and the resist leaves. Printing, but your printer costs millions."],
    [/what is light\b|define light\b/, "Light is an electromagnetic wave: electric and magnetic fields making each other, moving at c. We see about 380 to 750 nm of it. The rest is there too, being modest."],
    [/what is (?:a )?frequency|\bhertz\b/, "Frequency is how many times per second a wave swings, in hertz. Its symbol is ν. Green light does about 560 trillion per second. I'm tired just saying it."],
    [/what is (?:a |the )?wavelength/, "Wavelength is the distance from one crest to the next. Visible light: about 380 nm, violet, to 750 nm, red. Wavelength × frequency = speed."],
    [/what is (?:a )?(?:nano ?)?photonics|what is optics/, "Photonics is making, steering and detecting light. Nanophotonics does it with structures smaller than the wavelength. It's the whole reason I have a job."],
    [/what is (?:a )?(?:dielectric|semiconductor)|dielectric material/, "A dielectric doesn't conduct, so it can shape light with little absorption. Glass and TiO₂ are examples. A semiconductor like silicon conducts a bit and is transparent only for photons below its band gap."],
    [/band ?-?gap of (?:silicon|si)\b|silicon.*\bband ?-?gap|electronic band ?-?gap/, "Silicon's band gap is about 1.12 eV at room temperature. That is a photon of about 1107 nm: shorter wavelengths can be absorbed, longer ones pass. Its gap is indirect, so near the edge it absorbs only weakly."],
    [/\bsilicon\b.*\b(?:why|used|good)|why silicon/, "Why silicon? A high refractive index, about 3.5 in the near infrared, so small particles resonate strongly. And factories know it by heart. It absorbs visible light, more towards the blue."],
    [/titanium dioxide|titania|\btio2\b(?!.*\d\s*nm)/, "TiO₂ has a high refractive index, about 2.2 to 2.9 in the visible depending on how it's grown, and hardly absorbs until the near ultraviolet. It's also in white paint. Range."],
    [/anapole/, "An anapole is what you get when two kinds of radiation, the electric dipole and the toroidal dipole, cancel each other. Lots of field inside, almost no scattering outside. Introvert of the year. The cancelling is for that one channel: other multipoles can still radiate."],
    [/kerker/, "The Kerker effect: when the electric and magnetic dipoles of a particle are equal and in phase, their light cancels in the backward direction. If nothing else radiates, the particle sends nothing back. Honestly, a skill I'd like to have in arguments."],
    [/magnetic dipole|magnetic resonance/, "In a sphere with a high refractive index, light can run around in a loop and make a magnetic dipole. For the first one, the wavelength inside the material is about as big as the sphere: wavelength ≈ n × diameter. No magnet needed. It still feels like cheating."],
    [/electric dipole/, "An electric dipole is charge moving up and down together. It is the simplest thing that radiates, and it sends most of its light sideways and none along its own axis."],
    [/multipole/, "Multipoles are the simple patterns that any scattered field can be split into: dipole, quadrupole, octupole and so on. Like splitting a chord into notes. The elyvris-multipoles package does it for simulated fields."],
    [/\bmie\b/, "Mie theory is the exact solution for light hitting a sphere, from Gustav Mie in 1908. Exact, for a uniform sphere in a uniform medium. The Atlas calculates it right here in your browser."],
    [/rayleigh|sky blue|why is the sky/, "Particles much smaller than the wavelength scatter as 1/λ⁴. Blue has the shorter wavelength, so air scatters it more, and the sky is blue. It's not sad. It's Rayleigh scattering."],
    [/plasmon/, "A plasmon is the free electrons of a metal moving together with the light. In small gold or silver particles that gives a strong resonance and strong fields at the surface. The price is absorption: metals get warm about it."],
    [/bound state|\bbics?\b/, "A bound state in the continuum is a mode that could radiate but doesn't, because symmetry or interference forbids it. In theory its Q factor is infinite. In a real sample, size and roughness bring it back to earth."],
    [/q[- ]?factor|quality factor/, "The Q factor says how long a resonance keeps its light. In a spectrum, Q ≈ centre wavelength ÷ width of the peak at half height. Narrow peak, high Q, commitment issues: none."],
    [/metasurface|metamaterial/, "A metasurface is a flat layer of nanostructures, closer together than the wavelength. Each one changes the light a little, for example its phase, and together they act like a lens or a hologram. You can draw one in the Studio."],
    [/photonic crystal|band ?gap/, "A photonic crystal is a structure that repeats at about the scale of the wavelength. For some colours no wave can travel inside it: that is the photonic band gap. A Bragg mirror is the simplest one, in one direction."],
    [/bragg|dielectric mirror/, "A Bragg mirror is a stack of layers with high and low refractive index, each a quarter of a wavelength thick inside the material. Every small reflection adds up in phase. More pairs or more contrast, more reflection. You can build one in Coatings."],
    [/anti-?reflect|\bar coating/, "An anti-reflection coating makes the reflections from its surfaces cancel. The classic is one layer, a quarter wavelength thick, with an index equal to the square root of the glass's. More layers make it work for more colours. Coatings can design one."],
    [/thin[- ]film|soap bubble|interference/, "Interference: waves add up. In step they get stronger, out of step they cancel. In a thin film the two waves come from its top and its bottom, so its thickness chooses the colour. Soap bubbles have been doing this for free."],
    [/total internal/, "Total internal reflection: light inside a denser material hits the surface at a grazing angle and cannot get out. The limit is sin θ = n₂/n₁, with θ measured from the straight line out of the surface. It's how optical fibres keep a secret."],
    [/evanescent/, "An evanescent wave is a field that fades away from a surface instead of travelling. It usually reaches a fraction of a wavelength. Close friends only."],
    [/diffraction limit|\babbe\b|resolution/, "A normal microscope cannot separate details much smaller than about λ / (2 NA). With green light and a good oil objective that is roughly 200 nm. Below that you need tricks."],
    [/diffraction/, "Diffraction is light spreading out after an edge, a slit or a pattern about as big as its wavelength. For a grating at normal incidence: period × sin θ = order × wavelength."],
    [/refractive index|index of refraction/, "The refractive index n says how much slower the wave crests move in a material: speed = c / n. Water is about 1.33, ordinary glass about 1.5, silicon about 3.5 in the near infrared. It changes with wavelength, so always ask “at which one?”."],
    [/dispersion/, "Dispersion means the refractive index changes with wavelength. That's why a prism makes a rainbow, and why the Studio and Coatings use measured tables instead of one number."],
    [/polari[sz]/, "Polarisation is the direction in which the electric field swings. At an angle, the two cases have names: s, with the field parallel to the surface, and p, with the field in the plane of the light's path. At normal incidence on a plain film there is no difference."],
    [/brewster/, "At Brewster's angle, p-polarised light is not reflected at all: tan θ = n₂/n₁. For glass in air that is about 56°. Photographers use it to delete windows."],
    [/skin depth/, "The skin depth is how far light gets into a metal before its field drops to about 37 %. For gold and silver in the visible that is some tens of nanometres."],
    [/\bfdtd\b/, "FDTD cuts space into a grid and time into small steps, then lets Maxwell's equations run. One run can give a whole spectrum. It is honest work and it takes a while. Meep does it, I don't: I only prepare the geometry."],
    [/\bmeep\b/, "Meep is free, open-source software that simulates light with FDTD. The Studio writes the geometry for it. You run the simulation on your own computer, and then you know. I just draw."],
    [/gdsfactory/, "gdsfactory is a Python library for drawing chips. The Studio can export a gdsfactory script of your design, so you can go on in code."],
    [/\bgds\b|gdsii/, "GDS is the file that a cleanroom wants: flat outlines on numbered layers. It has no heights and no materials. Remember that before you send it, or someone will call you."],
    [/how (big|small|long) is a nanomet|what is a nanomet/, "A nanometre is a millionth of a millimetre. A hair is something like 80 000 nm wide, and green light has a wavelength of about 530 nm. My problems are smaller."],
    [/who (?:invented|made|built).*\blaser|first laser/, "Theodore Maiman built the first working laser in 1960, with a ruby crystal. The idea behind it, stimulated emission, is Einstein's, from 1917."],
    [/\blasers?\b/, "A laser makes light that is in step with itself: one colour, one direction, one phase. Real ones can hurt your eyes before you blink, so follow the safety rules of your lab. I'm not joking about that one."],
    [/maxwell/, "Maxwell's equations: electric and magnetic fields make each other, and light is them doing it forever. Four equations, everything on this website. I have them on a poster. In my mind."],
    [/photon\b/, "A photon is the smallest portion of light of one frequency. Its energy is h × ν. That ν is me, by the way. Give me a wavelength and I'll tell you the energy."],
    [/resonan/, "A resonance is when a structure likes one frequency more than the others: light stays longer and the field gets stronger. For a sphere, make it bigger and the resonances move to longer wavelengths."],
    [/\bexport|download/, "Exports: the Studio gives GDS, a gdsfactory script or Meep geometry, and the other tools give figures and data. You need to sign in for that, and you press the button yourself. I'm not allowed to, which is probably wise."],
    [/who (made|built|created)|diogo|author/, "Diogo Poeta, a physicist, makes Elyvris. I'm the one with the antenna."],
    [/\bfree\b|\bcost|\bprice|\bpay\b/, "The tools are free, and the code is open. You can start without an account."],
    [/elyvris/, "Elyvris comes from the Greek lyō, to set free, the letter ν for the frequency of light, and Iris, the rainbow. The ν part is me. I don't bring it up. Often."],
    [/simulat/, "Honest answer: the Atlas and Coatings calculate exact theory for spheres and flat layers. The Studio only draws and exports. For any other shape you need a simulation, for example with Meep."],
  ];

  // ---- Small calculations. Constants: h·c = 1239.842 eV nm, c = 299792.458 THz nm.
  const N = '(\\d+(?:\\.\\d+)?)', round = (v, digits = 4) => String(Number(Number(v).toPrecision(digits)));
  const DEG = 180 / Math.PI;
  const LONG = '(nm|um|microns?|micromet(?:er|re)s?|nanomet(?:er|re)s?)';
  const inNm = (v, unit) => Number(v) * (/^(u|mi)/.test(unit) ? 1000 : 1);
  const lengths = (t) => [...t.matchAll(new RegExp(`${N}\\s*${LONG}\\b`, 'g'))].map((m) => inNm(m[1], m[2]));
  const index = (t) => { const m = t.match(new RegExp(`\\b(?:n|index)\\s*(?:of|is|=|:)?\\s*${N}(?!\\s*(?:nm|um))`)); return m ? Number(m[1]) : 0; };
  const COLOURS = [[380, 'ultraviolet. u won’t see it. bees might'], [450, 'violet. my color'], [485, 'blue'], [500, 'cyan'], [565, 'green'], [590, 'yellow'], [625, 'orange'], [750, 'red'], [1e6, 'infrared. invisible to u, warm on the skin if there’s enough']];

  // 2 + 3 * (4 - 1), sqrt(2), 5^2, sin(30 deg), 15% of 80. Read letter by letter: nothing is run as code.
  function arithmetic(text) {
    let s = text.replace(/^(?:what is|whats|calculate|compute|how much is|solve|eval)\s+/, '').replace(/=$/, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/\b(?:times|multiplied by)\b/g, '*').replace(/\b(?:divided by|over)\b/g, '/').replace(/(\d)\s*x\s*(\d)/g, '$1*$2').replace(/\bto the power of\b|\*\*/g, '^').replace(/\bsquared\b/g, '^2').replace(/\bcubed\b/g, '^3').replace(/\b(?:the )?square root of\s*/g, 'sqrt ').replace(/(\d+(?:\.\d+)?)\s*(?:%|percent) of\s*/g, '($1/100)*').replace(/(\d),(\d{3})\b/g, '$1$2').trim();
    if (!/\d/.test(s) || !/[-+*/^]|sqrt|sin|cos|tan|log|ln|exp/.test(s) || !/^(?:[\d.\s+\-*/^()°]|sqrt|sin|cos|tan|log|ln|exp|pi|deg(?:rees)?)+$/.test(s) || s.length > 80) return null;
    s = s.replace(/deg(?:rees)?|°/g, '°').replace(/\s+/g, '');
    let i = 0, deep = 0;
    const take = (c) => (s.startsWith(c, i) ? ((i += c.length), true) : false), fail = () => { throw new Error('not a sum'); };
    const sum = () => { let v = product(); for (;;) if (take('+')) v += product(); else if (take('-')) v -= product(); else return v; };
    const product = () => { let v = power(); for (;;) if (take('*')) v *= power(); else if (take('/')) v /= power(); else return v; };
    const power = () => { if (take('-')) return -power(); const v = atom(); return take('^') ? v ** power() : v; };
    const atom = () => {
      if (++deep > 200) fail();
      for (const [name, f] of [['sqrt', Math.sqrt], ['sin', Math.sin], ['cos', Math.cos], ['tan', Math.tan], ['log', Math.log10], ['ln', Math.log], ['exp', Math.exp]]) if (take(name)) return f(atom());
      if (take('pi')) return Math.PI;
      if (take('(')) { const v = sum(); return take(')') ? (take('°') ? v / DEG : v) : fail(); }
      const m = s.slice(i).match(/^\d+(?:\.\d+)?|^\.\d+/); if (!m) fail();
      i += m[0].length; return take('°') ? Number(m[0]) / DEG : Number(m[0]);
    };
    try { const v = sum(); return i === s.length ? v : null; } catch { return null; }
  }

  // [unit, group, size in the first unit of the group]
  const UNITS = [['nm', 'l', 1e-9], ['um', 'l', 1e-6], ['mm', 'l', 1e-3], ['cm', 'l', 0.01], ['km', 'l', 1000], ['m', 'l', 1], ['met(?:er|re)s?', 'l', 1], ['inch(?:es)?', 'l', 0.0254], ['f(?:ee|oo)?t', 'l', 0.3048], ['miles?', 'l', 1609.344], ['angstroms?', 'l', 1e-10], ['mg', 'm', 1e-6], ['kg', 'm', 1], ['g', 'm', 0.001], ['lbs?|pounds?', 'm', 0.45359237], ['fs', 't', 1e-15], ['ps', 't', 1e-12], ['ns', 't', 1e-9], ['ms', 't', 0.001], ['s|seconds?', 't', 1], ['minutes?', 't', 60], ['hours?', 't', 3600], ['days?', 't', 86400], ['j|joules?', 'e', 1], ['ev', 'e', 1.602176634e-19]];
  function convert(t) {
    const m = t.match(/(-?\d+(?:\.\d+)?(?:e-?\d+)?)\s*(?:degrees? )?([a-z]+)\s+(?:in|to|into|as)\s+(?:degrees? )?([a-z]+)$/);
    if (!m) return '';
    const heat = { c: 'c', celsius: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' }, from = heat[m[2]], to = heat[m[3]], v = Number(m[1]);
    if (from && to) { const k = from === 'c' ? v + 273.15 : from === 'f' ? (v - 32) / 1.8 + 273.15 : v; if (k < -1e-9) return 'below absolute zero. bold. no.'; return `${round((to === 'c' ? k - 273.15 : to === 'f' ? (k - 273.15) * 1.8 + 32 : k).toFixed(2), 12)} ${{ c: '°C', f: '°F', k: 'K' }[to]}.`; }
    const find = (w) => UNITS.find(([words]) => new RegExp(`^(?:${words})$`).test(w)), a = find(m[2]), b = find(m[3]);
    return a && b && a[1] === b[1] ? `${round((v * a[2]) / b[2], 6)} ${{ j: 'J', ev: 'eV', hz: 'Hz', khz: 'kHz', mhz: 'MHz', ghz: 'GHz', thz: 'THz', um: 'µm', w: 'W', mw: 'mW', kw: 'kW' }[m[3]] || m[3]}.` : '';
  }

  function calculate(t) {
    const all = lengths(t), nm = all[0] || 0, n = index(t), ev = Number(t.match(new RegExp(`${N}\\s*ev\\b`))?.[1] || 0), thz = Number(t.match(new RegExp(`${N}\\s*thz\\b`))?.[1] || 0), deg = Number(t.match(new RegExp(`${N}\\s*(?:°|deg)`))?.[1] || 0), na = Number(t.match(new RegExp(`\\bna\\s*(?:of|is|=|:)?\\s*${N}`))?.[1] || 0);
    if (/quarter/.test(t) && nm && n) return `λ / (4n) = ${round(nm)} / (4 × ${n}) = ${round(nm / 4 / n)} nm. That is the real thickness of the layer, at normal incidence.`;
    if (/quarter/.test(t)) return "A quarter-wave layer is λ / (4n) thick. Give me the wavelength and the index, like “quarter wave at 550 nm, n = 1.38”, and I'll do the sum.";
    if (/half[- ]?wave/.test(t) && nm && n) return `λ / (2n) = ${round(nm / 2 / n)} nm.`;
    if (/brewster/.test(t) && n > 0) return `Brewster's angle from air: arctan(${n}) = ${round(Math.atan(n) * DEG)}°.`;
    if (/critical angle|total internal/.test(t) && n > 1) return `From n = ${n} into air: arcsin(1 / ${n}) = ${round(Math.asin(1 / n) * DEG)}°. Anything flatter stays inside.`;
    if (/refract|snell|bend/.test(t) && n > 0 && deg) { const s = Math.sin(deg / DEG) / n; return s > 1 ? 'No refracted ray: total reflection.' : `From air into n = ${n}: ${deg}° becomes ${round(Math.asin(s) * DEG)}°.`; }
    if (/resol|abbe|spot size/.test(t) && nm && na) return `λ / (2 NA) = ${round(nm / 2 / na)} nm. Smaller than that, a normal microscope just shrugs.`;
    if (/grating|diffract/.test(t) && all.length > 1) { const [a, b] = /period.*wavelength|period/.test(t.split(String(round(all[0], 6)))[0]) ? [all[0], all[1]] : [Math.max(...all), Math.min(...all)], s = b / a; return s > 1 ? `With a period of ${round(a)} nm and λ = ${round(b)} nm there is no first order in air. Only the straight beam.` : `First order at normal incidence: arcsin(${round(b)} / ${round(a)}) = ${round(Math.asin(s) * DEG)}°.`; }
    if (/\bq[- ]?factor|quality|linewidth|fwhm/.test(t) && all.length > 1) return `Q ≈ λ / width = ${round(Math.max(...all))} / ${round(Math.min(...all))} = ${round(Math.max(...all) / Math.min(...all))}.`;
    if (/reflect/.test(t) && n >= 1 && !nm) { const r = ((n - 1) / (n + 1)) ** 2; return `At normal incidence, from air: R = ((n − 1) / (n + 1))² = ${round(r * 100, 3)} % for n = ${n}. That's one surface, without absorption.`; }
    if (/colou?r|\bvisible\b|can i see/.test(t) && nm && all.length === 1) return `${round(nm)} nm is ${COLOURS.find(([end]) => nm <= end)?.[1] || 'way out there. radio vibes'}.`;
    if (ev && /nm|wavelength|convert|\bin\b/.test(t) && !/\b(?:in|to|into|as) (?:j|joules?)$/.test(t)) return `${ev} eV is a vacuum wavelength of ${round(1239.842 / ev)} nm. The rule: 1240 divided by one gives the other.`;
    if (thz) return `${thz} THz is a vacuum wavelength of ${round(299792.458 / thz)} nm.`;
    if (nm && /\bev\b|energy|electron ?volt/.test(t)) return `A photon with a vacuum wavelength of ${round(nm)} nm has ${round(1239.842 / nm)} eV. The rule: 1240 divided by the nanometres.`;
    if (nm && /frequency|thz/.test(t)) return `ν = c / λ = ${round(299792.458 / nm)} THz for ${round(nm)} nm in vacuum. Finally, a question about me.`;
    if (nm && n && /wavelength (?:in|inside)|inside/.test(t)) return `Inside n = ${n}: λ / n = ${round(nm / n)} nm.`;
    return '';
  }

  // ---- Measured refractive indices: the same tables as the Studio (materials.js), loaded when needed.
  const TABLES = [['silicon-green', 'silicon|si'], ['tio2-siefke', 'tio2|titania|titanium dioxide'], ['gold-johnson', 'gold|au'], ['aluminum-rakic', 'aluminium|aluminum|al'], ['silica-malitson', 'silica|sio2|fused silica|quartz'], ['mgf2-rodriguez', 'mgf2|magnesium fluoride'], ['bk7-schott', 'n?-?bk7|glass'], ['si3n4-luke', 'si3n4|silicon nitride']].reverse();
  let tables = null;
  const need = () => (tables ||= (async () => {
    if (!window.OpticalMaterials) await new Promise((done, fail) => { const s = document.createElement('script'); s.src = 'materials.js?v=6'; s.onload = done; s.onerror = () => { s.remove(); fail(new Error('no tables')); }; document.head.append(s); });
    await window.OpticalMaterials.load(); return window.OpticalMaterials;
  })().catch((problem) => { tables = null; throw problem; }));
  async function look(input) {
    const t = String(input), nm = lengths(t)[0], found = TABLES.find(([, words]) => new RegExp(`(?:^|[^a-z0-9])(?:${words})(?![a-z0-9])`).test(t));
    if (!found) return null;
    // Which radius puts the magnetic dipole at this wavelength?
    const size = nm && /\b(?:which|what) (?:size|radius|diameter)\b|\bhow (?:big|large)\b/.test(t) && /reson|dipole|peak/.test(t);
    const skin = /\b(?:skin|penetration) depth\b/.test(t) && nm;
    if (!size && !skin && !/\b(?:refractive|index|indices|optical constants?|n and k|\bn\b.*\bof\b)\b/.test(t)) return null;
    if (!nm) return { say: `At which wavelength? The index changes with it. Say it like “index of ${found[0] === 'bk7-schott' ? 'glass' : found[1].split('|')[0]} at 550 nm”.`, sure: 'sure', kind: 'sum' };
    const M = await need(), record = M.list().find((m) => m.id === found[0]);
    if (nm < record.minNm || nm > record.maxNm) return { say: `My table for ${record.label} goes from ${Math.round(record.minNm)} to ${Math.round(record.maxNm)} nm. Outside it I'd be guessing, so no.`, sure: 'sure', kind: 'sum' };
    const { n, k } = M.get(found[0], nm);
    // The field falls as exp(-2 pi k z / lambda), the intensity twice as fast.
    if (skin) return { say: k > 0.001 ? `${record.label} at ${round(nm)} nm: k = ${round(k, 3)}, so the field drops to 37 % after λ / (2πk) = ${round(nm / (2 * Math.PI * k), 3)} nm. The intensity does it in half of that, ${round(nm / (4 * Math.PI * k), 3)} nm.` : `${record.label} absorbs next to nothing at ${round(nm)} nm (k = ${round(k, 2)}), so there is no useful skin depth.`, sure: 'sure', kind: 'sum' };
    if (size) return { say: `Rule of thumb for the magnetic dipole: wavelength ≈ n × diameter. With n = ${round(n, 3)} for ${record.label} at ${round(nm)} nm that's a radius of about ${Math.round(nm / n / 2)} nm. An estimate. The Atlas does it properly.`, sure: 'sure', kind: 'sum', chips: /^(silicon|tio2)/.test(found[0]) ? [`Resonances of a ${found[0].startsWith('si') ? 'silicon' : 'titania'} sphere, radius ${Math.round(nm / n / 2)} nm`] : [] };
    return { say: `${record.label} at ${round(nm)} nm: n = ${round(n)}${k > 0 ? `, k = ${round(k, 3)}` : ''}. Measured data, read from the table, not from memory.`, sure: 'sure', kind: 'sum' };
  }

  const QUIPS = ['', '', ' ez.', ' next.', ' no calculator was harmed.'];
  function answer(input) {
    const t = String(input).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[µμ]\s*m\b/g, 'um').replace(/[?!\s]+$/, '');
    const say = calculate(t);
    if (say) return { say, sure: 'sure', kind: 'sum' };
    const v = arithmetic(t);
    if (v !== null) return { say: Number.isFinite(v) ? `${round(v, 10)}.${QUIPS[Math.floor(Math.random() * QUIPS.length)]}` : 'u tryna break me? that one has no number.', sure: 'sure', kind: 'sum' };
    const other = convert(t);
    if (other) return { say: other, sure: 'sure', kind: 'sum' };
    const hit = FACTS.find(([words]) => words.test(t));
    return hit ? { say: hit[1], sure: 'sure', kind: 'fact' } : null;
  }
  // Up to three answers that fit, as notes for the language model.
  const notes = (input) => FACTS.filter(([words]) => words.test(String(input).toLowerCase())).slice(0, 3).map(([, text]) => text);

  window.NuKnowledge = { answer, look, notes, size: FACTS.length };
})();
