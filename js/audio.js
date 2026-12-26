'use strict';
// Synthesised sound effects, a gentle music loop and read-aloud for dialogue.
// Everything is generated with WebAudio, so there are no sound files.

const Sound = (() => {
  let ac = null, master = null, sfxGain = null, musicGain = null;
  const state = safeStorageGet('starlite.sound', { sfx: true, music: true, speak: false });
  const last = {};
  let musicTimer = null, musicStep = 0, nextNoteTime = 0;

  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0.7;
    const soft = ac.createDynamicsCompressor(); // a big fight stays soft on the ears
    soft.threshold.value = -16; soft.ratio.value = 5; soft.attack.value = 0.004; soft.release.value = 0.18;
    master.connect(soft); soft.connect(ac.destination);
    sfxGain = ac.createGain(); sfxGain.gain.value = state.sfx ? 0.5 : 0; sfxGain.connect(master);
    musicGain = ac.createGain(); musicGain.gain.value = state.music ? 0.12 : 0; musicGain.connect(master);
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.3, slideTo = null, delay = 0, dest = null) {
    const t0 = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || sfxGain);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.3, freq = 1200, delay = 0, to = null, type = 'lowpass', q = 1) {
    const t0 = ac.currentTime + delay;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t0); if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t0);
  }

  const SFX = {
    pew: () => tone(900 + Math.random() * 200, 0.09, 'square', 0.06, 400),
    boom: () => { tone(220, 0.25, 'sine', 0.2, 80); noise(0.2, 0.12, 600); },
    beam: () => tone(1400, 0.08, 'sawtooth', 0.03, 1800),
    bonk: () => tone(300, 0.07, 'triangle', 0.12, 180),
    // wet paint: a slap, and a drop after it
    splat: () => { const k = 0.8 + Math.random() * 0.5; noise(0.1, 0.2, 1900 * k, 0, 320 * k, 'bandpass', 1.4); if (Math.random() < 0.5) tone(420 * k, 0.07, 'sine', 0.05, 900 * k, 0.05); },
    poof: () => { tone(500, 0.18, 'sine', 0.12, 1200); noise(0.16, 0.14, 2600, 0, 500, 'bandpass', 0.8); },
    crash: () => { noise(0.7, 0.4, 1500, 0, 160); tone(170, 0.55, 'triangle', 0.25, 48); for (let i = 0; i < 6; i++) tone(300 + Math.random() * 500, 0.09, 'sine', 0.05, 1200, 0.18 + i * 0.07); },
    // a spring changes hands: bubbles that climb into a chord
    spring: () => { for (let i = 0; i < 5; i++) tone(360 * Math.pow(1.19, i), 0.1, 'sine', 0.12, 640 * Math.pow(1.19, i), i * 0.055); [659, 988].forEach((f) => tone(f, 0.5, 'triangle', 0.09, null, 0.3)); },
    boing: () => { tone(240, 0.16, 'sine', 0.18, 620); tone(620, 0.2, 'sine', 0.12, 300, 0.12); },
    brush: () => { noise(0.22, 0.2, 700, 0, 2400, 'bandpass', 2); tone(520, 0.12, 'sine', 0.06, 780, 0.05); },
    whoosh: () => { noise(0.45, 0.16, 500, 0, 2200, 'bandpass', 1.2); tone(300, 0.4, 'sine', 0.07, 760); },
    rev: () => { tone(90, 0.5, 'sawtooth', 0.09, 260); noise(0.5, 0.1, 300, 0, 1400, 'bandpass', 1); },
    blink: () => { tone(1500, 0.12, 'sine', 0.12, 500); tone(500, 0.16, 'sine', 0.12, 1700, 0.08); },
    bubble: () => { tone(300, 0.35, 'sine', 0.16, 720); tone(604, 0.35, 'sine', 0.06, 1440, 0.04); },
    pop: () => tone(900, 0.06, 'sine', 0.1, 1700),
    warn: () => { tone(740, 0.1, 'triangle', 0.14); tone(740, 0.12, 'triangle', 0.14, null, 0.15); },
    say: () => { for (let i = 0; i < 3; i++) tone(520 + Math.random() * 260, 0.06, 'triangle', 0.09, null, i * 0.075); },
    inhale: () => { noise(2.9, 0.22, 180, 0, 2600, 'bandpass', 1.2); tone(70, 2.9, 'sawtooth', 0.05, 240); },
    quake: () => { noise(1.5, 0.5, 220, 0, 70); tone(46, 1.5, 'triangle', 0.3, 90); [392, 370, 349].forEach((f, i) => tone(f, 0.3, 'square', 0.05, null, 0.25 + i * 0.3)); },
    spawn: () => { tone(660, 0.08, 'sine', 0.12); tone(990, 0.12, 'sine', 0.12, null, 0.07); },
    build: () => { tone(330, 0.1, 'square', 0.08); tone(440, 0.1, 'square', 0.08, null, 0.09); },
    done: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.15, null, i * 0.08)),
    click: () => tone(700, 0.05, 'sine', 0.12),
    error: () => { tone(220, 0.12, 'square', 0.08); tone(180, 0.15, 'square', 0.08, null, 0.1); },
    alert: () => { tone(880, 0.12, 'triangle', 0.15); tone(660, 0.16, 'triangle', 0.15, null, 0.13); },
    select: () => tone(1200, 0.04, 'sine', 0.06),
    order: () => tone(800, 0.06, 'triangle', 0.08, 1000),
    win: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'triangle', 0.18, null, i * 0.13)),
    lose: () => [523, 494, 440, 392].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, null, i * 0.25)),
  };

  function play(name) {
    if (!state.sfx || !ensure() || !SFX[name]) return;
    const now = ac.currentTime;
    const gap = name === 'pew' || name === 'splat' || name === 'beam' ? 0.06 : 0.1;
    if (last[name] && now - last[name] < gap) return;
    last[name] = now;
    SFX[name]();
  }

  // A small loop for each region: bass, arpeggio, and a soft drum that only joins in while there is fighting nearby.
  const TUNES = {
    eng: { beat: 0.25, lead: 'sine', chords: [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]], arp: [0, 1, 2, 1, 2, 0, 1, 2] },
    skog: { beat: 0.27, lead: 'triangle', chords: [[220, 262, 330], [196, 247, 294], [175, 220, 262], [165, 208, 247]], arp: [0, 2, 1, 2, 0, 1, 2, 1] },
    grotte: { beat: 0.33, lead: 'sine', chords: [[185, 220, 277], [147, 185, 220], [165, 208, 247], [139, 175, 208]], arp: [0, 1, 2, 2, 1, 2, 0, 2] },
    sky: { beat: 0.29, lead: 'sine', chords: [[294, 370, 440], [247, 294, 370], [196, 247, 294], [220, 277, 330]], arp: [2, 1, 0, 1, 2, 1, 2, 0] },
    strand: { beat: 0.24, lead: 'triangle', chords: [[294, 349, 440], [262, 330, 392], [233, 294, 349], [220, 277, 330]], arp: [0, 2, 0, 1, 2, 0, 1, 2] },
  };
  let tune = TUNES.eng, heat = 0;
  /** Which region's music to play, and how much is going on (0 to 1). */
  function mood(key, fight) { if (key && TUNES[key]) tune = TUNES[key]; if (fight != null) heat += (fight - heat) * 0.25; }
  function scheduleMusic() {
    if (!ac) return;
    const beat = tune.beat, CHORDS = tune.chords, arp = tune.arp;
    while (nextNoteTime < ac.currentTime + 0.4) {
      const bar = Math.floor(musicStep / 16) % CHORDS.length;
      const ch = CHORDS[bar], s = musicStep % 16;
      const d = Math.max(0, nextNoteTime - ac.currentTime);
      if (s % 4 === 0) tone(ch[0] / 2, beat * 1.8, 'triangle', 0.5, null, d, musicGain);
      if (s % 2 === 0) tone(ch[arp[(s / 2) % 8]] * 2, beat * 0.9, tune.lead, tune.lead === 'sine' ? 0.25 : 0.16, null, d, musicGain);
      if (heat > 0.15) {
        if (s % 4 === 0) tone(120, 0.13, 'sine', 0.7 * heat, 45, d, musicGain);
        if (s % 4 === 2) tone(ch[0], beat * 0.4, 'square', 0.07 * heat, null, d, musicGain);
      }
      nextNoteTime += beat;
      musicStep++;
    }
  }
  function startMusic() {
    if (!ensure()) return;
    if (musicTimer) return;
    nextNoteTime = ac.currentTime + 0.1;
    musicTimer = setInterval(scheduleMusic, 120);
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = null; }

  function set(key, val) {
    state[key] = val;
    safeStorageSet('starlite.sound', state);
    if (ac) {
      sfxGain.gain.value = state.sfx ? 0.5 : 0;
      musicGain.gain.value = state.music ? 0.12 : 0;
    }
    if (key === 'speak' && !val) stopSpeaking();
  }

  // ----- read aloud (speech synthesis) -----
  function voice() {
    if (!window.speechSynthesis) return null;
    const vs = speechSynthesis.getVoices();
    // a voice for the game's language (js/lang.js): Norwegian, or English
    const want = typeof LANG !== 'undefined' && LANG === 'en' ? /^en/i : /^(nb|no|nn)/i;
    const fits = vs.filter((v) => want.test(v.lang));
    return fits.find((v) => v.localService) || fits[0] || null;
  }
  function hasVoice() { return !!voice(); }
  function speak(text) {
    if (!state.speak || !window.speechSynthesis) return;
    stopSpeaking();
    // only with a voice made for the language: an English one reading Norwegian is worse than silence
    const v = voice();
    if (!v) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = v.lang;
    u.voice = v;
    u.rate = 0.95; u.pitch = 1.1;
    speechSynthesis.speak(u);
  }
  function stopSpeaking() { if (window.speechSynthesis) speechSynthesis.cancel(); }

  return { play, mood, startMusic, stopMusic, set, state, ensure, speak, stopSpeaking, hasVoice };
})();
