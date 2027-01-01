# Starlite

*Mal verden fargerik igjen!* (Paint the world colourful again!)

Starlite is a real-time strategy game for children aged 6–9. It is inspired by StarCraft 1 and 2, but the unit rosters are much smaller, the story is about friendship, and the look is glossy, toy-like 3D with paint splats everywhere (in the spirit of Splatoon), seen from a fixed tilted camera. The text is in English and Norwegian (bokmål). Opened from Couch Party Island, it follows the island's language; otherwise it follows the browser, and the language button on the main menu switches (and is remembered).

Nothing gets hurt. Units shoot paint. When a unit runs out of health, it falls over and goes *Poff!*, and the ground under it gets painted in the attacker's colour. Buildings go *SPLASJ!*.

## Play

The game is a static web page with no build step, but it must be **served over http(s)**. Browsers refuse to load the three.js ES modules from `file://`, so double-clicking `index.html` gives the older flat 2D view instead.

- **Online:** publish it with GitHub Pages (see below) and open the link.
- **Locally:** run `npm start` (or any static server, such as `npx http-server -c-1 .`) and open the address it prints.

It runs in current Chrome, Edge, Firefox, and Safari, on desktop and tablets. Add `?2d` to the address to force the flat 2D renderer. The game also falls back to it automatically when WebGL is unavailable. It uses the Fredoka font from Google Fonts when online and a rounded system font otherwise.

### Publishing on GitHub Pages

The workflow in `.github/workflows/pages.yml` publishes the game.

1. In the repository on GitHub, open **Settings → Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**.
2. Push to `main`, or open **Actions → Deploy to GitHub Pages → Run workflow**.
3. The game appears at `https://<user>.github.io/<repository>/`.

## How to play

There are two control styles. Switch between them with **Styring** in the main menu or the pause menu. The choice is remembered.

**StarCraft controls** (the default):

| Action | How |
| --- | --- |
| Select | Left click a unit or building. Drag a box to select many (soldiers win over workers). Double click or `Ctrl`+click selects all of that type on screen. `Shift`+click adds or removes. |
| Move, attack, gather | Right click the ground (plain move, ignores enemies), an enemy (attack), or crystals (workers gather). Right click a foundation with a worker to build it. |
| Attack-move | `Q`, then left click: fight everything on the way. |
| Stop, hold position | `X` stops. `H` holds position (shoots what comes in range, never walks away). |
| Queue orders | Hold `Shift` while giving orders. The planned route is drawn as a line. |
| Control groups | `Ctrl`+`1`–`9` saves the selection, `Shift`+number adds to a group, the number selects it, and pressing it twice jumps the camera to it. |
| Buttons | Every command button shows its letter hotkey, for example `B` for a base. |
| Paint here | `M`, then left click: the selected units colour a circle. Only painters can paint over the enemy's colour. |
| Tricks | `T` (the second fighter's) or `R` (the giant's), then left click where. The nearest one that is ready does it. |
| Rally point | Right click with a production building selected. |

**Simple controls** (for young children): left click on the ground moves and fights on the way, right click is a plain move, **Løp hit** walks without fighting, and `1`–`9` press the command buttons.

**In both modes:** `W` `A` `S` `D`, the arrow keys, or the screen edges move the camera, and the mouse wheel zooms. `Space` jumps to your bases (press again to cycle through them), `F1` finds an idle worker, `F2` selects the whole army, and `Esc` (or `P`) opens the menu, after first letting go of anything being placed or aimed. On tablets, drag with one finger to move the map and tap the minimap to jump.

**On a controller** (`js/pad.js`, in both control styles): the left stick moves a ring over the map and takes the map along at the edge, `A` picks (twice: all of that type on screen), and held down it sweeps up everybody the ring passes. `X` sends them there, and soldiers fight on the way; with a building picked it sets the rally point. `Y` picks the whole army (twice: looks at it), `LB` an idle worker, `RB` goes to your bases, `LT` and `RT` zoom, and the right stick moves the map. The D-pad steps between the buttons on the screen, where `A` presses and `B` goes back to the map. Start opens the menu. The hints and the words in the texts follow what is being used.

**Building and expanding:**

- Select a worker, press a building button, and click where it should stand. A see-through foundation appears, and the worker walks there and starts the construction. If the worker is lost, another one is sent.
- Buildings must stand on your own colour, and ordinary ones near your own buildings. A new **base** may also stand next to any crystal field on the map. That is how you expand your territory. While you place a base, free expansion spots glow yellow. Skirmish maps have several expansion fields, and the computer expands too.
- Each people has a **tech building** (Fargelab, Kongekammer, Lysakademi, Tåkelab). It unlocks a big heavy unit and researches two upgrades in three levels each: more damage (+12 % per level) and more armour (−8 % damage taken per level).
- There is one resource (crystals) and a limit of 60 units (the first painter always fits). There is no supply to manage.
- A builder that cannot reach a place gives up, and the crystals come back.

**Paint decides fights.** Every hit and every footstep leaves paint in your team's colour, and the ground under a unit counts:

| Ground | What it does for a unit on foot |
| --- | --- |
| Your own colour (glossy) | 30 % faster, takes 25 % less, and gets 4 health a second once nobody has hit it for 3 seconds |
| Bare | nothing |
| The enemy's colour (striped) | 20 % slower and hits 20 % weaker; shields do not charge |

- A **green shield** over a unit means that the colour helps it, and a **red arrow** that the colour is against it. They show in a fight, on picked units, and when the ground has just changed. Flyers get nothing from the ground.
- Ordinary soldiers colour only bare ground. **Painters** (Rullebil, Spyttsnegl, Stjerneseiler, Tåkesky) paint over the enemy's colour, so they go first.
- A **colour spring** belongs to whoever has painted the ground round it, and gives crystals.
- A building slowly paints its own ground, but not while it is under fire. **Rain** washes paint away where it passes.
- Each people has its own tie to paint: the Summerne heal everywhere (best at home, also in a fight), the Krystallvokterne's shields charge everywhere except on the enemy's colour, and the Stjernevennene's Rullebil makes the widest roads.

The computer plays by the same rules and knows them, better at the harder levels (see the top of `js/ai.js`).

**Tricks** are what a player gets good at with the hands (`js/tricks.js`). The second fighter and the giant of each people have one each. A star over the unit and a gold rim on the button say that it is ready:

| People | `T` | `R` |
| --- | --- | --- |
| Stjernevennene | Rullebil: **Full gass** rolls straight ahead, paints a wide road, and knocks people aside | Malerrobot: **Malingsregn** splashes down in a circle, hits flyers too |
| Summerne | Spyttsnegl: **Slimpytt**, a puddle that enemies wade slowly through | Kjempebille: **Hornstorm** charges and knocks over everyone in the way |
| Krystallvokterne | Glimtskytter: **Glimt**, everyone picked jumps a little way at once | Lyskjempe: **Lysboble**, friends close by get a bubble that takes the next hits |
| Gråskodda | Gråbot: **Gråsuppe**, a puddle that slows | Tordensky: **Lynnedslag**, lightning in a circle |

- A trick charges by itself, 70 % faster on your own colour and half as fast on the enemy's.
- Whatever lands shows where first: a circle or a strip that fills up, red when it is the enemy's. Whoever walks out of it is not hit. Your own units do not walk out by themselves, unless the extra help of a mission is on.
- The computer uses tricks from *lett* and up, more often and better aimed at the harder levels, and steps out of yours more often too.

## The four peoples

Each faction has one worker, three fighters, a heavy unit, and five buildings (a base, two production buildings, a defence tower, and a tech building).

| | Stjernevennene (inspired by Terran) | Summerne (Zerg) | Krystallvokterne (Protoss) | Gråskodda (story villain) |
| --- | --- | --- | --- | --- |
| Special trait | Buildings repair themselves | Units and buildings heal themselves | Shields recharge | – |
| Worker | Byggebot | Sankelarve | Svevesonde | Støvsuger |
| Fighter 1 | Malersoldat (paint blaster, hits air) | Sprettbille (fast, cheap, melee) | Lysvokter (light sword, melee) | Støvdott (fluffy, melee) |
| Fighter 2 | Rullebil (paint roller plus splash cannon, paints the road) | Spyttsnegl (long range, hits air) | Glimtskytter (long range, hits air) | Gråbot (ranged, hits air) |
| Flyer | Ballongflyer | Vingesumm | Stjerneseiler (beam) | Tåkesky (splash) |
| Heavy unit | Malerrobot (twin splash cannons, hits air) | Kjempebille (huge melee beetle, hits all around) | Lyskjempe (floating light giant, splash, hits air) | Tordensky (huge flying cloud, ground bombs) |
| Tech building | Fargelab | Kongekammer | Lysakademi | Tåkelab |
| Buildings | Stjernestasjon, Kaserne, Verksted, Vakttårn | Bikube, Klekkeri, Vingereir, Piggsopp | Krystallhjerte, Lysportal, Stjerneport, Lystårn | Skyslottet, Tåkefabrikk, Skyverksted, Grått tårn |

The first three factions are playable in free play (*Fri lek*). Gråskodda can be chosen as the opponent.

## Story (Historie)

A grumpy grey cloud, Gråskodda, drifts over the colourful planet Glimra and drains the colour from everything, which makes everyone sour and grumpy. Kaptein Stella and her robot Bolt set out to paint the world colourful again. Painting a grey base turns its owners happy and colourful, and they become friends.

In the order they are played (the number in brackets is the mission's fixed id; the island and saved games use it):

1. **Landingen** (1): build, train, and paint a colour spring. The first fight comes to the spring, on your own colour; the next is on grey ground. Bolt explains the green shield and the red arrow when they first appear.
2. **Summing i skogen** (2): two grey springs keep a bubble round the hive. Only painters can break it.
3. **Kappmaling** (7): a painting race against Kaptein Stella. Nobody fights; the most paint after five minutes wins, and a shower washes some of it off.
4. **En vei for Glim** (6): Glim can walk only on colour. Paint a road home, past camps, with rain behind you.
5. **Krystallgrotta** (3): six Summere and no base. Standing still on your own colour hides you. Light three lights and paint the heart.
6. **Hold lyset** (4): defend the Krystallhjerte while it charges. Every light well you hold makes it faster, and without any it loses light. Waves and rain take them back; from the fourth wave they come for two wells at once, so you choose or split up. At 75 % Gråskodda sends one last storm: a group to every well and one to the heart. (Measured over 30 games each: the game's own *middels* player wins 30, *lett* wins 23, and a player who builds and fights but ignores the wells wins none of 10. Before, all three won every game, and the heart was never touched.)
7. **Skyslottet** (5): storm the cloud castle, and then the Grey Machine rises: two cannons, a mouth that sucks up all the paint in its ring, and a heart that opens last. In the ending, Gråskodda admits it was lonely and becomes Regnbueskya (the Rainbow Cloud).

The finale opens when all the others are won. Old saves keep every mission they had opened, and a finale already won stays open.

**Extra help** (*Ekstra hjelp i oppdragene*) is a switch on the campaign screen and on the screen after a loss. It is off until the player turns it on: the player's units take 30 % less, and there are 150 more crystals from the start. In the painting race, Stella builds less.

Dialogue can be read aloud with the browser's speech synthesis (**Les høyt**). This works best when the system has a Norwegian voice installed. Campaign progress is saved in the browser.

Opened from Couch Party Island, the missions you win are also told to the island, once each (`js/island.js` writes `p.<id>.island.from.starlite`: `m1` to `m7`, one for each mission id, with the time of the first win; the island's reward needs `m1` to `m5`, which are the same missions as always), so the island can show them. Missions won earlier are filled in from the saved progress.

Free play has five maps (Blomsterenga, Summeskogen, Krystallgrotta, Skyøya, and Solstranda), five difficulty levels from *Fredelig* (the computer never attacks) to *Vanskelig*, team colours, and an optional AI helper on your side.

### Two ways to win in free play

- **Fargeslag** (colour battle): paint over every building of the opponent.
- **Kildekamp** (spring race, `js/race.js`): every colour spring you hold runs into your tank, and the first full tank wins.
  - Now and then a spring **bubbles over** and gives four times as much for 32 seconds. It is told 18 seconds before, with a clock of beads round the spring, on the small map, and between the tanks at the top (a button that shows the place).
  - Afterwards the spring has **rinsed itself**: the paint round it is gone and it is nobody's. The next one to bubble is in the middle, or nearest to whoever is behind.
  - Then the neighbours **help the smaller army**, yours or the computer's, until it is nearly as large as the other. What has been won so far counts, but every round is a real fight.
  - Both sides start with two workshops and armies worth the same, and the springs give no crystals here, so that whoever leads does not get the bigger army as well.

Measured with the game's own computer players (not people), every people against every other on all five maps, *middels* on both sides, 120 races: 6 minutes on average, the lead changes 1.1 times, both armies are at 48 % of the bubblings, and the peoples win 55, 57, 47, and 42 % (Stjernevennene, Summerne, Krystallvokterne, Gråskodda). *Vanskelig* beat *middels*, and *middels* beat *lett*, in all of 60 races each. In the first version, where the springs still gave crystals and nobody got help, the first fight decided it: the lead changed 0.3 times, and the race ended some 80 points apart.

In a colour battle the peoples win 56, 46, 47, and 51 % on average over the five maps (the same players, 360 games for each people).

### The maps of free play

Each region has its own land, and is fought over in its own way:

| Map | The land | What it means |
| --- | --- | --- |
| Blomsterenga | a hill in the middle with a colour spring on top | whoever holds it takes less from below |
| Summeskogen | deep forest with lanes and clearings | several ways round, and room for an ambush |
| Krystallgrotta | both homes high up, and a rift between them with three bridges | the bridges decide |
| Skyøya | islands in the air, joined by bridges | flyers take the short cut |
| Solstranda | a lagoon with an island in the middle | one can wade over, but no paint sticks in the shallows |

- **High ground:** a shot from below at somebody on a hill does 25 % less. Blows at close range, flyers, and tricks do not care. A chip on the unit says when it stands high.
- **Cliffs, water, and the empty air** stop everybody on foot. Buildings need flat, dry ground.
- Both sides always have exactly the same land: every shape in `js/layouts.js` is laid twice, the second time turned half a round. The edges wander and small woods and ponds move from game to game.
- The missions have coasts and landmarks of their own (`land` in `js/story.js`), laid round the places their goals need.

### Stars

Every mission has three stars: one for winning, and two goals that belong to that mission (never be seen in the cave, wake the friends in all three springs, paint the mouth before it has sucked twice). The goals stand in the goals box while you play: gold means met right now, crossed out means lost in this try. They can be won in different tries, and only the first star opens the next mission. With extra help on they are not counted, and the box says so. Twelve stars bring a ruby paint to free play, and all twenty-one a midnight blue one. The rules and numbers are in `js/stars.js`; `tests/campaign.js` prints which stars the stand-in players get (a good plan often gets both goals, an ordinary win none or one).

## Project layout

```
index.html        page, HUD and screen containers
css/style.css     all styling
js/lang.js        languages: TR() and the English dictionary (keyed by the Norwegian text)
js/util.js        helpers (random numbers, heap, colours, storage)
js/data.js        factions, units, buildings, difficulties
js/map.js         map generation and A* path finding
js/layouts.js     the land of each map: hills, chasms, woods, lagoons, landmarks, and paths
js/paint.js       the paint layer and coverage tracking
js/game.js        simulation: units, combat, gathering, objectives
js/race.js        the spring race: tanks, bubbling springs, help for the smaller army, and how the computer plays it
js/tricks.js      tricks: what they do, where they land, how the computer uses and dodges them, their pictures
js/ai.js          computer opponent
js/models3d.js    glossy 3D models (three.js)
js/scenery3d.js   the land in 3D: ground, wet paint, water, island edge, trees, light for each region
js/landmarks3d.js windmills, mushroom houses, castles, wrecks, waterfalls, butterflies, and gulls
js/render3d.js    three.js renderer, overlay and 3D icons
js/art.js         2D cartoon art (portraits, 2D fallback)
js/render.js      2D renderer (fallback, ground texture, minimap)
js/audio.js       synthesised sound effects, music, read-aloud
js/story.js       campaign missions, dialogue, free-play setup
js/stars.js       the two goal stars of every mission, and what stars bring
js/input.js       mouse, touch and keyboard
js/pad.js         the controller
js/hud.js         in-game HUD
js/island.js      tells Couch Party Island which missions are won (only when opened from it)
js/main.js        screens, dialogue, main loop
vendor/three/     three.js r170 and two add-ons
tests/            headless browser tests (Playwright)
```

All graphics and sounds are generated in code, so the game has no image or audio files.

### Graphics

- The island hangs in the sky with an edge of soil and rock. `js/scenery3d.js` draws the ground with one shader: small bumps (only light and shade), thick wet paint with bright edges, stripes on the enemy's paint, and water with depth and foam. Each region has its own palette, light, and plants, which sway in the wind and are instanced.
- **High ground is real**: `map.heightAt` gives the height, the renderer lifts everything by it, flat things (rings, shade, footprints) are draped over it in the vertex shader, and `onLand` finds the point under the pointer, so clicks are exact on hills too. The coast and the holes in the land are traced from the tiles, and get walls of rock that hang down.
- **Figures stand clear of paint in their own colour**: a dark outline, a thin white edge outside it, a dark foot, and paint a shade deeper than the figures. The white edge is drawn right after the ground and leaves no depth, so it never shows on top of another figure.
- Units are drawn 1.6 times their collision size so they are easy to see. At most three messages show at once; a goal's tip shows only in the goals box.
- **Detail steps down by itself** (`watchSpeed`): when frames take longer than 30 ms for a while, smaller shadows first, then no shadows, small plants, or fine paint. The screen shake is off for people who prefer reduced motion.
- `js/models3d.js` builds every unit, building, and crystal from three.js primitives. The models use glossy materials, dark back-face "hull" outlines for the cartoon edge, and googly eyes. The parts of a model that never move on their own are joined into one mesh, so a figure costs a few draw calls. Units bob, hop, flap, and swing their weapons. Buildings rise from the ground while under construction. Grey (gloomy) teams get angry eyebrows.
- `js/render3d.js` mirrors the simulation into a three.js scene every frame. The camera is a fixed orthographic camera tilted 40°, so screen x maps straight to world x, which keeps clicking simple. Health bars, the paint badges, and popup text are drawn on a 2D overlay. Button and menu icons are rendered from the same 3D models.
- three.js r170 is bundled in `vendor/three` (MIT licence, see `vendor/three/LICENSE`), so the game needs no CDN.
- The simulation (`game.js`, `ai.js`, `map.js`) does not depend on the renderer. `js/render.js` and `js/art.js` hold the original 2D renderer, which is used as the fallback and to draw the ground texture, minimap, and character portraits.

## Tests

The tests start a small local web server and drive the real game in headless Chromium with software WebGL:

```sh
npm install           # installs Playwright (or use a global install)
node tests/smoke.js   # loads the game, plays the tutorial, exercises the UI, checks for errors (in Norwegian)
node tests/lang.js    # every screen in English: fails on any Norwegian left; Couch's language and the language button
node tests/island.js  # what Couch Party Island hears: missions won, written once
node tests/voice.js   # read-aloud speaks only with a voice for the language
node tests/paint.js   # every paint rule, painters, springs, rain, and the same army on three grounds
node tests/tricks.js    # each trick, charging, stepping out, the computer's use of them, buttons and keys
node tests/maps.js      # each map: fair, everything reachable, flat homes, high ground, shallows, clicks on hills
node tests/missions.js  # each mission's own rule, old saves, extra help, and the detail levels
node tests/stars.js     # the stars of every mission, what is kept, and the colours they bring
node tests/campaign.js 1,2 5  # stand-in players play missions 1 and 2 five times each (default: all, three times)
node tests/matrix.js 20 middels eng  # AI vs AI for every pairing: games, level, map (fails above 65 % or below 35 %)
```

`node tests/smoke.js <dir>` also saves screenshots to `<dir>`.

## Balance

Measured with the tests above, before and after paint began to decide fights.

**The same army on three grounds** (16 fights each; wins for the army on that ground):

| Army | Before: own / bare / enemy's | After: own / bare / enemy's |
| --- | --- | --- |
| Stjernevennene | 31 / 44 / 94 % | 100 / 63 / 0 % |
| Summerne | 25 / 19 / 50 % | 100 / 56 / 0 % |
| Krystallvokterne | 31 / 63 / 44 % | 100 / 31 / 0 % |
| Gråskodda | 63 / 38 / 44 % | 100 / 44 / 0 % |

**The peoples against each other** (AI against AI, *middels*, Blomsterenga; before 10 and after 20 games a pairing; the last column adds up five maps, two of them at *vanskelig*, 216 games for each people):

| | Before | After | After, all maps |
| --- | --- | --- | --- |
| Stjernevennene | 60 % | 60 % | 56 % |
| Summerne | 40 % | 43 % | 46 % |
| Krystallvokterne | 60 % | 48 % | 54 % |
| Gråskodda | 40 % | 48 % | 44 % |

On the maps of that time no people left 35–65 %. Two levers matter: strength decides at *middels*, where crystals are short, and build time at *vanskelig*, where they are not.

**With tricks** (AI against AI, Blomsterenga, 40 games a pairing, 120 a people):

| | *middels* | *vanskelig*, no tricks | *vanskelig* |
| --- | --- | --- | --- |
| Stjernevennene | 51 % | 46 % | 41 % |
| Summerne | 54 % | 53 % | 56 % |
| Krystallvokterne | 48 % | 55 % | 57 % |
| Gråskodda | 48 % | 47 % | 47 % |

How much they matter: at *middels*, a side that uses tricks as the hardest level does wins 64 % against the same side without any (96 games), and 58 % against one that uses them as *lett* does.

**On the new maps** (AI against AI; wins of each people, *middels* / *vanskelig*, 84 and 60 games a cell; the Buzzers' beetle was made a little quicker after the first four columns were measured at *middels*):

| | Blomsterenga | Summeskogen | Krystallgrotta | Skyøya | Solstranda |
| --- | --- | --- | --- | --- | --- |
| Stjernevennene | 64 / 28 % | 46 / 33 % | 58 / 48 % | 57 / 52 % | 58 / 47 % |
| Summerne | 46 / 55 % | 52 / 68 % | 46 / 50 % | 51 / 42 % | 38 / 43 % |
| Krystallvokterne | 31 / 63 % | 55 / 33 % | 43 / 48 % | 44 / 55 % | 44 / 57 % |
| Gråskodda | 58 / 53 % | 46 / 65 % | 52 / 53 % | 48 / 52 % | 60 / 53 % |

Each people has maps it likes and maps it does not. Two things in the computer's play decided more than any number on a unit: armies now march at the pace of their slowest, so they arrive together; and where land is tight the computer builds at its next base, or right up against the woods.

**The missions** (wins of the stand-in players; *weak* and *average* are the AI at *lett* and *middels*):

| | Stand-ins | Wins of 10 |
| --- | --- | --- |
| Landingen, Summing i skogen, Hold lyset | weak / average | 10 / 10 |
| Kappmaling | weak / weak with extra help / average | 4 / 7 / 10 |
| En vei for Glim | careless / careful script | 0 / 10 |
| Krystallgrotta | careless / careful script | 4 / 8 |
| Skyslottet | weak / weak with extra help / average | 8 / 10 / 10 |

The weak player's result in the two hard missions varies from round to round (Kappmaling 1 to 4, Skyslottet 4 to 8 of 10).

**Frame time**, the same scene (56 units, 20 buildings) in software WebGL on the test machine, so only the comparison means anything:

| | Median frame | Draw calls | Triangles |
| --- | --- | --- | --- |
| Before | 457 ms | 1810 | 1,236,936 |
| After, full detail | 437 ms | 542 | 745,892 |
| After, middle | 416 ms | 542 | 745,534 |
| After, low | 284 ms | 506 | 656,024 |

With the new maps (hills, coasts, holes, and landmarks), the middle of Blomsterenga without units, again in software WebGL and 1280 × 720:

| | Flat maps | New maps |
| --- | --- | --- |
| Full detail | 291 ms | 424 ms |
| Middle | 276 ms | 404 ms |
| Low | 151 ms | 226 ms |

About half as much again. Most of the difference is triangles (the hills, more plants, and the landmarks), which weigh far more without a graphics card than with one; this has not been measured on a real card. The ground is drawn with small squares only where it is uneven, and with a coarser net at the lowest detail.
