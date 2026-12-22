// English: opens every screen with an English browser and fails if Norwegian text is left anywhere (menus, how to
// play, the story, free-play setup, the game's buttons and tips, pause, the result screen), and checks that every
// unit, building, faction, map, and story line has an English name. Then Norwegian from Couch (?lang=no) wins over
// the browser, and the language button switches.
// Usage: node tests/lang.js [screenshotDir]
const { serve, launch } = require('./serve');

// Norwegian letters, and short Norwegian words that are not English words
const NORSK = /[æøåÆØÅ]|\b(og|er|på|ikke|du|det|til|ved|med|som|av|en|et|for å|Klikk|Bygg|Lag|Mal|Trykk|Velg|Neste|Tilbake|Fortsett|Krystaller|Enheter|bygning|soldater|fiende|venn)\b/;
// names the same in both languages
// (the language button names the other language in that language: "Språk: norsk")
const SAME = new Set(['Bolt', 'Normal', 'Start!', 'Pause', 'Pause (P)', 'Hold', 'StarCraft', 'Språk: norsk']);

(async () => {
  const shots = process.argv[2];
  const server = await serve();
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'en-GB' });
  const errors = [], bad = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text()) && !/ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
  const look = async (where) => {
    await page.waitForTimeout(300);
    const text = await page.evaluate(() => {
      // what a player can see: visible text and button tooltips
      const out = [];
      const walk = (el) => {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') return;
        if (el.title) out.push(el.title);
        for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) out.push(n.textContent.trim()); else if (n.nodeType === 1) walk(n);
      };
      walk(document.body);
      return out;
    });
    for (const t of text) if (NORSK.test(t) && !SAME.has(t)) bad.push(`${where}: ${t}`);
    if (shots) await page.screenshot({ path: `${shots}/en-${where}.png` });
  };
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  if (await page.evaluate(() => LANG) !== 'en') errors.push('an English browser should get English');
  await page.waitForTimeout(800);
  await look('menu');

  // every name in the data is English (or the same in both)
  const untranslated = await page.evaluate(() => {
    const names = [];
    for (const f of Object.values(FACTIONS)) names.push(f.name, f.desc, f.trait);
    for (const u of Object.values(UNITS)) names.push(u.name, u.desc);
    for (const b of Object.values(BUILDINGS)) names.push(b.name, b.desc);
    for (const u of Object.values(UPGRADES)) names.push(u.desc, ...Object.values(u.name));
    for (const d of Object.values(DIFFICULTIES)) names.push(d.name, d.desc);
    for (const t of Object.values(THEMES)) names.push(t.name);
    for (const c of Object.values(CHARS)) names.push(c.name);
    for (const c of Object.values(COLORS)) names.push(c.name);
    for (const l of PROLOGUE) names.push(l.text);
    for (const m of MISSIONS) {
      names.push(m.title, m.subtitle, ...m.briefing.map((l) => l.text), ...m.outro.map((l) => l.text));
      const cfg = m.setup();
      for (const t of cfg.teams) if (t.name) names.push(t.name);
      for (const o of cfg.objectives) names.push(o.text, o.hint);
    }
    return names.filter((n) => n && !Object.values(EN).includes(n));
  });
  for (const n of untranslated) if (!SAME.has(n)) bad.push(`data: ${n}`);

  // every text the code asks for, also the ones that only come up in the middle of a mission
  const asked = await page.evaluate(async () => {
    const miss = [];
    for (const s of document.querySelectorAll('script[src^="js/"]:not([src$="lang.js"])')) {
      const src = await (await fetch(s.src)).text();
      for (const m of src.matchAll(/\bTR\(\s*'((?:[^'\\]|\\.)*)'/g)) { const k = m[1].replace(/\\(.)/g, '$1'); if (!(k in EN)) miss.push(k); }
    }
    return miss;
  });
  for (const n of asked) if (NORSK.test(n) || !SAME.has(n)) bad.push(`code: ${n}`);

  await page.click('#m-howto'); await look('howto');
  await page.click('#h-back');
  await page.click('#m-story'); await look('campaign');
  await page.click('#c-prologue'); await look('prologue');
  await page.evaluate(() => App.dialogEnd());
  await page.click('#c-back');
  await page.click('#m-free'); await look('skirmish');
  await page.click('#s-back');

  // mission 1: the briefing, the tips, a builder and the base picked, placing a building, pause, and a loss
  await page.evaluate(() => App.startMission(0));
  await look('briefing');
  await page.evaluate(() => App.dialogEnd());
  await look('mission');
  await page.evaluate(() => { const g = App.game; g.selection = g.units.filter((u) => u.team === g.player && u.def.worker).slice(0, 1); App.hud.dirty = true; });
  await look('builder');
  await page.evaluate(() => App.input.startBuild('kaserne'));
  await look('placing');
  await page.evaluate(() => { App.input.setMode(null); const g = App.game; g.selection = g.buildings.filter((b) => b.team === g.player).slice(0, 1); App.hud.dirty = true; });
  await look('base');
  await page.evaluate(() => App.togglePause());
  await look('pause');
  await page.evaluate(() => App.togglePause());
  await page.evaluate(() => App.showResult(false));
  await look('result');
  await page.evaluate(() => App.showEnding());
  await look('ending');

  // Couch's language wins over the browser's; the language button switches (and is remembered)
  await page.goto(server.url + '?profile=t&lang=no');
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  if (await page.evaluate(() => LANG) !== 'no') errors.push('?lang=no from Couch should give Norwegian');
  if (!(await page.textContent('#m-free')).includes('Fri lek')) errors.push('the menu should be Norwegian');
  await page.click('#m-lang');
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  if (await page.evaluate(() => LANG) !== 'en') errors.push('the language button should switch to English');
  if (!(await page.textContent('#m-free')).includes('Free play')) errors.push('the menu should be English after switching');

  await browser.close();
  server.close();
  if (bad.length) console.log('Norwegian left:\n  ' + [...new Set(bad)].join('\n  '));
  if (errors.length) console.log(errors.join('\n'));
  if (bad.length || errors.length) process.exit(1);
  console.log('OK: English everywhere, no errors');
})();
