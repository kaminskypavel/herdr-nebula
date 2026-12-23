// The settings overlay's data and the shortcuts overlay's list, apart from the windows
// that show them. Settings live in shared("nebula.settings") as one object; a stored
// object may hold only some keys, and mergeSettings fills the rest. No herdr imports,
// so node can test it.
//
//   view            the view the board opens in when none was stored on this machine:
//                   tree, cards, list or columns
//   harness         the agent the new-session box starts on (when installed)
//   harnesses       per agent id: { model, effort }, null for the agent's own default
//   newWorktree     whether the new-session box starts with a new worktree on
//   autoTitle       sessions name themselves (the prompt hook reads this key; only
//                   false turns it off)
//   presetSide      where a new preset's text goes first: prefix (before the task) or
//                   postfix (after it)
//   confirmArchive  ask before archiving a session
//   editor          the command that opens a checkout (the folder is appended)
//   promptLine      Tree rows carry a dim second line with the last prompt
//   showEmptyWorktrees  every checkout gets a band, one with no session in it too
//   preview         moving the highlight shows that agent in the main area while the board keeps
//                   the keys; Enter or a click steps in (lib/preview.js)
//   reduceMotion    every animation off, a static look (lib/motion.js animate())
//   textSize        the panels' text, in percent of the terminal's text size (lib/scale.js TEXT_SIZES)
//   sleepAfter      minutes a finished, seen agent may idle out of view before the rail stops its
//                   CLI to free memory (0 off, 5, 15, 30 or 60; a malformed value is 15, not off)
//   away            what happens when an agent starts waiting while the window is in the background, and
//                   the welcome-back card on return: macos (a notification and the card), herdr (the card
//                   only) or off (neither). Herdr's own popup is unaffected.
//   sound           the notification sound: herdr (Herdr's bundled ones), chirp, ping, drop (mods/nebula/sounds)
//                   or off; lib/sounds.js writes it into Herdr's settings.json when it changes
//   upNext          the Up next stack on top of the board (its x turns this off; only false hides it)
//   busyFirst       the icon bar draws the projects with agents at work on top, then those that need you, then the
//                   finished (newest first in each), then the rest (lib/rail.js liftBusy); off, no icon moves by itself
//   busySlide       those icons slide to their place; off (the default) they are simply there
import { HARNESSES } from "./harness.js";
import { SLEEP_CHOICES, SLEEP_DEFAULT } from "./sleep.js";
import { TEXT_SIZES } from "./scale.js";

export const VIEW_TITLE = { tree: "Tree", cards: "Cards", columns: "Columns" }; // a saved "list" (dropped) falls back to Tree
export const VIEW_IDS = Object.keys(VIEW_TITLE);
export const SIDES = ["prefix", "postfix"];
export const AWAY_CHOICES = ["macos", "herdr", "off"];
export const AWAY_LABEL = {
  macos: "macOS notification, and the stack opens when you're back",
  herdr: "The stack opens when you're back",
  off: "Neither",
};
export const SOUND_CHOICES = ["herdr", "chirp", "ping", "drop", "off"];
export const SOUND_LABEL = { herdr: "Herdr", chirp: "Chirp", ping: "Ping", drop: "Drop", off: "Off" };

export const DEFAULTS = {
  view: "tree",
  harness: "claude",
  harnesses: {},
  newWorktree: false,
  autoTitle: true,
  presetSide: "prefix",
  confirmArchive: false,
  editor: "open",
  promptLine: true,
  showEmptyWorktrees: true,
  preview: false,
  reduceMotion: false,
  textSize: 100,
  sleepAfter: SLEEP_DEFAULT,
  away: "macos",
  sound: "herdr",
  upNext: true,
  busyFirst: true,
  busySlide: false,
  general: false,
  generalDir: null,
};

const text = (v) => (typeof v === "string" && v.trim() ? v : null);

function readHarnesses(v) {
  const out = {};
  if (!v || typeof v !== "object") return out;
  for (const id of Object.keys(HARNESSES)) {
    const c = v[id];
    if (c && typeof c === "object") out[id] = { model: text(c.model), effort: text(c.effort) };
  }
  return out;
}

export function mergeSettings(stored) {
  const s = stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  return {
    ...s,
    view: VIEW_IDS.includes(s.view) ? s.view : DEFAULTS.view,
    harness: Object.hasOwn(HARNESSES, s.harness) ? s.harness : DEFAULTS.harness,
    harnesses: readHarnesses(s.harnesses),
    newWorktree: typeof s.newWorktree === "boolean" ? s.newWorktree : DEFAULTS.newWorktree,
    autoTitle: typeof s.autoTitle === "boolean" ? s.autoTitle : DEFAULTS.autoTitle,
    presetSide: SIDES.includes(s.presetSide) ? s.presetSide : DEFAULTS.presetSide,
    confirmArchive: typeof s.confirmArchive === "boolean" ? s.confirmArchive : DEFAULTS.confirmArchive,
    editor: text(s.editor) ?? DEFAULTS.editor,
    promptLine: typeof s.promptLine === "boolean" ? s.promptLine : DEFAULTS.promptLine,
    showEmptyWorktrees: typeof s.showEmptyWorktrees === "boolean" ? s.showEmptyWorktrees : DEFAULTS.showEmptyWorktrees,
    preview: typeof s.preview === "boolean" ? s.preview : DEFAULTS.preview,
    reduceMotion: typeof s.reduceMotion === "boolean" ? s.reduceMotion : DEFAULTS.reduceMotion,
    textSize: TEXT_SIZES.includes(s.textSize) ? s.textSize : DEFAULTS.textSize,
    sleepAfter: SLEEP_CHOICES.includes(s.sleepAfter) ? s.sleepAfter : DEFAULTS.sleepAfter,
    away: AWAY_CHOICES.includes(s.away) ? s.away : DEFAULTS.away,
    sound: SOUND_CHOICES.includes(s.sound) ? s.sound : DEFAULTS.sound,
    upNext: typeof s.upNext === "boolean" ? s.upNext : DEFAULTS.upNext,
    busyFirst: typeof s.busyFirst === "boolean" ? s.busyFirst : DEFAULTS.busyFirst,
    busySlide: typeof s.busySlide === "boolean" ? s.busySlide : DEFAULTS.busySlide,
    general: typeof s.general === "boolean" ? s.general : DEFAULTS.general,
    generalDir: text(s.generalDir) ?? DEFAULTS.generalDir,
  };
}

export const defaultHarness = (s, ids) => (ids.includes(s.harness) ? s.harness : (ids[0] ?? null));

export const harnessChoice = (s, id) => ({ model: s.harnesses[id]?.model ?? null, effort: s.harnesses[id]?.effort ?? null });

export const cycleOf = (list, current, dir) => list[(Math.max(0, list.indexOf(current)) + dir + list.length) % list.length];

export function strokeLabel(keys, mac) {
  const names = mac ? { ctrl: "⌃", alt: "⌥", shift: "⇧", cmd: "⌘", fn: "fn" } : { ctrl: "Ctrl", alt: "Alt", shift: "Shift", cmd: "Super", fn: "Fn" };
  const alias = { secondary: mac ? "cmd" : "ctrl", super: "cmd", win: "cmd" };
  return String(keys)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((stroke) => {
      const parts = stroke.split("-");
      let key = parts.pop();
      if (key === "") {
        key = "-";
        parts.pop();
      }
      const held = new Set(parts.map((m) => alias[m.toLowerCase()] ?? m.toLowerCase()));
      if (/^[A-Z]$/.test(key)) held.add("shift");
      const mods = Object.keys(names)
        .filter((m) => held.has(m))
        .map((m) => names[m]);
      const label = key.length === 1 ? (mods.length ? key.toUpperCase() : key) : key[0].toUpperCase() + key.slice(1).toLowerCase();
      return [...mods, label].join(mac ? "" : "+");
    })
    .join(" ");
}

const b = (action, def) => ({ action, def });
const SHORTCUTS = [
  {
    group: "Anywhere",
    col: 0,
    rows: [
      { keys: [b("nebula.keys", "⌃`")], text: "board: take keys, fold" },
      { keys: [b("nebula.next", "⌘]"), b("nebula.prev", "⌘[")], text: "next, previous needs-you" },
      { keys: [b("nebula.new", "⌘K")], text: "new session (p on the board)" },
      { keys: [b("nebula.jump", "⌘J")], text: "jump to any agent, any project" },
      { keys: [b("nebula.tab1", "⌘1"), b("nebula.tab9", "⌘9")], text: "first to ninth project" },
      { keys: [b("nebula.tab0", "⌘0")], text: "all projects" },
      { keys: ["drag"], text: "a project icon: reorder (onto the pins: pin)" },
    ],
  },
  {
    group: "New-session box",
    col: 0,
    rows: [
      { keys: ["^P", "^T", "Tab"], text: "repo, checkout, agent" },
      { keys: ["^N", "^B"], text: "new worktree, branch" },
      { keys: ["^O", "⇧Tab"], text: "next preset, presets list" },
      { keys: ["^G"], text: "pick the agent" },
    ],
  },
  {
    group: "Board",
    col: 1,
    rows: [
      { keys: ["j", "k", "↑", "↓", "Tab", "⇧Tab"], text: "move" },
      { keys: ["click"], text: "show it, keys stay here" },
      { keys: ["↩", "double click"], text: "step in, resume if exited" },
      { keys: ["Esc"], text: "keys back to the terminal" },
      { keys: ["/", "f", "?"], text: "jump to any agent, filter, help" },
      { keys: [".", ","], text: "next, previous needs-you" },
      { keys: [";"], text: "next done, not seen yet" },
      { keys: ["p", "t", "v"], text: "new, presets, view" },
      { keys: ["e", "⇧E"], text: "clear Up next, clear all waiting" },
      { keys: ["o", "m"], text: "sort, Columns by status or project" },
      { keys: [b("nebula.terminal", "⌘⇧T"), "⌃T"], text: "open a terminal here (asks first)" },
      { keys: ["⌥↑", "⌥↓"], text: "move a session (Manual sort)" },
      { keys: ["-", "="], text: "fold all, expand all" },
      { keys: ["←", "→"], text: "fold, open this worktree" },
      { keys: ["*"], text: "star this worktree: it goes on top" },
      { keys: ["p", "d"], text: "on an empty worktree: new, delete" },
      { keys: ["s"], text: "pin beside, again to unpin" },
      { keys: ["r", "a", "u", "d"], text: "rename, archive, unarchive (or undo), delete" },
      { keys: ["⇧P", "⇧↩", "A"], text: "relaunch, open folder, archived" },
      { keys: ["⇧R"], text: "resume exited or asleep" },
      { keys: ["z"], text: "sleep agent now" },
      { keys: ["0", "1 to 9"], text: "All tab, project tab" },
    ],
  },
];

// A key of the lists above: a literal string, or { action, def } drawn as the key bound to the
// action in keys() (def when none is).
export const shortcutLabel = (binds, mac) => (k) => {
  if (typeof k === "string") return k;
  const hit = (binds ?? []).find((e) => e.action === k.action && String(e.keys ?? "").trim());
  return hit ? strokeLabel(hit.keys, mac) : k.def;
};

// The colors of the status dots and titles, for the Help sheet: status (lib/status.js COLOR gives its color) and
// what the row looks like. The same words the board uses.
export const LEGEND = [
  { status: "needs", label: "needs you", text: "red title, bar and dot" },
  { status: "working", label: "working", text: "yellow spinner" },
  { status: "unseen", label: "done, not seen", text: "bold title, cyan age" },
  { status: "seen", label: "done, seen", text: "muted title, green dot" },
];

export function groupShortcuts(binds, mac) {
  const label = shortcutLabel(binds, mac);
  return SHORTCUTS.map((g) => ({ group: g.group, col: g.col, rows: g.rows.map((r) => ({ keys: r.keys.map(label).join(" "), text: r.text })) }));
}
