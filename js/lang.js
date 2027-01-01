'use strict';
// Languages. Starlite was written in Norwegian (bokmål); English is a dictionary keyed by the Norwegian text, so a
// line that is missing here still shows (in Norwegian) instead of breaking. TR('...') looks a line up; {name} parts
// are filled in from `vars`. localizeData() (called at the end of story.js) renames the factions, units,
// buildings, maps, missions, and characters once at start.
//
// The language comes from Couch Party Island (?lang=en|no) when opened from there, else the player's own choice
// (the language button on the main menu), else the browser's language.

var LANG = (() => {
  if (typeof couch !== 'undefined' && couch && (couch.lang === 'en' || couch.lang === 'no')) return couch.lang;
  try {
    const own = JSON.parse(localStorage.getItem('starlite.lang') || 'null');
    if (own === 'en' || own === 'no') return own;
  } catch { /* storage unavailable */ }
  return /^(nb|no|nn)\b/i.test(navigator.language || '') ? 'no' : 'en';
})();

/** Switches language: remembered, and the page reloads (the game data is renamed once at start). */
function setLang(lang) {
  try { localStorage.setItem('starlite.lang', JSON.stringify(lang)); } catch { /* ignore */ }
  if (typeof couch !== 'undefined' && couch) {
    couch.lang = lang;
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(couch)); } catch { /* ignore */ }
  }
  location.reload();
}

function TR(no, vars) {
  let s = LANG === 'en' && Object.prototype.hasOwnProperty.call(EN, no) ? EN[no] : no;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  return s;
}

/** "på"/"av" in the language. */
const onOff = (on) => TR(on ? 'på' : 'av');
// the read-aloud button: on, off, or that this device has no voice for the language (then nothing is read)
const speakLabel = () => (Sound.state.speak && !Sound.hasVoice() ? TR('Les høyt: ingen norsk stemme på denne enheten') : TR('Les høyt: {v}', { v: onOff(Sound.state.speak) }));

const EN = {
  // ---- menus and buttons
  'Laster Starlite …': 'Loading Starlite …',
  'Mal verden fargerik igjen!': 'Paint the world colourful again!',
  'Historie': 'Story',
  'Fri lek': 'Free play',
  'Slik spiller du': 'How to play',
  'Et fargerikt strategispill for barn. Bygg, samle krystaller og mal planeten Glimra fargerik!': 'A colourful strategy game for children. Build, gather crystals, and paint the planet Glimra colourful!',
  'på': 'on',
  'av': 'off',
  'Lyder: {v}': 'Sounds: {v}',
  'Musikk: {v}': 'Music: {v}',
  'Les høyt: {v}': 'Read aloud: {v}',
  'Les høyt: ingen norsk stemme på denne enheten': 'Read aloud: no English voice on this device',
  'Styring: {v}': 'Controls: {v}',
  'Enkel': 'Simple',
  'Språk: norsk': 'Language: English',
  'Jeg leser høyt for deg.': 'I will read aloud for you.',
  'Lyd': 'Sound',
  'Enheter': 'Units',
  'Hvor mye av kartet som er malt': 'How much of the map is painted',
  'Lyd av/på': 'Sound on/off',
  'Pause (P)': 'Pause (P)',
  'Maling': 'Paint',
  'Hopp over': 'Skip',
  'Neste': 'Next',
  'Start!': 'Start!',
  'Videre': 'Continue',
  'Tilbake': 'Back',
  'Til menyen': 'To the menu',
  'Tilbake til Couch': 'Back to Couch',
  'Historien om Glimra': 'The story of Glimra',
  'Se starten av historien': 'See the start of the story',
  'Klar dette først: {m}': 'Finish this first: {m}',
  'Fortsett': 'Resume',
  'Fart: {v}': 'Speed: {v}',
  'Rolig': 'Calm',
  'Normal': 'Normal',
  'Rask': 'Fast',
  'Start på nytt': 'Start again',
  // ---- how to play
  '1. Velg': '1. Pick',
  'Klikk på en soldat for å velge den. Dra en firkant rundt mange soldater for å velge alle sammen.': 'Click a soldier to pick it. Drag a box around many soldiers to pick them all.',
  '2. Gå og mal': '2. Go and paint',
  'Høyreklikk på bakken for å gå dit, eller på en fiende for å angripe. Trykk Q og klikk for å slåss med alt på veien.': 'Right-click the ground to go there, or an enemy to attack it. Press Q and click to fight everything on the way.',
  '3. Samle krystaller': '3. Gather crystals',
  'Byggerne samler krystaller av seg selv. Krystaller bruker du til å bygge hus og lage soldater.': 'Your builders gather crystals by themselves. You use crystals to build houses and make soldiers.',
  '4. Bygg': '4. Build',
  'Velg en bygger, trykk på en bygning nede til høyre, og klikk der den skal stå, på din egen farge. Byggeren går dit og setter i gang.': 'Pick a builder, press a building at the bottom right, and click where it should stand, on your own colour. The builder walks there and starts.',
  '5. Utvid': '5. Spread out',
  'Bygg en ny base ved et krystallfelt et annet sted på kartet. Da får du mer krystaller og kan bygge der også.': 'Build a new base by a crystal field somewhere else on the map. Then you get more crystals and can build there too.',
  '6. Forsk': '6. Research',
  'Bygg Fargelab (eller det ditt folk har) for å forske fram sterkere maling og drakter, og for å lage en kjempeenhet.': 'Build a Colour Lab (or what your people have) to research stronger paint and suits, and to make a giant unit.',
  '7. Slåss på din egen farge': '7. Fight on your own colour',
  'Der går du fortere, tåler mer, og blir frisk igjen. På fiendens farge er du tregere og svakere. Grønt skjold: fargen hjelper. Rød pil: fargen er imot deg. Den blanke malingen er din, den stripete er fiendens.': "There you walk faster, can take more, and get well again. On the enemy's colour you are slower and weaker. Green shield: the colour helps. Red arrow: the colour is against you. The glossy paint is yours, the striped paint is the enemy's.",
  '8. Mal før du angriper': '8. Paint before you attack',
  'Bare malere kan male over fiendens farge: rullebilen, spyttsneglen, stjerneseileren og tåkeskyen. Velg en, og trykk «Mal her» (M).': 'Only painters can paint over the enemy\'s colour: the Roller Car, the Spit Snail, the Star Sailor, and the Fog Cloud. Pick one, and press "Paint here" (M).',
  '9. Ta fargekildene': '9. Take the colour springs',
  'Mal bakken rundt en fargekilde, så gir den deg krystaller så lenge fargen er din.': 'Paint the ground around a colour spring, and it gives you crystals for as long as the colour is yours.',
  '10. Vinn': '10. Win',
  'Mal over alle bygningene til fienden. Da blir de glade og fargerike igjen!': 'Paint over all of the enemy\'s buildings. Then they become happy and colourful again!',
  'HOWTO_KEYS': '<b>Always:</b> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys move the map · the mouse wheel zooms · ' +
    '<kbd>Space</kbd> to your bases · <kbd>F1</kbd> idle builder · <kbd>F2</kbd> all soldiers · <kbd>Esc</kbd> menu (cancels first).<br>' +
    '<b>StarCraft controls:</b> left-click picks · right-click goes, attacks, and gathers · <kbd>Q</kbd> attack-move · <kbd>X</kbd> stop · ' +
    '<kbd>H</kbd> hold position · <kbd>M</kbd> paint here · <kbd>Shift</kbd> queues orders · <kbd>Ctrl</kbd>+<kbd>1</kbd>–<kbd>9</kbd> saves a group, <kbd>1</kbd>–<kbd>9</kbd> picks it · ' +
    'the letter on each button is its shortcut.<br>' +
    '<b>Simple controls:</b> click the ground to go and fight · right-click goes without fighting · <kbd>1</kbd>–<kbd>9</kbd> press the buttons.<br>' +
    '<b>Controller:</b> the left stick moves the ring · <kbd>A</kbd> picks, and held down it takes along everybody it passes · <kbd>X</kbd> sends them there, and they fight on the way · <kbd>Y</kbd> all soldiers · ' +
    '<kbd>LB</kbd> idle builder · <kbd>RB</kbd> to your bases · <kbd>LT</kbd> and <kbd>RT</kbd> zoom · the right stick moves the map · the D-pad steps between the buttons · <kbd>B</kbd> back · Start brings up the menu.<br>' +
    'Switch controls in the menu or in the pause menu. On a tablet: drag with one finger to move the map.',
  // ---- free play setup
  'Velg ditt folk': 'Choose your people',
  'Velg farge': 'Choose a colour',
  'Motstander': 'Opponent',
  'Hvordan vinner man?': 'How do you win?',
  'Fargeslag': 'Colour battle',
  'Mal over alle bygningene til motstanderen.': 'Paint over all of the opponent\'s buildings.',
  'Kildekamp': 'Spring race',
  'Hold fargekildene og fyll tanken din først. Av og til bobler en kilde over, og da gjelder det å være der.': 'Hold the colour springs and fill your tank first. Now and then a spring bubbles over, and that is the place to be.',
  'Fyll tanken din først': 'Fill your tank first',
  'Kildene du har malt rundt, fyller tanken. En kilde som bobler over, gir fire ganger så mye.': 'The springs you have painted around fill the tank. A spring that bubbles over gives four times as much.',
  'Vis kilden som bobler over': 'Show the spring that bubbles over',
  'Tanken din': 'Your tank',
  'Fargekilden er din! Den fyller tanken.': 'The colour spring is yours! It fills the tank.',
  'Motstanderens tank': 'The opponent\'s tank',
  'Snart bobler en fargekilde over! Se på det lille kartet.': 'A colour spring will soon bubble over! Look at the small map.',
  'Kilden bobler over! Den gir fire ganger så mye nå.': 'The spring is bubbling over! It gives four times as much now.',
  'Kilden har skylt seg ren. Nå er den ledig igjen.': 'The spring has rinsed itself clean. Now it is free again.',
  'Naboene hjelper den minste hæren: Motstanderen får flere enheter.': 'The neighbours help the smaller army: the opponent gets more units.',
  'Naboene hjelper den minste hæren: Du får flere enheter!': 'The neighbours help the smaller army: you get more units!',
  'Tanken din er snart full!': 'Your tank is nearly full!',
  'Motstanderens tank er snart full! Ta kildene!': 'The opponent\'s tank is nearly full! Take the springs!',
  'Motstanderen fylte tanken sin først. Mal rundt kildene, og vær framme når en av dem bobler over.': 'The opponent filled their tank first. Paint around the springs, and be there when one of them bubbles over.',
  'Tilfeldig': 'Random',
  'Hjelper (en venn som spiller på ditt lag)': 'Helper (a friend who plays on your team)',
  'Ingen': 'None',
  'Hvor vanskelig?': 'How hard?',
  'Kart': 'Map',
  // ---- results
  'Hurra! Du vant!': 'Hooray! You won!',
  'Å nei!': 'Oh no!',
  'Hurra! Du klarte det!': 'Hooray! You did it!',
  'Det gikk ikke denne gangen, men du kan prøve igjen!': 'Not this time, but you can try again!',
  'Krystaller samlet': 'Crystals gathered',
  'Enheter laget': 'Units made',
  'Fiender malt over': 'Enemies painted over',
  'Kartet malt i din farge': 'Map painted in your colour',
  'Tid': 'Time',
  'Neste oppdrag': 'Next mission',
  // the stars (js/stars.js)
  'Stjernemål': 'Star goals',
  'Stjernemål (telles ikke med ekstra hjelp)': 'Star goals (not counted with extra help)',
  'Stjernemål telles ikke med ekstra hjelp.': 'Star goals are not counted with extra help.',
  '{n} av {m} stjerner': '{n} of {m} stars',
  'Klar oppdraget': 'Win the mission',
  'Ny!': 'New!',
  'Ny farge i fri lek: {c}': 'New colour in free play: {c}',
  'Rubin': 'Ruby',
  'Natt': 'Night',
  'Vinn før det har gått {t}': 'Win before {t} has passed',
  'Mist ingen soldater': 'Lose no soldiers',
  'Mist ikke flere enn {n} soldater': 'Lose no more than {n} soldiers',
  'Vinn med minst {n} prosent mer enn Stella': 'Win with at least {n} per cent more than Stella',
  'Ha alle tre kildene når klokka ringer': 'Hold all three springs when the bell rings',
  'Vekk vennene i alle tre kildene': 'Wake the friends in all three springs',
  'Ikke bli sett av noen vokter': 'Never be seen by a guard',
  'Alle sneglene må klare seg': 'Every snail must make it',
  'Ha alle tre lysbrønnene når hjertet er fullt': 'Hold all three light wells when the heart is full',
  'Mal sugemunnen før den har sugd to ganger': 'Paint the mouth before it has sucked twice',
  'Spill igjen': 'Play again',
  'Prøv igjen': 'Try again',
  'Glimra er fargerik igjen!': 'Glimra is colourful again!',
  'ENDING_TEXT': 'You finished the whole story! Thank you for helping the Star Friends, the Buzzers, and the Crystal Keepers. Now you can play <b>Free play</b> as much as you like.',
  'Bra jobbet! «{o}» er klart.': 'Well done! "{o}" is done.',
  'Oppdrag': 'Mission',
  // ---- HUD
  'Mal over alle fiendens bygninger': 'Paint over all the enemy\'s buildings',
  'Klikk på bakken der <b>{b}</b> skal stå. Grønt betyr at det er plass.': 'Click the ground where the <b>{b}</b> should stand. Green means there is room.',
  'Klikk på noe for å velge det.<br>Dra en firkant rundt soldatene for å velge mange.': 'Click something to pick it.<br>Drag a box around soldiers to pick many.',
  'Krystaller': 'Crystals',
  'Det er {n} krystaller igjen her.': 'There are {n} crystals left here.',
  '(fiende)': '(enemy)',
  '(venn)': '(friend)',
  'Venter på at en bygger kommer.': 'Waiting for a builder to come.',
  'Bygges … {n} %': 'Being built … {n} %',
  'Samler krystaller': 'Gathering crystals',
  'Bærer krystaller hjem': 'Carrying crystals home',
  'Går': 'Walking',
  'Venter': 'Waiting',
  'Går for å bygge': 'Going to build',
  'Holder posisjon': 'Holding position',
  'Klikk for å avbryte': 'Click to cancel',
  'Trenger {b}': 'Needs {b}',
  'Du må bygge {b} først.': 'You must build {b} first.',
  'Avbryt bygging': 'Cancel building',
  'Avbryt': 'Cancel',
  // ---- on a controller (js/pad.js)
  'Velg': 'Choose',
  'Velg (hold inne: flere)': 'Pick (hold: more)',
  'Trykk': 'Press',
  'Til kartet': 'To the map',
  'Her': 'Here',
  'Gå hit': 'Go here',
  'Samlingspunkt': 'Rally point',
  'Knappene': 'Buttons',
  'Klikk der nye enheter skal samles.': 'Click where new units should gather.',
  'Angrip': 'Attack',
  'Gå og slåss med alt på veien (Q, så klikk)': 'Go and fight everything on the way (Q, then click)',
  'Hold': 'Hold',
  'Stå stille og skyt det som kommer nær (H)': 'Stand still and shoot whatever comes near (H)',
  'Løp hit': 'Run here',
  'Gå uten å stoppe for å slåss': 'Walk without stopping to fight',
  'Stopp': 'Stop',
  'Ferdig forsket!': 'Fully researched!',
  'Forskes nå …': 'Being researched …',
  'Ferdig': 'Done',
  'Forskes': 'Researching',
  'Samlings­punkt': 'Rally point',
  'Hvor nye enheter skal gå (eller høyreklikk)': 'Where new units should go (or right-click)',
  'Alle soldater': 'All soldiers',
  'Velg alle soldatene dine (F2)': 'Pick all your soldiers (F2)',
  'Til basen': 'To the base',
  'Vis basen (mellomrom)': 'Show the base (Space)',
  'Ledig bygger': 'Idle builder',
  'Finn en bygger som ikke gjør noe (F1)': 'Find a builder who is doing nothing (F1)',
  // ---- game messages and errors
  'Byggeren kommer ikke fram dit. Du får krystallene tilbake.': 'The builder cannot get there. You get your crystals back.',
  'Bygningen er ikke ferdig ennå.': 'The building is not finished yet.',
  'Kan ikke lage det her.': 'Cannot make that here.',
  'Køen er full.': 'The queue is full.',
  'Ikke nok krystaller!': 'Not enough crystals!',
  'Du har for mange enheter!': 'You have too many units!',
  'Kan ikke forske på det her.': 'Cannot research that here.',
  'Det er allerede helt ferdig forsket!': 'That is already fully researched!',
  'Det forskes allerede på dette.': 'That is already being researched.',
  'Utenfor kartet.': 'Outside the map.',
  'Det er ikke plass her.': 'There is no room here.',
  'Basen må stå litt lenger unna krystallene.': 'The base must stand a little further from the crystals.',
  'Ikke bygg helt inntil krystallene.': 'Do not build right next to the crystals.',

  'Fienden står i veien.': 'The enemy is in the way.',
  'Kan ikke bygge det.': 'Cannot build that.',
  'Du trenger en bygger!': 'You need a builder!',
  'SPLASJ!': 'SPLASH!',
  'Basen din blir angrepet!': 'Your base is under attack!',
  'Enhetene dine blir angrepet!': 'Your units are under attack!',
  '{n} ble malt over!': '{n} was painted over!',
  'Du malte over {n}!': 'You painted over {n}!',
  '{n} er ferdig!': '{n} is finished!',
  'Ferdig forsket: {n}!': 'Research done: {n}!',
  '{n} er malt over!': '{n} is painted over!',
  'Du har ingen soldater ennå.': 'You have no soldiers yet.',
  'Ingen byggere står og venter.': 'No builders are waiting.',
  'Gruppe {n} lagret ({k}).': 'Group {n} saved ({k}).',

  'Krystallhjertet er halvveis oppladet!': 'The Crystal Heart is half charged!',

  // ---- colours
  'Oransje': 'Orange', 'Blå': 'Blue', 'Rosa': 'Pink', 'Grønn': 'Green', 'Lilla': 'Purple', 'Turkis': 'Teal', 'Gul': 'Yellow', 'Grå': 'Grey',
  // ---- factions
  'Stjernevennene': 'Star Friends',
  'Modige romfarere med malingsblastere.': 'Brave space travellers with paint blasters.',
  'Summerne': 'Buzzers',
  'Raske, summende småkryp som er mange sammen.': 'Quick, buzzing little bugs who come in crowds.',
  'Krystallvokterne': 'Crystal Keepers',
  'Sterke, glitrende vesener laget av lys.': 'Strong, sparkling beings made of light.',
  'Gråskodda': 'Greyfog',
  'En grinete, grå sky og hjelperne hennes.': 'A grumpy grey cloud and her helpers.',

  // ---- units
  'Byggebot': 'Buildbot', 'Samler krystaller.': 'Gathers crystals.',
  'Malersoldat': 'Paint Soldier', 'Skyter malingsklatter. Kan treffe flyvere.': 'Shoots blobs of paint. Can hit flyers.',
  'Rullebil': 'Roller Car', 
  'Ballongflyer': 'Balloon Flyer', 'Flyr over alt. Skyter både opp og ned.': 'Flies over everything. Shoots both up and down.',
  'Malerrobot': 'Paint Robot', 'Kjempestor robot med to malingskanoner. Treffer alt.': 'A giant robot with two paint cannons. Hits everything.',
  'Sankelarve': 'Gatherer Grub',
  'Sprettbille': 'Bounce Beetle', 'Billig og superrask. Kjemper på nært hold.': 'Cheap and super fast. Fights up close.',
  'Spyttsnegl': 'Spit Snail', 
  'Vingesumm': 'Wing Buzzer', 'Rask flyver. Skyter både opp og ned.': 'A quick flyer. Shoots both up and down.',
  'Kjempebille': 'Giant Beetle', 'Diger bille med store horn. Slår mange på en gang.': 'A huge beetle with big horns. Hits many at once.',
  'Svevesonde': 'Hover Probe',
  'Lysvokter': 'Light Guard', 'Sterk kriger med lyssverd. Kjemper på nært hold.': 'A strong warrior with a light sword. Fights up close.',
  'Glimtskytter': 'Glint Shooter', 'Skyter langt. Kan treffe flyvere.': 'Shoots far. Can hit flyers.',
  'Stjerneseiler': 'Star Sailor', 
  'Lyskjempe': 'Light Giant', 'Svevende kjempe av rent lys. Treffer alt rundt seg.': 'A floating giant of pure light. Hits everything around it.',
  'Støvsuger': 'Dust Sucker', 'Suger opp krystaller.': 'Sucks up crystals.',
  'Støvdott': 'Dust Bunny', 'Liten, lodden og grinete.': 'Small, fluffy, and grumpy.',
  'Gråbot': 'Greybot', 'Klumpete robot med grå maling.': 'A lumpy robot with grey paint.',
  'Tåkesky': 'Fog Cloud', 
  'Tordensky': 'Thundercloud', 'Svær, sint tordensky som slipper store grå bomber.': 'A huge, angry thundercloud that drops big grey bombs.',
  // ---- buildings
  'Stjernestasjon': 'Star Station', 'Hovedbasen. Lager byggeboter og tar imot krystaller.': 'The main base. Makes Buildbots and takes in crystals.',
  'Kaserne': 'Barracks', 'Her trener malersoldatene.': 'The Paint Soldiers train here.',
  'Verksted': 'Workshop', 'Bygger rullebiler, ballongflyere og malerroboter.': 'Builds Roller Cars, Balloon Flyers, and Paint Robots.',
  'Vakttårn': 'Watchtower', 'Passer på basen og skyter maling.': 'Guards the base and shoots paint.',
  'Fargelab': 'Colour Lab', 'Forsker fram sterkere maling og drakter. Gir Malerrobot.': 'Researches stronger paint and suits. Unlocks the Paint Robot.',
  'Bikube': 'Hive', 'Hjemmet til Summerne. Lager sankelarver.': 'The Buzzers\' home. Makes Gatherer Grubs.',
  'Klekkeri': 'Hatchery', 'Klekker sprettbiller, spyttsnegler og kjempebiller.': 'Hatches Bounce Beetles, Spit Snails, and Giant Beetles.',
  'Vingereir': 'Wing Nest', 'Klekker vingesummer.': 'Hatches Wing Buzzers.',
  'Piggsopp': 'Spike Shroom', 'Sopp som skyter malingssporer.': 'A mushroom that shoots paint spores.',
  'Kongekammer': 'Royal Chamber', 'Dronningens kammer. Gir hardere skall og Kjempebille.': 'The queen\'s chamber. Gives harder shells and unlocks the Giant Beetle.',
  'Krystallhjerte': 'Crystal Heart', 'Det lysende hjertet. Lager svevesonder.': 'The shining heart. Makes Hover Probes.',
  'Lysportal': 'Light Portal', 'Henter lysvoktere, glimtskyttere og lyskjemper.': 'Brings Light Guards, Glint Shooters, and Light Giants.',
  'Stjerneport': 'Star Gate', 'Henter stjerneseilere.': 'Brings Star Sailors.',
  'Lystårn': 'Light Tower', 'Tårn som skyter lyskuler.': 'A tower that shoots balls of light.',
  'Lysakademi': 'Light Academy', 'Her lærer vokterne å lyse sterkere. Gir Lyskjempe.': 'Here the keepers learn to shine brighter. Unlocks the Light Giant.',
  'Skyslottet': 'Cloud Castle', 'Gråskoddas slott av skyer.': 'Greyfog\'s castle of clouds.',
  'Tåkefabrikk': 'Fog Factory', 'Lager støvdotter og gråboter.': 'Makes Dust Bunnies and Greybots.',
  'Skyverksted': 'Cloud Workshop', 'Lager tåkeskyer og tordenskyer.': 'Makes Fog Clouds and Thunderclouds.',
  'Grått tårn': 'Grey Tower', 'Et surt tårn som skyter grå maling.': 'A sulky tower that shoots grey paint.',
  'Tåkelab': 'Fog Lab', 'Et boblende laboratorium. Gir Tordensky.': 'A bubbling laboratory. Unlocks the Thundercloud.',
  // ---- upgrades
  'Sterkere maling': 'Stronger Paint', 'Skarpere spytt': 'Sharper Spit', 'Klarere lys': 'Brighter Light', 'Gråere maling': 'Greyer Paint',
  'Alle enhetene dine treffer hardere.': 'All your units hit harder.',
  'Tykkere drakter': 'Thicker Suits', 'Hardere skall': 'Harder Shells', 'Sterkere krystaller': 'Stronger Crystals', 'Tettere støv': 'Thicker Dust',
  'Alle enhetene dine tåler mer.': 'All your units can take more.',
  // ---- difficulties
  'Fredelig': 'Peaceful', 'Datamaskinen angriper aldri. Bare lek og bygg!': 'The computer never attacks. Just play and build!',
  'Supersnill': 'Super gentle', 'Små og sjeldne angrep.': 'Small attacks, and not often.',
  'Lett': 'Easy', 'For nye kapteiner.': 'For new captains.',
  'Middels': 'Medium', 'En skikkelig utfordring.': 'A real challenge.',
  'Vanskelig': 'Hard', 'For superkapteiner!': 'For super captains!',
  // ---- maps
  'Blomsterenga': 'Flower Meadow', 'Summeskogen': 'Buzzing Forest', 'Krystallgrotta': 'Crystal Cave', 'Skyøya': 'Cloud Island', 'Solstranda': 'Sunny Beach',

  // ---- story: characters
  'Kaptein Stella': 'Captain Stella', 'Bolt': 'Bolt', 'Dronning Summa': 'Queen Summa', 'Vokter Lumi': 'Keeper Lumi',
  'Regnbueskya': 'Rainbow Cloud', 'Fortelleren': 'The Storyteller',
  // ---- story: prologue
  'Langt, langt ute i verdensrommet ligger den fargerike planeten Glimra.': 'Far, far out in space lies the colourful planet Glimra.',
  'Der vokser glitrende krystaller, og alle som bor der, elsker farger.': 'Sparkling crystals grow there, and everyone who lives there loves colours.',
  'Men en dag kom en stor, grå sky drivende. Det var Gråskodda!': 'But one day a big grey cloud came drifting by. It was Greyfog!',
  'Overalt hvor Gråskodda kom, forsvant fargene. Og alle ble sure og grinete.': 'Everywhere Greyfog went, the colours disappeared. And everyone became sulky and grumpy.',
  'Nå er det opp til oss! Vi skal male verden fargerik igjen!': 'Now it is up to us! We will paint the world colourful again!',
  // ---- mission 1
  'Landingen': 'The Landing', 
  'Hei! Jeg er Kaptein Stella. Velkommen til planeten Glimra!': 'Hi! I am Captain Stella. Welcome to the planet Glimra!',
  'Bip bop! Jeg er Bolt, roboten. Se på de skinnende krystallene! Byggebotene våre samler dem.': 'Beep boop! I am Bolt, the robot. Look at the shiny crystals! Our Buildbots gather them.',
  'Med krystaller kan vi bygge hus og lage malersoldater. Malingen gjør grå ting fargerike igjen!': 'With crystals we can build houses and make Paint Soldiers. The paint makes grey things colourful again!',
  'Først bygger vi en Kaserne. Følg tipsene øverst på skjermen.': 'First we build a Barracks. Follow the tips at the top of the screen.',
  'Hurra! Se så fint det ble med farger!': 'Hooray! Look how nice it is with colours!',
  'Bip... Men hva er det som summer inne i skogen? Det høres litt surt ut.': 'Beep... But what is that buzzing in the forest? It sounds a bit sulky.',
  'Det må vi finne ut av. Kom igjen!': 'We have to find out. Come on!',
  'Støvdott-leiren': 'The Dust Bunny camp',
  'Bygg en Kaserne': 'Build a Barracks',
  'Lag 4 malersoldater': 'Make 4 Paint Soldiers',
  'Klikk på Kasernen og trykk på Malersoldat-knappen fire ganger.': 'Click the Barracks and press the Paint Soldier button four times.',
  'Mal over Støvdott-leiren': 'Paint over the Dust Bunny camp',

  // ---- mission 2
  'Summing i skogen': 'Buzzing in the Forest', 
  'Hør! Det summer inne i skogen.': 'Listen! Something is buzzing in the forest.',
  'Det er Summerne! Men de er helt grå. Og se på de sinte øyenbrynene! Bip!': 'It is the Buzzers! But they are all grey. And look at those angry eyebrows! Beep!',

  'Lag flere byggeboter': 'Make more Buildbots',
  'Klikk på Stjernestasjonen og trykk på Byggebot-knappen. Flere byggeboter samler flere krystaller.': 'Click the Star Station and press the Buildbot button. More Buildbots gather more crystals.',
  'Summ summ ... Å! Hvor er jeg? Alt var så grått og trist.': 'Buzz buzz ... Oh! Where am I? Everything was so grey and sad.',
  'Gråskodda fanget deg. Men nå er du deg selv igjen!': 'Greyfog caught you. But now you are yourself again!',
  'Grå Summere': 'Grey Buzzers',
  'Mal over hele Summ-basen': 'Paint over the whole Buzzer base',

  // ---- mission 3
  'Nå styrer du Summerne': 'Now you lead the Buzzers',



  'Lyset ... det kommer tilbake. Takk, små venner.': 'The light ... it is coming back. Thank you, little friends.',
  'Jeg er Vokter Lumi. Gråskodda er på vei hit med en stor hær av støvdotter. Vi må holde ut til krystallene lyser fullt!': 'I am Keeper Lumi. Greyfog is on the way here with a big army of dust bunnies. We must hold on until the crystals shine fully!',
  'Grå Krystallvoktere': 'Grey Crystal Keepers',


  // ---- mission 4
  'Hold lyset': 'Keep the Light', 
  'Nå styrer du Krystallvokterne. Krystallhjertet vårt må lade seg opp.': 'Now you lead the Crystal Keepers. Our Crystal Heart must charge up.',


  'Grrr! For mye lys! Jeg drar hjem til Skyslottet mitt!': 'Grrr! Too much light! I am going home to my Cloud Castle!',
  'Den flyktet! Men den kommer tilbake hvis vi ikke gjør noe.': 'It fled! But it will come back if we do nothing.',
  'Da drar vi til Skyslottet. Alle sammen!': 'Then we go to the Cloud Castle. All of us!',
  'Gråskoddas hær': 'Greyfog\'s army',


  // ---- mission 5
  'Det store fargeslaget': 'The great colour battle',
  'Dette er det store slaget! Vi er framme ved Skyslottet.': 'This is the great battle! We have reached the Cloud Castle.',
  'Summ summ! Summerne kjemper sammen med dere. Vi angriper fra toppen av kartet!': 'Buzz buzz! The Buzzers fight with you. We attack from the top of the map!',

  'Å nei ... jeg er helt full av farger ...': 'Oh no ... I am all full of colours ...',
  '... Hm. Egentlig ... føles det ganske fint.': '... Hm. Actually ... it feels quite nice.',
  'Hvorfor gjorde du alt grått, Gråskodda?': 'Why did you make everything grey, Greyfog?',
  'Jeg var så alene der oppe. Ingen ville leke med en grå sky. Så jeg ville at alle skulle være like grå som meg.': 'I was so alone up there. Nobody wanted to play with a grey cloud. So I wanted everyone to be as grey as me.',
  'Du trenger ikke være grå for å være venn med oss.': 'You do not have to be grey to be our friend.',
  'Summ! Du kan være med på fargefesten!': 'Buzz! You can come to the colour party!',
  'Fargefest? Ja takk! Fra nå av heter jeg Regnbueskya!': 'A colour party? Yes please! From now on my name is Rainbow Cloud!',
  'Og slik ble Glimra fargerik igjen. Stjernevennene, Summerne, Krystallvokterne og Regnbueskya ble de beste vennene i hele galaksen.': 'And so Glimra became colourful again. The Star Friends, the Buzzers, the Crystal Keepers, and Rainbow Cloud became the best friends in the whole galaxy.',
  'SLUTT. Takk for at du spilte!': 'THE END. Thank you for playing!',
  'Mal Skyslottet fargerikt': 'Paint the Cloud Castle colourful',

  // ---- faction
  'Bygningene reparerer seg selv. Rullebilen maler brede veier.': 'Their buildings repair themselves. The Roller Car paints wide roads.',
  'Blir friske av seg selv, og ekstra fort på sin egen farge.': 'They heal by themselves, and extra fast on their own colour.',
  'Skjoldene lader seg opp igjen, men ikke på fiendens farge.': 'Their shields charge up again, but not on the enemy\'s colour.',
  'Tåkeskyene regner grått over fargene dine.': 'The Fog Clouds rain grey over your colours.',
  // ---- units
  'Maler over fiendens farge der den ruller. Skyter store malingsballonger.': 'Paints over the enemy\'s colour wherever it rolls. Shoots big paint balloons.',
  'Slimsporet maler over fiendens farge. Kan treffe flyvere.': 'Its slime trail paints over the enemy\'s colour. Can hit flyers.',
  'Stort lysskip. Maler over fiendens farge der det flyr.': 'A big ship of light. Paints over the enemy\'s colour wherever it flies.',
  'Sur sky. Regnet maler grått over fargene dine.': 'A sulky cloud. Its rain paints grey over your colours.',
  'Tør bare gå på farger. Mal en vei!': 'Only dares to walk on colour. Paint a road!',
  'Gråkanon': 'Grey Cannon',
  'En av armene til Gråmaskinen. Skyter store, grå klatter.': 'One of the Grey Machine\'s arms. Shoots big grey blobs.',
  'Sugemunnen': 'The Suction Mouth',
  'Suger opp malingen rundt seg. Gå unna når ringen lyser!': 'Sucks up the paint around it. Move away when the ring glows!',
  'Gråhjertet': 'The Grey Heart',
  'Hjertet i maskinen. Det åpner seg når alle de andre delene er malt.': 'The heart of the machine. It opens when all the other parts are painted.',
  // ---- paint rules, springs, and the HUD
  'Mal her': 'Paint here',
  'Mal bakken i en sirkel. Malere maler også over fiendens farge.': 'Paint the ground in a circle. Painters also paint over the enemy\'s colour.',
  'Bare en maler kan male over fiendens farge: {n}.': 'Only a painter can paint over the enemy\'s colour: {n}.',
  'Fargekilde': 'Colour spring',
  'Mal bakken rundt kilden, så er den din. Da gir den krystaller.': 'Paint the ground around the spring to make it yours. Then it gives you crystals.',
  'Fargekilder: mal bakken rundt en kilde, så gir den deg krystaller': 'Colour springs: paint the ground around one, and it gives you crystals',
  'Fargekilden er din! Den gir deg krystaller.': 'The colour spring is yours! It gives you crystals.',
  'Du mistet en fargekilde!': 'You lost a colour spring!',
  'På egen farge': 'On your own colour',
  'På fiendens farge': 'On the enemy\'s colour',
  'På egen farge: raskere, tåler mer, og blir frisk': 'On your own colour: faster, tougher, and healing',
  'På fiendens farge: tregere og svakere': 'On the enemy\'s colour: slower and weaker',
  'På bar bakke': 'On bare ground',
  'Flyr: malingen betyr ingenting her oppe': 'Flying: the paint means nothing up here',
  'Ikke bygg helt inntil fargekilden.': 'Do not build right next to the colour spring.',
  'Fiendens farge ligger her. Mal over den først.': 'The enemy\'s colour is here. Paint over it first.',
  'En ny base må stå ved krystaller, eller på din egen farge.': 'A new base must stand by crystals, or on your own colour.',
  'Du kan bare bygge på din egen farge. Mal bakken først.': 'You can only build on your own colour. Paint the ground first.',
  'Ekstra hjelp i oppdragene: {v}': 'Extra help in the missions: {v}',
  'Enhetene dine tåler mer, og du får flere krystaller fra starten.': 'Your units can take more, and you start with more crystals.',
  // ---- mission 1
  'Lær å bygge, male og slåss': 'Learn to build, paint, and fight',
  'Det viktigste først: På vår egen farge er vi sterkest. På grå maling er det de grå som er sterkest. Bip!': 'First things first: on our own colour we are the strongest. On grey paint the grey ones are the strongest. Beep!',
  'Klikk på en byggebot. Trykk på Kaserne-knappen nede til høyre. Klikk så på den oransje bakken der den skal stå. Hus må stå på din egen farge.': 'Click a Buildbot. Press the Barracks button at the bottom right. Then click the orange ground where it should stand. Houses must stand on your own colour.',
  'Mal bakken rundt fargekilden': 'Paint the ground around the colour spring',
  'Trykk på «Alle soldater» (F2). Høyreklikk så på fargekilden midt på kartet. Når bakken rundt er malt, gir kilden deg krystaller.': 'Press "All soldiers" (F2). Then right-click the colour spring in the middle of the map. When the ground around it is painted, the spring gives you crystals.',
  'Blir soldatene slitne, så la dem hvile på din egen farge: der blir de friske. Når de er klare, trykk F2 og høyreklikk på den grå fabrikken langt til høyre.': 'If the soldiers get tired, let them rest on your own colour: they get well there. When they are ready, press F2 and right-click the grey factory far to the right.',
  'Tre støvdotter kommer! Bli stående på den oransje malingen. Det grønne skjoldet betyr at fargen hjelper dere!': 'Three dust bunnies are coming! Stay on the orange paint. The green shield means the colour is helping you!',
  'Nå står dere på grå maling! Den røde pila betyr at dere går saktere og treffer svakere. Blir det for tøft, så gå tilbake til den oransje malingen.': 'Now you are standing on grey paint! The red arrow means you walk slower and hit weaker. If it gets too tough, go back to the orange paint.',
  'Bra! Vent litt på din egen farge til alle er friske. I leiren er bakken grå, og da er det de som er sterkest.': 'Good! Wait on your own colour until everyone is well. In their camp the ground is grey, and there they are the strongest.',
  // ---- mission 2
  'Mal over de grå kildene': 'Paint over the grey springs',
  'To grå kilder lager en boble rundt bikuben deres. Vi må male over begge kildene før vi kan male bikuben.': 'Two grey springs make a bubble around their hive. We must paint over both springs before we can paint the hive.',
  'Vanlige soldater maler bare på bar bakke. For å male over grått trenger vi rullebiler! De lages i Verkstedet. Bip!': 'Ordinary soldiers only paint bare ground. To paint over grey we need Roller Cars! The Workshop makes them. Beep!',
  'Tusen takk! Jeg er Dronning Summa. Dere maler godt. Men maler dere fortere enn oss? Kom, så kappmaler vi!': 'Thank you so much! I am Queen Summa. You paint well. But do you paint faster than us? Come on, let us have a painting race!',
  'Mal over de to grå kildene': 'Paint over the two grey springs',
  'Bygg en Kaserne og et Verksted. Send rullebiler sammen med soldater: rullebilen maler over det grå, og soldatene passer på.': 'Build a Barracks and a Workshop. Send Roller Cars together with soldiers: the Roller Car paints over the grey, and the soldiers keep watch.',
  'Boblen er borte! La rullebilene male foran soldatene, så slåss dere på deres egen farge også der borte.': 'The bubble is gone! Let the Roller Cars paint ahead of the soldiers, and you fight on your own colour over there too.',
  'De grå kildene verner bikuben. Mal over dem først!': 'The grey springs protect the hive. Paint over them first!',
  'Boblen sprakk! Nå kan vi male bikuben.': 'The bubble burst! Now we can paint the hive.',
  'Bip! Bygg et Verksted og lag en rullebil. Den maler over alt den ruller på.': 'Beep! Build a Workshop and make a Roller Car. It paints over everything it rolls on.',
  // ---- mission 3
  'Snik dere inn, gjemt i fargene': 'Sneak in, hidden in the colours',
  'Der inne er grotta mi. Men alle vokterne er blitt grå, og de slipper ingen forbi.': 'My cave is in there. But all the keepers have turned grey, and they let nobody past.',
  'Vi er for få til å slåss mot alle. Så vi sniker oss inn. Summ ...': 'We are too few to fight them all. So we sneak in. Buzz ...',
  'Ringen rundt en vokter viser hvor langt den ser. Men står dere helt stille på deres egen farge, ser den dere ikke!': 'The ring around a guard shows how far it can see. But if you stand quite still on your own colour, it does not see you!',
  'Slimsporet til spyttsneglene maler over det grå. Mal et gjemmested, vent til vokterne har gått forbi, og snik videre.': 'The Spit Snails\' slime trail paints over the grey. Paint a hiding place, wait until the guards have passed, and sneak on.',
  'Tenn de tre lysene i grotta. Da sovner tårnene, og vi kan male Krystallhjertet.': 'Light the three lights in the cave. Then the towers fall asleep, and we can paint the Crystal Heart.',
  'Lumi! Jeg er hjemme!': 'Lumi! I am home!',
  'Tenn de tre lysene': 'Light the three lights',
  'Velg en spyttsnegl og høyreklikk på et lys, så maler den bakken rundt. Kommer det en vokter, trykk X: står dere stille på rosa, ser den dere ikke.': 'Pick a Spit Snail and right-click a light, and it paints the ground around it. If a guard comes, press X: if you stand still on pink, it does not see you.',
  'Mal bakken rundt Krystallhjertet': 'Paint the ground around the Crystal Heart',
  'Tårnene sover. Send sneglene med «Mal her», men pass på de siste vokterne.': 'The towers are asleep. Send the snails with "Paint here", but watch out for the last guards.',
  'Du trenger ikke slåss mot hjertet. Mal bakken rundt det!': 'You do not need to fight the heart. Paint the ground around it!',
  'Tårnene sovner når de tre lysene er tent.': 'The towers fall asleep when the three lights are lit.',
  'Et lys er tent! Tre venner våknet og blir med dere.': 'One light is lit! Three friends woke up and join you.',
  'Alle lysene er tent, og tårnene sover! Nå er det bare Krystallhjertet igjen.': 'All the lights are lit, and the towers are asleep! Now only the Crystal Heart is left.',
  'Den så oss, og den roper på vennene sine! Løp langt unna, eller slåss på rosa maling. Summ!': 'It saw us, and it is calling its friends! Run far away, or fight on pink paint. Buzz!',
  'Alle sneglene er borte, og uten dem kan ingen male over det grå. Hold dem gjemt på rosa maling!': 'All the snails are gone, and without them nobody can paint over the grey. Keep them hidden on pink paint!',
  // ---- mission 4
  'Tre lysbrønner og en regnsky': 'Three light wells and a rain cloud',
  'Det får kraft fra tre lysbrønner. Jo flere av dem du har malt, desto fortere lader det. Har vi ingen, mister det lys!': 'It gets its power from three light wells. The more of them you have painted, the faster it charges. If we have none, it loses light!',
  'Grrr! Jeg sender støvdottene mine! Og en regnsky, så all den fine malingen deres blir vasket bort!': 'Grrr! I am sending my dust bunnies! And a rain cloud, to wash all your nice paint away!',
  'Se på det lille kartet hvor regnet er på vei. Mal brønnen på nytt når skyen har gått forbi. Bip bop!': 'Look at the little map to see where the rain is going. Paint the well again when the cloud has passed. Beep boop!',
  'Lad opp Krystallhjertet': 'Charge the Crystal Heart',
  'Mal bakken rundt lysbrønnene, og hold dem. Uten noen brønn mister hjertet lys. Bygg gjerne Lystårn der du har malt. Ikke la Krystallhjertet bli malt over!': 'Paint the ground around the light wells, and hold them. Without any well, the heart loses light. You can build Light Towers where you have painted. Do not let the Crystal Heart be painted over!',
  'Lysbrønner: {n} av 3': 'Light wells: {n} of 3',
  'Støvdottene går mot en lysbrønn!': 'The dust bunnies are heading for a light well!',
  'Støvdottene går mot to lysbrønner!': 'The dust bunnies are heading for two light wells!',
  'Ingen lysbrønner: hjertet mister lys!': 'No light wells: the heart is losing light!',
  'Ingen lysbrønner er våre nå, og hjertet mister lys! Mal en av dem så fort dere kan.': 'None of the light wells are ours now, and the heart is losing light! Paint one of them as fast as you can.',
  'Nå er det NOK lys! Alle sammen: ta brønnene, og ta hjertet!': 'That is ENOUGH light! Everyone: take the wells, and take the heart!',
  'Støvdottene går mot Krystallhjertet!': 'The dust bunnies are heading for the Crystal Heart!',
  'Regnskyen kommer! Den vasker bort malingen, men den drar videre. Mal på nytt bak den.': 'The rain cloud is coming! It washes the paint away, but it moves on. Paint again behind it.',
  // ---- mission 5
  'Jeg kommer med vokterne mine så fort jeg kan. Mal kildene på veien. Dere trenger krystallene.': 'I am coming with my keepers as fast as I can. Paint the springs on the way. You need the crystals.',
  'Bip bop! Det rumler under slottet. Jeg tror Gråskodda har bygd noe stort der nede ...': 'Beep boop! Something is rumbling under the castle. I think Greyfog has built something big down there ...',
  'Jeg torde ikke gå alene, jeg heller. Så malte de en vei til meg.': 'I did not dare to go alone either. Then they painted a road for me.',
  'Ta kildene, bygg en Kaserne til, og lag mange soldater før dere angriper. Mal veien foran dere, og angrip sammen med Summerne.': 'Take the springs, build another Barracks, and make many soldiers before you attack. Paint the road ahead of you, and attack together with the Buzzers.',
  'Mal alle delene av Gråmaskinen': 'Paint all the parts of the Grey Machine',
  'Mal kanonene og sugemunnen først, så åpner Gråhjertet seg. Når ringen lyser, suger munnen opp all maling inni den!': 'Paint the cannons and the Suction Mouth first, and the Grey Heart opens. When the ring glows, the mouth sucks up all the paint inside it!',
  'Gråhjertet er lukket. Mal de andre delene først!': 'The Grey Heart is closed. Paint the other parts first!',
  'Dere fikk slottet mitt. Men nå våkner GRÅMASKINEN!': 'You got my castle. But now THE GREY MACHINE wakes up!',
  'Gråhjertet er åpent! Alle sammen, nå!': 'The Grey Heart is open! Everyone, now!',
  'Vi er her! Krystallvokterne kjemper sammen med dere!': 'We are here! The Crystal Keepers fight with you!',
  // ---- mission 6 (a path for Glim)
  'Glim': 'Glim',
  'En vei for Glim': 'A Road for Glim',
  'Mal en trygg vei før regnet kommer': 'Paint a safe road before the rain comes',
  'Hei ... Jeg heter Glim. Jeg har gått meg bort, og jeg vil hjem til Krystallgrotta.': 'Hi ... My name is Glim. I am lost, and I want to go home to the Crystal Cave.',
  'Men jeg tør bare gå på farger. Den bare bakken er så skummel!': 'But I only dare to walk on colour. The bare ground is so scary!',
  'Da maler vi en vei til deg, Glim! Rullebilene ruller foran, og soldatene passer på.': 'Then we will paint you a road, Glim! The Roller Cars roll ahead, and the soldiers keep watch.',
  'Bip! Det er to elver, og to steder å gå over hver av dem. Den korte veien er full av støvdotter. Den lange er roligere.': 'Beep! There are two rivers, and two places to cross each of them. The short way is full of dust bunnies. The long one is calmer.',
  'Og bak oss kommer regnet. Det vasker bort malingen. Vi må ha Glim med oss før det tar oss igjen!': 'And behind us comes the rain. It washes the paint away. We must get Glim along before it catches up!',
  'Der er grotta! Dere malte en vei helt hjem til meg. Takk!': 'There is the cave! You painted a road all the way home for me. Thank you!',
  'Å nei ... Det er helt grått der inne. Og vokterne ser så sinte ut!': 'Oh no ... It is all grey in there. And the keepers look so angry!',
  'Summ! La meg ta med noen små og stille venner. Vi sniker oss inn.': 'Buzz! Let me bring some small and quiet friends. We will sneak in.',
  'Støvdottene': 'The dust bunnies',
  'Få Glim trygt hjem til grotta': 'Get Glim safely home to the cave',
  'Kjør en rullebil dit Glim skal gå. Glim følger fargen helt av seg selv. Hver kilde du maler, gir dere nye venner.': 'Drive a Roller Car where Glim should go. Glim follows the colour without being told. Every spring you paint gives you new friends.',
  'Nye venner kom ut av kilden!': 'New friends came out of the spring!',
  'En støvsuger! Den suger opp veien vår. Stopp den, bip!': 'A dust sucker! It is sucking up our road. Stop it, beep!',
  'Nå kommer regnet bak oss! Skynd dere, bip!': 'Now the rain is coming behind us! Hurry, beep!',
  'Regnet er {n} skritt bak Glim': 'The rain is {n} steps behind Glim',
  'Brr! Jeg kjenner regndråper! Skynd dere!': 'Brr! I feel raindrops! Hurry!',
  'Regnet tok igjen Glim. Kjør rullebilen litt foran hele tiden, så kan Glim gå uten å vente.': 'The rain caught up with Glim. Keep the Roller Car a little ahead all the time, and Glim can walk without waiting.',
  'Fargen slutter her. Kan dere male litt lenger?': 'The colour stops here. Can you paint a little further?',
  'Alle malerne er borte. Prøv den lange veien, og la soldatene gå foran.': 'All the painters are gone. Try the long way, and let the soldiers go first.',
  // ---- mission 7 (a painting race)
  'Kappmaling': 'The Painting Race',
  'En konkurranse uten slåssing': 'A contest without fighting',
  'Summ summ! Nå styrer du Summerne, og så kappmaler vi mot Stella.': 'Buzz buzz! Now you lead the Buzzers, and we have a painting race against Stella.',
  'Ingen slåss i dag. Den som har malt mest når klokka ringer, har vunnet!': 'Nobody fights today. Whoever has painted the most when the bell rings wins!',
  'Sprettbiller er billige og raske, men de maler bare på bar bakke. Spyttsnegler maler over Stella sin farge.': 'Bounce Beetles are cheap and fast, but they only paint bare ground. Spit Snails paint over Stella\'s colour.',
  'Bip! Tips: Skynd deg med den bare bakken først. Etterpå er det sneglene som avgjør.': 'Beep! Tip: hurry with the bare ground first. After that the snails decide it.',
  'Oi! Den var jevn. Du maler jo som en regnbue!': 'Wow! That was close. You paint like a rainbow!',
  'Summ! Hysj ... Hører dere? Det er noen som gråter bak trærne.': 'Buzz! Hush ... Do you hear that? Somebody is crying behind the trees.',
  'Det er et lite krystallbarn, helt alene. Bip.': 'It is a little crystal child, all alone. Beep.',
  'Mal mer enn Stella før klokka ringer': 'Paint more than Stella before the bell rings',
  'Bygg et Klekkeri. Velg sprettbillene og trykk «Mal her» (M) der bakken er bar. Med Shift kan du gi dem flere steder på rad.': 'Build a Hatchery. Pick the Bounce Beetles and press "Paint here" (M) where the ground is bare. With Shift you can give them several places in a row.',
  'Du': 'You',
  'Stella malte mest denne gangen. Lag mange sprettbiller tidlig, og snegler til slutt.': 'Stella painted the most this time. Make many Bounce Beetles early, and snails at the end.',
  'Halvveis! Og der kommer en regnbyge. Den vasker bort litt fra oss begge.': 'Half-way! And here comes a rain shower. It washes a little away from both of us.',
  'Tretti sekunder igjen! Bip bip!': 'Thirty seconds left! Beep beep!',
  // tricks (js/tricks.js)
  // the maps of free play
  'Bygninger må stå på flat, tørr bakke.': 'Buildings must stand on flat, dry ground.',
  'Står høyt: skudd nedenfra gjør mindre': 'On high ground: shots from below do less',
  'Nå står vi høyt! Skudd nedenfra gjør mindre skade her oppe.': 'We are on high ground! Shots from below do less damage up here.',
  'Vi kan vasse her, men malingen skylles bort.': 'We can wade here, but the paint washes away.',
  'Hold høyden i midten. Der oppe tåler du skuddene nedenfra bedre.': 'Hold the hill in the middle. Up there, shots from below hurt you less.',
  'Tett skog med smale veier. Det finnes flere veier rundt.': 'Deep woods with narrow lanes. There is more than one way round.',
  'Begge bor høyt oppe. Tre broer går over kløften i midten.': 'Both homes stand high up. Three bridges cross the rift in the middle.',
  'Øyer med broer mellom. De som flyr, tar snarveien.': 'Islands joined by bridges. Flyers take the short cut.',
  'En lagune med en øy i midten. Maling fester seg ikke på grunt vann.': 'A lagoon with an island in the middle. Paint does not stick in shallow water.',
  'Full gass': 'Full Throttle', 'Malingsregn': 'Paint Rain', 'Slimpytt': 'Slime Puddle', 'Hornstorm': 'Horn Charge', 'Glimt': 'Glint', 'Lysboble': 'Light Bubble', 'Gråsuppe': 'Grey Soup', 'Lynnedslag': 'Lightning',
  'Suser rett fram, maler en bred vei og dytter alle unna. Pek dit den skal.': 'Rushes straight ahead, paints a wide road, and shoves everyone aside. Point where it should go.',
  'Skyter opp en sky av maling som plasker ned i sirkelen. Sikt der fienden står tett.': 'Fires a cloud of paint that splashes down in the circle. Aim where the enemy stands close together.',
  'En pytt som fiender vasser sakte gjennom. Legg den foran dem.': 'A puddle that enemies wade slowly through. Put it in front of them.',
  'Stormer fram og velter alle i veien. De må ha tid til å reise seg.': 'Charges ahead and knocks over everyone in the way. They need time to get up.',
  'Hopper et stykke på et blunk, ut av fare eller helt fram. Alle du har valgt, hopper sammen.': 'Jumps a little way in a blink, out of danger or right up close. Everyone you have picked jumps together.',
  'Vennene rundt får en boble som tar de neste treffene.': 'Friends close by get a bubble that takes the next hits.',
  'En grå pytt som fiender vasser sakte gjennom.': 'A grey puddle that enemies wade slowly through.',
  'Et lyn slår ned i sirkelen.': 'Lightning strikes in the circle.',
  'knappen': 'its button',
  'Ingen av disse kan det.': 'None of these can do that.',
  '{n} lader fortsatt. Det går fortest på din egen farge.': '{n} is still charging. It goes fastest on your own colour.',
  '{u} har et triks klart: {t}! Velg den, trykk {k} og pek.': 'A trick is ready for {u}: {t}! Pick it, press {k}, and point.',
  'Se opp! Den røde ringen viser hvor det lander. Gå ut av den!': 'Look out! The red ring shows where it lands. Get out of it!',
};

/** Renames the game's data to the language (once, at start). Norwegian needs nothing. */
function localizeData() {
  if (LANG === 'no') return;
  const tr = (o, ...keys) => { for (const k of keys) if (typeof o[k] === 'string') o[k] = TR(o[k]); };
  for (const c of Object.values(COLORS)) tr(c, 'name');
  for (const f of Object.values(FACTIONS)) tr(f, 'name', 'desc', 'trait');
  for (const u of Object.values(UNITS)) tr(u, 'name', 'desc');
  for (const b of Object.values(BUILDINGS)) tr(b, 'name', 'desc');
  for (const up of Object.values(UPGRADES)) {
    tr(up, 'desc');
    for (const k of Object.keys(up.name)) up.name[k] = TR(up.name[k]);
  }
  for (const d of Object.values(DIFFICULTIES)) tr(d, 'name', 'desc');
  for (const th of Object.values(THEMES)) tr(th, 'name');
  for (const ch of Object.values(CHARS)) tr(ch, 'name');
  for (const l of PROLOGUE) tr(l, 'text');
  for (const m of MISSIONS) {
    tr(m, 'title', 'subtitle');
    for (const l of [...m.briefing, ...m.outro]) tr(l, 'text');
    // a mission's teams and objectives are made when it starts: rename them as they come out
    const setup = m.setup;
    m.setup = function () {
      const cfg = setup.call(this);
      for (const t of cfg.teams) tr(t, 'name');
      for (const o of cfg.objectives || []) tr(o, 'text', 'hint');
      return cfg;
    };
  }
}
