import { inside, norm } from "./projects.js";
import { canResume } from "./resume.js";
import { editorItems } from "./editors.js";
import { pinnable } from "./pin.js";

// resume: only where the agent has left and its conversation is known (Enter does the same);
// live: only on an agent still running (it sleeps: its CLI stops, Enter resumes it);
// pin: on any row with a terminal (lib/pin.js pinnable); on the pinned row it reads Unpin and is drawn active.
// awake: also on any row with a terminal; Keep awake sets Herdr's own pin (terminal.pin), which the sleep
// timer leaves alone, and on an awake row it reads Let it sleep and is drawn active.
const ALL = [
  { id: "resume", label: "Resume", key: "⇧R", resume: true, icon: "mods/nebula/icons/play.svg" },
  { id: "sleep", label: "Sleep", key: "z", live: true, icon: "mods/nebula/icons/moon.svg" },
  { id: "awake", label: "Keep awake", key: "", pin: true, icon: "mods/nebula/icons/coffee.svg" },
  { id: "pin", label: "Pin", key: "s", pin: true, icon: "mods/nebula/icons/pin.svg" },
  { id: "rename", label: "Rename", key: "r", tab: true, icon: "mods/nebula/icons/pencil.svg" },
  { id: "relaunch", label: "Relaunch with same setup", key: "⇧P", launch: true, icon: "mods/nebula/icons/rotate-ccw.svg" },
  { id: "folder", label: "Open folder in editor", key: "⇧↩", icon: "mods/nebula/icons/folder-open.svg" },
  { id: "archive", label: "Archive", key: "a", tab: true, sep: true, icon: "mods/nebula/icons/archive.svg" },
  { id: "unarchive", label: "Unarchive", key: "u", tab: true, sep: true, icon: "mods/nebula/icons/undo-2.svg" },
  { id: "delete", label: "Delete", key: "d", danger: true, icon: "mods/nebula/icons/trash.svg" },
];

// A nebula row (kind "nebula") belongs to nebula: a click or Enter resumes it, and the one
// action hides it from the board (a or d), since nothing here can delete nebula's session.
const HIDE = [
  { id: "resume", label: "Resume", key: "\u21a9", icon: "mods/nebula/icons/play.svg" },
  { id: "hide", label: "Hide from board", key: "d", icon: "mods/nebula/icons/eye-off.svg", sep: true },
];
// What a key or menu pick does to this row: on a nebula row, delete and archive both mean Hide.
export const rowAction = (row, action) => (row.kind === "nebula" && (action === "delete" || action === "archive") ? "hide" : action);

export const actionsFor = (row, hasLaunch) => withPorts(row.ports, row.kind === "nebula" ? HIDE : withContinue(row.continueTo, rowActions(row, hasLaunch)));

// "Move to ›" (a submenu of the project's other worktrees, lib/handoff.js) before Archive.
export const MOVE = { id: "move", label: "Move to", key: "\u203a", icon: "mods/nebula/icons/git-branch.svg", sep: true };
function withContinue(targets, list) {
  const items = targets?.length ? [MOVE] : [];
  if (!items.length) return list;
  const at = list.findIndex((a) => a.id === "archive" || a.id === "unarchive" || a.id === "delete");
  return at < 0 ? [...list, ...items] : [...list.slice(0, at), ...items, ...list.slice(at)];
}

// "Open localhost:<port>" for the first ports the session listens on (lib/ports.js), above the rest.
const PORTS_SHOWN = 3;
function withPorts(ports, list) {
  const open = (ports ?? [])
    .slice(0, PORTS_SHOWN)
    .map((p) => ({ id: `port:${p}`, label: `Open localhost:${p}`, key: "", icon: "mods/nebula/icons/external-link.svg" }));
  return open.length && list.length ? [...open, { ...list[0], sep: true }, ...list.slice(1)] : [...open, ...list];
}

const rowActions = (row, hasLaunch) =>
  ALL.filter(
    (a) =>
      (!a.tab || row.tab) &&
      (!a.launch || hasLaunch) &&
      (!a.resume || canResume(row)) &&
      (!a.live || (row.address && !row.exited)) &&
      (!a.pin || pinnable(row)) &&
      (a.id !== "archive" || !row.archived) &&
      (a.id !== "unarchive" || row.archived),
  ).flatMap((a) =>
    a.id === "folder" && row.editors
      ? editorItems(row.editors, row.editor) // Open in <the Settings pick>, Reveal in Finder (lib/editors.js)
      : a.id === "pin" && row.pinned
        ? [{ ...a, label: "Unpin", active: true }]
        : a.id === "awake" && row.awake
          ? [{ ...a, label: "Let it sleep", active: true }]
          : [a],
  );

// A worktree the board may remove: one in <repo>-worktrees/ (wt's folder) or <repo>/.claude/worktrees/ (Claude Code's).
// A checkout anywhere else was made by hand, so the board leaves it alone.
const WORKTREE_DIRS = (root) => [`${norm(root)}-worktrees`, `${norm(root)}/.claude/worktrees`];
export const isLinked = (root, path) => WORKTREE_DIRS(root).some((d) => norm(path) !== d && inside(path, d));

export function whereIs(model, id) {
  for (const repo of model.repos) for (const band of repo.bands) if (band.rows.some((r) => r.id === id)) return { repo, band };
  return null;
}

// The worktree that deleting this session leaves empty, or null. `model` must include
// archived sessions: an archived session still in the worktree means this was not the
// last one. A band with no branch cannot be named to `wt remove`, so it offers nothing.
export function worktreeOffer(model, id) {
  const at = whereIs(model, id);
  if (!at || at.band.rows.length > 1 || !at.band.branch || !isLinked(at.repo.root, at.band.path)) return null;
  return { root: at.repo.root, path: at.band.path, branch: at.band.branch };
}

// The worktree an empty band's `d` removes, or null when the board may not offer it: the band
// has a session (use that session's delete) or buildBoard marked it undeletable (no branch to
// name to `wt remove`, not a linked worktree, the repo's own checkout, the default branch).
// A worktree header's right-click menu: star it (the user's own mark), open its folder (the editor picked in Settings, and Finder), then Remove
// worktree for a linked one (the repo's own checkout and the default branch stay), naming the sessions it would end.
/**
 * @param {{ editors?: any, editor?: string, deletable?: boolean, sessions?: number, starred?: boolean }} o
 * @returns {{ id: string, label: string, key: string, icon?: string, danger?: boolean, sep?: boolean, active?: boolean }[]}
 */
export const worktreeActions = ({ editors, editor, deletable, sessions = 0, starred = false }) => [
  { id: "star", label: starred ? "Unstar" : "Star", key: "*", active: starred, icon: `mods/nebula/icons/star${starred ? "-filled" : ""}.svg` },
  ...editorItems(editors, editor).map((it) => ({ ...it, key: "" })),
  { id: "terminal", label: "Open terminal", key: "", icon: "mods/nebula/icons/square-terminal.svg" },
  ...(deletable
    ? [
        {
          id: "removeWorktree",
          label: sessions ? `Remove worktree (ends ${sessions} session${sessions === 1 ? "" : "s"})` : "Remove worktree",
          key: "d",
          danger: true,
          sep: true,
          icon: "mods/nebula/icons/trash.svg",
        },
      ]
    : []),
];

// What removing a worktree from its header ends first: its live sessions (the confirm kills each, then runs wt remove).
export const worktreeSessions = (band, panesNow) =>
  (band?.rows ?? [])
    .filter((r) => r.address && !r.exited && r.kind !== "nebula")
    .map((r) => ({ terminal: r.address, tab: r.tab, alone: aloneInTab(panesNow, r.tab, r.address), title: r.title }));

export const bandOffer = (root, band) => (band && !band.rows.length && band.deletable ? { root, path: band.path, branch: band.branch } : null);

export const parseLines = (text) =>
  String(text ?? "")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter(Boolean);

export const removeLabel = (dirty) => (dirty > 0 ? `Remove and discard ${dirty} file${dirty === 1 ? "" : "s"}` : "Remove worktree");

// What the worktree check found. `known` is false when git status or git log failed or was
// rejected: the lists are then empty but mean "unknown", never "clean". `filesOk` says the
// uncommitted list itself is real, so a count taken from it may be shown and trusted.
export const summarizeCheck = (st, lg) => {
  const filesOk = st?.code === 0,
    logOk = lg?.code === 0;
  return { files: filesOk ? parseLines(st.stdout) : [], unpushed: logOk ? parseLines(lg.stdout) : [], known: filesOk && logOk, filesOk };
};

// A remove tick made before the check finished does not survive a result that is not a
// known-clean worktree: the user ticks again against the label they can now see.
export const settleRemove = (remove, check) => remove && check.known && check.files.length === 0 && check.unpushed.length === 0;

// The count `-f` is allowed to follow: only a list the user was shown.
export const forceCount = (check) => (check.filesOk ? check.files.length : 0);

// After the agent is stopped, compare a fresh `git status --short` with the list the user
// saw. Same list: remove, with -f only for that count. Different: stop and show the new
// list. Status failed: remove without -f, so wt's own refusal protects a dirty tree.
export function recheckRemove(check, st) {
  if (st?.code !== 0) return { changed: false, dirty: 0 };
  const fresh = parseLines(st.stdout);
  const same = check.filesOk && fresh.length === check.files.length && fresh.every((f, i) => f === check.files[i]);
  return same ? { changed: false, dirty: fresh.length } : { changed: true, files: fresh };
}

// By the worktree's path when known: a folder named like a branch may hold another branch ("No branch named ...").
export const planRemove = (offer, dirty) => ({
  cmd: "wt",
  args: ["-C", offer.root, "remove", offer.path || offer.branch, "-y", "--foreground", ...(dirty > 0 ? ["-f"] : [])],
});

// A worktree whose folder is already gone (only an old nebula session still names it): nothing to remove on disk,
// so its nebula sessions are hidden and git forgets the worktree. -> { hide: [nebula session ids], prune: { cmd, args } }.
export const planForget = (band, root) => ({
  hide: (band?.rows ?? []).filter((r) => r.kind === "nebula" && r.nebula?.id).map((r) => r.nebula.id),
  prune: { cmd: "git", args: ["-C", root, "worktree", "prune"] },
});

// Where to land after deleting a session: the next live session in its worktree, else the one before it, else any
// in its project, so the cursor and the main area stay in that project. -> { root, next } (next: an address or null).
export function afterDelete(model, id) {
  const at = whereIs(model, id);
  if (!at) return { root: null, next: null };
  const live = (r) => r.id !== id && r.address && !r.exited && !r.archived && r.kind !== "nebula";
  const rows = at.band.rows,
    i = rows.findIndex((r) => r.id === id);
  const pick = rows.slice(i + 1).find(live) ?? [...rows.slice(0, i)].reverse().find(live) ?? at.repo.bands.flatMap((b) => b.rows).find(live);
  return { root: at.repo.root, next: pick?.address ?? null };
}

export const aloneInTab = (panes, tab, terminal) => Boolean(tab) && !panes.some((p) => p.tab === tab && p.terminal !== terminal);

export const planDelete = ({ terminal, tab, alone }) => [
  { name: "terminal.kill", args: { terminal } },
  ...(alone && tab ? [{ name: "tab.close", args: { id: tab, confirmed: true } }] : []),
];

// Archive puts the tab away (it comes back by itself when an agent in it needs you).
export const tabCommand = (action, tab) => ({ name: action === "archive" ? "tab.settle" : "tab.unsettle", args: { id: tab } });

export function editorCommand(editor, path) {
  const [cmd, ...args] = String(editor ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return { cmd: cmd ?? "open", args: [...args, path] };
}
