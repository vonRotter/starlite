// The game on a controller: from the main menu into free play and the story with nothing but the controller, the
// pointer over the map, picking, sweeping up many, sending them, a building, training, tricks of the camera, the menu,
// the words in the texts, and handing over to the mouse and back.
// Usage: node tests/pad.js [screenshotDir]
const { serve, launch } = require('./serve');

(async () => {
  const shots = process.argv[2];
  const server = await serve(), browser = await launch();
  const errors = [], fails = [];
  const ok = (what, yes, more = '') => { console.log(yes ? 'ok  ' : 'FAIL', what, yes ? '' : more); if (!yes) fails.push(what); };
  const AT = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, start: 9, up: 12, down: 13, left: 14, right: 15 };
  const open = async (locale, query = '') => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.__pad = { connected: true, mapping: 'standard', id: 'Test pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [window.__pad];
      // the board is only drawn for the pictures (a machine without a graphics card is slow at it)
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = WebGL2RenderingContext.prototype[k];
        WebGL2RenderingContext.prototype[k] = function (...a) { if (window.__draw) return draw.apply(this, a); };
      }
    });
    await page.goto(server.url + query);
    await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
    const frames = (k = 2) => page.evaluate((k) => new Promise((done) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : done()); f(); }), k);
    const hold = (b, on) => page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [AT[b], on]);
    const press = async (b) => { await hold(b, true); await frames(); await hold(b, false); await frames(); };
    const stick = (...axes) => page.evaluate((axes) => { window.__pad.axes = axes; }, axes);
    const snap = async (name) => { if (!shots) return; await page.evaluate(() => { window.__draw = true; }); await frames(3); await page.screenshot({ path: `${shots}/pad-${name}.png` }); await page.evaluate(() => { window.__draw = false; }); };
    const shown = () => page.evaluate(() => (Pad.screen() || {}).id || '');
    const on = () => page.evaluate(() => { const b = document.querySelector('.padon'); return b && b.offsetParent ? b.id || b.dataset.n || b.dataset.v || b.textContent.trim() : ''; });
    /** Walks the buttons till one is stood on whose id or name fits. */
    const reach = async (want, ways = ['down', 'right', 'up', 'left']) => {
      const seen = [], fits = (s) => (want instanceof RegExp ? want.test(s) : s === want);
      for (const w of ways) for (let k = 0; k < 16; k++) {
        const now = await on();
        if (fits(now)) return true;
        await press(w);
        if ((await on()) === now) break;
        seen.push(await on());
      }
      return fits(await on()) || (console.log('   went by', seen.join(' | ')), false);
    };
    /** Steers the pointer with the stick onto a point of the map, and says whether it got there. */
    const steer = async (x, y) => {
      for (let k = 0; k < 500; k++) {
        const d = await page.evaluate(([x, y]) => { const p = App.input.R.project(x, y, 8); return [p.x - Pad.x, p.y - Pad.y]; }, [x, y]);
        const n = Math.hypot(...d);
        if (n < 9) { await stick(0, 0, 0, 0); await frames(1); return true; }
        const v = Math.min(1, 0.36 + n / 400);
        await stick((d[0] / n) * v, (d[1] / n) * v, 0, 0);
        await frames(1);
      }
      await stick(0, 0, 0, 0);
      return false;
    };
    return { page, frames, hold, press, stick, snap, shown, on, reach, steer, ev: (f, a) => page.evaluate(f, a) };
  };

  // ---- the menus, and free play
  const { page, frames, hold, press, stick, snap, shown, on, reach, steer, ev } = await open('en-GB');
  ok('no hints before the controller is touched', await ev(() => !Pad.on && document.getElementById('padhints').classList.contains('hidden')));
  await press('down');
  ok('the hints come with the first press', await page.isVisible('#padhints'));
  ok('a menu starts on its first button', (await on()) === 'm-story' || (await reach('m-story', ['up'])));
  ok('down to free play', await reach('m-free', ['down']));
  await snap('menu');
  await press('a');
  ok('A opens it', (await shown()) === 'screen-skirmish');
  ok('the choices can be walked', await reach('summ', ['down', 'left', 'right', 'down', 'right']));
  await press('a');
  ok('A chooses, and stays there', (await on()) === 'summ' && await ev(() => !!document.querySelector('.choice.sel[data-v="summ"]')));
  for (let k = 0; k < 12; k++) await press('up');
  ok('up to the first choice', /^(paint|race)$/.test(await on()), await on());
  ok('to the colours', await reach(new RegExp(`^(${(await ev(() => PLAYER_COLORS)).join('|')})$`), ['down']));
  await snap('setup');
  const way = []; for (let k = 0; k < 20 && !way.includes('s-back') && !way.includes('s-start'); k++) { await press('down'); way.push(await on()); }
  ok('down goes by every row, and then to Start', way.length >= 6 && /^s-/.test(way[way.length - 1]), way.join(' '));
  const maps = await ev(() => MAP_CHOICES);
  ok('the maps are on the way', way.some((v) => maps.includes(v)), way.join(' '));
  await snap('setup2');
  await press('b');
  ok('B goes back', (await shown()) === 'screen-menu');
  await reach('m-howto', ['down', 'up']);
  await press('a');
  await stick(0, 0, 0, 1); await frames(20); await stick(0, 0, 0, 0);
  ok('the right stick scrolls', await ev(() => document.getElementById('screen-howto').scrollTop > 50));
  ok('how to play tells of the controller', /Controller/.test(await page.textContent('#screen-howto .keys')));
  await press('b');
  await reach('m-free', ['up', 'down']);
  await press('a');
  await press('start');
  ok('Start starts the game', (await shown()) === '' && await ev(() => App.mode === 'game' && App.input.enabled));
  await ev(() => { App.game.teams[App.game.player].crystals = 2000; App.game.teams.forEach((t) => { t.ai = null; }); });
  await frames(6);

  // ---- picking and sending
  ok('the pointer is shown on the map', await page.isVisible('#padcursor'));
  ok('no key letters on the buttons', !(await page.isVisible('.cmd .key')));
  await press('lb');
  const idle = await ev(() => App.input.ownSelectedUnits().length);
  await ev(() => { const g = App.game; g.cmdStop(g.units.filter((u) => u.team === g.player)); });
  await frames(3);
  await press('lb');
  ok('LB finds an idle builder', (await ev(() => App.input.ownSelectedUnits().length)) === 1, `(${idle})`);
  await press('b');
  ok('B lets go of it', (await ev(() => App.game.selection.length)) === 0);
  await press('rb');
  await frames(4);
  const w = await ev(() => { const g = App.game, u = g.units.find((q) => q.team === g.player && q.def.worker); return { id: u.id, x: u.x, y: u.y }; });
  ok('the stick takes the pointer to a builder', await steer(w.x, w.y));
  await press('a');
  ok('A picks it', (await ev(() => App.game.selection[0] && App.game.selection[0].def.worker)) === true);
  await snap('worker');

  // ---- a building, from the buttons and back to the map
  ok('the D-pad steps onto the buttons', (await press('down'), !!(await on())));
  ok('and the pointer is put away', !(await page.isVisible('#padcursor')));
  await press('b');
  ok('B goes back to the map and keeps the pick', !(await on()) && await page.isVisible('#padcursor') && (await ev(() => App.game.selection.length)) === 1);
  const camp = await ev(() => UNITS && BUILDINGS[App.game.teams[App.game.player].f.builds.find((b) => !BUILDINGS[b].isBase && !App.game.missingReq(App.game.player, BUILDINGS[b]))].name);
  await press('down');
  ok('to a building', await reach(camp, ['left', 'up', 'right', 'down', 'left']));
  await press('a');
  ok('A takes it in hand, over the map', (await ev(() => App.input.mode && App.input.mode.type)) === 'build' && await page.isVisible('#padcursor'));
  const place = await ev(() => { const g = App.game, t = App.input.mode.what, s = BUILDINGS[t].size, b = g.buildings.find((q) => q.team === g.player);
    for (let r = 3; r < 14; r++) for (let a = 0; a < 24; a++) { const tx = Math.round(b.x / TILE + Math.cos(a) * r - s / 2), ty = Math.round(b.y / TILE + Math.sin(a) * r - s / 2); if (!g.canPlace(g.player, t, tx, ty)) return [(tx + s / 2) * TILE, (ty + s / 2) * TILE]; } return null; });
  ok('the pointer goes to where there is room', !!place && await steer(...place));
  await snap('build');
  const houses = await ev(() => App.game.buildings.length);
  await press('a');
  ok('A places it', (await ev(() => App.game.buildings.length)) === houses + 1 && !(await ev(() => App.input.mode)));

  // ---- soldiers: sweep them up, send them, everybody
  await ev(() => { const g = App.game, P = g.player, b = g.buildings.find((q) => q.team === P), f = Object.values(UNITS).find((d) => d.faction === g.teams[P].faction && d.dmg && !d.air); for (const [k, v] of Object.entries(UNITS)) if (v === f) window.__f = k;
    window.__s = [-1, 0, 1].map((i) => g.spawnUnit ? g.spawnUnit(P, window.__f, b.x + i * 46, b.y + 150) : g.addUnit(P, window.__f, b.x + i * 46, b.y + 150)); });
  await press('rb');
  await frames(4);
  await press('b');
  const s0 = await ev(() => window.__s.map((u) => [u.x, u.y]));
  await steer(s0[0][0] - 20, s0[0][1]);
  await hold('a', true);
  await frames(20);
  await steer(s0[2][0], s0[2][1]);
  await frames(6);
  await snap('sweep');
  const many = await ev(() => App.input.ownSelectedUnits().filter((u) => u.def.dmg).length);
  ok('A held down sweeps up the soldiers', many === 3 && await ev(() => App.input.ownSelectedUnits().every((u) => u.def.dmg)), `(${many})`);
  await hold('a', false);
  await frames(3);
  ok('and they stay picked', (await ev(() => App.input.ownSelectedUnits().length)) === 3);
  const aim = await ev(() => { const u = window.__s[1], m = App.game.map; return [u.x + (u.x < m.pxW / 2 ? 260 : -260), u.y]; });
  await steer(...aim);
  const from = await ev(() => window.__s.map((u) => u.x));
  await press('x');
  await page.waitForTimeout(1500);
  ok('X sends them there', await ev(([a, from]) => window.__s.every((u, i) => Math.abs(u.x - a) < Math.abs(from[i] - a) - 15), [aim[0], from]), JSON.stringify(await ev(() => window.__s.map((u) => [u.x | 0, u.state]))));
  await press('b');
  await press('y');
  ok('Y picks every soldier', (await ev(() => App.input.ownSelectedUnits().length)) >= 3);

  // ---- training again and again from a building
  const base = await ev(() => { const g = App.game, b = g.buildings.find((q) => q.team === g.player && q.def.isBase); App.input.select([b]); return b.def.trains.length; });
  await frames(3);
  await press('down');
  ok('onto what it trains', base > 0 && await reach(await ev(() => UNITS[App.game.selection[0].def.trains[0]].name), ['left', 'up', 'left']));
  await press('a'); await press('a');
  ok('A twice trains two', (await ev(() => App.game.selection[0].queue.length)) === 2);
  await press('b');

  // ---- the view
  const z = await ev(() => App.cam.zoom);
  await ev(() => { window.__pad.buttons[6] = { pressed: true, value: 1 }; }); await frames(15); await ev(() => { window.__pad.buttons[6] = { pressed: false, value: 0 }; });
  ok('LT zooms out', (await ev(() => App.cam.zoom)) < z);
  const cx = await ev(() => App.cam.x);
  await stick(0, 0, cx > 200 ? -1 : 1, 0); await frames(15); await stick(0, 0, 0, 0);
  ok('the right stick moves the map', Math.abs((await ev(() => App.cam.x)) - cx) > 30);
  const end = await ev(() => App.cam.x + App.cam.w / App.cam.zoom);
  await stick(1, 0, 0, 0); await frames(160); await stick(0, 0, 0, 0);
  ok('the pointer takes the map along at the edge', (await ev(() => App.cam.x + App.cam.w / App.cam.zoom)) > end || (await ev(() => Pad.x)) > 1100);

  // ---- the menu, and the mouse
  await press('start');
  ok('Start brings up the menu', (await shown()) === 'screen-pause' && await ev(() => App.paused));
  ok('it begins on going on', (await on()) === 'p-resume');
  await snap('pause');
  await press('b');
  ok('B goes on with the game', (await shown()) === '' && !(await ev(() => App.paused)));
  await page.mouse.move(400, 300); await page.mouse.move(460, 340);
  await frames(3);
  ok('the mouse takes over', !(await page.isVisible('#padhints')) && !(await page.isVisible('#padcursor')) && await page.isVisible('.cmd .key'));
  await press('y');
  ok('and the controller again', await page.isVisible('#padhints'));
  await press('start');
  await reach('p-quit', ['down']);
  await press('a');
  ok('to the main menu', (await shown()) === 'screen-menu');

  // ---- the story: the talk, and a mission whose tips speak of the controller
  await reach('m-story', ['up']);
  await press('a');
  ok('the story begins on the next mission', /screen-campaign/.test(await shown()) && await ev(() => document.querySelector('.padon').classList.contains('mission')));
  await press('a');
  for (let k = 0; k < 40 && (await shown()) === 'screen-dialog'; k++) await press('a');
  ok('A reads the talk through to the mission', (await shown()) === '' && await ev(() => App.input.enabled));
  await page.waitForTimeout(400);
  const tip = () => ev(() => document.querySelector('#objectives .hint').textContent);
  ok('the tip speaks of the controller', /Press A on a Buildbot/.test(await tip()) && !/[Cc]lick/.test(await tip()), await tip());
  await snap('mission');
  await page.close();

  // every text with a mouse or a key in it, in both languages
  for (const loc of ['en-GB', 'nb-NO']) {
    const q = await open(loc);
    const left = await q.ev(() => { Pad.on = true; const all = []; for (const m of MISSIONS) for (const o of m.setup().objectives) if (o.hint) all.push(o.hint);
      all.push(TR('Klikk på noe for å velge det.<br>Dra en firkant rundt soldatene for å velge mange.'), TR('Klikk der nye enheter skal samles.'), TR('Klikk på bakken der <b>{b}</b> skal stå. Grønt betyr at det er plass.'));
      const now = all.map(padWords).filter((t, i) => t !== all[i]); return { now, bad: all.map(padWords).filter((t) => /klikk|click|shift|\bF\d\b|\(M\)|\bDra\b|\bDrag\b/i.test(t)) }; });
    if (shots) console.log(left.now.map((t) => '   ' + t).join('\n'));
    ok(`${loc}: no text on a controller speaks of a mouse or keys`, left.now.length >= 8 && !left.bad.length, left.bad.join(' / '));
    await q.page.close();
  }

  ok('no errors', !errors.length, errors.join('\n'));
  await browser.close(); server.close();
  console.log(fails.length ? `\n${fails.length} failed` : '\nAll passed');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
