'use strict';
// The three stars of a mission. The first is for winning; the other two are harder goals that belong to that mission,
// and can be won one at a time, in different tries. They are always on the goals box, so nobody has to guess, and
// they never stand in the way of the story: only the first star opens the next mission.
//
// Goal stars are for the mission as it is made. With extra help switched on they are not counted, and the box says so.
//
// Each goal: text, now(g) = what the box shows beside it, lost(g) = it can no longer be won in this try,
// ok(g) = is it won (asked when the mission is won). The numbers were set by letting stand-in players play every
// mission (tests/campaign.js): a good plan gets there, an ordinary win usually gets one of the two.

const underTime = (s) => ({ text: TR('Vinn før det har gått {t}', { t: fmtTime(s) }), now: (g) => fmtTime(Math.max(0, s - g.time)), lost: (g) => g.time > s, ok: (g) => g.time <= s });
const fallen = (g) => g.teams[g.player].fallen;
const keepAll = (n) => ({
  text: n ? TR('Mist ikke flere enn {n} soldater', { n }) : TR('Mist ingen soldater'),
  now: (g) => (n ? `${fallen(g)}/${n}` : ''), lost: (g) => fallen(g) > n, ok: (g) => fallen(g) <= n,
});
const allSprings = (text) => ({ text: TR(text), now: (g) => `${g.springsOf(g.player)}/${g.springs.length}`, lost: () => false, ok: (g) => g.springsOf(g.player) === g.springs.length });
const raceLead = (g) => 100 * (g.paint.coverage(0) - g.paint.coverage(1));

const STARS = {
  1: [keepAll(0), underTime(200)],
  2: [keepAll(4), underTime(215)],
  7: [
    { text: TR('Vinn med minst {n} prosent mer enn Stella', { n: 40 }), now: (g) => `${raceLead(g) > 0 ? '+' : ''}${Math.round(raceLead(g))} %`, lost: () => false, ok: (g) => raceLead(g) >= 40 },
    allSprings('Ha alle tre kildene når klokka ringer'),
  ],
  6: [
    { text: TR('Vekk vennene i alle tre kildene'), now: (g) => `${g.springs.filter((p) => p.used).length}/3`, lost: () => false, ok: (g) => g.springs.every((p) => p.used) },
    keepAll(0),
  ],
  3: [
    { text: TR('Ikke bli sett av noen vokter'), now: () => '', lost: (g) => !!g.seen, ok: (g) => !g.seen },
    { text: TR('Alle sneglene må klare seg'), now: () => '', lost: (g) => !!g.snailLost, ok: (g) => !g.snailLost },
  ],
  4: [allSprings('Ha alle tre lysbrønnene når hjertet er fullt'), underTime(320)],
  5: [
    { text: TR('Mal sugemunnen før den har sugd to ganger'), now: (g) => `${g.sucks || 0}/2`, lost: (g) => (g.sucks || 0) >= 2, ok: (g) => (g.sucks || 0) < 2 },
    keepAll(20),
  ],
};

/** The goal stars of this game, or null (free play, the menu's background). */
const starsOf = (g) => (g && g.mission != null && STARS[g.mission]) || null;
/** Which goal stars this won game earned: [bool, bool]. */
const starsWon = (g) => { const s = starsOf(g); return s ? s.map((x) => g.result === 'win' && !g.cfg.help && !x.lost(g) && x.ok(g)) : [false, false]; };

/** What the player has: [won, first goal, second goal] for a mission; broken or older saves count as no goal stars. */
function starsHeld(id, progress) {
  const s = progress.stars && progress.stars[id];
  return [progress.done.includes(id), !!s && s[0] === true, !!s && s[1] === true];
}
const starCount = (progress) => MISSIONS.reduce((n, m) => n + starsHeld(m.id, progress).filter(Boolean).length, 0);

/** Colours for free play that the stars bring. */
const STAR_COLORS = { ruby: 12, night: 21 };
const colorOpen = (c, progress) => !STAR_COLORS[c] || starCount(progress) >= STAR_COLORS[c];

const starSVG = (on) => `<svg class="star ${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.4 7.2L12 18l-6.4 3.5L7 14.3l-5.2-5 7.1-.9z"/></svg>`;
