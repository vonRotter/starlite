'use strict';
// What the Couch island hears about this game: the story missions won ("m1" to "m5"), each written once with the
// time of the first win and never taken away ("p.<id>.island.from.starlite"). The island only reads it. Played on
// its own, nothing is written.

const ISLAND_KEY = 'island.from.starlite';

/** Tell the island about missions won (their numbers; safe to call often: each is written once). */
function tellIsland(missions) {
  if (!couch || !Array.isArray(missions)) return;
  const old = safeStorageGet(ISLAND_KEY, null)?.done;
  const done = old && typeof old === 'object' && !Array.isArray(old) ? old : {};
  const fresh = missions.filter((n) => MISSIONS.some((m) => m.id === n)).map((n) => `m${n}`).filter((id) => !done[id]);
  if (!fresh.length) return;
  for (const id of fresh) done[id] = Date.now();
  safeStorageSet(ISLAND_KEY, { v: 1, done });
}
