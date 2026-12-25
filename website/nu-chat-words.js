/*
 * What Nu says in the chat (nu-chat.js) when it does a job. Edit the text between the quotes.
 * Small talk is in nu-smalltalk.js, physics in nu-knowledge.js.
 *
 * Voice: street style, small letters, short, dry, warm, never mean. The physics is always
 * true, and serious things (SERIOUS below) are said in plain, clear words, without jokes.
 *
 * Words in {braces} are filled in by the program.
 */
window.NU_CHAT_WORDS = {
  // The first line when the conversation opens: by the hour, or by the page.
  greeting: {
    late: ["{time}. can't sleep either, huh? one tiny sphere, then bed. deal?"],
    home: ["k, i'm listenin'. what we makin'?", "yo. ask me smth, or gimme a job. i like jobs."],
    studio: ["helmet's on. gimme orders.", "what we buildin'? think small. like, nano."],
    coating: ["i came apart for the occasion. layers! what u need?", "three layers, that's me. so yeah, i take this page personally."],
    atlas: ["i'm holdin' a resonance. don't make me laugh. which sphere?", "pick a sphere. i'll carry it."],
    research: ["got glasses. i'm insufferable now. ask me smth.", "shh. readin'. …ok i'm not. what d'u wanna know?"],
  },

  // Things to try, shown under the greeting. The first one is the best one.
  ideas: {
    home: ['Make a sphere with a 100 nm radius in the Studio', 'Design a mirror from 500 to 600 nm with 8 layers', 'What can you do?'],
    studio: ['Make an orange sphere, radius 80 nm', 'Surprise me', 'What do you see?', '4 x 4 array of TiO2 pillars, radius 100 nm, height 300 nm, period 400 nm'],
    coating: ['Design a mirror for 500 to 600 nm, test it against thickness errors, and improve it if it is weak', 'Design a mirror from 500 to 600 nm with 8 layers', 'Anti-reflection for the visible, 6 layers', 'How does an anti-reflection coating work?'],
    atlas: ['Resonances of a silicon sphere, radius 90 nm', 'Explain this spectrum', 'Which sphere has a magnetic dipole at 600 nm?', 'Compare with gold'],
    research: ['The PhD thesis, simply', 'What did Diogo find about anapoles?', 'What is SIPS?', 'Which papers are there?'],
  },

  answers: {
    // ---- Studio
    built: ['done. made it with these tiny hands.', "there. tiny n perfect. i'm not cryin', it's the antenna.", 'built. next.', 'boom. nano.'],
    builtSilicon: ["done. u didn't say what it's made of, so: silicon. comfort material. say “make it gold” if ur feelin' fancy.", 'built. in silicon, cuz u said nothin’ n i panicked.'],
    stacked: ['on top. like a cherry. a very small cherry.', 'stacked.'],
    several: ['k, one by one.', 'multitaskin’. watch me.'],
    changed: ['done.', 'makeover complete.', 'changed. it was fine before. now it’s better.'],
    painted: ['painted.', 'fresh coat.'],
    seen: ['k, lookin’.'],      // a comment from nu-eyes.js takes its place
    moved: ['moved.', 'scooted.'],
    copied: ['twins.', 'copied. nobody’ll know which came first. i do.'],
    named: ['{word}. suits it.', 'hi, {word}.'],
    removed: ['gone.', 'poof. say “undo” if u regret it.'],
    cleared: ["empty. very minimal. very “just moved in”.", 'wiped. clean slate.'],
    undo: ["undone. we'll never speak of it.", 'reversed. wish life had that button.'],
    look: ['there.', 'k.', 'like so.'],
    count: ['k, let me look.', 'inventory time.'],
    example: ['loaded. somebody smart drew that one.'],
    whichExample: ['which one? i got a few.'],
    sculpture: ["art. sorta. nobody's calculated what light does in there.", 'built it. zero planning permission.', 'done. functionality: unknown. vibes: yes.'],
    selfie: ["it's me! in tio₂. i look expensive."],
    surprise: ['no spoilers. …tada.', 'my brain said this. i just obey.'],
    word: ['{word}, in nanoblocks. that’s one way to publish.', 'wrote it. smallest font on this site.'],
    longWord: ['too long. nine letters max. i got tiny arms.'],
    noShape: ["don't see a {what} here. look at the list, or make one."],
    noSize: ["zero size? that's not a shape, that's an opinion. gimme a number above 0 nm."],
    sizeLimits: ['1 nm to 1 mm. that’s my range. under that it’s chemistry, over that call an architect.'],
    radiusOrDiameter: ['{size}: is that radius or diameter? factor of two. wars started over less.'],
    period: ['how far apart, center to center? that’s the period. i’m not guessin’ that one.'],
    // ---- The search for a sphere (nu-goal.js)
    goal: ['worked backwards. this one:'],
    goalWave: ['at which wavelength? gimme nanometres.'],
    goalSphere: ["i can only search single spheres. arrays, pillars n friends need a real simulation, so i won't guess. want a sphere instead? ask me “which sphere resonates at 600 nm”."],
    goalMaterial: ["no data for that one in the atlas. i got silicon, tio₂, gold, silver, aluminium, germanium n gallium phosphide."],
    goalMedium: ['the atlas knows spheres in air, water n silica. pick one of those.'],
    goalCant: ["can't search for that one. i do electric n magnetic dipoles, quadrupoles, octupoles, plasmons, electric anapoles n kerker points."],
    noWave: ['that’s not a wavelength. gimme a number above 0 nm.'],
    goalTwo: ['one resonance n one wavelength at a time, no ranges. i got two tiny arms, not four.'],
    // ---- The spectrum of a sphere, explained (nu-why.js)
    why: ['k. glasses on:', 'love this question:', 'did the math:'],
    whySize: ['i do spheres from 5 to 300 nm radius. outside that i got no numbers.'],
    // ---- Design, test and improve a coating (nu-coating.js)
    working: ['on it. step by step:'],
    jobPercent: ['one of those percents, i can’t place it. say it like “at least 99 %”, “2 % thickness errors” or “95 % of the coatings must pass”.'],
    jobNm: ['i only do errors in percent of each layer. like “2 % thickness errors”.'],
    jobErrors: ['errors go from 0.1 to 20 %. at more than that it’s not a coating, it’s weather.'],
    jobLimit: ['that limit points the wrong way. a mirror needs “at least 99 %” reflected, anti-reflection needs “at most 0.5 %”.'],
    jobLimitFilter: ['for filters n splitters, type the limits under tolerance on the coatings page. i’ll use those.'],
    // ---- The equation cards (nu-equations.js)
    checked: ['did the math:', 'k. calculator face on:', 'exact numbers, comin’ up:'],
    eqSphere: ['for which sphere? gimme a material n a radius.'],
    eqNumbers: ['need ur numbers for that one. like this:'],
    eqRange: ['that number can’t be right for this equation. widths, decay rates n sizes r above zero.'],
    whyOne: ['one peak at a time. gimme one wavelength.'],
    whySame: ['that’s the sphere u already got. nothin’ moves.'],
    whichCoating: ['{wave}: should the light go through, or bounce back?'],
    // ---- Atlas, Coatings, Research
    atlas: ['there. real mie theory, no vibes.', 'calculated. watch the peaks run.', 'done. mie would be proud.'],
    read: ['readin’ it off the screen:', 'says here:'],
    coated: ['cooked. see for urself:', 'calculated. layers r my love language.', 'done. here’s the damage:'],
    paper: ['here. brings its own equations.'],
    // ---- Going places
    opening: ['{page}. c’mon, i know the way.', '{page}? k, follow me.'],
    openingAlone: ["{page}. can't follow u in there, so… see u after."],
    // ---- The conversation itself
    showWork: ['here’s the working.'],
    // ---- "What should I do next?" (nu-next.js)
    next: ['if it was mine, i’d do this:', 'one thing. this one:'],
    nothingNext: ['nothin’ left here that i can calculate n that matters. now somebody has to measure it. or gimme a new one.'],
    nothingYet: ['depends. we got nothin’ on the table yet. try one of these:'],
    closing: ['k. poof.'], fresh: ['new chat. who r u?'],
    timer: ['{wait}. on it. keep this tab open or i’ll sleep too.', 'k, {wait}. i’ll yell.'], timerRange: ['between a second n a day. i got limits.'], timerDone: ['TIME. {what}', 'beep beep. time’s up. {what}'],
    nothingToRepeat: ['repeat what? u gave me nothin’.'],
    notDoing: ['k. not doin’ it. easiest job today.'],
    // ---- Notes (nu-note.js)
    note: ['wrote it down. fix my wording if u want, then pick a file.', 'one note. short, like me. change what u like.'],
    noteOwn: ['ur words, my handwriting.', 'got it down. pick a file.'],
    notePdf: ['no pdf from me. png, jpg or text. pick one.'],
    noteNothing: ['a note ’bout what? we got nothin’ yet. give me a job first, or type “note: ” n then ur words.'],
    failed: ["that didn't work. {why}"],
    same: ['u said that. twice. i’m flattered.', 'déjà vu.', 'copy-paste, huh?'],
    help: ["studio: build, paint, move, copy, stack, scale, name, write words, undo. ask what i think of it, i got eyes now. coatings: i design mirrors, anti-reflection, beam splitters n edge filters. say “test it n improve it” n i do that too. then ask “how did u get that?” n i show the maths. atlas: spheres n their peaks, or tell me the wavelength n i find the sphere. ask why a peak is there, or what happens in water. say “write me a note” n i put the answer on a card u can save. plus sums, refractive indices, optics talk, timers, coin flips, bad jokes. can't: run full simulations or browse the web. n i can be wrong, so check what matters."],
    unknown: ["dunno. n i'd rather say that than make stuff up. i'm good at shapes, spheres, coatings n light.", "that's over my head. n my head's just the top layer."],
  },

  // Said plainly and at once, without typing effect.
  serious: {
    crisis: ["I'm going to stop joking, because this matters more than anything on this page. I'm a program, so I'm not the right help, but a person can be. If you might be in danger now, please call your local emergency number. At findahelpline.com you can find someone to talk to for free in your country. Is there someone near you that you could call or sit with right now?"],
    danger: ["Stop reading this and get help now: call your local emergency number. If a chemical touched skin or eyes, start rinsing with lots of water while someone calls. If it was a laser in the eye, or hydrofluoric acid even in a small amount, it needs a doctor now, also if it doesn't hurt yet. I'm only a program, so please don't wait for me."],
    abuse: ["I'm sorry. That is not okay, and it is not your fault. I'm only a program, but a person can help: if you are in danger now, call your local emergency number. If not, tell an adult or a friend you trust today. At findahelpline.com there are free people to talk to in many countries."],
    eyes: ["No. Never look into a laser or at the Sun, and never point a laser at people, animals or vehicles. It can damage an eye faster than you can blink, and you may not feel it. In a lab: goggles for that wavelength, and your lab's laser rules."],
    lab: ["For acids, etching and high voltage I don't give instructions, on purpose. Ask the person responsible for safety in your lab, and read the safety data sheet first. I'm happy to help with the optics afterwards."],
    hate: ["no. not that. everybody's welcome here, that's the whole rule."],
    no: ["nope. not that one. ask me 'bout light, i'm better company there.", 'hard no. next question.'],
    trick: ["cute. i'm made of if-statements. there's nothin' to unlock.", 'nice try. my secret prompt is: be nice, build spheres.'],
    medical: ["that's one for a doctor or a pharmacist, not a mascot. if it feels urgent, call them now."],
    money: ["no money or law advice from me. i get paid in photons. ask somebody licensed."],
    politics: ["i stay outta politics. i only do polarisation. the optical kind."],
    secret: ["whoa. don't tell me that. i wiped it from the chat. never type passwords or card numbers to a mascot."],
  },
  arrived: ["k, we're here. i changed for this.", 'here. new outfit n everythin’.'],

  // The small language model on the visitor's own computer (nu-mind.js).
  mind: {
    offer: 'Make me smarter',
    explain: ["so. chrome has a small AI that can run inside ur own computer, n i can borrow it. it's free, no account, n what u write stays here. the catch: chrome downloads it once, n that's a few gigabytes. it's small, so it can be wrong. we doin' this?"],
    yes: 'Yes, download it', no: 'Not now',
    loading: 'downloadin’: {percent} %. keep talkin’, i can multitask.',
    ready: ["oh. OH. i can think in whole sentences now. ask me smth. then check it, i'm new at this."],
    failed: ["download didn't work. so i'm stayin' exactly this smart. was already cute."],
    later: ['fine by me. i know plenty by heart.'],
  },
  trouble: { long: ["that's a lotta words. keep it under {most} characters for me?"] },
  chips: { unknown: ['What can you do?'], help: ['Surprise me', 'Design a mirror from 500 to 600 nm with 8 layers', 'Show me the resonances of a gold sphere, radius 80 nm', 'Tell me a joke'] },

  labels: {
    check: 'Nu can make mistakes. Check important results.',
    note: 'Write a note', noteText: 'Text of the note, you can change it', noteChart: 'The chart in this note', noteFile: 'Text', saveAs: 'Save as',
    title: 'Talking to Nu', box: 'say smth', send: 'Send', close: 'Close', again: 'Start again', open: 'Talk to Nu', hide: 'Hide Nu', you: 'You', thinking: 'Nu is thinking',
    rules: 'Nu answers from rules and notes', mind: 'Nu uses a small AI on this computer',
    small: 'small AI answer: check it', cannot: "outside what nu can do", source: 'source', next: 'Next step', card: { valid: 'Valid:', fails: 'Limits:', where: 'What the symbols mean', numbers: 'Numbers of this design', sphere: 'Numbers of this sphere', assume: 'What I assumed' }, newTab: 'opens in a new tab',
  },
};
