// The one switch for motion. The Reduce motion setting (lib/settings.js) turns every animation off: each mod
// sets it at the top of its render from the stored settings (setReduceMotion), and every animation is added
// through animate(), so a still look is one place. No herdr imports, so node can test it.

let off = false;

/** Sets the switch (the Reduce motion setting); returns it. Anything but `true` is motion on. */
export const setReduceMotion = (reduce) => {
  off = reduce === true;
  return off;
};

/** Whether motion is off. */
export const reduced = () => off;

/** Applies `fn` (a chain of .loop, .transition, .spring, .frames) to `el` unless motion is off. */
export const animate = (el, fn) => (off ? el : fn(el));

// Claude Code's own star spinner, shown in place of a working row's dot, without its first frame, a "·" so small that
// the star seemed gone each time it came round.
export const STAR = ["✢", "✳", "✶", "✻", "✽"];
export const STAR_MS = 110;

// The agent icon's bob while its row works.
export const BOB = { from: 0, to: -2, period: 800 };

// A row that just began needing you wiggles sideways for its first moments, then its red bar breathes
// for as long as it needs you and nobody is looking at it.
export const NUDGE = { from: 0, to: 3, period: 140 };
export const BREATHE = { from: 0.45, to: 1, period: 1200 };

// Springs settle in about 300 ms and do not overshoot. A done dot is drawn POP px for its first moments, then springs back.
export const SPRING = { response: 300, damping: 1 };
export const POP = 12;

// The icon bar's accent marker: a tab button is 42 px, 4 px apart; a thick line (3 px, 5 px above and below)
// separates the pinned tabs from the rest. The marker is 16 px tall, centered on its button.
const TAB = 42,
  TAB_GAP = 4,
  DIVIDER = 13,
  MARK_H = 16;

/**
 * Where the scrolling project list draws its tabs, from the list's own top. `items` are the tabs in the user's order
 * (pins first), each with `root` and `pinned`; `lifted` is a Map of the roots drawn on top of the rest to their place there,
 * from 0 (lib/rail.js liftBusy). -> { tops (one per item, in the items' order), line (the pins' divider, null for none) }.
 */
export function tabPlaces(items, lifted = new Map()) {
  const REST = lifted.size; // below them all, in that same order
  const drawn = items.map((p, i) => ({ i, place: lifted.get(p.root) ?? REST, pinned: p.pinned })).sort((a, b) => a.place - b.place);
  const pin = (d) => d?.place === REST && d.pinned;
  const tops = [];
  let y = 0,
    line = null;
  drawn.forEach((d, k) => {
    if (!d.pinned && pin(drawn[k - 1])) {
      line = y;
      y += DIVIDER + TAB_GAP;
    }
    tops[d.i] = y;
    y += TAB + TAB_GAP;
  });
  return { tops, line };
}

/** The marker's `top` for each tab, so it scrolls and slides with them. */
export const markerTops = (items, lifted) => tabPlaces(items, lifted).tops.map((y) => y + (TAB - MARK_H) / 2);

export const FADE = { duration: 180, easing: "ease-out" };

// A project icon hops when a row there starts waiting: it rises HOP_PX for HOP_MS (the rail redraws it up, then
// at rest, and the top spring carries it between).
export const HOP_PX = 6;
export const HOP_MS = 160;

/** Whether a hop begun at `at` (ms-epoch, undefined for none) is still on its way up at `now`. */
export const hopping = (at, now) => at > 0 && now - at >= 0 && now - at < HOP_MS;

/**
 * The attention strip's height for what it shows (lib/strip.js: `items` rows and `more` the rest): 6 px of padding
 * above and below, the 1 px rule, the count line (20), each row (22), the "+N more" line (20), 2 px between lines.
 * The board springs the strip's height to this, or to 0 when nothing needs attention.
 */

// A session row that appears for the first time fades in and rises. It is drawn at its start (invisible, 6 px
// down) for ENTER_FROM_MS, then at rest, and the transitions carry it across; ENTER_MS later it is forgotten.
export const ENTER = { duration: 180, easing: "ease-out" };
export const ENTER_RISE = 6;
const ENTER_FROM_MS = 50;
const ENTER_MS = 400;

/**
 * Notes the rows that are new: `state` is the last call's ({ known: Set, at: Map id -> ms }, null the first time),
 * `ids` the rows now. The first call that has any rows takes them all as already there (a started board does not
 * animate every row), and a row seen again after it went is new again. -> the new state.
 */
export function trackEntering(state, ids, now) {
  if (!state && !ids.length) return null;
  const prev = state ?? { known: new Set(ids), at: new Map() };
  const at = new Map();
  for (const [id, since] of prev.at) if (now - since < ENTER_MS && ids.includes(id)) at.set(id, since);
  for (const id of ids) if (!prev.known.has(id) && !at.has(id)) at.set(id, now);
  return { known: new Set(ids), at };
}

/** -> Map id -> "from" (draw at the start) or "to" (draw at rest, so the transition runs), for the rows still entering. */
export function enterPhase(state, now) {
  const out = new Map();
  for (const [id, since] of state?.at ?? []) if (now - since < ENTER_MS) out.set(id, now - since < ENTER_FROM_MS ? "from" : "to");
  return out;
}

// The ⌘1 to ⌘9 flash: it rises and fades in at the start, and fades out before the rail closes it at 900 ms.
// 0 draws it at its start (6 px down, invisible), 1 at rest, 2 faded out.
export const HUD_RISE = 6;
export const hudPhase = (ms) => (ms < 60 ? 0 : ms < 700 ? 1 : 2);
