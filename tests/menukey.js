// Esc (and P) bring up the menu, and put it away: in a game, over the story's talk, and on the way back from the
// screens of the main menu. While something is being placed or aimed, Esc lets go of it first.
// Usage: node tests/menukey.js
const { serve, launch } = require('./serve');

(async () => {
  const server = await serve(), browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'en-GB' });
  const errors = [], fails = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (what, yes, more = '') => { console.log(yes ? 'ok  ' : 'FAIL', what, more); if (!yes) fails.push(what); };
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
  const shown = () => page.evaluate(() => [...document.querySelectorAll('.screen, #screen-dialog')].filter((s) => !s.classList.contains('hidden')).map((s) => s.id).join(' '));
  const is = async (what, want) => { const s = await shown(); ok(what, s === want, s === want ? '' : `(${s || 'nothing'})`); };
  const paused = () => page.evaluate(() => App.paused);

  // the main menu's own screens
  for (const [b, id] of [['m-story', 'screen-campaign'], ['m-free', 'screen-skirmish'], ['m-howto', 'screen-howto']]) {
    await page.click(`#${b}`);
    await is(`${b} opens its screen`, id);
    await key('Escape');
    await is('Esc goes back to the main menu', 'screen-menu');
  }
  await key('Escape');
  await is('Esc on the main menu changes nothing', 'screen-menu');

  // the story's talk before a mission
  await page.evaluate(() => App.startMission(0));
  await is('the talk', 'screen-dialog');
  await key('Enter');
  await key('Escape');
  await is('Esc brings up the menu over the talk', 'screen-pause');
  const i = await page.evaluate(() => App.dialogState.i);
  await key('Enter');
  ok('Enter does not turn the pages behind it', await page.evaluate((i) => !App.dialogState || App.dialogState.i === i, i));
  if ((await shown()) === 'screen-pause') await key('Escape');
  await is('and the talk goes on where it was', 'screen-dialog');
  ok('still paused', await paused());
  await page.evaluate(() => App.dialogEnd());
  ok('the mission starts', !(await paused()) && (await shown()) === '');

  // in play, with nothing chosen, and with somebody chosen
  for (const k of ['Escape', 'p']) {
    await key(k);
    await is(`${k} brings up the menu`, 'screen-pause');
    ok('and the game waits', await paused());
    await key(k);
    await is(`${k} puts it away`, '');
    ok('and the game goes on', !(await paused()));
  }
  await page.evaluate(() => App.input.select(App.game.units.filter((u) => u.team === App.game.player)));
  await key('Escape');
  await is('also with somebody chosen', 'screen-pause');
  await key('Escape');
  ok('and they are still chosen', await page.evaluate(() => App.input.ownSelectedUnits().length > 0));

  // something in the hand: let go of it first
  await page.evaluate(() => App.input.setMode({ type: 'move' }));
  await key('Escape');
  ok('Esc lets go first', !(await page.evaluate(() => App.input.mode)) && (await shown()) === '');
  await key('Escape');
  await is('and then the menu', 'screen-pause');
  await page.click('#p-quit');
  await is('to the main menu', 'screen-menu');

  // leaving from the talk leaves the talk too
  await page.evaluate(() => App.startMission(1));
  await key('Escape');
  await page.click('#p-quit');
  await key('Enter');
  await is('leaving from the talk', 'screen-menu');
  ok('no talk left behind', await page.evaluate(() => !App.dialogState && !App.paused && App.mode === 'demo'));
  await page.evaluate(() => App.startMission(1));
  await key('Escape');
  await page.click('#p-restart');
  await is('starting over from the talk', 'screen-dialog');

  await browser.close(); server.close();
  if (errors.length) { console.error(errors.join('\n')); fails.push('page errors'); }
  if (fails.length) { console.error('FAILED: ' + fails.join('; ')); process.exit(1); }
  console.log('all fine');
})();
