'use strict';
// The game on a controller. The left stick moves a pointer over the map (at the edge it takes the map along), and the
// D-pad steps between the buttons on the screen. A picks what the pointer is on, and held down it sweeps up
// everybody it passes; X sends them. On the menu screens the stick and the D-pad both walk the buttons.
// The first touch of the controller shows its pointer and hints; the mouse or a key takes them away again.

const PAD_AT = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, start: 9, up: 12, down: 13, left: 14, right: 15 };
const PAD_STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const PAD_USE = 'button:not(:disabled), .swatch[data-k], #selinfo [data-q], #selinfo [data-i]';
const SWEEP_R = 62; // pixels around the pointer while A is held

// The texts speak of the mouse and the keys; on a controller the same texts speak of its buttons.
const PAD_WORDS = LANG === 'en' ? [
  [/([Pp])ress X:/g, '$1ress "Stop":'], [/ With Shift you can[^.]*\./g, ''], [/ \(M\)/g, ''], [/F2/g, 'Y'],
  [/Drag a box around soldiers to pick many\./g, 'Hold A and move the ring over soldiers to pick many.'],
  [/Right-click/g, 'Press X on'], [/right-click/g, 'press X on'], [/([Cc])lick where/g, (_, c) => `${c === 'C' ? 'P' : 'p'}ress A where`],
  [/Click/g, 'Press A on'], [/click/g, 'press A on'],
] : [
  [/trykk X:/g, 'trykk på «Stopp»:'], [/ Med Shift kan du[^.]*\./g, ''], [/ \(M\)/g, ''], [/F2/g, 'Y'],
  [/Dra en firkant rundt soldatene for å velge mange\./g, 'Hold A inne og før ringen over soldatene for å velge mange.'],
  [/Høyreklikk så/g, 'Trykk så X'], [/Høyreklikk/g, 'Trykk X'], [/høyreklikk/g, 'trykk X'],
  [/Klikk så/g, 'Trykk så A'], [/Klikk/g, 'Trykk A'], [/klikk/g, 'trykk A'],
];
const padWords = (text) => (Pad.on ? PAD_WORDS.reduce((t, [a, b]) => t.replace(a, b), text) : text);

const Pad = {
  on: false,
  x: 0, y: 0,
  was: new Set(), heldWay: null, heldFor: 0,
  spot: null,      // the button the D-pad stands on: { el, key }
  scope: null,     // the screen it was on
  aFor: -1,        // how long A has been held over the map (-1: not)
  sweep: null,     // who has been swept up so far
  lastY: -9, t: 0,
  html: '',

  init() {
    const mk = (id) => { const d = document.createElement('div'); d.id = id; d.className = 'hidden'; document.getElementById('app').appendChild(d); return d; };
    this.cur = mk('padcursor'); this.hints = mk('padhints');
    const off = (e) => {
      // (a click made by the controller is not the mouse, and a mouse that only shakes is not being used)
      if (!e.isTrusted || (e.type === 'pointermove' && Math.hypot(e.movementX, e.movementY) < 3)) return;
      this.use(false);
    };
    for (const k of ['pointermove', 'pointerdown', 'keydown', 'wheel']) window.addEventListener(k, off, { capture: true, passive: true });
  },

  use(on) {
    if (this.on === on) return;
    this.on = on;
    document.body.classList.toggle('pad', on);
    const inp = App.input;
    if (on) {
      if (!this.x) this.middle();
      inp.win.active = false; inp.drag = null;
    } else {
      this.leave(); this.endSweep();
      this.cur.classList.add('hidden'); this.hints.classList.add('hidden');
      if (inp.mouse.type === 'pad') { inp.mouse.in = false; inp.mouse.type = 'mouse'; }
      this.html = '';
    }
    App.hud.dirty = true;
  },

  /** Reads the controller; called once a frame. */
  update(dt) {
    this.t += dt;
    const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((p) => p && p.connected);
    const busy = (p) => p.buttons.some((b) => b.pressed) || [...p.axes].slice(0, 4).some((v) => Math.abs(v) > 0.4);
    const good = pads.filter((p) => p.mapping === 'standard'), pad = good.find(busy) || good[0] || pads[0];
    if (!pad) { this.was.clear(); this.use(false); return; }
    const down = (b) => !!(pad.buttons[PAD_AT[b]] && pad.buttons[PAD_AT[b]].pressed), fresh = new Set();
    for (const b of Object.keys(PAD_AT)) { if (down(b)) { if (!this.was.has(b)) fresh.add(b); this.was.add(b); } else this.was.delete(b); }
    if (!this.on && !busy(pad)) return;
    this.sony = /054c|dualshock|dualsense|playstation/i.test(pad.id);
    this.use(true);
    if (fresh.size) Sound.ensure();
    const bend = (v) => (Math.abs(v || 0) < 0.22 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.22) / 0.78) ** 1.6);
    const [lx, ly, rx, ry] = [0, 1, 2, 3].map((i) => bend(pad.axes[i])), pull = (i) => (pad.buttons[i] ? pad.buttons[i].value : 0);

    const screen = this.screen();
    if (screen !== this.scope) { this.scope = screen; this.leave(); this.endSweep(); if (screen) this.first(screen); }
    const way = this.way(down, screen ? lx : 0, screen ? ly : 0, dt);
    if (screen) this.onScreen(screen, way, fresh, ry, dt);
    else if (App.mode === 'game' && App.input.enabled) this.onMap(way, fresh, down('a'), { lx, ly, rx, ry, zoom: pull(7) - pull(6) }, dt);
    this.show(screen);
  },

  /** The screen over the game, if any: a menu, or the story's talk. */
  screen() {
    return document.querySelector('.screen:not(.hidden)') || document.querySelector('#screen-dialog:not(.hidden)');
  },

  /** The direction that counts this frame: at once when pushed, then again and again while it is held. */
  way(down, x, y, dt) {
    const stick = Math.max(Math.abs(x), Math.abs(y)) < 0.25 ? null : Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
    const now = Object.keys(PAD_STEP).find(down) || stick;
    if (now !== this.heldWay) { this.heldWay = now; this.heldFor = 0; return now; }
    if (!now) return null;
    this.heldFor += Math.min(dt, 0.05); // (one slow picture is not a long press)
    if (this.heldFor < 0.4) return null;
    this.heldFor -= 0.13;
    return now;
  },

  // ---------- the menus ----------
  onScreen(screen, way, fresh, ry, dt) {
    if (ry) screen.scrollBy(0, ry * 900 * dt);
    if (way && !this.walk(way) && PAD_STEP[way][1]) screen.scrollBy(0, PAD_STEP[way][1] * 140);
    const esc = { key: 'Escape', preventDefault() {} };
    if (fresh.has('a')) { const b = this.here(); if (b) b.click(); else this.first(screen); }
    else if (fresh.has('b')) { if (screen.id !== 'screen-dialog') App.menuKey(esc); } // (the talk is left with its own button)
    else if (fresh.has('start')) { if (screen.id === 'screen-skirmish') document.getElementById('s-start').click(); else App.togglePause(); }
  },

  /** Where a screen begins: on to the next mission, the next line, or the first button. */
  first(screen) {
    const all = this.buttons(), by = (q) => all.find((b) => b.matches(q));
    const el = by('#dialog-next') || by('.mission:not(.done)') || (screen.id === 'screen-result' && by('.row-buttons .btn')) || all[0];
    if (el) this.stand(el);
  },

  // ---------- the buttons on the screen ----------
  buttons() {
    const from = this.scope || document.getElementById('hud');
    return [...from.querySelectorAll(PAD_USE)].filter((b) => b.offsetParent !== null);
  },

  /** The button the D-pad stands on, or null (found again when its panel was drawn anew). */
  here() {
    if (!this.spot) return null;
    const all = this.buttons();
    if (all.includes(this.spot.el)) return this.spot.el;
    const el = all.find((b) => this.key(b) === this.spot.key);
    if (el) return this.stand(el);
    this.spot = null;
    return null;
  },
  key(b) { return b.id || b.dataset.n || JSON.stringify(b.dataset); },
  stand(el) {
    document.querySelectorAll('.padon').forEach((e) => e.classList.remove('padon'));
    el.classList.add('padon');
    if (!this.foot(el)) el.scrollIntoView({ block: this.scope ? 'center' : 'nearest', inline: 'nearest' });
    this.spot = { el, key: this.key(el) };
    return el;
  },
  leave() {
    document.querySelectorAll('.padon').forEach((e) => e.classList.remove('padon'));
    this.spot = null;
  },

  /** The row that stays at the foot of a long screen: it lies over the other buttons, and comes after the last of them. */
  foot(el) { const r = el.closest('.row-buttons'); return !!r && getComputedStyle(r).position === 'sticky'; },

  /** One step among the buttons; false when there is nothing that way. */
  walk(way) {
    const all = this.buttons(), cur = this.here();
    if (!cur) { const el = all.find((b) => b.matches('.cmd')) || all[0]; if (el) this.stand(el); return !!el; }
    const [dx, dy] = PAD_STEP[way], a = cur.getBoundingClientRect(), gap = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1);
    let best = null, least = Infinity;
    const ahead = [];
    for (const b of all) {
      if (b === cur) continue;
      const r = b.getBoundingClientRect();
      // how far ahead it is, and how far to the side (nothing to the side when the two overlap)
      const on = dx ? (dx > 0 ? r.left - a.right : a.left - r.right) : dy > 0 ? r.top - a.bottom : a.top - r.bottom;
      if (on < -6) continue;
      const side = dx ? gap(a.top, a.bottom, r.top, r.bottom) : gap(a.left, a.right, r.left, r.right);
      const mid = dx ? Math.abs(r.top + r.bottom - a.top - a.bottom) / 2 : Math.abs(r.left + r.right - a.left - a.right) / 2;
      const far = Math.max(0, on) + side * 2.5 + mid * 0.15 + (this.foot(b) && !this.foot(cur) ? 1e5 : 0);
      ahead.push({ b, r, far });
      if (far < least) { least = far; best = b; }
    }
    // up and down go row by row: one that lies wholly before the best, off to the side, comes first
    for (let more = dy && best; more;) {
      const t = best.getBoundingClientRect();
      more = ahead.filter(({ b, r }) => b !== best && this.foot(b) === this.foot(best) && (dy > 0 ? r.bottom <= t.top + 2 : r.top >= t.bottom - 2)).sort((p, q) => p.far - q.far)[0];
      if (more) best = more.b;
    }
    if (best) this.stand(best);
    return !!best;
  },

  // ---------- the map ----------
  onMap(way, fresh, aDown, s, dt) {
    const inp = App.input, g = App.game;
    if (s.lx || s.ly) { this.leave(); this.move(s.lx, s.ly, dt); }
    if (s.rx || s.ry) this.pan((s.rx * 1100 * dt), (s.ry * 1100 * dt));
    if (Math.abs(s.zoom) > 0.1) this.zoom(Math.exp(s.zoom * 1.5 * dt));
    Object.assign(inp.mouse, { x: this.x, y: this.y, in: !this.spot, type: 'pad' });
    if (way) { this.endSweep(); this.walk(way); }

    if (fresh.has('a')) {
      const b = this.here();
      if (b) {
        b.click();
        if (inp.mode) this.leave(); // (now point at the map)
      } else if (inp.mode) inp.click(this.x, this.y, false, false);
      else { this.pick(); this.aFor = 0; }
    } else if (this.aFor >= 0) {
      if (!aDown) this.endSweep();
      else {
        this.aFor += dt;
        if (this.aFor > 0.22) this.sweepUp();
      }
    }
    if (fresh.has('b')) {
      if (this.here()) this.leave();
      else if (inp.mode) inp.setMode(null);
      else if (g.selection.length) { inp.select([]); Sound.play('click'); }
    }
    if (fresh.has('x')) { this.leave(); this.send(); }
    if (fresh.has('y')) {
      this.leave();
      inp.selectArmy();
      // pressed twice: look at them too
      const us = inp.ownSelectedUnits();
      if (this.t - this.lastY < 0.6 && us.length) { inp.centerOn(us.reduce((n, u) => n + u.x, 0) / us.length, us.reduce((n, u) => n + u.y, 0) / us.length); this.middle(); }
      this.lastY = this.t;
    }
    if (fresh.has('lb')) { this.leave(); const n = g.selection[0]; inp.selectIdleWorker(); if (g.selection[0] !== n) this.middle(); }
    if (fresh.has('rb')) { this.leave(); inp.jumpHome(); this.middle(); }
    if (fresh.has('start')) App.togglePause();
  },

  bar() { return document.getElementById('bottombar').offsetHeight || BOTTOM_BAR; },
  middle() { const c = App.cam; this.x = c.w / 2; this.y = (c.h - BOTTOM_BAR) / 2; },

  /** The pointer moves over the picture; near the edge the map comes along instead, as far as it goes. */
  move(x, y, dt) {
    const c = App.cam, inp = App.input, sp = 640 * dt * (inp.hover && !this.sweep ? 0.55 : 1), m = 90;
    const to = (v, d, lo, hi, along) => {
      let w = v + d;
      if (w < lo + m && d < 0) w += along(w - lo - m); else if (w > hi - m && d > 0) w += along(w - hi + m);
      return clamp(w, lo + 8, hi - 8);
    };
    this.x = to(this.x, x * sp, 0, c.w, (d) => { const was = c.x; c.x += d / c.zoom; inp.clampCam(); return (was - c.x) * c.zoom; });
    this.y = to(this.y, y * sp, 54, c.h - this.bar(), (d) => { const was = c.y; c.y += (d * inp.K) / c.zoom; inp.clampCam(); return ((was - c.y) * c.zoom) / inp.K; });
  },
  pan(dx, dy) { const c = App.cam, inp = App.input; c.x += dx / c.zoom; c.y += (dy * inp.K) / c.zoom; inp.clampCam(); },
  zoom(by) {
    const c = App.cam, inp = App.input, at = inp.flat(this.x, this.y);
    c.zoom = clamp(c.zoom * by, 0.55, 1.6);
    c.x = at.x - this.x / c.zoom; c.y = at.y - (this.y * inp.K) / c.zoom;
    inp.clampCam();
  },

  /** A: picks what the pointer is on (twice: all of the same kind in view), or lets go over empty ground. */
  pick() {
    const inp = App.input, g = App.game, e = inp.pick(this.x, this.y), last = inp.lastClick;
    if (e && e.kind === 'unit' && e.team === g.player && last.id === e.id && performance.now() - last.t < 450) inp.selectSameOnScreen(e);
    else inp.select(e ? [e] : []);
    inp.lastClick = { t: performance.now(), id: e ? e.id : -1 };
    if (e) Sound.play('select');
  },

  /** A held down: everybody of ours the pointer passes comes along (the workers stay when there are soldiers). */
  sweepUp() {
    const inp = App.input, g = App.game;
    if (!this.sweep) this.sweep = new Set(inp.ownSelectedUnits());
    for (const u of g.units) {
      if (u.team !== g.player || u.dead || this.sweep.has(u)) continue;
      const p = inp.R.project(u.x, u.y, u.air ? AIR_H : u.radius * 0.8);
      if (dist(p.x, p.y, this.x, this.y) < SWEEP_R + u.radius) this.sweep.add(u);
    }
    let list = [...this.sweep].filter((u) => !u.dead);
    if (list.some((u) => u.def.dmg)) list = list.filter((u) => u.def.dmg);
    if (list.length && list.length !== inp.ownSelectedUnits().length) { inp.select(list); Sound.play('select'); }
  },
  endSweep() { this.aFor = -1; this.sweep = null; },

  /** X: the picked ones go there (soldiers fight on the way), attack, gather, or build; for a building, where new ones go. */
  send() {
    const inp = App.input;
    if (inp.mode) { inp.click(this.x, this.y, false, false); return; }
    const w = inp.toWorld(this.x, this.y), e = inp.pick(this.x, this.y);
    if (inp.ownSelectedUnits().length) inp.command(w.x, w.y, e, { attackMove: true }); else inp.setRally(w.x, w.y, e);
  },

  // ---------- what is shown ----------
  show(screen) {
    const at = this.here(), game = App.mode === 'game' && App.input.enabled && !screen, on = game && !at; // (here: also found again on a screen drawn anew)
    this.cur.classList.toggle('hidden', !on);
    this.cur.classList.toggle('sweep', !!this.sweep);
    if (on) this.cur.style.transform = `translate(${this.x}px, ${this.y}px)`;
    const k = (b) => `<kbd class="${b}">${(this.sony ? { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1' } : { lb: 'LB', rb: 'RB' })[b] || b.toUpperCase()}</kbd>`;
    const say = (b, text) => `<span>${k(b)} ${TR(text)}</span>`;
    let html = '';
    if (screen) html = say('a', 'Velg') + (['screen-campaign', 'screen-skirmish', 'screen-howto', 'screen-pause'].includes(screen.id) ? say('b', 'Tilbake') : '') + (screen.id === 'screen-skirmish' ? `<span><kbd>☰</kbd> ${TR('Start!')}</span>` : '');
    else if (game && !on) html = say('a', 'Trykk') + say('b', 'Til kartet');
    else if (game && App.input.mode) html = say('a', 'Her') + say('b', 'Avbryt');
    else if (game) {
      const sel = App.game.selection, own = sel.length && sel[0].team === App.game.player, bld = own && sel[0].kind === 'building';
      html = say('a', 'Velg (hold inne: flere)') + (own && (!bld || sel[0].def.trains) ? say('x', bld ? 'Samlingspunkt' : 'Gå hit') : '') + say('y', 'Alle soldater') + say('lb', 'Ledig bygger') + say('rb', 'Til basen') + `<span><kbd>✚</kbd> ${TR('Knappene')}</span>`;
    }
    this.hints.classList.toggle('hidden', !html);
    this.hints.classList.toggle('menu', !!screen);
    if (html !== this.html) this.hints.innerHTML = this.html = html;
  },
};
