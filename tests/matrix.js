// Faction balance: AI vs AI ("middels" both sides) for every pairing, several seeds.
// Also counts how much of the fighting happens on own, bare, and enemy ground, and how long each side holds the springs.
// Fails if a people wins more than 65 % or less than 35 % of all its games.
// (Default: 30 games a pairing, 90 a people. With 6 a pairing, luck alone moved the shares by some 12 points, and the test failed now and then.)
// Usage: node tests/matrix.js [games per pairing] [difficulty] [map theme]
const { serve, launch } = require('./serve');
(async () => {
  const n = parseInt(process.argv[2] || '30', 10), level = process.argv[3] || 'middels', theme = process.argv[4] || 'eng';
  const server = await serve();
  const browser = await launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  const res = await page.evaluate(([n, level, theme]) => {
    App.startGame = () => {}; // keep the menu demo from interfering
    const facs = ['stjerne', 'summ', 'krystall', 'graa'];
    const rows = [];
    const total = Object.fromEntries(facs.map((f) => [f, { people: f, wins: 0, games: 0, own: 0, bare: 0, enemy: 0, springs: 0, t: 0 }]));
    for (const a of facs) for (const b of facs) {
      if (a >= b) continue;
      let wa = 0, wb = 0, draw = 0, tsum = 0;
      for (let k = 0; k < n; k++) {
        // Swap sides every other game so start position does not matter.
        const [x, y] = k % 2 ? [b, a] : [a, b];
        const cfg = skirmishConfig({ faction: x, color: 'orange', enemy: y, enemyColor: 'blue', difficulty: level, theme, seed: 1000 + k });
        cfg.teams[0].ai = level; cfg.teams[0].isPlayer = false;
        const g = new Game(cfg);
        const dmg = g.damage;
        g.damage = function (t, amt, src, st) { // where do the hits land from?
          if (src && src.kind === 'unit' && !src.air) { const o = g.groundOf(src); total[g.teams[src.team].faction][o > 0 ? 'own' : o < 0 ? 'enemy' : 'bare'] += amt; }
          return dmg.call(g, t, amt, src, st);
        };
        while (!g.over && g.time < 1500) { g.update(1 / 30); for (const p of g.springs) if (p.owner >= 0) total[g.teams[p.owner].faction].springs += 1 / 30; }
        total[x].t += g.time; total[y].t += g.time;
        tsum += g.time;
        const w = g.result && g.result.winner;
        if (!g.over || w == null || w < 0) draw++;
        else if ((w === 0) === (x === a)) wa++; else wb++;
        total[x].games++; total[y].games++; if (w === 0) total[x].wins++; else if (w === 1) total[y].wins++;
      }
      rows.push({ a, b, winsA: wa, winsB: wb, draws: draw, avgTime: Math.round(tsum / n) });
    }
    const totals = Object.values(total).map((o) => { const d = o.own + o.bare + o.enemy; return { people: o.people, 'wins %': Math.round((100 * o.wins) / o.games), games: o.games,
      'hits from own ground %': Math.round((100 * o.own) / d), 'bare %': Math.round((100 * o.bare) / d), 'enemy %': Math.round((100 * o.enemy) / d), 'springs held': +(o.springs / o.t).toFixed(2) }; });
    return { rows, totals };
  }, [n, level, theme]);
  console.table(res.rows);
  console.table(res.totals);
  const off = res.totals.filter((o) => o['wins %'] > 65 || o['wins %'] < 35);
  if (off.length && n >= 6) errors.push('out of balance: ' + off.map((o) => `${o.people} ${o['wins %']} %`).join(', '));
  await browser.close();
  server.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
