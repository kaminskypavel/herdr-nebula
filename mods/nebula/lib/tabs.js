// The tab rule: the selected tab scopes every view. All shows every open project (and the
// Other group of stray sessions, only there); a project tab shows that project alone. Pure;
// no herdr imports, so node can test it.
//
// `model` is the board's model cut to the open projects (onlyOpen in lib/open.js), `open` the
// open roots in tab order and `selected` the shared "nebula.repo" value: a root, ALL or nothing.
import { OTHER, bandPaths, byStatus } from "./viewmodel.js";
import { ALL } from "./shared.js";

export { ALL };

// The tab to show: the selected root while it is open, else All (also on first run).
export const tabOf = (open, selected) => (open.includes(selected) ? selected : ALL);

// The model for a tab: all of it on All, else just that project (none when it is not in the model).
export const scopeModel = (model, tab) => (tab === ALL ? model : { ...model, repos: model.repos.filter((r) => r.root === tab) });

// The tab a digit key picks: 0 is All, 1 to 9 the open projects in order, anything else null.
export const tabKey = (open, key) => (key === "0" ? ALL : /^[1-9]$/.test(key) ? (open[Number(key) - 1] ?? null) : null);

// Where showing a session of project `root` (OTHER for a stray one) takes the board, from
// tab `tab`: { tab, open }. A project tab moves to the session's project, an Other session
// moves to All, All stays; `open` says the project is closed and must be opened first.
export function landOn(tab, open, root) {
  const stray = root === OTHER;
  return { tab: stray || tab === ALL ? ALL : root, open: !stray && !open.includes(root) };
}

const rowsOf = (model) => model.repos.flatMap((r) => r.rows);

// Whether the board follows the focused terminal. `terminal` is the focused one (null when a mod pane or
// nothing is), `last` the last one seen. Only a change of terminal counts, and not while the board has
// the keys (then `last` stays, so the change is still seen once the keys leave). -> { last, id }:
// id is the session to show (a Herdr terminal the board knows), else null.
export function followFocus({ terminal, last, boardKeys, model }) {
  if (!terminal || terminal === last || boardKeys) return { last, id: null };
  const known = rowsOf(model).some((r) => r.id === terminal && r.kind !== "nebula");
  return { last: terminal, id: known ? terminal : null };
}

// Collapse all / Expand all for what is shown. All folds the project headers; a project tab folds
// its bands. Expanding also opens every band. -> { folded, bands } (new Sets).
export function foldAllState({ folded, bands }, repos, fold, tab) {
  const roots = repos.map((r) => r.root),
    paths = repos.flatMap(bandPaths);
  const set = (from, items, on) => {
    const out = new Set(from);
    for (const i of items) on ? out.add(i) : out.delete(i);
    return out;
  };
  if (tab === ALL) return { folded: set(folded, roots, fold), bands: fold ? new Set(bands) : set(bands, paths, false) };
  return { folded: fold ? new Set(folded) : set(folded, roots, false), bands: set(bands, paths, fold) };
}

// Whether everything foldAllState folds is folded already: on All every project, on a project tab every worktree.
export function allFolded({ folded, bands }, repos, tab) {
  const items = tab === ALL ? repos.map((r) => r.root) : repos.flatMap(bandPaths),
    set = tab === ALL ? folded : bands;
  return items.length > 0 && items.every((i) => set.has(i));
}

// Picking a project (its icon or ⌘n) shows one of its agents in the main area, like switching a
// workspace: the one the user last looked at there while it is still live, else the most urgent
// (needs you, working, unseen, seen). With none live, a stopped one (asleep, exited) that still has its pane, the last
// looked at first, so the project you left never stays in front. Archived and nebula rows never count. -> the row, or null.
// `model` is buildBoard's, `last` the terminal address last focused in that project.
export function landing(model, root, last) {
  const repo = model.repos.find((r) => r.root === root);
  const rows = (repo?.bands ?? []).flatMap((b) => b.rows).filter((r) => r.kind !== "nebula" && !r.archived && r.address),
    live = rows.filter((r) => !r.exited),
    stopped = rows.filter((r) => r.exited && r.pane),
    seen = (list) => list.find((r) => r.address === last);
  return seen(live) ?? byStatus(live)[0] ?? seen(stopped) ?? stopped[0] ?? null;
}

// The project root holding terminal `address` in buildBoard's model, or null.
export const rootOf = (model, address) => model.repos.find((r) => r.bands.some((b) => b.rows.some((x) => x.address === address)))?.root ?? null;

// Where the board's cursor goes once project `root` is picked: the session the main area shows (`terminal`, the focused
// one) when it is one of that project's, else null. Picking a project often shows the terminal that already had the focus,
// so no change of focus would move the cursor to it.
export const shownIn = (model, root, terminal) => (terminal && rootOf(model, terminal) === root ? terminal : null);

// The board's cursor on one look at the focus -> { last, id, reset }. `picked` is the project tab picked since the last
// look (null: none). A pick resets the cursor (`reset`), onto the session shown when it is that project's (shownIn), so
// a focus change seen in the same look cannot leave it on another project's row. Otherwise a change of focused terminal
// moves it there (followFocus). `id` is the session to go to, or null.
// `starting` is the tab shown at a launch or a reload, until the cursor has a place (null after). The session shown then
// had the focus before the board first looked, so no change moves the cursor to it: it goes there once the board lists
// it, if the tab shows its project.
export function cursorTick({ terminal, last, boardKeys, model, picked = null, starting = null }) {
  const f = followFocus({ terminal, last, boardKeys, model });
  if (picked !== null) return { last: f.last, id: shownIn(model, picked, terminal), reset: true };
  const first = starting !== null && !boardKeys && (starting === ALL ? rootOf(model, terminal) && terminal : shownIn(model, starting, terminal));
  return { last: f.last, id: f.id ?? (first || null), reset: false };
}
