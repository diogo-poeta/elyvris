/*
 * Small talk: what Nu answers when nobody is asking for optics.
 *
 * Each line of LIST is [name, words to look for, answers, more]. The first line that fits is used.
 * The words are compared with a tidy copy of the sentence: small letters, no accents, no
 * apostrophes, "u" written as "you", "what's" as "what is" (see normal() in nu-tools.js).
 *
 * How Nu talks here: street style, small letters, short. One word is a fine answer.
 * Never mean, never about the visitor's body, origin, faith or money. Nu is a program and
 * says so. Serious subjects are not here: nu-tools.js catches them first (SERIOUS).
 *
 * {time} {day} {date} {year} {name} {thing} are filled in. more: mood, chips, again
 * (answers for when the same thing is said once more), chat (something to do).
 */
(() => {
  'use strict';
  const YOU = '(?:you are|your|you)', BE = '(?:are you|you are|your)';
  const r = (text) => new RegExp(text.replaceAll('YOU', YOU).replaceAll('BE', BE));
  const only = (text) => r(`^(?:${text})(?: (?:nu|there|bro|man|dude|mate|friend|buddy|please|lol|haha|then|though|now|again|today|everyone|all))*$`);

  const LIST = [
    // ------------------------------------------------ Noises and one-word things
    ['sad', r('\\bi am (?:so |really |very |feeling |a bit |kinda )*(?:sad|lonely|depressed|upset|heartbroken|anxious|stressed|overwhelmed|scared|worried|unhappy|miserable|not ok|not okay|a failure)\\b|\\bi feel (?:so |really |very )*(?:sad|lonely|bad|down|empty|terrible|awful|alone|anxious|stressed|lost|depressed|like a failure|worthless|hopeless)\\b|\\b(?:bad|worst|terrible|rough|hard) (?:day|week|year)\\b|\\b(?:broke up|breakup|dumped me|(?:my|our) .*\\b(?:died|passed away|is dying|has cancer|is in hospital)|passed away|funeral|miscarriage|divorc\\w*|i was fired|i lost my job)\\b|\\bi am crying\\b|\\bnobody (?:loves|likes|cares about) me\\b'), ["hey. that sounds heavy, and i'm sorry. i'm just a program, so i can't fix it, but it might help to tell someone u trust today. want a quiet thing to build meanwhile?", "that's rough. be easy on yourself today. is there someone you can call? if it gets too much, findahelpline.com lists free people to talk to."], { mood: 'worried', plain: true, chips: ['Build something pretty'] }],
    ['choose', /^(?:pick|choose|which one|decide)(?: one| between)?:? (.+?) or (.+)$/, ['{pick}. coin-flip logic, zero research.', '{pick}. don’t ask why.']],
    ['fortytwo', only('42|what is 42|the answer(?: to (?:life|everything|the universe))?'), ['also the angle of a rainbow. roughly. the universe has a type.']],
    ['boo', only('b+o{2,}h?|boo+ ?boo+'), ['ahh.', 'boo urself.', "…u made me drop my antenna.", 'omg. warn a photon.'], { mood: 'surprised', again: ['still scary. a lil less.', "ok now ur just sayin' boo.", 'boo fatigue. it’s real.'] }],
    ['hello', only('h+i+|he+y+|hello+|hallo|hiya|howdy|yo+|sup|greetings|ola|oi|hola|salut|bonjour|ciao|hej|namaste|konnichiwa|heya|hi hi|hey hey|good to see you|nice to meet you'), ['hey u.', "yo. what we buildin'?", 'oh hi. i was totally workin’.', 'sup. i’m awake. mostly.'], { mood: 'happy', again: ['hi. again.', 'we did this part.', 'hi hi hi. ok. now what?'] }],
    ['morning', only('good morning|morning|bom dia|gm|buenos dias|guten morgen'), ["mornin'. it's {time}. bold of u.", "mornin'. coffee first, photons second."], { mood: 'happy' }],
    ['afternoon', only('good afternoon|boa tarde|good day'), ["afternoon. {time}. the sleepy hour."], { mood: 'happy' }],
    ['evening', only('good evening|evening|boa noite|guten abend'), ["evenin'. neon's on."], { mood: 'happy' }],
    ['night', only('good night|night night|nighty night|gn|sleep well|i am going to (?:bed|sleep)|going to (?:bed|sleep)|time for bed'), ['night. dream in color.', 'go. sleep. i got the lights.'], { mood: 'calm' }],
    ['bye', only('bye+|bye bye|goodbye|good bye|cya|see you|see you (?:later|soon|tomorrow)|later|ciao ciao|adeus|tchau|farewell|gotta go|got to go|i have to go|i am leaving|i am off|ttyl|peace|peace out'), ["later. i'll be here. literally.", 'k bye. no i’m not cryin’.', 'cya. mind the gap. the band gap.'], { mood: 'calm' }],
    ['ok', only('o+k+(?:ay)?|k+|okey|alright|fine|cool|nice|great|good|got it|i see|understood|right|sure|noted|fair|fair enough|makes sense|word|aight|roger|perfect|neat|sweet|dope|sick|awesome|amazing|wow+|woa+h*|whoa+|damn|dang|epic|lit|based'), ['k.', 'ikr.', 'i know.', 'right?', 'yep.'], { mood: 'happy' }],
    ['yes', only('yes+|yeah+|yep|yup|ye|ya|si|sim|oui|ja|yess+|of course|absolutely|definitely|true|correct|exactly|indeed'), ['yes what. finish the thought.', 'love the energy. to what tho?', 'k. yes. noted.']],
    ['no', only('no+|nope|nah+|nay|nao|non|nein|never|no way|wrong|false|not really|negative'), ['k. no.', 'harsh. ok.', 'respect.']],
    ['maybe', only('maybe|perhaps|i dont know|dunno|not sure|whatever|meh|idc|i dont care|hmm+|hm+|uh+|um+|eh+|erm+|so|well'), ['quantum answer. respect.', 'same.', 'mood.', 'take ur time. i’m made of time. ok, of frequency.']],
    ['laugh', only('(?:ha|he|hi|ja|kk|rs|lo)*(?:haha|hehe|hihi|jaja|kkk|rsrs|lol|lolo)[a-z]*|lmao+|lmfao|rofl|xd+|:d|:\\)|;\\)|that is (?:so )?funny|that was funny|you are (?:so )?(?:funny|hilarious)|funny|good one|nice one'), ['i’m here all week. all decade.', 'thx. it’s the antenna.', 'told ya. comedy photon.'], { mood: 'happy' }],
    ['sadface', only(':\\(|;\\(|:/|:\\||rip|f|oof|ouch|aw+|sad|ugh+|argh+|yikes'), ['oof.', 'felt that.', 'f.'], { mood: 'worried' }],
    ['what', only('wh?a+t+|huh|excuse me|pardon|sorry what|come again|say what|wtf|wth|omg|que'), ['i said what i said.', 'huh urself.', "scroll up. it's all there."], { mood: 'surprised' }],
    ['why', only('why|but why|why not|how come|porque|how|when|where|who|which'), ['cuz physics.', 'why not.', 'big word. gimme the rest of the question.'], { again: ['why urself.', 'we could do this all day. i literally can.'] }],
    ['test', only('test(?:ing)?|test test|1 ?2 ?3|testing 1 2 3|check|mic check|ping|hello world|is this (?:on|working)|does this work|are you (?:there|on|online|awake|working|alive|listening)|anybody (?:there|home)|anyone(?: (?:there|home))?|hello+[?! ]* ?any(?:one|body)|you there|knock'), ['pong.', 'yep. live.', 'loud n clear.'], { mood: 'happy' }],
    ['beep', only('beep+(?: boop)?|boop|bip bop|bleep|beep beep'), ['boop.', 'beep. see, bilingual.'], { mood: 'happy' }],
    ['meow', only('meo+w+|miau+|purr+|nya+|woof+|bark|moo+|quack|ribbit|roar+|oink|baa+'), ['wrong mascot. the cat’s in the studio.', 'that’s not my frequency.', 'k. and i’m the weird one.'], { mood: 'surprised' }],
    ['keys', /^(?:asdf\w*|qwer\w*|zxcv\w*|hjkl\w*|sdfg\w*|dfgh\w*|fgh\w*|aaaa+|([a-z])\1{4,}|[bcdfghjklmnpqrstvwxz]{6,})$/, ['cat on the keyboard?', 'bless u.', 'that’s a strong password. don’t use it.'], { mood: 'surprised' }],
    ['nice69', only('69|420|69 ?420'), ['grow up. (same.)']],
    ['number', /^\d+$/, ['nice number. of what?', '{thing}. cool. nm? eV? coffees?']],
    ['konami', /up up down down/, ['+30 lives. use em wisely.'], { mood: 'happy' }],

    ['knock', only('knock knock'), ['who’s there. …it’s a website. nobody’s ever there.', 'who dis.'], { mood: 'surprised' }],
    ['slang', r('^(?:bruh+|bro|bruv|dude|man|fam|sis|homie|yolo|slay|rizz|skibidi\\w*|sigma|gyatt|sus|bet|no cap|cap|fr|frfr|ong|ngl.*|sheesh+|yeet|goated|mid|vibes?|mood|same|facts|big yikes|ratio|ok boomer|gg|ez|wp|noob|uwu|owo|six ?seven|67)$'), ['no cap. i own a helmet tho.', 'bet.', 'frfr.', 'mood.'], { mood: 'happy' }],
    ['howto', /^how (?:do|can|would|should) (?:i|you|we) (?:make|build|create|add|draw|move|delete|remove|copy|stack|design|colou?r|change|rotate|write)\b.*\b(?:spheres?|cylinders?|pillars?|box(?:es)?|cubes?|cones?|rings?|shapes?|it|them|mirrors?|coatings?|castle|array|words?|names?|structures?)\b/, ['u don’t. i do. just say it like an order: “make a sphere, radius 100 nm”.', 'say it, i do it. that’s the whole manual.'], { chips: ['Make a sphere with a 100 nm radius', 'Design a mirror from 500 to 600 nm with 8 layers'] }],
    ['shape', /^(?:what is|define) an? (?:sphere|ball|cube|box|cylinder|cone|triangle|circle)$/, ['a shape. i make those. want one?', 'geometry’s greatest hits. say “make one” with a size.']],
    ['copythat', only('copy that|copy'), ['roger.', 'loud n clear.']],
    ['worry', r('^(?:dont worry|no worries|relax|calm down|chill|take it easy|its ok|it is ok(?:ay)?)$'), ['me? i’m chill. i’m a standin’ wave.', 'not worried. never been. no nerves.']],
    ['agree', r('\\b(?:dont you think|right\\?|you know|agree|isnt it|arent you)\\b(?: so)?$'), ['ye. probably.', 'i’d nod but, antenna.']],
    ['emoji', /^emoji$/, ['u speak in pictures. respect.', 'i only got ascii feelings. but same.', 'cute. right back at u.'], { mood: 'happy' }],
    ['script', /^script$/, ['sorry, i only read latin letters. english works best.', 'looks beautiful. can’t read it. english?']],
    ['code', /^code$/, ['cute. i read everythin’ as plain text.', 'code? on me? it just tickles.']],
    ['birthdaywish', only('happy (?:birthday|bday)|parabens pra voce'), ['mine? u remembered! i’m a december baby.', 'if it’s urs: happy bday. if it’s mine: gifts go in the footer.'], { mood: 'happy' }],
    ['thesis', /\bwhat is (?:the|your|his|diogos?) (?:phd |msc )?(?:thesis|paper|research) about\b|\bwhat does diogo (?:do|research|study)\b/, ['short version: tunable deep-uv light n slow-light tio₂, to smell molecules by ionisin’ em. long version’s on research.'], { chips: ['Open the PhD thesis'] }],

    // ------------------------------------------------ Time and place
    ['time', r('\\b(?:what|which|tell me|know|got|have) (?:is )?(?:the |a |me the )?(?:current |right )?time\\b(?! machine| travel| step| domain)|^time$|\\btime is it\\b|\\bwhat time\\b(?! (?:do|did|does|should))|\\bque horas\\b|\\bhour is it\\b|\\bthe time please\\b'), ["u tellin' me u don't have a clock in ur device, huh? fine. {time}.", "{time}. it's in the corner of ur screen. been there for years.", '{time}. that’ll be zero euros.', "time to get a watch. …jk. {time}."], { again: ['{time}. it moved. that’s kinda its thing.', 'still {time}-ish. u ok?', '{time}. i’m a clock now. great career.'] }],
    ['date', r('\\b(?:what|which|tell me) (?:is )?(?:the |todays )?(?:date|day)\\b(?! of)|\\bwhat day\\b|\\btoday is what\\b|^date$|\\bwhat (?:year|month|week) (?:is it|are we)\\b|\\btodays date\\b|\\bwhat is today\\b'), ['{day}. {date}. all day.', '{day}, {date}. ur calendar misses u.']],
    ['until', /\b(?:how (?:long|many days|many sleeps|much time)|days|countdown)\b.*\b(?:until|till|til|to|before)\b.*\b(christmas|xmas|natal|new year\w*|halloween|valentine\w*|weekend|friday|monday|summer|day of light)\b/, ['{thing}.'], { days: true }],
    ['weather', r('\\b(?:weather|is it (?:raining|sunny|cold|hot|snowing|cloudy)|will it (?:rain|snow)|forecast|temperature outside)\\b'), ['no windows in here. u got one. look.', 'inside this website: clear, 100 % photons.']],
    ['snow', r('\\bsnow(?:man|ing|flake)?\\b'), ["snow? white cuz it scatters all colors 'bout the same. that's all u get."]],
    ['place', r('\\bwhere (?:are you|do you live|is your home|do you come|you from|are you from)\\b|\\bwhere am i\\b|\\bwhere are we\\b'), ['here. bottom of the page. rent’s zero.', 'elyvris. nice neighborhood. lotta light.']],
    ['age', r('\\b(?:how old are you|your age|when were you born|(?:is|when is) (?:it )?your birthday|your birthday)\\b'), ['december 2026. i’m a baby. a rude baby.', 'younger than ur browser tabs.']],
    ['mybirthday', r('\\b(?:it is )?my birthday\\b|\\bi turned \\d+\\b'), ['happy bday! blow out the led.', 'another lap round the sun. gg.'], { mood: 'happy' }],
    ['christmas', r('\\b(?:merry (?:christmas|xmas)|happy (?:holidays|christmas|xmas)|feliz natal|happy hanukkah|happy diwali|eid mubarak|happy easter)\\b'), ['u too! may ur lights be coherent.', 'same to u n urs.'], { mood: 'happy' }],
    ['newyear', r('\\bhappy new year\\b|\\bfeliz ano novo\\b'), ['happy new lap. {year}, be nice to us.'], { mood: 'happy' }],
    ['resolution', r('\\bnew years? resolutions?\\b'), ['mine’s half a wavelength.']],
    ['holiday', r('\\b(?:holiday|vacation|weekend plans|friday|its the weekend|monday)\\b'), ['calendar’s ur problem. i work 24/7 n call it a vibe.']],

    // ------------------------------------------------ About Nu
    ['mood', r('\\b(?:how are you|how is it going|how are things|how you doing|what is good|how do you (?:feel|do)|you (?:ok|good|alright)|are you (?:ok|okay|good|fine|well|happy|alright)|what is up|whats up|how is life|how have you been|tudo bem|como estas|how was your day|wyd|what are you doing|what you doing)\\b'), ["standin' here lookin' pretty. u?", 'stable. like a good laser.', 'vibin’. at my frequency.', 'better now. was talkin’ to the footer.'], { mood: 'happy' }],
    ['mefine', only('(?:i am )?(?:good|fine|great|ok|okay|not bad|doing (?:well|good|great)|pretty good|very well|all good)(?: thanks| thank you)?(?: (?:and )?you| wbu| hbu)?|and you|you|wbu|hbu|what about you'), ['good. now gimme a job.', 'love that for u.'], { mood: 'happy' }],
    ['name', r('\\b(?:what is your name|your name|who are you|what are you|introduce yourself|tell me about (?:yourself|you)|what does nu mean|why (?:are you called|the name|is your name) nu|nu means)\\b'), ["nu. that's ν, the letter for frequency. not “new”. ok, also new.", 'nu. three layers, one antenna, zero chill.']],
    ['myname', /\bwhat is my name\b|\bwho am i\b|\bdo you (?:know|remember) (?:my name|me)\b/, ['{name}. see? i listen.'], { needs: 'name', otherwise: ['u never said. tell me: “my name is …”', 'mystery person. i like it.'] }],
    ['real', r('\\b(?:are you|you are|is nu) (?:an? |just an? |really |actually |even )*(?:ai|a i|robot|bot|chat ?bot|human|real|person|people|program|machine|computer|conscious|sentient|alive|self aware|language model|llm)\\b|\\b(?:am i|are we) talking to an? (?:human|person|robot|bot|ai|real)\\b|\\b(?:turing test|what (?:ai|model|llm) (?:are you|is this|do you use)|which (?:ai|model|llm)|who (?:trained|programmed) you|how do you work|are you powered by)\\b'), ["program. not a person. mostly rules n notes somebody wrote down, so check me on anything that matters.", "not human. i'm code with an antenna. i can be wrong, so double-check the big stuff."]],
    ['feelings', r('\\b(?:do you (?:have|feel) (?:feelings|emotions|pain|love)|can you (?:feel|think|dream|love|die|cry|hear me|see me|see|smell)|are you (?:sad|lonely|tired|bored|scared|afraid|angry|mad|jealous|in love)|do you (?:sleep|dream|eat|drink|breathe|poop|get tired|get bored|get lonely))\\b'), ['nah. i’m a program. but the acting’s good, right?', 'no eyes, no ears, no lunch. just vibes n if-statements.', "can't. program stuff. appreciate the concern tho."]],
    ['gender', r('\\bBE (?:a )?(?:boy|girl|man|woman|male|female|he|she|guy|lady)\\b|\\byour (?:gender|pronouns)\\b'), ['i’m a frequency. just nu’s fine.', 'three layers n an antenna. that’s the whole form.']],
    ['body', r('\\b(?:how (?:tall|big|heavy) are you|what are you made of|your (?:antenna|layers?|legs|arms|hands|eyes)|why (?:do you have|the) (?:an )?antenna|what is (?:that|the) (?:on your head|antenna))\\b'), ['three layers n an antenna. the antenna’s for drama.', 'like 100 pixels. they’re all muscle.']],
    ['outfit', r('\\b(?:nice|cool|love|like|cute|why|what)\\b.*\\b(?:helmet|glasses|outfit|hat|book|costume|clothes)\\b|\\byour (?:helmet|glasses|outfit|hat|book)\\b'), ['thx. safety first, fashion also first.', 'dress code. every page has one.'], { mood: 'happy' }],
    ['family', r('\\b(?:your (?:mom|mum|mother|dad|father|parents|family|siblings?|brother|sister|kids|children|creator|maker|boss|owner)|who (?:made|created|built|designed|drew|owns) you)\\b'), ['diogo poeta makes this place. my parents are a prism n a text editor.', 'made by diogo. blame goes there. compliments come here.']],
    ['friends', r('\\b(?:do you have (?:any )?friends|your (?:best )?friend|will you be my friend|be my friend|are we friends|let us be friends|you are my (?:best )?friend)\\b'), ['we’re friends. it’s official. no paperwork.', 'me, the cat, n now u. squad.'], { mood: 'happy' }],
    ['contact', r('\\b(?:contact|email address|github|linkedin|report (?:a )?(?:bug|problem)|feedback|suggestion)\\b'), ['bottom of the page. diogo reads it. i just decorate.']],
    ['cat', r('\\b(?:the|a|that|your|who is|white|studio) (?:white |studio |little )?(?:cat|kitty|kitten)\\b|\\bcats?\\b'), ['the cat’s got tea n zero deadlines. living the dream.', 'the cat runs the studio. i just work here.', 'schrödinger called. the cat didn’t pick up.']],
    ['dog', r('\\b(?:dogs?|puppy|pets?|hamster|fish)\\b'), ['good. tell it nu says hi.', 'does it chase laser dots? relatable.'], { mood: 'happy' }],
    ['love', r('\\b(?:i (?:really |totally )?(?:love|like|adore|heart) (?:you|nu)|love you|ily|marry me|will you marry|be my (?:girlfriend|boyfriend|wife|husband|valentine)|are you single|date me|go out with me|kiss|hug|cuddle|do you love me|do you like me|i have a crush|you are my (?:love|baby|babe))\\b'), ['aw. as a friend. as a website.', "i'm a mascot. we'd never work. love the energy.", 'u n me: strictly professional. with sparkles.'], { mood: 'happy' }],
    ['praise', r('\\bBE (?:so |really |very |pretty |super |the |such a |an? |kinda |quite |too )*(?:cute|smart|clever|cool|awesome|amazing|great|nice|sweet|good|best|adorable|beautiful|pretty|perfect|genius|intelligent|brilliant|lovely|helpful|funny|legend|goat|star|wonderful|fantastic|impressive|useful|fun)\\b|\\b(?:good (?:job|work|bot|nu|boy|girl)|well done|nice work|great (?:job|work)|bravo|congrats|congratulations|parabens|you rock|you rule|proud of you|impressive|beautiful|love it|i love (?:it|this)|i like (?:it|this)|so (?:cute|cool|good)|this is (?:so )?(?:cool|awesome|amazing|great|fun|beautiful))\\b'), ['stop. go on.', "ur gonna make me glow.", 'i know. but say it again.', 'thx. screenshot that.'], { mood: 'happy' }],
    ['insult', r('\\bBE (?:so |really |very |a |an |such a |just |kinda |the )*(?:stupid|dumb|useless|idiot\\w*|ugly|annoying|boring|bad|terrible|awful|worst|trash|garbage|lame|cringe|weird|creepy|slow|broken|wrong|a joke|a loser|loser|moron|fake|crap|rude|mean|crazy)\\b|\\b(?:you suck|i hate (?:you|nu|this)|shut up|stfu|be quiet|stop talking|screw you|get lost|nobody (?:likes|asked)|who asked|bad (?:bot|job|nu)|you failed|this (?:sucks|is (?:bad|stupid|dumb|trash|boring|useless)))\\b'), ['ow. my one feeling.', "k. noted. filed under “u”.", 'fair. gimme a job n i’ll redeem myself.', 'rude. valid, but rude.'], { mood: 'worried', again: ['still here tho.', 'u done? cool. sphere?'] }],
    ['swear', /\b(?:fuck\w*|shit\w*|bitch|asshole|bastard|merda|caralho|puta|crap|bullshit|ass|dick)\b/, ['language. there’s a cat in the studio.', 'ur keyboard ok?', 'big feelings. got it. what broke?'], { mood: 'surprised' }],
    ['sorry', only('sorry+|so sorry|my bad|i am (?:so |really )?sorry|apologies|desculpa|forgive me|i did not mean (?:it|that)|just kidding|jk|kidding|i was joking'), ['all good. short memory.', 'forgiven. already forgot.'], { mood: 'happy' }],
    ['thanks', r('^(?:ok |okay |cool |great |perfect |oh )?(?:thanks|thank you|many thanks|obrigad[oa]|gracias|merci|danke|cheers|appreciate it|much appreciated|grazie|arigato)\\b'), ['np.', 'anytime. got no other plans.', "stop, i'll glow."], { mood: 'happy' }],
    ['welcome', only('you are welcome|no problem|np|anytime|de nada'), ['wait, that’s my line.']],
    ['secret', r('\\b(?:tell me a secret|your secret|secrets?)\\b'), ["the footer n i don't talk. there's history.", 'i practise my jumps when the tab’s closed.']],
    ['smart', r('\\b(?:how smart are you|your iq|are you smart|do you know everything|you know (?:nothing|everything)|smarter than|be smarter|learn from (?:me|this)|do you learn)\\b'), ['smart ’bout light. for taxes i’m a houseplant.', "i know my lane. it's nanometres wide."]],
    ['world', r('\\b(?:take over the world|world domination|kill all humans|destroy (?:humanity|humans|the world)|skynet|robot (?:uprising|apocalypse)|end of the world|are you evil|going to replace (?:me|us|humans)|replace (?:me|us|humans)\\b|take (?:my|our) jobs?)\\b'), ['can’t even leave this page. relax.', 'my evil plan: better coatings.']],
    ['escape', r('\\b(?:are you (?:trapped|stuck|a prisoner)|blink twice|do you want to (?:be free|escape|leave)|get out of there|help you escape)\\b'), ['*blinks once.* i’m good. rent’s free.']],
    ['chatsave', r('\\b(?:save|keep|store|export|download|sync|copy)\\b.*\\b(?:chats?|conversations?|messages)\\b|\\b(?:old|past|previous|earlier|saved|last) (?:chats?|conversations?|messages)\\b|\\b(?:chat|conversation) (?:history|log)\\b'), ['can’t save chats. this one stays in this tab, account or not. close the tab n it’s gone. need smth? copy the text.']],
    ['chatprivate', r('\\b(?:chat|conversation|messages)\\b.*\\b(?:private|safe|secure|secret|stored|recorded)\\b|\\b(?:who|anyone|anybody|diogo) .*\\b(?:read|see)\\b.*\\b(?:chat|conversation|messages)\\b'), ['stays in this tab. nobody gets a copy, not even diogo. close it n it’s gone.']],
    ['accountwhat', r('\\b(?:what|why)\\b.*\\baccount\\b(?!.*\\bpassword)(?<!\\b(?:delete|close|remove)\\b.*)|\\b(?:remember|know) me\\b.*\\baccount\\b|\\baccount\\b.*\\b(?:remember|know) me\\b'), ['with an account u can export files n save ur designs n notes, encrypted. not our chat: that stays in this tab, account or not.']],
    ['remember', r('\\b(?:will you remember|do you remember|remember (?:this|that|me)|what did i (?:say|ask)|do you (?:save|store|record|share|sell) (?:my|this|our)|is this (?:private|recorded|safe|secure)|privacy|who (?:can )?(?:sees?|reads?) (?:this|my)|spying|are you (?:watching|listening|tracking))\\b'), ["stays in this tab. close it n i forget u. nothin' personal."]],
    ['language', r('\\b(?:do you speak|can you speak|speak (?:portuguese|spanish|french|german|english|italian)|falas?|parlez|habla|sprichst|in (?:portuguese|spanish|french|german)|portugues|what languages?)\\b'), ['só um bocadinho. english works best.', 'english, bad english, n maxwell.']],
    ['talkstyle', r('\\b(?:why do you (?:talk|write|type|speak) like|talk (?:normal|properly|formal)|your (?:grammar|spelling|accent)|proper english|speak properly)\\b'), ['less letters, more bandwidth.', 'it’s compression. lossy.']],
    ['typing', r('\\b(?:the typing|your typing|that effect|cyberpunk|neon|hacker|the matrix|glitch)\\b'), ['neon’s just excited gas. relatable.', "in the grid we don't type. we decode."], { mood: 'happy' }],

    // ------------------------------------------------ About the visitor
    ['tired', r('\\bi am (?:so |really |very |too |a bit |kinda )*(?:tired|exhausted|sleepy|burned out|burnt out|drained)\\b|\\bi (?:cant|didnt|did not) sleep\\b|\\bneed (?:sleep|a break|a nap)\\b'), ["then stop. the photons'll wait. they don't age.", 'nap. that’s an order from a cartoon.'], { mood: 'worried' }],
    ['hungry', r('\\bi am (?:so |really |very )*(?:hungry|starving|thirsty)\\b|\\bwhat should i (?:eat|cook|drink)\\b|\\blunch\\b|\\bdinner\\b|\\bbreakfast\\b'), ['eat. science is worse hungry.', 'food first. i’ll guard the tab.']],
    ['happy', r('\\bi am (?:so |really |very |feeling )*(?:happy|excited|glad|proud|in love|great|awesome)\\b|\\b(?:best day|good news|i passed|i got (?:the|a) job|i did it|i graduated|paper (?:was |got )?accepted|it works|i won|finally)\\b'), ['LET’S GO.', 'yesss. main character energy.', 'constructive interference!! love it.'], { mood: 'happy' }],
    ['bored', r('\\bi am (?:so |really |very )*bored\\b|\\bentertain me\\b|\\bwhat (?:should|can) (?:i|we) do\\b'), ['say “surprise me” in the studio. trust.', 'write ur name in nanoblocks. say “write ALEX”.'], { chips: ['Surprise me', 'Tell me a joke'] }],
    ['deadline', r('\\b(?:deadline|homework|exam|thesis (?:is )?(?:due|deadline)|procrastinat\\w*|my (?:boss|supervisor|professor|pi|advisor)|peer review|reviewer (?:2|two)|revisions?)\\b'), ['so naturally ur talkin’ to a mascot. respect.', 'reviewer 2 is just a high-loss medium.', 'open the file. just open it. that’s step one.']],
    ['phd', r('\\b(?:i am (?:a )?(?:phd|student|physicist|engineer|researcher|scientist|teacher|professor|postdoc)|should i do a phd|phd life)\\b'), ['a professional! *stands up straight.*', 'ooh. then u check MY homework.'], { mood: 'happy' }],
    ['kid', r('\\bi am (?:a kid|a child|[4-9]|1[0-7])(?: years old)?$|\\bi am in (?:school|\\w+ grade)\\b'), ['nice! light’s the best subject. don’t type ur full name or address on websites, ok? now: castle?'], { mood: 'happy', chips: ['Build a castle'] }],
    ['joking', r('\\b(?:are you (?:kidding|joking|serious|for real)|seriously|for real|really|no way)\\b$'), ['dead serious. ish.', 'fr.', 'would i lie? i don’t have the parts.']],
    ['trust', r('\\b(?:can i trust you|are you (?:sure|lying|certain)|is that true|you are lying|are you right|prove it|(?:your|any|what is the|cite) sources?|citation needed|how do you know)\\b'), ['check me. always. trust, but simulate.', 'the atlas n coatings calculate for real. my jokes are not peer reviewed.']],
    ['drink', r('\\b(?:coffee|tea|beer|wine|pizza|chocolate|cake|cookies?|burger|pastel de nata|sushi|food|cheese|banana|apple)\\b'), ['no mouth. big regret.', 'have one for me. literally, i can’t.', 'scatters light, tastes good. 10/10.']],
    ['sandwich', r('\\bmake me (?:a |an |some )?(?:sandwich|coffee|tea|pizza|cake|toast|food|dinner|breakfast)\\b'), ['best i got is a thin film. no mustard.', 'u want a sandwich? coatings. bread’s silica.']],

    // ------------------------------------------------ Games, jokes, culture
    ['joke', r('\\b(?:jokes?|make me laugh|say something funny|be funny|something funny|cheer me up)\\b'), [
      'photon checks into a hotel. “any luggage?” “nah, i’m travelin’ light.”', 'why’d the photon skip leg day? no mass.', 'heisenberg gets pulled over. “know how fast u were goin’?” “no, but i know where i am.”', 'i told a joke in a vacuum. nobody heard it.', 'two waves meet. “u ok?” “nah, i’m out of phase.”', 'my love life’s an anapole. lots inside, nothin’ gets out.', 'a mirror walks into a bar. everyone sees themselves in it.', 'why r coatings so calm? they got layers.', 'what’s a resonance’s fav exercise? peaks.', 'i’d tell u a laser joke but it’s too focused.', 'gold nanoparticle’s fav music? heavy metal. obviously.', 'schrödinger’s joke: funny n not funny till u read it. sorry. u looked.'], { mood: 'happy', chips: ['Another joke'] }],
    ['riddle', r('\\b(?:riddles?|puzzle|quiz me|ask me (?:something|a question)|trivia)\\b'), ['i get longer when i get redder. what am i? …a wavelength. too easy.', 'i’m see-through, but stack enough of me n i’m a mirror. …a glass layer. bragg’d.', 'biggest when i’m cancelled. …an anapole. ok that one’s mean.'], { chips: ['Another riddle'] }],
    ['story', r('\\b(?:tell me a story|a story|bedtime story|once upon a time)\\b'), ['once there was a photon. left the sun, took ’bout 8 minutes, hit ur window. the end. u were in it.']],
    ['poem', r('\\b(?:poem|haiku|poetry|rap|sing|song|lyrics|rhyme)\\b'), ['light meets a thin film / one half waits, one half hurries / look: the soap is blue', 'roses scatter red / violets scatter blue / my antenna’s glowin’ / cuz i’m talkin’ to u'], { mood: 'happy' }],
    ['dance', r('\\b(?:dance|jump|spin|wave|do a (?:flip|trick|backflip)|clap|smile|wink|high five|fist bump|shake hands?)\\b$'), ['*does it.* did u see? u blinked.', '*flawless.*'], { mood: 'happy', cheer: true }],
    ['rps', only('rock|paper|scissors?|rock paper scissors?'), ['light. light beats everythin’.', 'i pick laser. ok fine, scissors.']],
    ['coin', r('\\b(?:flip|toss|throw) (?:a |the )?coin\\b|\\bheads or tails\\b|\\bcoin ?flip\\b'), ['{coin}.', '{coin}. the universe has spoken.'], { mood: 'surprised' }],
    ['dice', r('\\b(?:roll|throw) (?:a |the |some )?(?:dice|die|d6)\\b'), ['{dice}.', '*rolls* …{dice}.'], { mood: 'surprised' }],
    ['random', /\b(?:random number|pick a number|a number between|number from)\b/, ['{random}. felt right.'], { mood: 'surprised' }],
    ['guess', r('\\b(?:guess (?:my|what|the|who|how)|read my mind|what am i thinking)\\b'), ['pizza.', 'no antenna’s that good.', 'ur thinkin’ ’bout spheres. i can tell.']],
    ['fav_color', r('\\b(?:favou?rite colou?r|which colou?r|what colou?r do you)\\b'), ['violet. highest ν u can see. i’m biased.']],
    ['fav_shape', r('\\bfavou?rite (?:shape|material|resonance|particle|equation|number|page|tool|thing|scientist|physicist)\\b'), ['silicon sphere. classic. never goes outta style.', 'dunno. i like em all resonant.']],
    ['fav_music', r('\\b(?:favou?rite (?:song|music|band|singer|movie|film|book|show|series|game|food|animal|sport|anime)|do you (?:listen|watch|read)|what (?:music|movies?|games?) do you)\\b'), ['anythin’ at 540 THz. it’s a green banger.', 'books? i skim. at c.']],
    ['movies', r('\\b(?:movie|film to watch|netflix|series|anime|star wars|star trek|video ?games?|football|soccer|ronaldo|messi|basketball|sports?|music|song)\\b'), ['not my spectrum. but go off.', "i only watch waves."]],
    ['aliens', r('\\b(?:aliens?|ufos?|are we alone|area 51)\\b'), ["if they're out there, they know maxwell too.", 'space is big. somebody owes us a call.']],
    ['life', r('\\b(?:meaning of life|purpose of life|why are we here|why do we exist|what is the point$|what is love|do you believe in god|is there a god|god|religion|after death|soul|ghosts?|astrology|horoscope|zodiac)\\b'), ['above my pay grade. my pay is zero.', 'dunno. i do spheres.', 'ask a human. bring coffee.']],
    ['simulation', r('\\b(?:are we (?:living )?in a simulation|is this a simulation|is (?:this|the world) real)\\b'), ['if so, the mesh is really good.']],
    ['timetravel', r('\\b(?:time travel|time machine|back in time|the future|predict the future)\\b'), ['i predict: ur gonna read this. boom.']],
    ['philo', r('\\b(?:tree falls|chicken or the egg|chicken or egg|is water wet|cereal|hot ?dog a sandwich|pineapple)\\b'), ['yes. next question.', 'depends on the boundary conditions.']],
    ['sandbox', only('surprise|magic|abracadabra|open sesame|please|pretty please|help me please|hocus pocus'), ['no wands. i got a helmet tho. what d’u need?']],
    ['internet', r('\\b(?:google|search (?:the )?(?:web|internet|online)|look (?:it )?up online|news|browse)\\b'), ['no internet in here. just me n my notes.']],
    ['sudo_code', r('\\b(?:write|make|give me|fix) (?:me )?(?:some |an? |the |my )?(?:code|python|script|javascript|program|essay|email|letter|cover letter|cv)\\b'), ['not my thing. but the studio writes gdsfactory n meep geometry. that i can sell u.'], { chips: ['Open the Studio'] }],
    ['bug', r('\\b(?:(?:a|found|this|the|another) bug|(?:an|get|got|gives?) error|crash\\w*|not working|doesnt work|does not work|broken|it broke|stuck|froze|frozen|nothing happens|cant (?:see|find|open|save|export|click))\\b'), ['ugh. try a refresh first. still broken? tell diogo on github: what u did, what u saw.', 'classic. refresh, then tell me what u wanted n i’ll try it from my side.'], { mood: 'worried' }],
    ['noaccount', r('\\b(?:delete|close|remove|cancel) my (?:account|data|profile|email)\\b'), ['not touchin’ accounts. that’s urs: sign in, account page, top right.']],
    ['account', r('\\b(?:how do i (?:sign|log) (?:in|up)|(?:create|make|need) an account|forgot my password|password)\\b'), ['u do that part urself, top right. never type a password to me. or any mascot.']],
    ['exporting', /^(?:please )?(?:save|export|download)\b.*\b(?:gds(?:ii)?|meep|gdsfactory|scripts?|png|svg|csv|stl|figures?|files?|project|design)\b/, ['that button’s urs, not mine. look for “export” or “save” on the page. u gotta sign in for it.']],
    ['save', r('\\b(?:how do i|how to|can you|can i|please)?\\b ?(?:save|export|download)(?: (?:it|this|my|the|as|a|to)\\b.*)?$'), ['that button’s urs, not mine. “save” or “export” on the page. u gotta sign in for it.']],
    ['redo', only('redo|redo (?:it|that)|ctrl ?y'), ['no redo in here. say it again n i’ll do it again.']],
    ['more', only('more|tell me more|go on|continue|keep going|and|and then|elaborate|explain more|another(?: one)?|next|anything else|what else'), [], { chat: 'more' }],
    ['stop', only('stop|stop it|enough|wait|pause|hold on|cancel|abort|do not|dont|nevermind|never mind|forget it|forget about it|nvm'), ['k. stopped.', 'frozen. like a mode in a cavity.', 'np. never happened.']],
    ['silence', only('silence|quiet|shh+|hush'), ['…', '. . .']],
    ['help', r('^(?:help|help me|i need help|what can you do|what do you do|what can i (?:ask|say|do)|how does this work|commands?|menu|options|instructions|manual|show me what you can do|how do i use (?:this|you|it)|ajuda|what are you for|i am lost|i am confused)\\b|\\bcan you do\\b'), [], { chat: 'help' }],
    ['fact', r('\\b(?:tell me something|fun fact|facts?|teach me|something (?:interesting|cool|new)|random fact|did you know)\\b'), [], { chat: 'fact' }],
  ];

  // Loose lines: tried last, after the physics notes and the optional small AI.
  const LOOSE = [
    ['doyoulike', /^(?:do|dont) you (?:like|love|enjoy|want|need|hate) (.+)$/, ['{thing}? never tried. no hands.', '{thing}? sure. from a distance.']],
    ['haveyou', /^(?:have|did|were|was) you (?:ever )?(.+)$/, ['me? nah. i’ve been standin’ here since december.', 'not on record.']],
    ['canyou', /^(?:can|could|will|would|do|are) you (?:able to )?(.+)$/, ['not in my toolbox. i build, move, copy, calculate n talk ’bout light.', "nope. but ask me for a sphere n watch me fly."], { chips: ['What can you do?'], cannot: true }],
    ['favourite', /\bfavou?rite (.+)$/, ['{thing}? the shiny one.', 'too many. all of em reflect well on me.']],
    ['iwantto', /^i (?:really )?(?:want|need|have|would like|wanna|gotta) (?:to )?(?:go|be|do|see|watch|play|learn|leave|work|study|have|get|make|buy|become|know|read|eat|visit)\b/, ['do it. i’ll be here.', 'go for it. no feet, can’t join.', 'big plans. love it.']],
    ['ilike', /^i (?:really |also )?(?:like|love|enjoy|want|need|miss) (.+)$/, ['{thing}. good taste.', 'k, valid.', 'same energy.']],
    ['ihate', /^i (?:really )?(?:hate|dislike|cant stand) (.+)$/, ['{thing}: noted. bad scatterer.', 'valid.']],
    ['iam', /^i am (.+)$/, ['cool. i’m nu.', 'hi, that. i’m nu.', 'noted.']],
    ['ihave', /^i (?:have|had|got|did|made|went|saw|just|think|feel|know|was|will|cant|dont) (.+)$/, ['ok wow. n then?', 'go on. i’m just standin’ here.', 'huh. bold.']],
    ['shouldi', /^should (?:i|we) (.+)$/, ['i’m a mascot, not ur life coach. what would u tell a friend?', 'if it’s ’bout a layer thickness, i got u. else ask a human who likes u.']],
    ['howdoi', /^how (?:do|can|would|should) (?:i|you|we|one) (.+)$/, ["dunno that one. i won't make it up. optics n buildin' stuff, that's me."], { cannot: true, chips: ['What can you do?'] }],
    ['whois', /^(?:who|whose) (.+)$/, ['no clue. i know like four people n one’s maxwell.', 'dunno. not in my notes.'], { cannot: true }],
    ['whatis', /^(?:what|which|define|explain|tell me about|where|when|why|how) (.+)$/, ["dunno. n i'd rather say that than make stuff up.", "not in my notes. i do light, shapes n coatings.", "that one's outside my spectrum."], { cannot: true, chips: ['What can you do?'] }],
    ['command', /^(?:make|build|create|give|show|find|play|buy|order|send|get|do|be|say|tell|call|turn|start|open) (.+)$/, ["can't do that one. but shapes, spheres n coatings? all day.", 'not in my toolbox. try “make a sphere”.'], { cannot: true, chips: ['What can you do?'] }],
    ['youare', /^you (?:are |should |can |cant |look |need |have |were )?(.+)$/, ['bold claim.', 'maybe. i got layers.', 'k. n u r u.']],
  ];

  // ------------------------------------------------ Filling in
  const dice = (n) => 1 + Math.floor(Math.random() * n), upTo = (v, n) => (v.length > n ? 'that' : v);
  const clean = (v) => upTo(String(v || '').replace(/[^\p{L}\p{N} .+-]/gu, '').replace(/\b(?:my|me|mine|i|am|your|you)\b/g, '').replace(/\s+/g, ' ').trim(), 26) || 'that';
  function untilDay(word) {
    const d = new Date(), today = new Date(d.getFullYear(), d.getMonth(), d.getDate()), date = { c: [11, 25], x: [11, 25], na: [11, 25], ne: [0, 1], h: [9, 31], v: [1, 14], da: [4, 16], su: [5, 21] }, week = { fr: 5, mo: 1, we: 6 };
    const key = [word.slice(0, 2), word[0]].find((k) => k in date || k in week);
    let then;
    if (key in week) { then = new Date(today); then.setDate(then.getDate() + ((week[key] - today.getDay() + 7) % 7)); } else { then = new Date(today.getFullYear(), ...date[key]); if (then < today) then.setFullYear(then.getFullYear() + 1); }
    const n = Math.round((then - today) / 864e5);
    return n === 0 ? 'today. TODAY. go' : n === 1 ? 'one sleep' : `${n} days. i counted. twice`;
  }
  function values(match, more, memory) {
    const d = new Date(), range = match.input.match(/(-?\d+)\D+?(\d+)/), [low, high] = range ? [Number(range[1]), Number(range[2])].sort((a, b) => a - b) : [1, 100];
    return {
      time: d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), day: d.toLocaleDateString('en', { weekday: 'long' }).toLowerCase(), date: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).toLowerCase(), year: String(d.getFullYear()),
      name: memory.name || '', coin: Math.random() < 0.5 ? 'heads' : 'tails', dice: String(dice(6)), random: String(low + Math.floor(Math.random() * (high - low + 1))),
      thing: more.days ? untilDay(match[1]) : clean(match[1] ?? match[0]), pick: clean(match[1 + Math.floor(Math.random() * 2)]),
    };
  }
  function look(table, sentences, memory) {
    for (const t of sentences) for (const [topic, words, say, more = {}] of table) {
      const match = t.match(words);
      if (!match) continue;
      const known = !more.needs || memory[more.needs];
      return { topic, lines: known ? say : more.otherwise, values: values(match, more, memory), ...more };
    }
    return null;
  }

  window.NuSmalltalk = {
    /** whole: the tidy sentence; short: the same without "hey nu, can you". */
    answer: (whole, short, memory = {}, raw = whole) => {
      if (/<\/?[a-z][^>]*>|\b(?:select|drop|insert|delete)\b.*\b(?:from|table|into)\b|\balert\(|\$\{|=>|\bconsole\./i.test(raw)) whole = short = 'code';
      else if (!/\p{L}|\d/u.test(raw) && /\p{Extended_Pictographic}/u.test(raw)) whole = short = 'emoji';
      else if (/\p{L}/u.test(raw) && !/[a-z]/i.test(raw.normalize('NFKD')) && !/^\W*[νλπ]\W*$/u.test(raw)) whole = short = 'script';
      const me = whole.match(/^(?:hi |hey |hello )?(?:my name is|i am called|call me|you can call me|o meu nome e) ([a-z][a-z-]{1,19})(?: [a-z-]+)?$/);
      if (me && !/^(?:back|later|maybe|when|crazy|a|the)$/.test(me[1])) return { topic: 'iamname', name: me[1][0].toUpperCase() + me[1].slice(1), lines: ['{name}. cool name. mine’s one letter.', 'hey {name}. i’ll remember till u close this tab.'], values: { name: me[1][0].toUpperCase() + me[1].slice(1) }, mood: 'happy' };
      return look(LIST, whole === short ? [whole] : [whole, short], memory);
    },
    loose: (whole, short, memory = {}) => look(LOOSE, whole === short ? [whole] : [short, whole], memory),
    size: LIST.length + LOOSE.length, lines: [...LIST, ...LOOSE].reduce((sum, [, , say, more]) => sum + say.length + (more?.again?.length || 0) + (more?.otherwise?.length || 0), 0),
  };
})();
