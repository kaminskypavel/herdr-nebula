import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  DEFAULTS,
  SOUND_CHOICES,
  mergeSettings,
  defaultHarness,
  harnessChoice,
  cycleOf,
  groupShortcuts,
  strokeLabel,
  LEGEND,
} from "../mods/nebula/lib/settings.js";

test("an empty store yields Tree, claude and auto-title on", () => {
  for (const empty of [undefined, null, {}, "junk", []]) {
    const s = mergeSettings(empty);
    assert.equal(s.view, "tree");
    assert.equal(s.harness, "claude");
    assert.equal(s.autoTitle, true);
    assert.equal(s.newWorktree, false);
    assert.equal(s.confirmArchive, false);
    assert.equal(s.presetSide, "prefix");
    assert.equal(s.editor, "open");
  }
  assert.deepEqual(mergeSettings({}), DEFAULTS);
});

test("a stored partial setting keeps the other defaults", () => {
  const s = mergeSettings({ view: "columns", autoTitle: false });
  assert.equal(s.view, "columns");
  assert.equal(s.autoTitle, false);
  assert.equal(s.harness, "claude");
  assert.equal(s.editor, "open");
});

test("a value of the wrong kind falls back to its default, unknown keys stay", () => {
  const s = mergeSettings({
    view: "grid",
    harness: "nope",
    autoTitle: "yes",
    presetSide: 3,
    editor: "  ",
    extra: 7,
    harnesses: { claude: { model: 4, effort: "high" }, nope: { model: "x" } },
  });
  assert.equal(s.view, "tree");
  assert.equal(s.harness, "claude");
  assert.equal(s.autoTitle, true);
  assert.equal(s.presetSide, "prefix");
  assert.equal(s.editor, "open");
  assert.equal(s.extra, 7);
  assert.deepEqual(s.harnesses, { claude: { model: null, effort: "high" } });
});

test("the default harness is the stored one when installed, else the first installed", () => {
  assert.equal(defaultHarness(mergeSettings({ harness: "codex" }), ["claude", "codex"]), "codex");
  assert.equal(defaultHarness(mergeSettings({ harness: "codex" }), ["claude"]), "claude");
  assert.equal(defaultHarness(mergeSettings({}), []), null);
});

test("a harness's model and effort come from its stored choice, else null", () => {
  const s = mergeSettings({ harnesses: { claude: { model: "opus", effort: "high" } } });
  assert.deepEqual(harnessChoice(s, "claude"), { model: "opus", effort: "high" });
  assert.deepEqual(harnessChoice(s, "codex"), { model: null, effort: null });
});

test("cycleOf steps through a list and wraps", () => {
  assert.equal(cycleOf(["a", "b", "c"], "c", 1), "a");
  assert.equal(cycleOf(["a", "b", "c"], "a", -1), "c");
  assert.equal(cycleOf(["a", "b"], "zzz", 1), "b");
});

test("strokeLabel turns keys.json spellings into symbols", () => {
  assert.equal(strokeLabel("cmd-k", true), "⌘K");
  assert.equal(strokeLabel("ctrl-`", true), "⌃`");
  assert.equal(strokeLabel("cmd-]", false), "Super+]");
  assert.equal(strokeLabel("n", true), "n");
  assert.equal(strokeLabel("N", true), "⇧N");
  assert.equal(strokeLabel("cmd--", true), "⌘-");
  assert.equal(strokeLabel("ctrl-shift-tab", false), "Ctrl+Shift+Tab");
});

const rowOf = (groups, group, text) => groups.find((g) => g.group === group).rows.find((r) => r.text === text);

test("with no rebinds the groups show the built-in keys", () => {
  const groups = groupShortcuts([], true);
  assert.deepEqual(
    groups.map((g) => g.group),
    ["Anywhere", "New-session box", "Board"],
  );
  assert.equal(rowOf(groups, "Board", "new, presets, view").keys, "p t v");
  assert.equal(rowOf(groups, "Board", "clear Up next, clear all waiting").keys, "e ⇧E");
  assert.equal(rowOf(groups, "Anywhere", "new session (p on the board)").keys, "⌘K");
});

test("⌘W asks in the nebula layout, and inside a nebula dialog it closes only the dialog", () => {
  const keys = JSON.parse(fs.readFileSync(new URL("../keys/nebula.keys.json", import.meta.url), "utf8"));
  assert.equal(keys["layout:nebula"]["cmd-w"], "nebula.close");
  assert.equal(keys["mod:nebula-box"]["cmd-w"], "overlay.close");
});

test("a rebind of the focus key in keys() shows the new key", () => {
  const groups = groupShortcuts([{ section: "layout:nebula", keys: "ctrl-j", action: "nebula.keys" }], true);
  assert.equal(rowOf(groups, "Anywhere", "board: take keys, fold").keys, "⌃J");
});

test("a rebound chord shows in Anywhere", () => {
  const groups = groupShortcuts([{ section: "layout:nebula", keys: "cmd-j", action: "nebula.new" }], true);
  assert.equal(rowOf(groups, "Anywhere", "new session (p on the board)").keys, "⌘J");
});

test("an unbound action (empty keys) falls back to the built-in key", () => {
  const groups = groupShortcuts([{ section: "global", keys: "  ", action: "nebula.next" }], true);
  assert.equal(rowOf(groups, "Anywhere", "next, previous needs-you").keys, "⌘] ⌘[");
});

test("the prompt line and empty worktrees are on by default, and only a boolean turns them off", () => {
  const s = mergeSettings({});
  assert.equal(s.promptLine, true);
  assert.equal(s.showEmptyWorktrees, true);
  assert.equal(mergeSettings({ promptLine: false }).promptLine, false);
  assert.equal(mergeSettings({ showEmptyWorktrees: false }).showEmptyWorktrees, false);
  assert.equal(mergeSettings({ promptLine: "no", showEmptyWorktrees: 0 }).promptLine, true);
  assert.equal(mergeSettings({ promptLine: "no", showEmptyWorktrees: 0 }).showEmptyWorktrees, true);
});

test("Preview while moving is on by default, and only a boolean turns it off", () => {
  assert.equal(mergeSettings({}).preview, false);
  assert.equal(mergeSettings({ preview: false }).preview, false);
  assert.equal(mergeSettings({ preview: "no" }).preview, false);
});

test("Help lists the jump palette, Esc, / f ? and Tab moves", () => {
  const groups = groupShortcuts([], true);
  assert.equal(rowOf(groups, "Anywhere", "jump to any agent, any project").keys, "⌘J");
  const board = groups.find((g) => g.group === "Board").rows;
  assert.ok(board.some((r) => r.keys === "Esc" && /terminal/.test(r.text)));
  assert.ok(board.some((r) => r.keys === "/ f ?" && /jump/.test(r.text)));
  assert.ok(board.some((r) => r.text === "move" && r.keys.includes("Tab")));
});

test("a rebound jump key shows in Help", () => {
  const groups = groupShortcuts([{ section: "layout:nebula", keys: "cmd-p", action: "nebula.jump" }], true);
  assert.equal(rowOf(groups, "Anywhere", "jump to any agent, any project").keys, "⌘P");
});

test("Help lists Resume and Sleep on the board", () => {
  const rows = groupShortcuts([], true).find((g) => g.group === "Board").rows;
  assert.ok(rows.some((r) => r.keys === "⇧R" && /resume/i.test(r.text)));
  assert.ok(rows.some((r) => r.keys === "z" && /sleep/i.test(r.text)));
});

test("the board's keys include presets, the sort, Columns mode, fold all and the next finished agent", () => {
  const board = groupShortcuts([], true).find((g) => g.group === "Board");
  const keys = board.rows.map((r) => r.keys);
  for (const k of ["p t v", "e ⇧E", "o m", "- =", ";"]) assert.ok(keys.includes(k), k);
});

test("the color legend names the four states with the board's words and no em dash", () => {
  assert.deepEqual(
    LEGEND.map((l) => l.status),
    ["needs", "working", "unseen", "seen"],
  );
  for (const l of LEGEND) assert.ok(l.label && l.text && !`${l.label}${l.text}`.includes(String.fromCharCode(0x2014)));
});

test("the away setting is macos, herdr or off; anything else is macos", () => {
  assert.equal(mergeSettings({}).away, "macos");
  for (const v of ["macos", "herdr", "off"]) assert.equal(mergeSettings({ away: v }).away, v);
  for (const v of ["on", true, null, 3]) assert.equal(mergeSettings({ away: v }).away, "macos");
});

test("busy projects on top is on and its slide off, until they are changed", () => {
  const { busyFirst, busySlide } = mergeSettings({});
  assert.deepEqual([busyFirst, busySlide], [true, false]);
  assert.equal(mergeSettings({ busyFirst: false }).busyFirst, false);
  assert.equal(mergeSettings({ busySlide: true }).busySlide, true);
  assert.equal(mergeSettings({ busySlide: "yes" }).busySlide, false);
});

test("sound and upNext: defaults, validation, a stored false kept", () => {
  const d = mergeSettings({});
  assert.equal(d.sound, "herdr");
  assert.equal(d.upNext, true);
  for (const sound of SOUND_CHOICES) assert.equal(mergeSettings({ sound }).sound, sound);
  assert.equal(mergeSettings({ sound: "beep" }).sound, "herdr");
  assert.equal(mergeSettings({ upNext: false }).upNext, false);
  assert.equal(mergeSettings({ upNext: "no" }).upNext, true);
});
