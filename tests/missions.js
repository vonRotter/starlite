// Every mission has a rule of its own: one check each, and the order of the story with old and new saves.
// Also the automatic detail levels of the 3D picture. Usage: node tests/missions.js
const { serve, launch } = require('./serve');

(async () => {
  const server = await serve(), browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 }, locale: 'nb-NO' });
  let failed = 0;
  const check = (ok, what, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? `  (${typeof extra === 'string' ? extra : JSON.stringify(extra)})` : ''}`); if (!ok) failed++; };
  page.on('pageerror', (e) => check(false, 'page error', e.message + '\n' + e.stack));
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  await page.evaluate(() => {
    App.frame = () => {};
    window.start = (id, more) => { const g = new Game(Object.assign(missionById(id).setup(), more)); g.heard = []; g.onSay = (w, t) => g.heard.push(t); g.onMessage = (t) => g.heard.push(t); return g; };
    window.run = (g, s, each) => { for (let i = 0; i < s * 30 && !g.over; i++) { if (each) each(g); g.update(1 / 30); } };
    window.color = (g, x, y, r, team) => g.paint.fill(x, y, r, team, g.teams[team].color.main, true);
  });

  // --- the order of the story
  const o = await page.evaluate(() => {
    const open = (p) => MISSION_ORDER.filter((id) => missionOpen(id, p));
    return { ids: MISSIONS.map((m) => m.id), titles: MISSIONS.slice(0, 5).map((m) => m.title), last: MISSION_ORDER[MISSION_ORDER.length - 1],
      fresh: open({ unlocked: 1, done: [] }), old3: open({ unlocked: 3, done: [1, 2] }), old5: open({ unlocked: 5, done: [1, 2, 3, 4] }),
      oldAll: open({ unlocked: 5, done: [1, 2, 3, 4, 5] }), all: open({ unlocked: 5, done: [1, 2, 7, 6, 3, 4] }) };
  });
  check(o.ids.join() === '1,2,3,4,5,6,7' && o.titles.join() === 'Landingen,Summing i skogen,Krystallgrotta,Hold lyset,Skyslottet', 'm1 to m5 are the same missions as before', o.titles.join());
  check(o.fresh.join() === '1' && o.last === 5, 'a new player starts with the first; the finale is last', o.fresh);
  check(o.old3.join() === '1,2,7,3', 'an old save keeps what it had opened, and the new mission is open', o.old3);
  check(!o.old5.includes(5) && o.old5.includes(7), 'the finale waits for the new missions too', o.old5);
  check(o.oldAll.includes(5), 'a finale already won stays open', o.oldAll);
  check(o.all.includes(5), 'with all the others won, the finale opens', o.all);

  const r = await page.evaluate(() => {
    const out = {};
    // 1: taking the spring brings the first fight to our own colour
    { const g = start(1), n = () => g.units.filter((u) => u.team === 1).length, a = n(); color(g, g.springs[0].x, g.springs[0].y, 110, 0); run(g, 1); out.m1 = { before: a, after: n(), said: g.heard.join(' ') }; }
    { const g = start(1), us = []; color(g, 700, 300, 90, 1); for (let i = 0; i < 3; i++) us.push(g.spawnUnit(0, 'malersoldat', 400 + i * 20, 300)); color(g, 420, 300, 90, 0); run(g, 0.5); const calm = g.heard.length, home = Art.showsGround(g, us[0], true);
      us.forEach((u, i) => { u.x = 690 + i * 15; u.groundT = 0; }); run(g, 0.4); const away = Art.showsGround(g, us[0], true); run(g, 4); const later = Art.showsGround(g, us[0], false);
      us[0].lastHit = g.time; out.badge = { calm, home, away, later, hit: Art.showsGround(g, us[0], false), said: g.heard.join(' ') }; }
    // 2: the bubble round the hive
    { const g = start(2), hive = g.buildings.find((b) => b.type === 'bikube'), me = g.spawnUnit(0, 'rullebil', 300, 300), hp = hive.hp;
      g.damage(hive, 200, me); const closed = hive.hp === hp; const [p, q] = g.springs;
      color(g, p.x, p.y, 120, 0); run(g, 0.6); g.damage(hive, 200, me); const half = hive.hp === hp;
      color(g, q.x, q.y, 120, 0); run(g, 0.6); g.damage(hive, 200, me); out.m2 = { closed, half, open: hive.hp < hp }; }
    // 3: hidden while standing still on our colour; the lights put the towers to sleep and wake friends
    { const g = start(3), guard = g.rounds[0].us[0], s = g.units.find((u) => u.type === 'spyttsnegl');
      s.x = guard.x + 60; s.y = guard.y; color(g, s.x, s.y, 60, 0); s.groundT = 0; s.state = 'idle'; g.update(1 / 30);
      const quiet = g.findTarget(guard, 300); s.moving = true; const seen = g.findTarget(guard, 300) === s; s.moving = false;
      color(g, s.x, s.y, 60, 1); s.groundT = 0; const grey = g.findTarget(guard, 300) === s;
      const g2 = start(3), n = g2.teamUnits(0).length; for (const p of g2.springs) color(g2, p.x, p.y, 100, 0); run(g2, 0.6);
      const far = g2.units.filter((u) => u.team === 0).length; color(g2, g2.heart.x, g2.heart.y, 170, 0); run(g2, 1.5);
      out.m3 = { quiet: !quiet, seen, grey, asleep: g2.towers.every((t) => t.asleep && t.def.dmg === 0), friends: far - n, won: g2.result }; }
    // 4: every light well makes the heart charge faster, and the rain comes
    { const rate = (n) => { const g = start(4); g.springs.slice(0, n).forEach((p) => color(g, p.x, p.y, 110, 0)); run(g, 1); const a = g.charge; run(g, 10); return +((g.charge - a) / 10).toFixed(3); };
      const g = start(4); run(g, 107); out.m4 = { rates: [0, 1, 2, 3].map(rate), clouds: g.clouds.length, waves: g.waveIdx };
      const d = start(4); d.charge = 30; run(d, 10); out.m4.dark = +(30 - d.charge).toFixed(2);
      const e = start(4); e.springs.forEach((p) => color(e, p.x, p.y, 110, 0)); run(e, 1); const was = e.units.filter((u) => u.team === 1).length; e.charge = 75.5; run(e, 0.2); out.m4.storm = [e.units.filter((u) => u.team === 1).length - was]; run(e, 3); out.m4.storm.push(e.units.filter((u) => u.team === 1).length - was); }
    // 5: the castle is not the end; the heart is closed until the other parts are painted; the mouth takes the paint
    { const g = start(5); g.kill(g.buildings.find((b) => b.type === 'skyslottet'), g.teams[0]); run(g, 0.2); const m = g.machine, core = g.core, hp = core.hp, me = g.spawnUnit(0, 'malersoldat', 300, 300);
      g.damage(core, 100, me); const closed = core.hp === hp; const mouth = m.find((b) => b.type === 'stovsugermunn');
      color(g, mouth.x - 170, mouth.y, 50, 0); const own = g.paint.share(mouth.x - 170, mouth.y, 40, 1).own; g.suckT = g.time; run(g, 1); const warned = !!g.suck; run(g, 3); const left = g.paint.share(mouth.x - 170, mouth.y, 40, 1).own;
      for (const b of m) if (b !== core) g.kill(b, g.teams[0]); run(g, 0.2); g.damage(core, 100, me); const open = core.hp < hp; run(g, 8); const helpers = g.units.filter((u) => u.team === 3).length;
      g.kill(core, g.teams[0]); run(g, 0.5); out.m5 = { parts: m.length, closed, warned, own: +own.toFixed(2), left: +left.toFixed(2), open, helpers, result: g.result }; }
    // 6: Glim stands still where the colour ends, follows a road, and the rain ends it
    { const g = start(6), f = g.friend.u; for (const u of g.units.slice()) if (u.team === 1) g.units.splice(g.units.indexOf(u), 1); run(g, 14); const x0 = f.x; run(g, 8); const still = Math.abs(f.x - x0) < 6;
      let off = 0; for (let x = 150; x < 700; x += 14) g.splat(x, 9 * 32, 22, 0, true); run(g, 16, () => { if (g.paint.ground(f.x, f.y, 1) <= 0) off++; }); const went = Math.round(f.x - x0);
      const g2 = start(6); g2.time = 40; run(g2, 0.1); g2.front[0].x = g2.friend.u.x; g2.front[0].y = g2.friend.u.y; run(g2, 0.2); out.m6 = { still, went, off, rain: g2.result, why: g2.failText };
      // a road painted right over a spring: Glim goes round the stone, and does not stand there pushing
      const g3 = start(6), h = g3.friend.u, p = g3.springs[0]; for (const u of g3.units.slice()) if (u.team === 1) g3.units.splice(g3.units.indexOf(u), 1); g3.paint.wash(h.x, h.y, 200); h.x = p.x - 130; h.y = p.y; for (let x = p.x - 150; x < p.x + 190; x += 12) g3.splat(x, p.y, 46, 0, true); run(g3, 12); out.m6b = Math.round(h.x - p.x); }
    // 7: nobody can hit anybody; most paint when the bell rings
    { const g = start(7), a = g.spawnUnit(0, 'spyttsnegl', 700, 500), b = g.spawnUnit(1, 'malersoldat', 740, 500); g.teams[1].ai = null; for (let i = 0; i < 20; i++) color(g, 200 + i * 30, 800, 80, 1); run(g, 5); const calm = a.hp === a.maxHp && b.hp === b.maxHp; g.time = 299; run(g, 3);
      const g2 = start(7); g2.teams[1].ai = null; for (let i = 0; i < 40; i++) color(g2, 200 + i * 30, 500, 80, 0); g2.time = 299; run(g2, 3); out.m7 = { calm, even: g.result, ahead: g2.result }; }
    // the help the player can choose
    { const hit = (help) => { const g = start(1, { help }), u = g.spawnUnit(0, 'malersoldat', 700, 300), e = g.spawnUnit(1, 'stovdott', 720, 300); u.hp = u.maxHp = 1000; g.damage(u, 100, e); return 1000 - u.hp; }; out.help = [hit(false), hit(true)]; }
    return out;
  });
  check(r.m1.after === r.m1.before + 3 && /oransje malingen/.test(r.m1.said), '1: the spring brings three visitors to your own colour', r.m1);
  check(r.badge.home === 1 && r.badge.away === -1 && r.badge.later === 0 && r.badge.hit === -1, '1: the badge over a soldier follows the paint, and only shows when it matters', r.badge);
  check(r.badge.calm === 0 && /rø[d]e pila/.test(r.badge.said), '1: the first steps on grey paint are explained when they happen', r.badge.said);
  check(r.m2.closed && r.m2.half && r.m2.open, '2: the hive opens when both springs are yours', r.m2);
  check(r.m3.quiet && r.m3.seen && r.m3.grey, '3: hidden only when still and on your own colour', r.m3);
  check(r.m3.asleep && r.m3.friends === 9 && r.m3.won === 'win', '3: three lights, sleeping towers, nine friends, and a painted heart wins', r.m3);
  check(r.m4.rates.every((v, i, a) => !i || v > a[i - 1] + 0.05) && r.m4.clouds === 1 && r.m4.waves === 2, '4: more wells, more light; and the rain comes', r.m4);
  check(r.m4.dark > 1.5 && r.m4.dark < 2.5, '4: without a well the heart loses light', r.m4.dark);
  check(r.m4.storm[0] === 24 && r.m4.storm[1] === 24, '4: near the end a group comes for every well and one for the heart, once', r.m4.storm);
  check(r.m5.parts === 4 && r.m5.closed && r.m5.open && r.m5.helpers > 0 && r.m5.result === 'win', '5: the machine rises, its heart opens last, friends come', r.m5);
  check(r.m5.warned && r.m5.own > 0.9 && r.m5.left < 0.05, '5: the mouth warns, then takes the paint', r.m5);
  check(r.m6.still && r.m6.went > 200 && r.m6.off < 5, '6: Glim walks on colour and nowhere else', r.m6);
  check(r.m6b > 100, '6: Glim goes round a spring that lies in the road', r.m6b);
  check(r.m6.rain === 'lose' && /Regnet/.test(r.m6.why), '6: the rain catches up', r.m6.why);
  check(r.m7.calm && r.m7.even === 'lose' && r.m7.ahead === 'win', '7: no fighting, and the most paint wins', r.m7);
  check(r.help[0] === 100 && r.help[1] === 70, 'extra help softens hits, only when chosen', r.help);

  const again = await page.evaluate(() => {
    const had = App.help, out = []; App.startMission(0); App.dialogEnd(); App.showResult(false); const b = document.getElementById('r-help'); out.push(!!b, App.help, !!App.game.cfg.help);
    b.click(); out.push(App.help); document.getElementById('r-again').click(); out.push(!!App.game.cfg.help);
    App.showResult(true); out.push(!!document.getElementById('r-help')); App.help = had; safeStorageSet('starlite.help', had); return out;
  });
  check(again.join() === 'true,false,false,true,true,false', 'after a loss the player can switch extra help on and try again with it', again);

  // --- the picture steps down when the machine is slow, and never on a fast one
  const q = await page.evaluate(() => {
    const R = App.renderer, out = [];
    if (!R.setQuality) return null;
    App.frame = () => {};
    R.setQuality(2, true); let t = 1000; R.prevNow = t; R.slow = 0; R.grace = 0;
    for (let i = 0; i < 600; i++) R.watchSpeed(t += 16.7); out.push(R.quality);
    R.watchSpeed(t += 5000); out.push(R.quality); // a tab that slept
    for (let i = 0; i < 80; i++) R.watchSpeed(t += 60); out.push(R.quality);
    for (let i = 0; i < 400; i++) R.watchSpeed(t += 60); out.push(R.quality);
    App.renderer.draw(App.cam, { hover: null });
    return out;
  });
  check(q && q[0] === 2 && q[1] === 2 && q[2] === 1 && q[3] === 0, 'less detail on a slow machine, step by step', q);

  await browser.close(); server.close();
  console.log(failed ? `${failed} failed` : 'OK: every mission has its rule');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
