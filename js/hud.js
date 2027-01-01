'use strict';
// The in-game HUD: resources, paint meter, objectives, selection info and
// big command buttons.

class HUD {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      root: $('hud'), crystals: $('crystals'), units: $('unitcount'), paint: $('paintbar'),
      objectives: $('objectives'), toasts: $('toasts'), say: $('say'), sel: $('selinfo'), cmds: $('commands'),
      springs: $('springs'), race: $('race'), sound: $('btn-sound'), pause: $('btn-pause'),
    };
    this.dirty = true;
    this.sig = '';
    this.cmdList = [];
    this.t = 0; this.paintT = 0; this.objT = 0;
    // the tanks of the spring race are a button too: it shows the spring that bubbles over
    this.el.race.addEventListener('click', () => { const g = this.game, p = g && g.race && (g.race.hot ? g.race.hot.p : g.nextHot()); if (p) this.input.centerOn(p.x, p.y); });
    this.el.cmds.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  attach(game, input) {
    this.game = game; this.input = input;
    this.dirty = true; this.sig = '';
    this.el.toasts.innerHTML = '';
    this.el.say.classList.add('hidden');
    this._objHtml = null;
    const P = game.teams[game.player];
    document.querySelector('.ico-crystal').style.backgroundImage = `url(${this.crystalIcon()})`;
    document.querySelector('.ico-spring').style.backgroundImage = `url(${this.springIcon(P.color)})`;
    this._spHtml = null;
    this.el.race.classList.toggle('hidden', !game.race); this.el.root.classList.toggle('racing', !!game.race);
    if (game.race) {
      const them = game.teams[game.rivalOf(game.player)];
      this.el.race.querySelector('.us i').style.backgroundColor = P.color.main; this.el.race.querySelector('.them i').style.backgroundColor = them.color.main;
      document.querySelector('.ico-hot').style.backgroundImage = `url(${this.springIcon({ main: '#ffcf0a', light: '#fff3b0', dark: '#b88f00' })})`;
    }
    document.querySelector('.ico-unit').style.backgroundImage = `url(${Art.icon('unit', P.f.worker, P.colorKey, 48)})`;
    this.renderObjectives();
  }

  crystalIcon() {
    if (this._ci) return this._ci;
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const ctx = c.getContext('2d'); ctx.translate(24, 26); ctx.scale(1.2, 1.2);
    Art.drawCrystal(ctx, 0, 1, 0);
    return (this._ci = c.toDataURL());
  }

  toast(text, kind = 'info') {
    const box = this.el.toasts;
    // Do not repeat the exact same message on top of itself.
    if (box.lastChild && box.lastChild.textContent === text && !box.lastChild.classList.contains('fade')) return;
    const d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.textContent = text;
    box.appendChild(d);
    // at most three at once: a pile of messages covers the game
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => d.classList.add('fade'), 2800);
    setTimeout(() => d.remove(), 3400);
  }

  // Somebody in the story says something while you play: a face and a line, for a few seconds.
  say(who, text) {
    const el = this.el.say, ch = CHARS[who] || CHARS.forteller;
    el.innerHTML = '';
    const cv = document.createElement('canvas'); cv.width = cv.height = 120;
    const c = cv.getContext('2d'); c.translate(60, 64); c.scale(0.55, 0.55); Art.drawPortrait(c, who, 0.6);
    const d = document.createElement('div');
    d.innerHTML = '<b></b><span></span>'; d.firstChild.textContent = ch.name; d.firstChild.style.background = ch.color; d.lastChild.textContent = text;
    el.append(cv, d);
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(this._sayT);
    this._sayT = setTimeout(() => el.classList.add('hidden'), 3200 + text.length * 55);
    Sound.play('say'); Sound.speak(text);
  }

  renderObjectives() {
    const g = this.game;
    const parts = [];
    let firstOpen = true;
    for (const o of g.objectives) {
      const text = o.text || TR('Mal over alle fiendens bygninger');
      const pr = g.objectiveProgress(o);
      let extra = '';
      if (pr && pr.need > 1 && !o.done) extra = ` (${Math.min(pr.have, pr.need)}/${pr.need})`;
      parts.push(`<div class="obj ${o.done ? 'done' : ''}"><span class="box"></span><span>${text}${extra}</span></div>`);
      if (!o.done && firstOpen) {
        firstOpen = false;
        if (pr && pr.pct != null) parts.push(`<div class="obar"><div style="width:${Math.min(100, pr.pct).toFixed(1)}%"></div><b>${Math.floor(pr.pct)} %</b></div>`);
        if (o.type === 'custom' && pr && pr.left != null) parts.push(`<div class="timer">${fmtTime(pr.left)}</div>`);
        if (o.note) parts.push(`<div class="note">${o.note(g)}</div>`);
        if (o.type === 'survive') parts.push(`<div class="timer">${fmtTime(pr.left)}</div>`);
        if (o.hint) parts.push(`<div class="hint">${padWords(o.hint)}</div>`);
      }
    }
    const stars = starsOf(g);
    if (stars) {
      parts.push(`<div class="goals"><span class="goals-h">${TR(g.cfg.help ? 'Stjernemål (telles ikke med ekstra hjelp)' : 'Stjernemål')}</span>${stars.map((s) => {
        const lost = g.cfg.help || s.lost(g);
        return `<div class="goal ${lost ? 'lost' : ''}">${starSVG(!lost && s.ok(g))}<span>${s.text}</span><b>${lost ? '' : s.now(g)}</b></div>`;
      }).join('')}</div>`);
    }
    const html = parts.join('');
    if (html !== this._objHtml) { this.el.objectives.innerHTML = html; this._objHtml = html; }
  }

  update(dt) {
    const g = this.game, P = g.teams[g.player];
    this.el.crystals.textContent = Math.floor(P.crystals);
    this.el.units.textContent = `${g.unitCount(g.player)}/${UNIT_CAP}`;
    this.paintT -= dt;
    if (this.paintT <= 0) {
      this.paintT = 0.5;
      this.el.paint.innerHTML = g.teams.map((t) => `<div style="width:${(g.paint.coverage(t.id) * 100).toFixed(1)}%;background:${t.color.main}"></div>`).join('');
      const sp = g.springs.filter((p) => !p.quiet);
      this.el.springs.classList.toggle('hidden', !sp.length);
      const html = sp.map((p) => `<i style="background:${p.owner >= 0 ? g.teams[p.owner].color.main : '#fff'}" class="${p.owner === g.player ? 'mine' : ''}"></i>`).join('');
      if (html !== this._spHtml) { this._spHtml = html; this.el.springs.querySelector('.pips').innerHTML = html; }
    }
    if (g.race) this.updateTanks();
    this.objT -= dt;
    if (this.objT <= 0) { this.objT = 0.25; this.renderObjectives(); }
    const sig = this.signature();
    if (this.dirty || sig !== this.sig) {
      this.sig = sig; this.dirty = false;
      this.renderSelection();
      this.renderCommands();
    }
    this.updateTricks();
  }

  /** The two tanks, filling towards each other, and between them how long until a spring bubbles over, or for how long it still does. */
  updateTanks() {
    const g = this.game, el = this.el.race, h = g.race.hot, A = g.tank(g.player), B = g.tank(g.rivalOf(g.player));
    for (const [side, v] of [['us', A], ['them', B]]) { const q = el.querySelector('.' + side); q.firstChild.style.width = `${Math.min(100, (100 * v) / RACE.goal)}%`; const n = String(Math.floor(Math.min(v, RACE.goal))); if (q.lastChild.textContent !== n) q.lastChild.textContent = n; q.classList.toggle('near', v >= RACE.goal * 0.8); }
    const sec = Math.max(0, Math.ceil(h ? (h.on ? h.to : h.from) - g.time : g.race.at - g.time)), n = String(sec), b = el.querySelector('.spout b');
    if (b.textContent !== n) b.textContent = n;
    el.classList.toggle('soon', !!h && !h.on); el.classList.toggle('hot', !!h && h.on);
  }

  // How far the tricks of the picked units have charged: how many are ready, and a bar for the next one.
  updateTricks() {
    const g = this.game;
    this.el.cmds.querySelectorAll('.load').forEach((el) => {
      const us = g.trickUnits(this.input.ownSelectedUnits(), el.dataset.t), n = us.filter((u) => g.trickReady(u)).length, next = us.reduce((m, u) => (u.trick < 1 ? Math.max(m, u.trick) : m), 0), b = el.parentElement;
      const txt = `${n}/${us.length}`, cost = b.querySelector('.cost');
      if (cost.textContent !== txt) cost.textContent = txt;
      b.classList.toggle('ready', n > 0); el.style.width = `${n === us.length ? 100 : Math.round(next * 100)}%`;
    });
  }

  signature() {
    const g = this.game, T = g.teams[g.player];
    const sel = g.selection.map((e) => {
      const hp = Math.round(((e.hp + (e.shield || 0)) / ((e.maxHp || 1) + (e.maxShield || 0))) * 20);
      return `${e.id}:${hp}:${e.queue ? e.queue.join(',') : ''}:${e.built != null ? Math.round(e.built * 20) : ''}:${e.amount != null ? Math.round(e.amount / 50) : ''}`;
    }).join('|');
    const afford = [100, 50, 30, 80, 110, 125, 150, 200, 400].map((c) => (T.crystals >= c ? 1 : 0)).join('');
    const mode = this.input.mode ? this.input.mode.type + (this.input.mode.what || '') : '';
    const tech = T.f.builds.map((b) => (g.hasBuilt(g.player, b) ? 1 : 0)).join('') + T.up.dmg + T.up.armor;
    const st = g.selection.map((e) => (e.kind === 'unit' ? e.state + (e.hold ? 'h' : '') + g.groundOf(e) : e.kind === 'spring' ? e.owner + ':' + Math.round(e.share * 20) : e.started ? 's' : 'f')).join('');
    return sel + '#' + afford + '#' + mode + '#' + tech + '#' + st + '#' + (this.input.sc ? 1 : 0);
  }

  renderSelection() {
    const g = this.game, el = this.el.sel, sel = g.selection;
    const P = g.player;
    if (!sel.length) {
      el.innerHTML = this.input.mode && this.input.mode.type === 'build'
        ? `<div class="tip">${padWords(TR('Klikk på bakken der <b>{b}</b> skal stå. Grønt betyr at det er plass.', { b: BUILDINGS[this.input.mode.what].name }))}</div>`
        : `<div class="tip">${padWords(TR('Klikk på noe for å velge det.<br>Dra en firkant rundt soldatene for å velge mange.'))}</div>`;
      return;
    }
    if (sel.length === 1) {
      const e = sel[0];
      const team = e.team != null ? g.teams[e.team] : null;
      let iconUrl, name, desc = '', extra = '';
      if (e.kind === 'resource') {
        iconUrl = this.crystalIcon(); name = TR('Krystaller');
        desc = TR('Det er {n} krystaller igjen her.', { n: Math.ceil(e.amount) });
      } else if (e.kind === 'spring') {
        iconUrl = this.springIcon(e.owner >= 0 ? g.teams[e.owner].color : null); name = TR('Fargekilde');
        desc = TR('Mal bakken rundt kilden, så er den din. Da gir den krystaller.');
        extra = `<div class="hpbar"><div style="width:${Math.min(1, e.share / SPRING.take) * 100}%;background:${e.lead >= 0 ? g.teams[e.lead].color.main : '#fff'}"></div></div>`;
      } else {
        iconUrl = Art.icon(e.kind, e.type, team.colorKey, 96);
        name = e.def.name; desc = e.def.desc;
        if (e.team !== P) extra += `<p><b>${team.name}</b> ${P >= 0 && g.isEnemy(P, e.team) ? TR('(fiende)') : TR('(venn)')}</p>`;
        extra += `<div class="hpbar"><div style="width:${clamp(e.hp / e.maxHp, 0, 1) * 100}%"></div></div>`;
        if (e.maxShield) extra += `<div class="hpbar shield"><div style="width:${clamp(e.shield / e.maxShield, 0, 1) * 100}%"></div></div>`;
        if (e.kind === 'building' && !e.started) extra += `<p>${TR('Venter på at en bygger kommer.')}</p>`;
        else if (e.kind === 'building' && e.built < 1) extra += `<p>${TR('Bygges … {n} %', { n: Math.floor(e.built * 100) })}</p>`;
        if (e.kind === 'unit' && e.def.worker && e.team === P) {
          const st = TR({ gather: 'Samler krystaller', return: 'Bærer krystaller hjem', move: 'Går', idle: 'Venter', build: 'Går for å bygge' }[e.state] || '');
          if (st) extra += `<p>${st}</p>`;
        }
        if (e.kind === 'unit' && e.def.dmg && e.team === P) {
          const T = g.teams[P], up = [];
          if (T.up.dmg) up.push(`${UPGRADES.dmg.name[T.faction]} ${T.up.dmg}`);
          if (T.up.armor) up.push(`${UPGRADES.armor.name[T.faction]} ${T.up.armor}`);
          if (e.hold) up.push(TR('Holder posisjon'));
          extra += this.groundChip(e);
          if (up.length) extra += `<p><b>${up.join(' · ')}</b></p>`;
        }
        if (e.kind === 'building' && e.queue.length && e.team === P) {
          extra += '<div class="queue">' + e.queue.map((q, i) => `<img data-q="${i}" title="${TR('Klikk for å avbryte')}" src="${this.queueIcon(q, team)}">`).join('') + '</div>';
        }
      }
      el.innerHTML = `<img class="big-icon" src="${iconUrl}"><div class="info"><h3>${name}</h3><p>${desc}</p>${extra}</div>`;
      el.querySelectorAll('[data-q]').forEach((img) => img.addEventListener('click', () => {
        g.cancelTrain(sel[0], parseInt(img.dataset.q, 10)); Sound.play('click'); this.dirty = true;
      }));
      return;
    }
    const team = g.teams[sel[0].team];
    const fighters = sel.filter((u) => u.kind === 'unit' && u.def.dmg && !u.air);
    const on = (v) => fighters.filter((u) => g.groundOf(u) === v).length;
    const tally = fighters.length && sel[0].team === P ? `<div class="ground-row">${on(1) ? `<span class="ground good">${this.groundIcon(1)}${on(1)} · ${TR('På egen farge')}</span>` : ''}${on(-1) ? `<span class="ground bad">${this.groundIcon(-1)}${on(-1)} · ${TR('På fiendens farge')}</span>` : ''}</div>` : '';
    el.innerHTML = '<div class="group">' + tally + sel.slice(0, tally ? 24 : 30).map((u, i) => `<img data-i="${i}" title="${u.def.name}" src="${Art.icon('unit', u.type, team.colorKey, 48)}">`).join('') + '</div>';
    el.querySelectorAll('[data-i]').forEach((img) => img.addEventListener('click', () => {
      this.input.select([sel[parseInt(img.dataset.i, 10)]]);
    }));
  }

  groundIcon(on) { return `<img src="${Art.groundIcon(on)}" alt="">`; }
  // What the ground does for this unit right now.
  groundChip(u) {
    const g = this.game, on = g.groundOf(u), up = !u.air && g.map.isHigh(u.x, u.y) ? `<p><span class="ground good">▲ ${TR('Står høyt: skudd nedenfra gjør mindre')}</span></p>` : '';
    return up + this.paintChip(u, on);
  }
  paintChip(u, on) {
    if (u.air) return `<p><span class="ground">${TR('Flyr: malingen betyr ingenting her oppe')}</span></p>`;
    if (on > 0) return `<p><span class="ground good">${this.groundIcon(1)}${TR('På egen farge: raskere, tåler mer, og blir frisk')}</span></p>`;
    if (on < 0) return `<p><span class="ground bad">${this.groundIcon(-1)}${TR('På fiendens farge: tregere og svakere')}</span></p>`;
    return `<p><span class="ground">${TR('På bar bakke')}</span></p>`;
  }

  springIcon(col) {
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const ctx = c.getContext('2d'); ctx.translate(48, 52); ctx.scale(1.5, 1.5);
    Art.drawSpring(ctx, col, 0.6);
    return c.toDataURL();
  }

  // Icon for an item in a building queue (unit or research).
  queueIcon(item, team) {
    if (item.startsWith('up:')) return this.upgradeIcon(item.slice(3), team.colorKey);
    return Art.icon('unit', item, team.colorKey, 48);
  }

  upgradeIcon(key, colorKey) {
    const ck = 'up' + key + colorKey;
    this._upIcons = this._upIcons || {};
    if (this._upIcons[ck]) return this._upIcons[ck];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const ctx = c.getContext('2d'), col = COLORS[colorKey] || COLORS.orange;
    ctx.translate(32, 34);
    if (key === 'dmg') {
      // a paint drop
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.bezierCurveTo(18, -2, 18, 20, 0, 20); ctx.bezierCurveTo(-18, 20, -18, -2, 0, -24); ctx.closePath();
      ctx.fillStyle = col.main; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUTLINE; ctx.stroke();
      Art.circ(ctx, -5, 4, 5, 'rgba(255,255,255,0.6)', null);
    } else {
      // a shield
      Art.poly(ctx, [0, -24, 20, -16, 18, 4, 0, 22, -18, 4, -20, -16], col.main, OUTLINE, 3);
      Art.poly(ctx, [0, -16, 12, -11, 11, 2, 0, 14], col.light, null);
    }
    return (this._upIcons[ck] = c.toDataURL());
  }

  renderCommands() {
    const g = this.game, inp = this.input, P = g.player, T = g.teams[P];
    const own = g.selection.filter((e) => e.team === P);
    const list = [];
    const sc = inp.sc;
    const buildBtn = (type) => {
      const d = BUILDINGS[type], need = g.missingReq(P, d);
      list.push({ icon: Art.icon('building', type, T.colorKey, 64), label: d.name, cost: d.cost, poor: T.crystals < d.cost,
        title: need ? TR('Trenger {b}', { b: need }) : d.desc, locked: need,
        active: inp.mode && inp.mode.what === type,
        fn: () => { if (need) { this.toast(TR('Du må bygge {b} først.', { b: need }), 'alert'); Sound.play('error'); return; } inp.startBuild(type); } });
    };
    if (inp.mode && inp.mode.type !== 'move' && inp.mode.type !== 'attack' && inp.mode.type !== 'paint' && inp.mode.type !== 'trick') {
      const txt = TR(inp.mode.type === 'build' ? 'Avbryt bygging' : 'Avbryt');
      list.push({ text: txt, key: 'Esc', fn: () => inp.setMode(null) });
      if (inp.mode.type === 'rally') this.toastOnce(padWords(TR('Klikk der nye enheter skal samles.')));
    } else if (own.length && own[0].kind === 'unit') {
      if (own.some((u) => u.def.worker)) for (const type of T.f.builds) buildBtn(type);
      for (const id of [...new Set(own.filter((u) => u.def.trick).map((u) => u.def.trick.id))].sort((a, b) => (TRICKS[a].key > TRICKS[b].key ? -1 : 1))) {
        const K = TRICKS[id];
        list.push({ trick: id, icon: trickIcon(id, T.colorKey), label: TR(K.name), cost: '', key: sc ? K.key : null, cls: 'trick', title: TR(K.desc), active: inp.mode && inp.mode.type === 'trick' && inp.mode.what === id, fn: () => inp.startTrick(id) });
      }
      if (own.some((u) => u.def.dmg)) {
        if (sc) {
          list.push({ text: TR('Angrip'), key: 'Q', title: TR('Gå og slåss med alt på veien (Q, så klikk)'), active: inp.mode && inp.mode.type === 'attack',
            fn: () => inp.setMode(inp.mode && inp.mode.type === 'attack' ? null : { type: 'attack' }) });
          list.push({ text: TR('Hold'), key: 'H', title: TR('Stå stille og skyt det som kommer nær (H)'), fn: () => { g.cmdHold(inp.ownSelectedUnits()); this.dirty = true; } });
        } else {
          list.push({ text: TR('Løp hit'), title: TR('Gå uten å stoppe for å slåss'), active: inp.mode && inp.mode.type === 'move',
            fn: () => inp.setMode(inp.mode && inp.mode.type === 'move' ? null : { type: 'move' }) });
        }
      }
      if (own.some((u) => u.def.dmg)) list.push({ text: TR('Mal her'), key: sc ? 'M' : null, cls: 'paint', title: TR('Mal bakken i en sirkel. Malere maler også over fiendens farge.') + (sc ? ' (M)' : ''),
        active: inp.mode && inp.mode.type === 'paint', fn: () => inp.setMode(inp.mode && inp.mode.type === 'paint' ? null : { type: 'paint' }) });
      list.push({ text: TR('Stopp'), key: sc ? 'X' : null, fn: () => { g.cmdStop(inp.ownSelectedUnits()); this.dirty = true; } });
    } else if (own.length && own[0].kind === 'building') {
      const b = own[0];
      if (b.built >= 1 && b.def.trains) {
        for (const type of b.def.trains) {
          const d = UNITS[type], need = g.missingReq(P, d);
          list.push({ icon: Art.icon('unit', type, T.colorKey, 64), label: d.name, cost: d.cost, poor: T.crystals < d.cost,
            title: need ? TR('Trenger {b}', { b: need }) : d.desc, locked: need,
            fn: () => {
              const err = g.cmdTrain(b, type);
              if (err) { this.toast(err, 'alert'); Sound.play('error'); } else Sound.play('click');
              this.dirty = true;
            } });
        }
      }
      if (b.built >= 1 && b.def.research) {
        for (const key of b.def.research) {
          const st = g.researchState(P, key), up = UPGRADES[key];
          const lvl = Math.min(st.level + 1, UPGRADE_MAX);
          list.push({ icon: this.upgradeIcon(key, T.colorKey), label: `${up.name[T.faction]} ${lvl}`,
            cost: st.max ? '✓' : up.cost[st.level], poor: !st.max && T.crystals < up.cost[st.level],
            title: st.max ? TR('Ferdig forsket!') : st.busy ? TR('Forskes nå …') : up.desc, locked: st.max ? TR('Ferdig') : st.busy ? TR('Forskes') : null, done: !!(st.max || st.busy),
            fn: () => {
              const err = g.cmdResearch(b, key);
              if (err) { this.toast(err, 'alert'); Sound.play('error'); } else Sound.play('click');
              this.dirty = true;
            } });
        }
      }
      if (b.def.isBase && b.built >= 1) for (const type of T.f.builds) buildBtn(type);
      if (b.def.trains && b.built >= 1) list.push({ text: TR('Samlings­punkt'), title: TR('Hvor nye enheter skal gå (eller høyreklikk)'), fn: () => inp.setMode({ type: 'rally' }) });
    }
    list.push({ text: TR('Alle soldater'), key: sc ? 'F2' : null, title: TR('Velg alle soldatene dine (F2)'), fn: () => inp.selectArmy() });
    if (!own.length) {
      list.push({ text: TR('Til basen'), key: sc ? '␣' : null, title: TR('Vis basen (mellomrom)'), fn: () => inp.jumpHome() });
      list.push({ text: TR('Ledig bygger'), key: sc ? 'F1' : null, title: TR('Finn en bygger som ikke gjør noe (F1)'), fn: () => inp.selectIdleWorker() });
    }

    // Hotkeys: numbers in simple mode, letters (like StarCraft) in StarCraft mode.
    if (sc) {
      const used = new Set(RESERVED_KEYS);
      for (const c of list) if (c.key && c.key.length === 1) used.add(c.key);
      for (const c of list) {
        if (c.key) continue;
        const name = (c.label || c.text || '').toUpperCase().replace(/[^A-Z]/g, '');
        const pick = [...name].find((ch) => !used.has(ch)) || [...'ZCVBNMRTYUIOFGJKLE'].find((ch) => !used.has(ch));
        if (pick) { c.key = pick; used.add(pick); }
      }
    } else list.forEach((c, i) => { c.key = i < 9 ? String(i + 1) : null; });

    this.cmdList = list;
    const html = list.map((c, i) => {
      const cls = ['cmd', c.text ? 'text' : '', c.poor ? 'poor' : '', c.active ? 'active' : '', c.locked ? 'locked' : '', c.cls || ''].join(' ');
      const key = c.key ? `<span class="key">${c.key}</span>` : '';
      const lock = c.locked ? `<span class="lock">${c.done ? c.locked : TR('Trenger {b}', { b: c.locked })}</span>` : '';
      if (c.text) return `<button class="${cls}" data-c="${i}" data-n="${c.text}" title="${c.title || ''}">${key}${c.text}</button>`;
      return `<button class="${cls}" data-c="${i}" data-n="${c.label}" title="${c.title || ''}">${key}<span class="cost">${c.cost}</span><img src="${c.icon}" alt="">${c.label}${lock}${c.trick ? `<i class="load" data-t="${c.trick}"></i>` : ''}</button>`;
    }).join('');
    this.el.cmds.innerHTML = html;
    this.el.cmds.querySelectorAll('[data-c]').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      Sound.ensure();
      const c = this.cmdList[parseInt(btn.dataset.c, 10)];
      if (c) c.fn();
    }));
  }

  toastOnce(text) {
    if (this._lastOnce === text) return;
    this._lastOnce = text;
    this.toast(text);
  }

  hotkey(i) {
    const c = this.cmdList[i];
    if (c) c.fn();
  }

  hotkeyLetter(letter) {
    const c = this.cmdList.find((x) => x.key === letter);
    if (c) c.fn();
  }
}
