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
  '◀ Til øya': '◀ To the island',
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
  'Velg en bygger, trykk på en bygning nede til høyre, og klikk der den skal stå. Byggeren går dit og setter i gang.': 'Pick a builder, press a building at the bottom right, and click where it should stand. The builder walks there and starts.',
  '5. Utvid': '5. Spread out',
  'Bygg en ny base ved et krystallfelt et annet sted på kartet. Da får du mer krystaller og kan bygge der også.': 'Build a new base by a crystal field somewhere else on the map. Then you get more crystals and can build there too.',
  '6. Forsk': '6. Research',
  'Bygg Fargelab (eller det ditt folk har) for å forske fram sterkere maling og drakter, og for å lage en kjempeenhet.': 'Build a Colour Lab (or what your people have) to research stronger paint and suits, and to make a giant unit.',
  '7. Maling': '7. Paint',
  'Alt du treffer blir malt i din farge. På din egen farge går du fortere!': 'Everything you hit gets painted in your colour. On your own colour you walk faster!',
  '8. Vinn': '8. Win',
  'Mal over alle bygningene til fienden. Da blir de glade og fargerike igjen!': 'Paint over all of the enemy\'s buildings. Then they become happy and colourful again!',
  'HOWTO_KEYS': '<b>Always:</b> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys move the map · the mouse wheel zooms · ' +
    '<kbd>Space</kbd> to your bases · <kbd>F1</kbd> idle builder · <kbd>F2</kbd> all soldiers · <kbd>Esc</kbd> cancel · <kbd>P</kbd> pause.<br>' +
    '<b>StarCraft controls:</b> left-click picks · right-click goes, attacks, and gathers · <kbd>Q</kbd> attack-move · <kbd>X</kbd> stop · ' +
    '<kbd>H</kbd> hold position · <kbd>Shift</kbd> queues orders · <kbd>Ctrl</kbd>+<kbd>1</kbd>–<kbd>9</kbd> saves a group, <kbd>1</kbd>–<kbd>9</kbd> picks it · ' +
    'the letter on each button is its shortcut.<br>' +
    '<b>Simple controls:</b> click the ground to go and fight · right-click goes without fighting · <kbd>1</kbd>–<kbd>9</kbd> press the buttons.<br>' +
    'Switch controls in the menu or in the pause menu. On a tablet: drag with one finger to move the map.',
  // ---- free play setup
  'Velg ditt folk': 'Choose your people',
  'Velg farge': 'Choose a colour',
  'Motstander': 'Opponent',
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
  'En ny base må stå ved krystaller eller nær dine bygninger.': 'A new base must stand by crystals or near your buildings.',
  'Du kan bare bygge nær dine egne bygninger.': 'You can only build near your own buildings.',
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
  'Den siste bølgen kommer! Hold ut!': 'The last wave is coming! Hold on!',
  'Støvdottene kommer!': 'The dust bunnies are coming!',
  'Krystallhjertet er halvveis oppladet!': 'The Crystal Heart is half charged!',

  // ---- colours
  'Oransje': 'Orange', 'Blå': 'Blue', 'Rosa': 'Pink', 'Grønn': 'Green', 'Lilla': 'Purple', 'Turkis': 'Teal', 'Gul': 'Yellow', 'Grå': 'Grey',
  // ---- factions
  'Stjernevennene': 'Star Friends',
  'Modige romfarere med malingsblastere.': 'Brave space travellers with paint blasters.',
  'Bygningene reparerer seg selv.': 'Their buildings repair themselves.',
  'Summerne': 'Buzzers',
  'Raske, summende småkryp som er mange sammen.': 'Quick, buzzing little bugs who come in crowds.',
  'Blir friske av seg selv.': 'They heal by themselves.',
  'Krystallvokterne': 'Crystal Keepers',
  'Sterke, glitrende vesener laget av lys.': 'Strong, sparkling beings made of light.',
  'Skjoldene lader seg opp igjen.': 'Their shields charge up again.',
  'Gråskodda': 'Greyfog',
  'En grinete, grå sky og hjelperne hennes.': 'A grumpy grey cloud and her helpers.',
  'Grå og grinete.': 'Grey and grumpy.',
  // ---- units
  'Byggebot': 'Buildbot', 'Samler krystaller.': 'Gathers crystals.',
  'Malersoldat': 'Paint Soldier', 'Skyter malingsklatter. Kan treffe flyvere.': 'Shoots blobs of paint. Can hit flyers.',
  'Rullebil': 'Roller Car', 'Maler veien og skyter store malingsballonger.': 'Paints the road and shoots big paint balloons.',
  'Ballongflyer': 'Balloon Flyer', 'Flyr over alt. Skyter både opp og ned.': 'Flies over everything. Shoots both up and down.',
  'Malerrobot': 'Paint Robot', 'Kjempestor robot med to malingskanoner. Treffer alt.': 'A giant robot with two paint cannons. Hits everything.',
  'Sankelarve': 'Gatherer Grub',
  'Sprettbille': 'Bounce Beetle', 'Billig og superrask. Kjemper på nært hold.': 'Cheap and super fast. Fights up close.',
  'Spyttsnegl': 'Spit Snail', 'Spytter maling langt. Kan treffe flyvere.': 'Spits paint far. Can hit flyers.',
  'Vingesumm': 'Wing Buzzer', 'Rask flyver. Skyter både opp og ned.': 'A quick flyer. Shoots both up and down.',
  'Kjempebille': 'Giant Beetle', 'Diger bille med store horn. Slår mange på en gang.': 'A huge beetle with big horns. Hits many at once.',
  'Svevesonde': 'Hover Probe',
  'Lysvokter': 'Light Guard', 'Sterk kriger med lyssverd. Kjemper på nært hold.': 'A strong warrior with a light sword. Fights up close.',
  'Glimtskytter': 'Glint Shooter', 'Skyter langt. Kan treffe flyvere.': 'Shoots far. Can hit flyers.',
  'Stjerneseiler': 'Star Sailor', 'Stort lysskip med fargestråle.': 'A big ship of light with a colour beam.',
  'Lyskjempe': 'Light Giant', 'Svevende kjempe av rent lys. Treffer alt rundt seg.': 'A floating giant of pure light. Hits everything around it.',
  'Støvsuger': 'Dust Sucker', 'Suger opp krystaller.': 'Sucks up crystals.',
  'Støvdott': 'Dust Bunny', 'Liten, lodden og grinete.': 'Small, fluffy, and grumpy.',
  'Gråbot': 'Greybot', 'Klumpete robot med grå maling.': 'A lumpy robot with grey paint.',
  'Tåkesky': 'Fog Cloud', 'Sur sky som drypper grått regn.': 'A sulky cloud that drips grey rain.',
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
  'Landingen': 'The Landing', 'Lær å bygge og male': 'Learn to build and paint',
  'Hei! Jeg er Kaptein Stella. Velkommen til planeten Glimra!': 'Hi! I am Captain Stella. Welcome to the planet Glimra!',
  'Bip bop! Jeg er Bolt, roboten. Se på de skinnende krystallene! Byggebotene våre samler dem.': 'Beep boop! I am Bolt, the robot. Look at the shiny crystals! Our Buildbots gather them.',
  'Med krystaller kan vi bygge hus og lage malersoldater. Malingen gjør grå ting fargerike igjen!': 'With crystals we can build houses and make Paint Soldiers. The paint makes grey things colourful again!',
  'Der borte er en grå Støvdott-leir. Vi må male den fargerik. Bip!': 'Over there is a grey Dust Bunny camp. We must paint it colourful. Beep!',
  'Først bygger vi en Kaserne. Følg tipsene øverst på skjermen.': 'First we build a Barracks. Follow the tips at the top of the screen.',
  'Hurra! Se så fint det ble med farger!': 'Hooray! Look how nice it is with colours!',
  'Bip... Men hva er det som summer inne i skogen? Det høres litt surt ut.': 'Beep... But what is that buzzing in the forest? It sounds a bit sulky.',
  'Det må vi finne ut av. Kom igjen!': 'We have to find out. Come on!',
  'Støvdott-leiren': 'The Dust Bunny camp',
  'Bygg en Kaserne': 'Build a Barracks',
  'Klikk på en byggebot. Trykk på Kaserne-knappen nede til høyre. Klikk så på bakken der den skal stå, så går byggeboten dit.': 'Click a Buildbot. Press the Barracks button at the bottom right. Then click the ground where it should stand, and the Buildbot walks there.',
  'Lag 4 malersoldater': 'Make 4 Paint Soldiers',
  'Klikk på Kasernen og trykk på Malersoldat-knappen fire ganger.': 'Click the Barracks and press the Paint Soldier button four times.',
  'Mal over Støvdott-leiren': 'Paint over the Dust Bunny camp',
  'Trykk på «Alle soldater» (F2). Høyreklikk så på den grå fabrikken langt til høyre. Mister du soldater, lag flere i Kasernen.': 'Press "All soldiers" (F2). Then right-click the grey factory far to the right. If you lose soldiers, make more in the Barracks.',
  // ---- mission 2
  'Summing i skogen': 'Buzzing in the Forest', 'Hjelp Summerne': 'Help the Buzzers',
  'Hør! Det summer inne i skogen.': 'Listen! Something is buzzing in the forest.',
  'Det er Summerne! Men de er helt grå. Og se på de sinte øyenbrynene! Bip!': 'It is the Buzzers! But they are all grey. And look at those angry eyebrows! Beep!',
  'Gråskodda har gjort dem grinete. Hvis vi maler basen deres fargerik igjen, blir de glade.': 'Greyfog has made them grumpy. If we paint their base colourful again, they will be happy.',
  'Tips: Flere byggeboter samler flere krystaller. Og rullebiler maler veien. På din egen farge går alle fortere!': 'Tip: More Buildbots gather more crystals. And Roller Cars paint the road. On your own colour everyone walks faster!',
  'Lag flere byggeboter': 'Make more Buildbots',
  'Klikk på Stjernestasjonen og trykk på Byggebot-knappen. Flere byggeboter samler flere krystaller.': 'Click the Star Station and press the Buildbot button. More Buildbots gather more crystals.',
  'Summ summ ... Å! Hvor er jeg? Alt var så grått og trist.': 'Buzz buzz ... Oh! Where am I? Everything was so grey and sad.',
  'Gråskodda fanget deg. Men nå er du deg selv igjen!': 'Greyfog caught you. But now you are yourself again!',
  'Tusen takk! Jeg er Dronning Summa. Gråskodda fløy videre til Krystallgrotta. Summerne vil hjelpe!': 'Thank you so much! I am Queen Summa. Greyfog flew on to the Crystal Cave. The Buzzers want to help!',
  'Grå Summere': 'Grey Buzzers',
  'Mal over hele Summ-basen': 'Paint over the whole Buzzer base',
  'Bygg et Verksted for å lage rullebiler og ballongflyere. Kommer fiender til basen din, send soldatene dit.': 'Build a Workshop to make Roller Cars and Balloon Flyers. If enemies come to your base, send your soldiers there.',
  // ---- mission 3
  'Nå styrer du Summerne': 'Now you lead the Buzzers',
  'Summ summ! Nå er det vår tur. Du skal styre Summerne!': 'Buzz buzz! Now it is our turn. You will lead the Buzzers!',
  'Sprettbillene er superraske. Spyttsneglene spytter maling langt. Og vi blir friske av oss selv.': 'The Bounce Beetles are super fast. The Spit Snails spit paint far. And we heal by ourselves.',
  'Jeg har allerede klekket fire sprettbiller til deg. Lykke til!': 'I have already hatched four Bounce Beetles for you. Good luck!',
  'Krystallvokterne her er blitt grå. De har skjold som lader seg opp igjen. Angrip mange samtidig! Bip!': 'The Crystal Keepers here have turned grey. Their shields charge up again. Attack with many at once! Beep!',
  'Lyset ... det kommer tilbake. Takk, små venner.': 'The light ... it is coming back. Thank you, little friends.',
  'Summ! Du er visst ikke grå lenger!': 'Buzz! You are not grey any more!',
  'Jeg er Vokter Lumi. Gråskodda er på vei hit med en stor hær av støvdotter. Vi må holde ut til krystallene lyser fullt!': 'I am Keeper Lumi. Greyfog is on the way here with a big army of dust bunnies. We must hold on until the crystals shine fully!',
  'Grå Krystallvoktere': 'Grey Crystal Keepers',
  'Mal over Krystallvokternes base': 'Paint over the Crystal Keepers\' base',
  'Bygg et Vingereir for å lage flyvende vingesummer.': 'Build a Wing Nest to make flying Wing Buzzers.',
  // ---- mission 4
  'Hold lyset': 'Keep the Light', 'Forsvar Krystallhjertet': 'Defend the Crystal Heart',
  'Nå styrer du Krystallvokterne. Krystallhjertet vårt må lade seg opp.': 'Now you lead the Crystal Keepers. Our Crystal Heart must charge up.',
  'Når det har ladet i fire minutter, blir lyset så sterkt at Gråskodda må flykte.': 'When it has charged for four minutes, the light gets so strong that Greyfog has to flee.',
  'Grrr! Jeg kommer og gjør alt grått! Støvdotter, angrip!': 'Grrr! I am coming to make everything grey! Dust bunnies, attack!',
  'Bygg Lystårn rundt basen og lag mange voktere. Ikke la Krystallhjertet bli malt over! Bip bop!': 'Build Light Towers around the base and make many guards. Do not let the Crystal Heart be painted over! Beep boop!',
  'Grrr! For mye lys! Jeg drar hjem til Skyslottet mitt!': 'Grrr! Too much light! I am going home to my Cloud Castle!',
  'Den flyktet! Men den kommer tilbake hvis vi ikke gjør noe.': 'It fled! But it will come back if we do nothing.',
  'Da drar vi til Skyslottet. Alle sammen!': 'Then we go to the Cloud Castle. All of us!',
  'Gråskoddas hær': 'Greyfog\'s army',
  'Hold ut til Krystallhjertet er fulladet': 'Hold on until the Crystal Heart is fully charged',
  'Ikke la Krystallhjertet bli malt over. Bygg Lystårn!': 'Do not let the Crystal Heart be painted over. Build Light Towers!',
  // ---- mission 5
  'Det store fargeslaget': 'The great colour battle',
  'Dette er det store slaget! Vi er framme ved Skyslottet.': 'This is the great battle! We have reached the Cloud Castle.',
  'Summ summ! Summerne kjemper sammen med dere. Vi angriper fra toppen av kartet!': 'Buzz buzz! The Buzzers fight with you. We attack from the top of the map!',
  'Skyslottet er sterkt. Lag mange soldater og angrip sammen.': 'The Cloud Castle is strong. Make many soldiers and attack together.',
  'Bip bop! Når Skyslottet blir fargerikt, er Gråskodda ikke grå lenger!': 'Beep boop! When the Cloud Castle turns colourful, Greyfog will not be grey any more!',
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
  'Bygg en Kaserne til, og lag mange soldater før dere angriper. Angrip sammen med Summerne.': 'Build another Barracks, and make many soldiers before you attack. Attack together with the Buzzers.',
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
