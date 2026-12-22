// Read-aloud: Norwegian is read by a Norwegian voice or not at all (never by an English one), and the button says when
// the device has none. The same for English. Usage: node tests/voice.js
const { serve, launch } = require('./serve');

/** A page script: a speech engine with these voices, that notes what it is asked to say. */
function fakeSpeech(list) {
  window.__said = [];
  const voices = list.map(([lang, name, localService = true]) => ({ lang, name, localService, default: false, voiceURI: name }));
  const synth = { getVoices: () => voices, speak: (u) => window.__said.push({ text: u.text, lang: u.lang, voice: u.voice && u.voice.name }), cancel() {}, pause() {}, resume() {}, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
}

const UK = ['en-GB', 'George'], NB = ['nb-NO', 'Jon'], WEB = ['nb-NO', 'Web', false];
const CASES = [
  ['nb-NO', [UK], null, 'ingen norsk stemme'], ['nb-NO', [], null, 'ingen norsk stemme'], ['nb-NO', [UK, WEB, NB], 'Jon', 'Les høyt: på'],
  ['en-GB', [NB, UK], 'George', 'Read aloud: on'], ['en-GB', [NB], null, 'no English voice'],
];
(async () => {
  const server = await serve(), browser = await launch();
  let fails = 0;
  for (const [locale, voices, want, label] of CASES) {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 }, locale });
    const page = await ctx.newPage();
    await page.addInitScript(fakeSpeech, voices);
    await page.goto(server.url);
    await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
    const r = await page.evaluate(() => { Sound.set('speak', true); window.__said.length = 0; Sound.speak('Hei du'); return { said: window.__said.slice(), label: speakLabel() }; });
    const ok = (want ? r.said.length === 1 && r.said[0].voice === want : !r.said.length) && r.label.includes(label);
    if (!ok) fails++;
    console.log(ok ? 'ok  ' : 'FAIL', locale, JSON.stringify(voices.map((v) => v[1])), JSON.stringify(r));
    await ctx.close();
  }
  await browser.close();
  if (server.close) server.close();
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})();
