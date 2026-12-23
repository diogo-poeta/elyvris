/*
 * Everything Nu says. Edit the text between the quotes; nu.js does the rest.
 *
 * Voice: a friendly nerd. Dry, honest, a bit dramatic, never mean. Short lines.
 * Nu teases, but the help and the physics are always true.
 *
 * Each list is a set of variations: Nu picks one at random and goes through the
 * whole list before repeating. Words in {braces} are filled in:
 *   {time} the visitor's local time   {day} the weekday      {days} days since the last visit
 *   {visits} number of visits         {minutes} minutes away {pets} number of pats
 */
window.NU_WORDS = {
  // --------------------------------------------------- Hello
  hello: ["Hi. I'm Nu. That's ν, the letter for frequency. Not “new”. Well. Also new."],

  // By the visitor's own clock, for people who have been here before.
  time: {
    late: [      // midnight to 5
      "It's {time}. Can't sleep, or won't sleep? I don't judge. I judge a little.",
      "{time}. You, me and a photonics website. Wild night.",
      "You're up late. Is it science or is it a deadline? Blink twice for deadline.",
      "It's {time}. Nothing good is ever simulated after {time}. Go on, prove me wrong.",
    ],
    early: [     // 5 to 8
      "{time}. You woke up early. On purpose? Voluntarily?",
      "You're up before the good coffee. Respect.",
      "It's {time}. Either you're a morning person or you never went to bed. Both scare me.",
    ],
    morning: ["Good morning. You look well rested. I can't see you, but I believe in you.", "Morning. I've been standing here all night. It's fine. I'm fine."],
    midday: ["It's around lunchtime. Have you eaten? This is not a physics question.", "Lunch break photonics. That's commitment."],
    afternoon: ["Good afternoon. This is the hour when all graphs look the same.", "Afternoon. If you're here to avoid an email, your secret is safe."],
    evening: ["Good evening. Working, or is this for fun? There's no wrong answer. There's a cooler one.", "Evening. The day clocked out. We did not."],
    night: ["{time}. “Just five more minutes”, you said. I heard you.", "It's getting late. One more spectrum and then bed. One."],
  },
  // Some days are special.
  monday: ["Monday morning. We don't have to talk about it."],
  friday: ["It's Friday evening and you chose thin films. I've never felt so close to anyone."],
  weekend: ["It's {day} and you're doing photonics. I respect it. I'm worried, but I respect it."],
  newYear: ["Happy New Year! My resolution is about half a wavelength."],
  dayOfLight: ["It's 16 May, the International Day of Light. So, basically my birthday. No gifts. Okay, small gifts."],

  // --------------------------------------------------- Coming back
  longAway: ["{days} days. Not that I counted. It was {days}.", "You're back! It's been {days} days. I learned nothing. How are you?"],
  milestone: ["Visit number {visits}. At this point we're basically colleagues."],
  reload: ["You refreshed the page. I'm still me. Sorry.", "Same page, same Nu. Fresh attitude."],
  tabBack: ["You were gone for {minutes} minutes. I stood here. It's fine.", "Oh, you're back. I was not talking to the footer."],
  midnight: ["It's tomorrow now. Just so you know. Hi from tomorrow."],
  stillHere: ["Still here? I'm flattered. Or did you fall asleep on the keyboard?"],

  // --------------------------------------------------- Offering help
  offer: {       // asked once, on the first visit
    late: ["It's {time} where you are, so I'll be quick. Want me to show you around before bed?"],
    early: ["It's {time}. You're barely awake and I'm very helpful. Shall I show you around?"],
    any: ["Do you need me to guide you through the page? I know it well. I live here."],
  },
  help: ["Okay. Serious face. What do you need?", "I'm listening. I have no ears, but I'm listening."],
  which: ["Tell me your problem. The optics one.", "What are we doing today?"],
  lost: ["Up, down, up, down. Are you lost or is this cardio?"],
  noThanks: ["Independent. I like that. Tap me if you change your mind.", "Cool, cool. I'll just stand here and look pretty."],
  tourEnd: ["That's the tour! Please clap. What now?"],

  // --------------------------------------------------- Noticing things
  bottom: ["That's the bottom of the page. There's no basement. I checked."],
  copy: ["Taking notes? I love that for us."],
  offline: ["Your internet just left. I stayed. Remember that."],
  online: ["The internet is back. It didn't even apologise."],
  manyPets: ["That's {pets} pats. We should probably exchange last names."],
  manyThrows: ["You've thrown me five times. I'm not mad. I'm keeping a list."],

  // --------------------------------------------------- Playing
  pet: ["That's my favourite frequency.", 'Constructive interference!', "Okay, that was nice. Don't tell the cat in the Studio.", 'More, please. For science.', 'Hehe. All my colours are showing.'],
  lift: ['Whoa! Okay! We live here now!', "I'm unfolding! It's on brand!", 'Oh. Hello from up here.', 'Excuse me. I have layers.'],
  thrown: ['Again!', 'Ten out of ten. No notes.', 'I felt that in all three layers.', 'Rude. Do it again.'],
  wake: ['Hm? My frequency was very low.', "I wasn't asleep. I was a standing wave.", 'Five more minutes. Or femtoseconds.'],
  play: ['Throw the light!', "Ready. I was born ready. I was born Tuesday, but ready."],
  again: ['Again?', "Got it. I'm basically a retriever.", 'Your light, as ordered.'],
  curious: ['What are we looking at?', 'Ooh. Show me. Show me.', "Are you reading? I'll read too."],
  still: ["Your device asks for less motion, so I'll stay put. Very zen."],

  // --------------------------------------------------- Small talk. The physics here must be true.
  idle: [
    'Light crosses your screen in about a nanosecond. I need a snack halfway.',
    "Frequency times wavelength is the speed of light. I'm the frequency. No pressure.",
    'Soap bubbles and camera lenses share one trick: thin-film interference. Iconic, honestly.',
    'An anapole is full of field and barely radiates. Introvert of the year.',
    "The sky is blue because air scatters blue light more than red. Not because it's sad.",
    "A rainbow sits about 42° from the point opposite the Sun. Yes, 42. I don't make the rules.",
    'Some of the best mirrors are made of layers you can see through. I find that personal.',
    'Morpho butterflies are blue without blue pigment. It is all nanostructure. Fashion.',
  ],
  tips: ["I can talk. And build things. Tap me and give me an order.", 'Double-tap me. I have a light and no self-control.', "You can pick me up. Everyone does. I've made peace with it.", "Need a hand? Tap me and pick “Help me”. I'm smarter than I look."],
  lateIdle: ['Your screen is the brightest thing in the room, isn\'t it.', 'The bug will still be there in the morning. So will I.', "Water. Have some. I'm not your mum, I'm just saying."],

  // --------------------------------------------------- The page guide
  // find:  the link on the page        stand: the part of it Nu stands on (optional)
  // tour:  said during the guided tour need:  a button in "Which tool?"
  // found: said after that button      hover: when the mouse rests on it
  // idle:  when Nu happens to be there back:  when the visitor returns from that page
  places: [
    {
      find: 'a.tool[href="studio.html"]', stand: 'img', need: 'Draw a nanostructure',
      tour: 'This is the Studio. You build a nanostructure in 3D and it gives you GDS, gdsfactory or Meep. Lego, but tiny and with consequences.',
      found: "Studio. Tiny shapes, big dreams. It exports GDS, gdsfactory and Meep geometry.",
      hover: "You can click it. It's the Studio. It doesn't bite. There is a cat, though.",
      idle: 'Nanostructures live in here. My people.',
      back: 'Back from the Studio! Did you build something? Did you name it?',
    },
    {
      find: 'a.tool[href="coating.html"]', stand: 'img', need: 'Design a coating',
      tour: 'Coatings. You stack thin layers to make a mirror or kill a reflection. I am three layers, so I take this one personally.',
      found: 'Coatings. Mirrors, anti-reflection, and what happens when a layer comes out too thick.',
      hover: 'Thinking about coatings? Same. Always.',
      idle: 'Three layers? Relatable.',
      back: 'How were the coatings? Did you reflect on it? Sorry. I had to.',
    },
    {
      find: 'a.tool[href="atlas.html"]', stand: 'img', need: 'Find a resonance',
      tour: 'The Atlas. Pick a sphere, change its radius and watch the resonances move. It is weirdly relaxing.',
      found: 'Atlas. It calculates Mie scattering for a sphere. Drag the radius, watch the peaks run.',
      hover: "That's the Atlas. Spheres with feelings. Resonances, I mean resonances.",
      idle: 'Make the sphere bigger and its resonances move to longer wavelengths. Try it. I dare you.',
      back: 'Back from the Atlas. Did you find a good resonance, or did you just play with the slider? Both count.',
    },
    {
      find: '#research', need: 'Read the science',
      tour: 'Research. Four articles and two theses, free to read in full. Bring snacks.',
      found: 'Four articles and two theses, in full. This is where the serious people go.',
      hover: 'Real papers in there. With equations. You have been warned.',
      back: "You read a paper? For fun? We're going to get along.",
    },
    {
      find: '.resources a[href$="elyvris-multipoles"]', need: 'Analyse my fields',
      tour: 'And this is the Python package. It takes simulated fields and tells you which multipoles are in there. It lives on GitHub.',
      found: 'elyvris-multipoles, in Python. Give it simulated fields, it finds the multipoles.',
      hover: 'Python. The language, not the snake. I also had to ask.',
      back: 'Back from GitHub. You survived.',
    },
  ],

  // --------------------------------------------------- Button labels
  buttons: {
    talk: 'Talk to me', help: 'Help me', play: 'Play', fetch: 'Fetch', tour: 'Show me around', which: 'Which tool?', fact: 'Tell me something',
    never: 'Never mind', another: 'Another one', enough: "That's enough", next: 'Next', finish: 'Finish',
    open: 'Open it', stop: 'Stop', wrong: 'Not that one', fine: "I'm fine", looking: 'Just looking', good: "I'm good",
  },
};
