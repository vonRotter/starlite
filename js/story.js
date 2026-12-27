'use strict';
// The campaign story and the game setups for campaign, free play and the
// menu background demo.

const CHARS = {
  stella: { name: 'Kaptein Stella', color: '#ff8a00' },
  bolt: { name: 'Bolt', color: '#5d8fcf' },
  summa: { name: 'Dronning Summa', color: '#ff3da5' },
  lumi: { name: 'Vokter Lumi', color: '#00a99b' },
  glim: { name: 'Glim', color: '#d79a00' },
  skodda: { name: 'Gråskodda', color: '#6b707a' },
  regnbue: { name: 'Regnbueskya', color: '#9b4dff' },
  forteller: { name: 'Fortelleren', color: '#5d22b5' },
};

const PROLOGUE = [
  { who: 'forteller', text: 'Langt, langt ute i verdensrommet ligger den fargerike planeten Glimra.' },
  { who: 'forteller', text: 'Der vokser glitrende krystaller, og alle som bor der, elsker farger.' },
  { who: 'skodda', text: 'Men en dag kom en stor, grå sky drivende. Det var Gråskodda!' },
  { who: 'forteller', text: 'Overalt hvor Gråskodda kom, forsvant fargene. Og alle ble sure og grinete.' },
  { who: 'stella', text: 'Nå er det opp til oss! Vi skal male verden fargerik igjen!' },
];

// Helper: a group of units at a spot (each on the nearest open tile), walking to a target if there is one.
function spawnGroup(g, team, list, at, target) {
  const units = [];
  list.forEach((type, i) => {
    let px = at.x - Math.floor(i / 5) * 30, py = clamp(at.y + (i % 5 - 2) * 30, 40, g.map.pxH - 40);
    if (!UNITS[type].air && !g.map.walkablePx(px, py)) {
      const nw = g.map.nearestWalkable(Math.floor(px / TILE), Math.floor(py / TILE), 10);
      if (!nw) return;
      px = (nw[0] + 0.5) * TILE; py = (nw[1] + 0.5) * TILE;
    }
    units.push(g.spawnUnit(team, type, px, py));
  });
  if (target) g.cmdMove(units, target.x, target.y, true);
  return units;
}
// A wave of Gråskodda units that walks towards the player's base.
function spawnWave(g, team, list, from) {
  const target = g.buildings.find((b) => b.team === g.player && b.def.isBase) || g.buildings.find((b) => b.team === g.player);
  return target ? spawnGroup(g, team, list, from, target) : [];
}
/** The same group to each of `n` of the wells you hold (in a random order). How many wells that was. */
function toTheWells(g, list, from, n) {
  const wells = g.springs.filter((p) => p.owner === 0).sort(() => Math.random() - 0.5).slice(0, n);
  for (const p of wells) {
    const us = spawnGroup(g, 1, list, { x: from.x, y: clamp(from.y + (p.y - from.y) * 0.5, 80, g.map.pxH - 80) }, p);
    g.cmdPaint(us.filter((u) => u.def.painter), p.x, p.y, false, p.r);
  }
  return wells.length;
}
const T2 = (tx, ty) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE }); // the middle of a tile
/** Paint a spot that a side owns when the mission starts. */
function prePaint(g, team, x, y, r) { g.paint.fill(x, y, r, team, g.teams[team].color.main, true); }
/** Something that happens once, when it is time. */
function once(g, key, fn) { g.said = g.said || {}; if (!g.said[key]) { g.said[key] = true; fn(); } }

// ---------- the friend who only walks on colour (mission "En vei for Glim") ----------
// Glim looks for the painted spot nearest to its goal that it can reach without stepping off the paint, and goes there.
function friendSetup(g, u, goal) {
  const P = g.paint, c = PAINT_CELL, n = P.gw * P.gh;
  // how far every cell is from the goal, over open ground
  const far = new Float32Array(n).fill(Infinity), q = [];
  // the stone of a spring is no road: Glim goes round it
  const shut = new Uint8Array(n);
  for (const p of g.springs) for (let y = 0; y < P.gh; y++) for (let x = 0; x < P.gw; x++) if (dist(x * c + c / 2, y * c + c / 2, p.x, p.y) < 30) shut[y * P.gw + x] = 1;
  const gi = Math.floor(goal.y / c) * P.gw + Math.floor(goal.x / c);
  far[gi] = 0; q.push(gi);
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % P.gw, y = (i - x) / P.gw;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, ni = ny * P.gw + nx;
      if (nx < 0 || ny < 0 || nx >= P.gw || ny >= P.gh || !P.open[ni] || shut[ni] || far[ni] < Infinity) continue;
      far[ni] = far[i] + 1; q.push(ni);
    }
  }
  g.friend = { u, goal, far, shut, t: 0, start: far[Math.floor(u.y / c) * P.gw + Math.floor(u.x / c)], wait: 0 };
}
function friendUpdate(g, dt) {
  const f = g.friend, u = f.u, P = g.paint, c = PAINT_CELL, side = g.teams[g.player].side;
  f.t -= dt;
  f.wait = u.moving ? 0 : f.wait + dt;
  if (f.t > 0) return;
  f.t = 0.5;
  const ours = (i) => P.open[i] && !f.shut[i] && P.grid[i] >= 0 && (side >> P.grid[i]) & 1;
  // the painted cell under Glim, or the nearest one
  const ux = Math.floor(u.x / c), uy = Math.floor(u.y / c);
  let s = -1, sd = 9;
  for (let y = uy - 2; y <= uy + 2; y++) for (let x = ux - 2; x <= ux + 2; x++) {
    const i = y * P.gw + x, d = Math.hypot(x - ux, y - uy);
    if (x >= 0 && y >= 0 && x < P.gw && y < P.gh && ours(i) && d < sd) { s = i; sd = d; }
  }
  if (s < 0) { if (u.state !== 'idle') g.cmdStop([u]); return; }
  const from = new Map([[s, -1]]), q = [s];
  let best = s;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % P.gw, y = (i - x) / P.gw;
    if (f.far[i] < f.far[best]) best = i;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, ni = ny * P.gw + nx;
      if (nx < 0 || ny < 0 || nx >= P.gw || ny >= P.gh || from.has(ni) || !ours(ni)) continue;
      from.set(ni, i); q.push(ni);
    }
  }
  if (best === s) { if (u.state !== 'idle') g.cmdStop([u]); return; }
  const path = [];
  for (let i = best; i !== -1; i = from.get(i)) path.push({ x: (i % P.gw) * c + c / 2, y: Math.floor(i / P.gw) * c + c / 2 });
  path.reverse();
  u.state = 'move'; u.attackMove = false; u.goal = path[path.length - 1]; u.pathGaveUp = true;
  u.path = path.filter((p, k) => k > 0 || dist(p.x, p.y, u.x, u.y) > 10); u.pathI = 0; u.stuckN = 0; u.stuckT = 0; u.lastX = u.x; u.lastY = u.y;
}
/** How much of the way Glim has gone, in per cent. */
function friendPct(g) {
  const f = g.friend, P = g.paint, i = Math.floor(f.u.y / PAINT_CELL) * P.gw + Math.floor(f.u.x / PAINT_CELL);
  const d = f.far[i] < Infinity ? f.far[i] : f.last || f.start;
  f.last = d;
  return clamp(100 * (1 - d / f.start), 0, 100);
}

// The missions keep their numbers (the Couch island and old saves know them by number); the story is told in the order
// of MISSION_ORDER. Each one has a goal and a twist of its own:
//   1 learn to build and to fight on your own colour       2 take the springs that guard the hive (painters)
//   7 a painting contest without fighting                  6 paint a safe way for a friend, ahead of the rain
//   3 a small group sneaks through a cave, hidden in paint  4 hold three light wells while the rain washes them
//   5 the castle, and the great grey machine under it
const MISSION_ORDER = [1, 2, 7, 6, 3, 4, 5];
const FINALE = 5;
const missionById = (id) => MISSIONS.find((m) => m.id === id);
/**
 * Can this mission be played? The next one in the story opens when the one before is won; the finale needs all the
 * others. What an older save had already opened (progress.unlocked) stays open, except the finale.
 */
function missionOpen(id, progress) {
  if (progress.done.includes(id)) return true;
  const i = MISSION_ORDER.indexOf(id);
  if (id === FINALE) return MISSION_ORDER.slice(0, i).every((k) => progress.done.includes(k));
  return i === 0 || progress.done.includes(MISSION_ORDER[i - 1]) || (id <= 5 && id <= progress.unlocked);
}

const MISSIONS = [
  {
    id: 1,
    title: 'Landingen',
    subtitle: 'Lær å bygge, male og slåss',
    icon: ['building', 'stjernestasjon', 'orange'],
    faction: 'stjerne',
    briefing: [
      { who: 'stella', text: 'Hei! Jeg er Kaptein Stella. Velkommen til planeten Glimra!' },
      { who: 'bolt', text: 'Bip bop! Jeg er Bolt, roboten. Se på de skinnende krystallene! Byggebotene våre samler dem.' },
      { who: 'stella', text: 'Med krystaller kan vi bygge hus og lage malersoldater. Malingen gjør grå ting fargerike igjen!' },
      { who: 'bolt', text: 'Det viktigste først: På vår egen farge er vi sterkest. På grå maling er det de grå som er sterkest. Bip!' },
      { who: 'stella', text: 'Først bygger vi en Kaserne. Følg tipsene øverst på skjermen.' },
    ],
    outro: [
      { who: 'stella', text: 'Hurra! Se så fint det ble med farger!' },
      { who: 'bolt', text: 'Bip... Men hva er det som summer inne i skogen? Det høres litt surt ut.' },
      { who: 'stella', text: 'Det må vi finne ut av. Kom igjen!' },
    ],
    setup() {
      const w = 44, h = 32;
      return {
        map: { w, h, seed: 101, theme: 'eng', bases: [{ tx: 4, ty: 13 }, { tx: 35, ty: 13 }], density: 0.06, springs: [{ tx: 21, ty: 16 }],
          land: [['void', 4.5, [[-1, -2], [7, -3]]], ['void', 5, [[45, 33], [37, 35]]], ['void', 4.4, [[45, -1]]], ['void', 3.6, [[15, 34], [21, 34]]], ['void', 4, [[-1, 33]]], ['mark', 'mill', 25, 7, 1.7]] },
        teams: [
          { faction: 'stjerne', color: 'orange', isPlayer: true, start: { tx: 4, ty: 13 }, crystals: 200 },
          { faction: 'graa', color: 'grey', name: 'Støvdott-leiren' },
        ],
        objectives: [
          { type: 'build', what: 'kaserne', text: 'Bygg en Kaserne', hint: 'Klikk på en byggebot. Trykk på Kaserne-knappen nede til høyre. Klikk så på den oransje bakken der den skal stå. Hus må stå på din egen farge.' },
          { type: 'train', what: 'malersoldat', count: 4, text: 'Lag 4 malersoldater', hint: 'Klikk på Kasernen og trykk på Malersoldat-knappen fire ganger.' },
          { type: 'springs', count: 1, text: 'Mal bakken rundt fargekilden', hint: 'Trykk på «Alle soldater» (F2). Høyreklikk så på fargekilden midt på kartet. Når bakken rundt er malt, gir kilden deg krystaller.' },
          { type: 'destroyAll', text: 'Mal over Støvdott-leiren', hint: 'Blir soldatene slitne, så la dem hvile på din egen farge: der blir de friske. Når de er klare, trykk F2 og høyreklikk på den grå fabrikken langt til høyre.' },
        ],
        onStart(g) {
          const camp = g.spawnBuildingNear(1, 'taakefabrikk', 36, 14);
          camp.hp = camp.maxHp = 450;
          g.camp = camp;
          for (let i = 0; i < 3; i++) g.spawnUnit(1, 'stovdott', camp.x - 70, camp.y - 30 + i * 30);
        },
        // The first fight comes to the spring, where the ground is ours: that is the lesson.
        onSpring(g, p, now) {
          if (now !== g.player || g.camp.dead) return;
          once(g, 'fight', () => {
            g.say('bolt', TR('Tre støvdotter kommer! Bli stående på den oransje malingen. Det grønne skjoldet betyr at fargen hjelper dere!'));
            spawnGroup(g, 1, ['stovdott', 'stovdott', 'stovdott'], { x: g.camp.x - 90, y: g.camp.y + 60 }, p);
            g.visit = true;
          });
        },
        script(g) {
          // the first steps on grey paint: say what the red arrow means when it is there to see
          if (g.units.filter((u) => u.team === g.player && u.def.dmg && !u.def.worker && u.ground < 0).length >= 2) once(g, 'grey', () => g.say('bolt', TR('Nå står dere på grå maling! Den røde pila betyr at dere går saktere og treffer svakere. Blir det for tøft, så gå tilbake til den oransje malingen.')));
          if (!g.visit || g.units.some((u) => u.team === 1 && dist(u.x, u.y, g.springs[0].x, g.springs[0].y) < 420)) { g.visitT = g.time; return; }
          if (g.time - g.visitT > 1.5) once(g, 'rest', () => g.say('stella', TR('Bra! Vent litt på din egen farge til alle er friske. I leiren er bakken grå, og da er det de som er sterkest.')));
        },
      };
    },
  },
  {
    id: 2,
    title: 'Summing i skogen',
    subtitle: 'Mal over de grå kildene',
    icon: ['building', 'bikube', 'grey'],
    faction: 'stjerne',
    briefing: [
      { who: 'stella', text: 'Hør! Det summer inne i skogen.' },
      { who: 'bolt', text: 'Det er Summerne! Men de er helt grå. Og se på de sinte øyenbrynene! Bip!' },
      { who: 'stella', text: 'To grå kilder lager en boble rundt bikuben deres. Vi må male over begge kildene før vi kan male bikuben.' },
      { who: 'bolt', text: 'Vanlige soldater maler bare på bar bakke. For å male over grått trenger vi rullebiler! De lages i Verkstedet. Bip!' },
    ],
    outro: [
      { who: 'summa', text: 'Summ summ ... Å! Hvor er jeg? Alt var så grått og trist.' },
      { who: 'stella', text: 'Gråskodda fanget deg. Men nå er du deg selv igjen!' },
      { who: 'summa', text: 'Tusen takk! Jeg er Dronning Summa. Dere maler godt. Men maler dere fortere enn oss? Kom, så kappmaler vi!' },
    ],
    setup() {
      const w = 54, h = 40, starts = [{ tx: 4, ty: 4 }, { tx: w - 8, ty: h - 8 }];
      return {
        map: { w, h, seed: 202, theme: 'skog', bases: starts, expansions: expansionSpots(w, h, starts), springs: [{ tx: 18, ty: 26 }, { tx: 35, ty: 13 }],
          land: [['void', 3.4, [[17, -1], [16, -1]]], ['void', 3.6, [[39, -1]]], ['void', 3.4, [[-1, 13]]], ['void', 3.4, [[55, 25]]], ['void', 4, [[15, 41], [18, 41]]], ['void', 3.6, [[39, 41]]], ['mark', 'shroom', 21, 18, 1.7], ['mark', 'shroom', 34, 24, 1.7]] },
        teams: [
          { faction: 'stjerne', color: 'orange', isPlayer: true, start: starts[0], crystals: 150 },
          { faction: 'summ', color: 'grey', gloom: true, name: 'Grå Summere', start: starts[1], ai: 'supersnill' },
        ],
        aiOpts: { 1: { firstAttack: 210, wave: 4, maxBases: 1, research: false } },
        objectives: [
          { type: 'train', what: 'byggebot', count: 7, text: 'Lag flere byggeboter', hint: 'Klikk på Stjernestasjonen og trykk på Byggebot-knappen. Flere byggeboter samler flere krystaller.' },
          { type: 'springs', count: 2, text: 'Mal over de to grå kildene', hint: 'Bygg en Kaserne og et Verksted. Send rullebiler sammen med soldater: rullebilen maler over det grå, og soldatene passer på.' },
          { type: 'destroyAll', text: 'Mal over hele Summ-basen', hint: 'Boblen er borte! La rullebilene male foran soldatene, så slåss dere på deres egen farge også der borte.' },
        ],
        onStart(g) {
          const hive = g.buildings.find((b) => b.type === 'bikube');
          hive.ward = TR('De grå kildene verner bikuben. Mal over dem først!');
          for (const p of g.springs) {
            prePaint(g, 1, p.x, p.y, 130);
            spawnGroup(g, 1, ['sprettbille', 'sprettbille', 'sprettbille'], { x: p.x + 40, y: p.y + 40 });
          }
        },
        script(g) {
          const hive = g.buildings.find((b) => b.ward);
          if (hive && g.springsOf(0) === 2) {
            hive.ward = null;
            g.effects.push({ type: 'wave', x: hive.x, y: hive.y, r: 260, t: 0, life: 1.2, color: '#ffffff' });
            g.sfx('done');
            g.say('stella', TR('Boblen sprakk! Nå kan vi male bikuben.'));
          }
          if (g.time > 75) once(g, 'tip', () => g.say('bolt', TR('Bip! Bygg et Verksted og lag en rullebil. Den maler over alt den ruller på.')));
        },
      };
    },
  },
  {
    id: 3,
    title: 'Krystallgrotta',
    subtitle: 'Snik dere inn, gjemt i fargene',
    icon: ['unit', 'spyttsnegl', 'pink'],
    faction: 'summ',
    briefing: [
      { who: 'glim', text: 'Der inne er grotta mi. Men alle vokterne er blitt grå, og de slipper ingen forbi.' },
      { who: 'summa', text: 'Vi er for få til å slåss mot alle. Så vi sniker oss inn. Summ ...' },
      { who: 'glim', text: 'Ringen rundt en vokter viser hvor langt den ser. Men står dere helt stille på deres egen farge, ser den dere ikke!' },
      { who: 'summa', text: 'Slimsporet til spyttsneglene maler over det grå. Mal et gjemmested, vent til vokterne har gått forbi, og snik videre.' },
      { who: 'glim', text: 'Tenn de tre lysene i grotta. Da sovner tårnene, og vi kan male Krystallhjertet.' },
    ],
    outro: [
      { who: 'lumi', text: 'Lyset ... det kommer tilbake. Takk, små venner.' },
      { who: 'glim', text: 'Lumi! Jeg er hjemme!' },
      { who: 'lumi', text: 'Jeg er Vokter Lumi. Gråskodda er på vei hit med en stor hær av støvdotter. Vi må holde ut til krystallene lyser fullt!' },
    ],
    setup() {
      const w = 54, h = 40;
      const lights = [{ tx: 17, ty: 21 }, { tx: 30, ty: 31 }, { tx: 38, ty: 17 }];
      const rounds = [ // where the guards walk
        { types: ['lysvokter', 'lysvokter'], way: [T2(12, 15), T2(21, 17), T2(20, 27), T2(12, 25)] },
        { types: ['lysvokter', 'lysvokter'], way: [T2(25, 27), T2(36, 27), T2(36, 35), T2(25, 35)] },
        { types: ['lysvokter', 'lysvokter', 'glimtskytter'], way: [T2(33, 12), T2(43, 13), T2(43, 22), T2(33, 22)] },
        { types: ['lysvokter', 'lysvokter', 'glimtskytter'], way: [T2(36, 5), T2(40, 11), T2(49, 12), T2(40, 11)] },
      ];
      return {
        stealth: true,
        map: {
          w, h, seed: 303, theme: 'grotte', springs: lights, bases: [{ tx: 43, ty: 4 }], crystalsPerBase: 0, density: 0.12,
          land: [['void', 7, [[-1, -1], [4, -3]]], ['void', 4, [[19, -1], [26, -2]]], ['void', 6, [[55, 40]]], ['void', 3.6, [[-1, 19]]], ['void', 3.4, [[18, 41]]], ['mark', 'geode', 14, 8, 1.8], ['mark', 'geode', 46, 29, 1.8]],
          clear: [{ x: 5, y: 34, r: 5 }, ...rounds.flatMap((r) => r.way).map((p) => ({ x: p.x / TILE, y: p.y / TILE, r: 2.4 }))],
        },
        teams: [
          { faction: 'summ', color: 'pink', isPlayer: true, noDefeat: true, crystals: 0 },
          { faction: 'krystall', color: 'grey', gloom: true, name: 'Grå Krystallvoktere', noDefeat: true },
        ],
        objectives: [
          { type: 'springs', count: 3, text: 'Tenn de tre lysene', hint: 'Velg en spyttsnegl og høyreklikk på et lys, så maler den bakken rundt. Kommer det en vokter, trykk X: står dere stille på rosa, ser den dere ikke.' },
          { type: 'custom', text: 'Mal bakken rundt Krystallhjertet', hint: 'Tårnene sover. Send sneglene med «Mal her», men pass på de siste vokterne.',
            progress: (g) => ({ pct: Math.min(100, (100 * g.paint.share(g.heart.x, g.heart.y, 150, 1).own) / 0.6) }), check: (g) => g.paint.share(g.heart.x, g.heart.y, 150, 1).own >= 0.6 },
        ],
        onStart(g) {
          g.heart = g.spawnBuilding(1, 'krystallhjerte', 43, 4, true);
          g.heart.noSoak = true; g.heart.ward = TR('Du trenger ikke slåss mot hjertet. Mal bakken rundt det!');
          g.towers = [[39, 9], [47, 10]].map(([x, y]) => g.spawnBuildingNear(1, 'lystarn', x, y));
          for (const t of g.towers) { t.noSoak = true; t.ward = TR('Tårnene sovner når de tre lysene er tent.'); }
          prePaint(g, 1, g.heart.x, g.heart.y, 210);
          for (const p of g.springs) { p.quiet = true; p.r = 84; prePaint(g, 1, p.x, p.y, 100); }
          const us = spawnGroup(g, 0, ['spyttsnegl', 'sprettbille', 'sprettbille', 'spyttsnegl', 'sprettbille', 'sprettbille'], T2(6, 34));
          prePaint(g, 0, 5.5 * TILE, 34 * TILE, 120);
          g.selection = us.filter((u) => u.type === 'spyttsnegl');
          g.rounds = rounds.map((r) => ({ way: r.way, i: 0, us: r.types.map((t, k) => { const u = g.spawnUnit(1, t, r.way[0].x + k * 26, r.way[0].y); u.sightMult = 0.5; u.speedMult = 0.55; u.showSight = true; return u; }) }));
        },
        onSpring(g, p, now) {
          if (now !== 0) return;
          const n = g.springsOf(0);
          for (const u of g.teamUnits(0)) { u.hp = u.maxHp; g.burst(u.x, u.y, '#ffffff', 4, 14); }
          prePaint(g, 0, p.x, p.y + 20, 120); // they wake on their own colour, so nobody is seen before they have moved
          spawnGroup(g, 0, ['spyttsnegl', 'sprettbille', 'sprettbille'], { x: p.x - 20, y: p.y + 40 });
          if (n < 3) g.say('glim', TR('Et lys er tent! Tre venner våknet og blir med dere.'));
          else {
            for (const t of g.towers) { t.def = Object.assign({}, t.def, { dmg: 0 }); t.asleep = true; t.target = null; }
            g.say('glim', TR('Alle lysene er tent, og tårnene sover! Nå er det bare Krystallhjertet igjen.'));
          }
        },
        script(g) {
          for (const r of g.rounds) {
            r.us = r.us.filter((u) => !u.dead);
            const chase = r.us.some((u) => u.state === 'attack');
            if (chase && !r.chase) {
              g.seen = true;
              const u = r.us.find((x) => x.state === 'attack');
              g.effects.push({ type: 'text', text: '!', x: u.x, y: u.y, z: 60, t: 0, life: 1.1, color: '#ff3d3d', big: true });
              g.sfx('alert');
              // a guard that has seen somebody calls the nearest other guards
              const help = g.rounds.filter((o) => o !== r && o.us.length && !o.chase && dist(o.us[0].x, o.us[0].y, u.x, u.y) < 460);
              for (const o of help) g.cmdMove(o.us, u.x, u.y, true);
              once(g, 'seen', () => g.say('summa', TR('Den så oss, og den roper på vennene sine! Løp langt unna, eller slåss på rosa maling. Summ!')));
            }
            r.chase = chase;
            if (r.us.length && r.us.every((u) => u.state === 'idle')) {
              if (!r.t) r.t = g.time + 1.2;
              else if (g.time >= r.t) { r.t = 0; r.i = (r.i + 1) % r.way.length; const p = r.way[r.i]; r.us.forEach((u, k) => g.cmdMove([u], p.x + k * 26, p.y, true)); }
            }
          }
          const snails = g.units.filter((u) => u.team === 0 && !u.dead && u.def.painter).length;
          if (snails < (g.snails || 0)) g.snailLost = true;
          g.snails = snails;
          if (!g.over && !snails) g.fail(TR('Alle sneglene er borte, og uten dem kan ingen male over det grå. Hold dem gjemt på rosa maling!'));
        },
      };
    },
  },
  {
    id: 4,
    title: 'Hold lyset',
    subtitle: 'Tre lysbrønner og en regnsky',
    icon: ['building', 'krystallhjerte', 'teal'],
    faction: 'krystall',
    briefing: [
      { who: 'lumi', text: 'Nå styrer du Krystallvokterne. Krystallhjertet vårt må lade seg opp.' },
      { who: 'lumi', text: 'Det får kraft fra tre lysbrønner. Jo flere av dem du har malt, desto fortere lader det. Har vi ingen, mister det lys!' },
      { who: 'skodda', text: 'Grrr! Jeg sender støvdottene mine! Og en regnsky, så all den fine malingen deres blir vasket bort!' },
      { who: 'bolt', text: 'Se på det lille kartet hvor regnet er på vei. Mal brønnen på nytt når skyen har gått forbi. Bip bop!' },
    ],
    outro: [
      { who: 'skodda', text: 'Grrr! For mye lys! Jeg drar hjem til Skyslottet mitt!' },
      { who: 'lumi', text: 'Den flyktet! Men den kommer tilbake hvis vi ikke gjør noe.' },
      { who: 'stella', text: 'Da drar vi til Skyslottet. Alle sammen!' },
    ],
    setup() {
      const w = 50, h = 36;
      // [when, who, wells] wells: 0 = to the heart, else to that many of the wells you hold, one such group to each
      const waves = [
        [45, ['stovdott', 'stovdott', 'stovdott'], 0],
        [80, ['stovdott', 'stovdott', 'graabot'], 1],
        [115, ['stovdott', 'stovdott', 'stovdott', 'stovdott', 'graabot', 'graabot'], 0],
        [150, ['stovdott', 'stovdott', 'graabot', 'taakesky'], 2],
        [185, ['stovdott', 'stovdott', 'stovdott', 'stovdott', 'graabot', 'graabot', 'graabot', 'taakesky'], 0],
        [220, ['stovdott', 'stovdott', 'graabot', 'graabot', 'taakesky'], 2],
        [255, ['stovdott', 'stovdott', 'stovdott', 'stovdott', 'graabot', 'graabot', 'graabot', 'graabot', 'taakesky', 'taakesky'], 0],
        [290, ['stovdott', 'stovdott', 'stovdott', 'graabot', 'graabot', 'graabot', 'taakesky', 'taakesky'], 2],
      ];
      const storm = ['stovdott', 'stovdott', 'stovdott', 'graabot', 'graabot', 'taakesky']; // the last one: a group to every well, and one to the heart
      const RATE = [-0.2, 0.14, 0.28, 0.43]; // charge a second, with that many wells
      return {
        map: { w, h, seed: 404, theme: 'strand', bases: [{ tx: 6, ty: 16 }, { tx: w - 6, ty: 16 }], density: 0.07, springs: [{ tx: 21, ty: 7 }, { tx: 25, ty: 18 }, { tx: 21, ty: 29 }],
          land: [['water', 4, [[33, -2], [39, -1]]], ['water', 4.4, [[32, h + 1], [38, h + 1]]], ['void', 4.6, [[w + 1, -1]]], ['void', 4.6, [[w + 1, h + 1]]], ['void', 4.6, [[-1, -1]]], ['void', 4.6, [[-1, h + 1]]], ['mark', 'wreck', 33, 5.5, 1.7], ['mark', 'palms', 31, 28, 1.3]] },
        teams: [
          { faction: 'krystall', color: 'teal', isPlayer: true, start: { tx: 6, ty: 16 }, crystals: 300 },
          { faction: 'graa', color: 'grey', name: 'Gråskoddas hær', noDefeat: true },
        ],
        protect: 'krystallhjerte',
        objectives: [{ type: 'custom', text: 'Lad opp Krystallhjertet', hint: 'Mal bakken rundt lysbrønnene, og hold dem. Uten noen brønn mister hjertet lys. Bygg gjerne Lystårn der du har malt. Ikke la Krystallhjertet bli malt over!',
          progress: (g) => ({ pct: g.charge }), check: (g) => g.charge >= 100, note: (g) => TR(g.springsOf(0) || !g.charge ? 'Lysbrønner: {n} av 3' : 'Ingen lysbrønner: hjertet mister lys!', { n: g.springsOf(0) }) }],
        onStart(g) {
          g.spawnBuildingNear(0, 'portal', 12, 12);
          g.spawnUnit(0, 'lysvokter', 15 * TILE, 21 * TILE);
          g.spawnUnit(0, 'lysvokter', 15 * TILE, 22 * TILE);
          g.waveIdx = 0; g.charge = 0; g.nextRain = 105;
        },
        script(g, dt) {
          const held = g.springsOf(0);
          g.charge = clamp(g.charge + RATE[held] * dt, 0, 100);
          if (!held && g.time > 60) once(g, 'dark', () => g.say('lumi', TR('Ingen lysbrønner er våre nå, og hjertet mister lys! Mal en av dem så fort dere kan.')));
          const from = { x: g.map.pxW - 50, y: g.map.pxH / 2 };
          const last = waves[waves.length - 1], due = g.waveIdx < waves.length ? waves[g.waveIdx][0] : last[0] + 32 * (g.waveIdx - waves.length + 1);
          if (g.time >= due) {
            const late = Math.max(0, g.waveIdx - waves.length + 1);
            const [, who, toWells] = waves[late ? waves.length - 1 - (late % 2) : g.waveIdx];
            const list = who.concat(Array(late).fill('graabot')); // whoever is slow meets more and more of them
            const n = toWells ? toTheWells(g, list, from, toWells) : 0;
            if (n) g.msg(TR(n > 1 ? 'Støvdottene går mot to lysbrønner!' : 'Støvdottene går mot en lysbrønn!'), 'alert');
            else { spawnWave(g, 1, list, from); g.msg(TR('Støvdottene går mot Krystallhjertet!'), 'alert'); }
            g.waveIdx++;
          }
          if (g.time >= g.nextRain) {
            g.nextRain += 95;
            const down = !g.rainUp; g.rainUp = down;
            g.addCloud({ x: 22.5 * TILE, y: down ? -260 : g.map.pxH + 260, r: 125, vx: 0, vy: down ? 34 : -34 });
            once(g, 'rain', () => g.say('bolt', TR('Regnskyen kommer! Den vasker bort malingen, men den drar videre. Mal på nytt bak den.')));
          }
          if (g.charge >= 75) once(g, 'storm', () => {
            g.say('skodda', TR('Nå er det NOK lys! Alle sammen: ta brønnene, og ta hjertet!'));
            toTheWells(g, storm, from, 3);
            spawnWave(g, 1, storm, from);
            g.sfx('alert');
          });
          if (g.charge >= 50) once(g, 'half', () => g.msg(TR('Krystallhjertet er halvveis oppladet!'), 'good'));
          // attackers who have finished go on to the heart
          for (const u of g.units) if (u.team === 1 && u.state === 'idle') { const b = g.buildings.find((x) => x.team === 0 && x.def.isBase); if (b) g.cmdMove([u], b.x, b.y, true); }
        },
      };
    },
  },
  {
    id: 5,
    title: 'Skyslottet',
    subtitle: 'Det store fargeslaget',
    icon: ['building', 'skyslottet', 'grey'],
    faction: 'stjerne',
    briefing: [
      { who: 'stella', text: 'Dette er det store slaget! Vi er framme ved Skyslottet.' },
      { who: 'summa', text: 'Summ summ! Summerne kjemper sammen med dere. Vi angriper fra toppen av kartet!' },
      { who: 'lumi', text: 'Jeg kommer med vokterne mine så fort jeg kan. Mal kildene på veien. Dere trenger krystallene.' },
      { who: 'bolt', text: 'Bip bop! Det rumler under slottet. Jeg tror Gråskodda har bygd noe stort der nede ...' },
    ],
    outro: [
      { who: 'skodda', text: 'Å nei ... jeg er helt full av farger ...' },
      { who: 'skodda', text: '... Hm. Egentlig ... føles det ganske fint.' },
      { who: 'stella', text: 'Hvorfor gjorde du alt grått, Gråskodda?' },
      { who: 'skodda', text: 'Jeg var så alene der oppe. Ingen ville leke med en grå sky. Så jeg ville at alle skulle være like grå som meg.' },
      { who: 'glim', text: 'Jeg torde ikke gå alene, jeg heller. Så malte de en vei til meg.' },
      { who: 'lumi', text: 'Du trenger ikke være grå for å være venn med oss.' },
      { who: 'summa', text: 'Summ! Du kan være med på fargefesten!' },
      { who: 'regnbue', text: 'Fargefest? Ja takk! Fra nå av heter jeg Regnbueskya!' },
      { who: 'forteller', text: 'Og slik ble Glimra fargerik igjen. Stjernevennene, Summerne, Krystallvokterne og Regnbueskya ble de beste vennene i hele galaksen.' },
      { who: 'forteller', text: 'SLUTT. Takk for at du spilte!' },
    ],
    setup() {
      const w = 62, h = 46, cx = w - 9, cy = Math.floor(h / 2) - 2;
      const starts = [{ tx: 4, ty: h - 8 }, { tx: 4, ty: 4 }, { tx: cx, ty: cy }];
      const castle = (g) => g.buildings.find((b) => b.type === 'skyslottet' && b.team === 2 && !b.dead);
      const parts = (g) => (g.machine || []).filter((b) => !b.dead);
      return {
        rainbow: true,
        map: { w, h, seed: 505, theme: 'sky', bases: starts, expansions: expansionSpots(w, h, starts), springs: [{ tx: 24, ty: 32 }, { tx: 24, ty: 13 }, { tx: 33, ty: 22 }],
          land: [['void', 4.4, [[16, -1], [20, -1]]], ['void', 4.6, [[43, -1]]], ['void', 4.4, [[16, h + 1], [20, h + 1]]], ['void', 4.6, [[44, h + 1]]], ['void', 4, [[-1, 14]]], ['void', 4, [[-1, 32]]], ['void', 4.6, [[w + 1, 12]]], ['void', 4.6, [[w + 1, 34]]], ['void', 2.6, [[17, 17], [19, 21]]], ['void', 2.8, [[39, 31], [42, 34]]], ['void', 2.6, [[39, 13], [42, 12]]], ['mark', 'castle', 16.5, 33, 1.6]] },
        teams: [
          { faction: 'stjerne', color: 'orange', isPlayer: true, start: starts[0], crystals: 200, allies: [1, 3] },
          { faction: 'summ', color: 'pink', name: 'Summerne', start: starts[1], ai: 'lett', allies: [0, 3] },
          { faction: 'graa', color: 'grey', name: 'Gråskodda', start: starts[2], ai: 'middels', noDefeat: true },
          { faction: 'krystall', color: 'teal', name: 'Krystallvokterne', noDefeat: true, allies: [0, 1] },
        ],
        aiOpts: { 1: { targetTeam: 2, firstAttack: 200, wave: 6 }, 2: { firstAttack: 200, wave: 5, maxBases: 1, research: false } },
        objectives: [
          { type: 'custom', text: 'Mal Skyslottet fargerikt', hint: 'Ta kildene, bygg en Kaserne til, og lag mange soldater før dere angriper. Mal veien foran dere, og angrip sammen med Summerne.', check: (g) => !castle(g), progress: () => null },
          { type: 'custom', text: 'Mal alle delene av Gråmaskinen', hint: 'Mal kanonene og sugemunnen først, så åpner Gråhjertet seg. Når ringen lyser, suger munnen opp all maling inni den!',
            check: (g) => !!g.machine && !parts(g).length, progress: (g) => (g.machine ? { have: 4 - parts(g).length, need: 4 } : null) },
        ],
        onStart(g) {
          g.spawnBuildingNear(2, 'graataarn', cx - 8, cy - 6);
          g.spawnBuildingNear(2, 'graataarn', cx - 8, cy + 8);
          g.spawnBuildingNear(2, 'taakefabrikk', cx - 1, cy - 8);
          g.spawnBuildingNear(2, 'skyverksted', cx - 1, cy + 7);
          g.lair = { tx: cx, ty: cy };
        },
        script(g, dt) {
          if (!g.machine) { if (!castle(g)) riseMachine(g); return; }
          runMachine(g, dt);
        },
      };
    },
  },
  {
    id: 6,
    title: 'En vei for Glim',
    subtitle: 'Mal en trygg vei før regnet kommer',
    icon: ['unit', 'glim', 'yellow'],
    faction: 'stjerne',
    briefing: [
      { who: 'glim', text: 'Hei ... Jeg heter Glim. Jeg har gått meg bort, og jeg vil hjem til Krystallgrotta.' },
      { who: 'glim', text: 'Men jeg tør bare gå på farger. Den bare bakken er så skummel!' },
      { who: 'stella', text: 'Da maler vi en vei til deg, Glim! Rullebilene ruller foran, og soldatene passer på.' },
      { who: 'bolt', text: 'Bip! Det er to elver, og to steder å gå over hver av dem. Den korte veien er full av støvdotter. Den lange er roligere.' },
      { who: 'bolt', text: 'Og bak oss kommer regnet. Det vasker bort malingen. Vi må ha Glim med oss før det tar oss igjen!' },
    ],
    outro: [
      { who: 'glim', text: 'Der er grotta! Dere malte en vei helt hjem til meg. Takk!' },
      { who: 'glim', text: 'Å nei ... Det er helt grått der inne. Og vokterne ser så sinte ut!' },
      { who: 'summa', text: 'Summ! La meg ta med noen små og stille venner. Vi sniker oss inn.' },
    ],
    setup() {
      const w = 80, h = 32;
      const goal = T2(75, 8);
      const river = (x, y) => { // two winding rivers, each with two fords
        for (const [rx, fords] of [[27, [7, 25]], [54, [8, 24]]]) {
          const c = rx + Math.sin(y * 0.45 + rx) * 1.6;
          if (Math.abs(x + 0.5 - c) < 1.9 && !fords.some((f) => Math.abs(y - f) < 2.6)) return T_WATER;
        }
        return null;
      };
      const camps = [ // the northern fords are short and guarded, the southern ones are longer and calmer
        { at: T2(29, 7), list: ['stovdott', 'stovdott', 'stovdott', 'graabot'] },
        { at: T2(41, 8), list: ['stovdott', 'stovdott', 'graabot'] },
        { at: T2(56, 8), list: ['stovdott', 'stovdott', 'stovdott', 'graabot', 'graabot'] },
        { at: T2(58, 24), list: ['stovdott', 'stovdott'] },
      ];
      return {
        map: { w, h, seed: 606, theme: 'skog', density: 0.09, carve: river, springs: [{ tx: 14, ty: 19 }, { tx: 40, ty: 19 }, { tx: 65, ty: 19 }],
          land: [['void', 5, [[-1, 22], [0, 30]]], ['void', 3.4, [[17, -1]]], ['void', 4, [[40, 33], [43, 33]]], ['void', 5, [[81, 21], [80, 30]]], ['void', 3.4, [[67, -1]]], ['void', 3, [[35, -1]]], ['mark', 'shroom', 21, 14.5, 1.7], ['mark', 'shroom', 47, 15, 1.7], ['mark', 'shroom', 70, 24, 1.7]],
          clear: [{ x: 5, y: 9, r: 6 }, { x: 75, y: 8, r: 5 }, ...[[27, 7], [27, 25], [54, 8], [54, 24]].map(([x, y]) => ({ x, y, r: 4.2 })), ...camps.map((c) => ({ x: c.at.x / TILE, y: c.at.y / TILE, r: 3 }))] },
        teams: [
          { faction: 'stjerne', color: 'orange', isPlayer: true, noDefeat: true, crystals: 0, allies: [2] },
          { faction: 'graa', color: 'grey', name: 'Støvdottene', noDefeat: true },
          { faction: 'krystall', color: 'yellow', name: 'Glim', noDefeat: true, allies: [0] },
        ],
        objectives: [{ type: 'custom', text: 'Få Glim trygt hjem til grotta', hint: 'Kjør en rullebil dit Glim skal gå. Glim følger fargen helt av seg selv. Hver kilde du maler, gir dere nye venner.',
          progress: (g) => ({ pct: friendPct(g) }), check: (g) => dist(g.friend.u.x, g.friend.u.y, goal.x, goal.y) < 70, note: (g) => g.rainNote || '' }],
        onStart(g) {
          prePaint(g, 0, 5 * TILE, 9 * TILE, 110);
          const u = g.spawnUnit(2, 'glim', 5 * TILE, 9 * TILE);
          friendSetup(g, u, goal);
          g.goal = { x: goal.x, y: goal.y };
          const us = spawnGroup(g, 0, ['malersoldat', 'rullebil', 'malersoldat', 'rullebil', 'malersoldat', 'malersoldat', 'malersoldat'], T2(8, 10));
          g.selection = us.filter((x) => x.type === 'rullebil');
          for (const c of camps) { prePaint(g, 1, c.at.x, c.at.y, 100); spawnGroup(g, 1, c.list, c.at); }
          g.lookAt = { x: u.x + 200, y: u.y + 120 };
          g.patrol = g.spawnUnit(1, 'taakesky', T2(47, 4).x, T2(47, 4).y); g.patrol.leg = 0;
          for (const p of g.springs) p.quiet = true;
          g.suckerT = 40;
        },
        onSpring(g, p, now) {
          if (now !== 0 || p.used) return;
          p.used = true;
          const i = g.springs.indexOf(p);
          spawnGroup(g, 0, i === 1 ? ['malersoldat', 'rullebil', 'malersoldat'] : ['malersoldat', 'malersoldat', 'malersoldat'], { x: p.x, y: p.y + 40 });
          for (const u of g.teamUnits(0)) if (dist(u.x, u.y, p.x, p.y) < 400) u.hp = u.maxHp;
          g.msg(TR('Nye venner kom ut av kilden!'), 'good');
        },
        script(g, dt) {
          friendUpdate(g, dt);
          const f = g.friend.u;
          // a grey cloud flies up and down between the rivers and drips on the road
          const c = g.patrol;
          if (c && !c.dead && c.state === 'idle') { c.leg = 1 - c.leg; g.cmdMove([c], T2(47, 0).x, c.leg ? 28 * TILE : 3 * TILE, true); }
          // from time to time a dust sucker sneaks out and sucks up the road in front of Glim
          if (g.time > g.suckerT && g.units.filter((u) => u.sucker).length < 2) {
            g.suckerT = g.time + 32;
            const from = camps.map((k) => k.at).concat([T2(44, 27), T2(68, 26)]).filter((p) => p.x > f.x + 250).sort((a, b) => a.x - b.x)[0];
            if (from) { const u = g.spawnUnit(1, 'stovsuger', from.x, from.y); u.sucker = true; once(g, 'sucker', () => g.say('bolt', TR('En støvsuger! Den suger opp veien vår. Stopp den, bip!'))); }
          }
          for (const u of g.units) {
            if (!u.sucker) continue;
            if (u.moving) g.paint.wash(u.x, u.y, 15);
            if (u.state !== 'idle') continue;
            // somewhere on the road that Glim has not come to yet
            const P = g.paint;
            let best = null, bs = Infinity;
            for (let k = 0; k < 60; k++) {
              const i = Math.floor(Math.random() * P.grid.length);
              if (P.grid[i] !== 0) continue;
              const x = (i % P.gw) * PAINT_CELL + 8, y = Math.floor(i / P.gw) * PAINT_CELL + 8;
              if (x < g.friend.u.x + 60) continue;
              const d = dist(x, y, u.x, u.y);
              if (d < bs) { bs = d; best = { x, y }; }
            }
            if (best) g.cmdMove([u], best.x, best.y, false);
            else if (g.friend.u.x > u.x + 400) { g.kill(u, null); }
          }
          if (g.time > 35 && !g.front) {
            g.front = [0.12, 0.37, 0.63, 0.88].map((k, i) => g.addCloud({ x: -330 - (i % 2) * 60, y: g.map.pxH * k, r: 160, vx: 10.5, vy: 0 }));
            g.say('bolt', TR('Nå kommer regnet bak oss! Skynd dere, bip!'));
          }
          if (g.front) {
            const edge = Math.max(...g.front.map((k) => k.x + k.r)), gap = f.x - edge;
            g.rainNote = TR('Regnet er {n} skritt bak Glim', { n: Math.max(0, Math.round(gap / 20)) });
            if (gap < 220) { if (!g.warned || g.time - g.warned > 20) { g.warned = g.time; g.say('glim', TR('Brr! Jeg kjenner regndråper! Skynd dere!')); } }
            if (g.front.some((k) => dist(k.x, k.y, f.x, f.y) < k.r - 10)) g.fail(TR('Regnet tok igjen Glim. Kjør rullebilen litt foran hele tiden, så kan Glim gå uten å vente.'));
          }
          if (g.friend.wait > 14) { g.friend.wait = 0; if (!g.nagged || g.time - g.nagged > 30) { g.nagged = g.time; g.say('glim', TR('Fargen slutter her. Kan dere male litt lenger?')); } }
          if (!g.over && !g.units.some((u) => u.team === 0)) g.fail(TR('Alle malerne er borte. Prøv den lange veien, og la soldatene gå foran.'));
        },
      };
    },
  },
  {
    id: 7,
    title: 'Kappmaling',
    subtitle: 'En konkurranse uten slåssing',
    icon: ['unit', 'sprettbille', 'pink'],
    faction: 'summ',
    briefing: [
      { who: 'summa', text: 'Summ summ! Nå styrer du Summerne, og så kappmaler vi mot Stella.' },
      { who: 'stella', text: 'Ingen slåss i dag. Den som har malt mest når klokka ringer, har vunnet!' },
      { who: 'summa', text: 'Sprettbiller er billige og raske, men de maler bare på bar bakke. Spyttsnegler maler over Stella sin farge.' },
      { who: 'bolt', text: 'Bip! Tips: Skynd deg med den bare bakken først. Etterpå er det sneglene som avgjør.' },
    ],
    outro: [
      { who: 'stella', text: 'Oi! Den var jevn. Du maler jo som en regnbue!' },
      { who: 'summa', text: 'Summ! Hysj ... Hører dere? Det er noen som gråter bak trærne.' },
      { who: 'bolt', text: 'Det er et lite krystallbarn, helt alene. Bip.' },
    ],
    setup() {
      const w = 48, h = 36, T = 300, starts = [{ tx: 4, ty: h - 8 }, { tx: w - 8, ty: 4 }];
      const cov = (g, t) => 100 * g.paint.coverage(t);
      return {
        peace: true,
        map: { w, h, seed: 707, theme: 'eng', bases: starts, density: 0.07, springs: [{ tx: 12, ty: 10 }, { tx: 24, ty: 18 }, { tx: 36, ty: 26 }],
          land: [['void', 6, [[-1, -1], [2, -2]]], ['void', 6, [[49, 37], [46, 38]]], ['void', 3.4, [[23, -1]]], ['void', 3.4, [[25, 37]]], ['void', 3.2, [[-1, 15]]], ['void', 3.2, [[49, 21]]], ['mark', 'mill', 17, 22, 1.7], ['mark', 'mill', 31, 14, 1.7]] },
        teams: [
          { faction: 'summ', color: 'pink', isPlayer: true, start: starts[0], crystals: 400, workers: 5 },
          { faction: 'stjerne', color: 'orange', name: 'Kaptein Stella', start: starts[1], ai: 'lett', crystals: 200, workers: 5 },
        ],
        aiOpts: { 1: { attack: false, maxBases: 1, research: false, plan: [['kaserne', 1], ['verksted', 1], ['kaserne', 2], ['verksted', 3]] } },
        // nobody fights here, so extra help means that Stella builds less
        onHelp(cfg) { cfg.aiOpts[1].plan = [['kaserne', 1], ['verksted', 1]]; },
        objectives: [{ type: 'custom', text: 'Mal mer enn Stella før klokka ringer', hint: 'Bygg et Klekkeri. Velg sprettbillene og trykk «Mal her» (M) der bakken er bar. Med Shift kan du gi dem flere steder på rad.',
          progress: (g) => ({ left: Math.max(0, T - g.time) }), check: (g) => g.time >= T && cov(g, 0) > cov(g, 1),
          note: (g) => `<span><i style="background:${g.teams[0].color.main}"></i>${TR('Du')} ${cov(g, 0).toFixed(0)} %</span><span><i style="background:${g.teams[1].color.main}"></i>Stella ${cov(g, 1).toFixed(0)} %</span>` }],
        script(g) {
          if (g.time > T + 0.5 && !g.over) g.fail(TR('Stella malte mest denne gangen. Lag mange sprettbiller tidlig, og snegler til slutt.'));
          if (g.time > T / 2) once(g, 'rain', () => { g.addCloud({ x: -200, y: g.map.pxH + 200, r: 130, vx: 26, vy: -20 }); g.say('stella', TR('Halvveis! Og der kommer en regnbyge. Den vasker bort litt fra oss begge.')); });
          if (g.time > T - 30) once(g, 'late', () => g.say('bolt', TR('Tretti sekunder igjen! Bip bip!')));
        },
      };
    },
  },
];

// ---------- the great grey machine (the last mission) ----------
function riseMachine(g) {
  const { tx, ty } = g.lair, c = T2(tx + 1.5, ty + 1.5);
  // make room: the machine comes up through the castle's yard
  const spots = [['graakjerne', tx, ty], ['graakanon', tx - 5, ty - 5], ['graakanon', tx - 5, ty + 6], ['stovsugermunn', tx - 6, ty]];
  g.machine = spots.map(([type, x, y]) => g.spawnBuildingNear(2, type, x, y)).filter(Boolean);
  g.core = g.machine[0];
  g.core.ward = TR('Gråhjertet er lukket. Mal de andre delene først!');
  for (const b of g.machine) { b.rise = g.time; b.noSoak = b !== g.core; g.burst(b.x, b.y, '#8f939d', 24, 10); }
  g.effects.push({ type: 'wave', x: c.x, y: c.y, r: 420, t: 0, life: 1.6, color: '#c8cbd2' });
  g.quake = g.time; g.sfx('quake');
  g.say('skodda', TR('Dere fikk slottet mitt. Men nå våkner GRÅMASKINEN!'));
  g.suckT = g.time + 12; g.dustT = g.time + 8; g.helpT = g.time + 7;
}
function runMachine(g) {
  const mouth = g.machine.find((b) => b.type === 'stovsugermunn'), core = g.core, open = g.machine.every((b) => b.dead || b === core);
  if (core.ward && open) {
    core.ward = null;
    g.effects.push({ type: 'wave', x: core.x, y: core.y, r: 240, t: 0, life: 1.1, color: '#ffffff' });
    g.sfx('done'); g.say('lumi', TR('Gråhjertet er åpent! Alle sammen, nå!'));
  }
  // The mouth: first a ring that glows for three seconds, then it sucks up all the paint inside.
  if (!mouth.dead) {
    if (!g.suck && g.time >= g.suckT) { g.suck = { x: mouth.x, y: mouth.y, r: 250, t0: g.time }; g.sfx('inhale'); }
    if (g.suck && g.time - g.suck.t0 > 3) {
      const s = g.suck; g.suck = null; g.suckT = g.time + 15; g.sucks = (g.sucks || 0) + 1;
      for (let i = 0; i < 80; i++) { const a = i * 2.39996, d = Math.sqrt(i / 80) * s.r; // (like the seeds of a sunflower, so that no patch is forgotten)
        g.paint.wash(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 34); }
      g.effects.push({ type: 'wave', x: s.x, y: s.y, r: s.r, t: 0, life: 0.6, color: '#c8cbd2', inward: true });
      g.sfx('crash');
    }
  } else g.suck = null;
  if (g.time >= g.dustT && !core.dead) {
    g.dustT = g.time + 14;
    if (g.units.filter((u) => u.team === 2).length < 14) spawnGroup(g, 2, open ? ['stovdott', 'stovdott', 'graabot'] : ['stovdott', 'stovdott'], { x: core.x - 90, y: core.y }, g.units.find((u) => u.team === 0) || null);
  }
  // Lumi keeps the promise: the Crystal Keepers come from the south-west, twice.
  if (g.time >= g.helpT && (g.helped || 0) < 2) {
    g.helped = (g.helped || 0) + 1; g.helpT = g.time + 75;
    spawnGroup(g, 3, ['lysvokter', 'lysvokter', 'glimtskytter', 'lysvokter', 'glimtskytter', 'stjerneseiler'], { x: 20 * TILE, y: 23 * TILE });
    if (g.helped === 1) g.say('lumi', TR('Vi er her! Krystallvokterne kjemper sammen med dere!'));
  }
  for (const u of g.units) {
    if (u.team !== 3 || u.state !== 'idle') continue;
    const t = g.machine.filter((b) => !b.dead && !b.ward).sort((a, b) => dist2(a.x, a.y, u.x, u.y) - dist2(b.x, b.y, u.x, u.y))[0];
    if (t) g.cmdMove([u], t.x, t.y, true);
  }
}

// ---------- free play ----------
const MAP_CHOICES = ['eng', 'skog', 'grotte', 'sky', 'strand'];

// o = { faction, color, enemy, enemyColor, helper (faction|null), helperColor, difficulty, theme, seed, speed, mode ('paint' | 'race') }
function skirmishConfig(o) {
  const three = !!o.helper;
  const w = three ? 68 : 64, h = three ? 50 : 48;
  const starts = skirmishStarts(w, h, three ? 3 : 2), spots = layoutSpots(o.theme, w, h);
  const teams = [
    { faction: o.faction, color: o.color, isPlayer: true, start: starts[0], crystals: 100, allies: three ? [2] : [] },
    { faction: o.enemy, color: o.enemyColor, start: starts[1], ai: o.difficulty },
  ];
  if (three) teams.push({ faction: o.helper, color: o.helperColor, start: starts[2], ai: o.difficulty === 'fredelig' ? 'fredelig' : 'lett', allies: [0] });
  return {
    map: {
      w, h, seed: o.seed, theme: o.theme, bases: starts, layout: o.theme,
      expansions: spots.expansions.filter((e) => starts.every((s) => Math.hypot(e.tx - s.tx, e.ty - s.ty) > 8)), springs: spots.springs,
    },
    teams,
    aiOpts: three ? { 2: { targetTeam: 1 } } : {},
    race: o.mode === 'race',
    objectives: o.mode === 'race' ? [{ type: 'destroyAll', text: TR('Fyll tanken din først'), hint: TR('Kildene du har malt rundt, fyller tanken. En kilde som bobler over, gir fire ganger så mye.') }]
      : [{ type: 'destroyAll', text: TR('Mal over alle fiendens bygninger') }],
    speed: o.speed,
  };
}

// AI against AI, used behind the main menu.
function demoConfig(seed) {
  const rng = makeRng(seed);
  const facs = ['stjerne', 'summ', 'krystall', 'graa'];
  const a = facs[Math.floor(rng() * 4)];
  let b = facs[Math.floor(rng() * 4)];
  if (b === a) b = facs[(facs.indexOf(a) + 1) % 4];
  const w = 40, h = 28;
  const starts = [{ tx: 4, ty: 4 }, { tx: w - 8, ty: h - 8 }];
  const cols = ['orange', 'blue', 'pink', 'green', 'purple', 'teal'];
  const ca = cols[Math.floor(rng() * cols.length)];
  let cb = cols[Math.floor(rng() * cols.length)];
  if (cb === ca) cb = cols[(cols.indexOf(ca) + 2) % cols.length];
  return {
    map: { w, h, seed, theme: MAP_CHOICES[Math.floor(rng() * MAP_CHOICES.length)], bases: starts, springs: [{ tx: w / 2, ty: h / 2 }] },
    teams: [
      { faction: a, color: ca, start: starts[0], ai: 'middels', crystals: 400 },
      { faction: b, color: cb, start: starts[1], ai: 'middels', crystals: 400 },
    ],
    aiOpts: { 0: { firstAttack: 60, wave: 4 }, 1: { firstAttack: 60, wave: 4 } },
  };
}

// English (or other languages): rename the data once everything is loaded (js/lang.js).
localizeData();
