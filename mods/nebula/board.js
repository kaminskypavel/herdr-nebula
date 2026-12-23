// The board column: the session views (Tree, Cards, List, Columns) and the keyboard.
// It also owns the focus handle the rail asks for, the 1px accent edge while it has the
// keys and the 0 to 9 tab keys (the project tabs themselves are in the icon bar, rail.js). Through
// shared values it talks to the rail:
//   nebula.boardKeys    true while the board has the keyboard (written here)
//   nebula.focusBoard   a token the rail changes to ask the board for the keyboard
//   nebula.launched     a token the dialogs change after a launch from the board
//   nebula.repo         the selected tab: a project's folder, or "all:" (the All tab; nothing stored is All too)
//   nebula.open         the open projects, in tab order (lib/open.js; started and pruned here, edited by the picker
//                       and the rail). The order is stable: picking a project does not move it.
//   nebula.icons        { [root]: { path, initials, color } } each project's icon (lib/icons.js; worked out here, read by the rail and picker)
//   nebula.rowAction    { id, action, n } the row menu sets; the board does the action
//   nebula.settings     the settings overlay writes it (lib/settings.js): the default view, whether `a` asks, the editor,
//                       the prompt line on rows, whether empty worktrees get a band
//   nebula.resumed      { [nebulaId]: terminal } the nebula sessions this board resumed in Herdr (written here)
//   nebula.pinned       the terminal pinned beside the active tab, or null (written here; lib/pin.js edits the layout)
//   nebula.flash        { text, n, undo? } a dialog's line for the status line (lib/flash.js)
//   nebula.goto         { id, n } the jump palette's pick or a clicked notification: the cursor goes to that session
//   nebula.cleared      { [row id]: clearKey } what e (the Up next item) and E (everything waiting) cleared (lib/waiting.js)
//   nebula.replies      { [row id]: { key, line } } the line each waiting agent last said, read here from its transcript (lib/reply.js)
// Moving the cursor (j, k, arrows, the attention keys, a click) shows that agent in the main area
// while the board keeps the keys (lib/preview.js; the setting "Preview while moving"); Enter or a
// double click steps in, Esc hands the keys back to the terminal. The cursor is a session's address,
// never an index. At the top sits the Up next card: the one item across all open projects that most deserves you
// (lib/upnext.js); a click goes to it and clears it. The bottom strip is the status line: key hints for where you
// are, or what the last action did for a few seconds.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, VirtualListScrollHandle, InputState, Input } from "gpui-base";
import {
  theme,
  shared,
  setShared,
  run,
  exec,
  watchFolder,
  home,
  appHome,
  terminals,
  agents,
  panes,
  spaces,
  setAgentOrder,
  openOverlay,
  layout,
  notify,
  focused,
  nextCommand,
  settings,
  hc,
  keys,
  window,
  readTextFile,
  writeTextFile,
} from "herdr";
import { putToSleep, hasExited, paintAsleep } from "./sleeper.js";
import { canResume, resumeCommand } from "./lib/resume.js";
import { sleepVerdict } from "./lib/sleep.js";
import { nextView } from "./lib/subagents.js";
import { ASLEEP, SESSION, AUTOTITLE, CLAUDETITLE, LAUNCHNAME, claudeTitleFile, renamedTitle } from "./lib/labels.js";
import { railOrder } from "./lib/rail.js";
import { STORE, projectList, reposWith, rootsKey, listCheckouts, commonDirOf, tilde } from "./lib/repos.js";
import { REFOCUS_MS, findNode, moveStep } from "./lib/focus.js";
import { nebulaFiles } from "./lib/nebula-import.js";
import { HISTORY, parseHistory, readNebulaSessions, closedEntry, addToHistory, genericName } from "./lib/history.js";
import { continueTargets, continueItems, handoffTask } from "./lib/handoff.js";
import { sessionOf } from "./lib/reply.js";
import { resumeArgv, recordResumed, resumedTerminal, shownSessions, withHidden } from "./lib/nebula-sessions.js";
import { planLaunch, planTerminal, runSteps, placedSpaces } from "./lib/launch.js";
import { mergeSettings, cycleOf, shortcutLabel, VIEW_IDS, VIEW_TITLE } from "./lib/settings.js";
import {
  ALL,
  SUMMARY,
  REPO,
  SETTINGS,
  FOCUS_BOARD,
  BOARD_KEYS,
  ROW_ACTION,
  DELETED,
  RESUMED,
  PINNED,
  OPEN,
  ICONS,
  HIDDEN,
  FLASH,
  GOTO,
  CLEARED,
  BACK,
  BOARD_UI,
  PINNED_PROJECTS,
  REPLIES,
} from "./lib/shared.js";
import { PREVIEW_MS, HOLD_MS, POLL_MS, focusCommand, previewTarget, refocusDue, giveBackTarget } from "./lib/preview.js";
import {
  makeFlash,
  liveFlash,
  uKey,
  archivedFlash,
  unarchivedFlash,
  asleepFlash,
  awakeFlash,
  starFlash,
  resumingFlash,
  NOTHING_WAITING,
  NOTHING_DONE,
  NOTHING_TO_UNARCHIVE,
} from "./lib/flash.js";
import { hintContext, hintPairs, hintLine, awayParts, HELP_SIZE } from "./lib/hints.js";
import { jumpSize } from "./lib/jump.js";
import { syncOpen, openProject, onlyOpen, pickerHeight, summarize } from "./lib/open.js";
import { buildIcons } from "./lib/icons.js";
import { pickIcon } from "./lib/icon-scan.js";
import { togglePin, pinnable, pinnedIn, pinGone, withPin } from "./lib/pin.js";
import {
  actionsFor,
  rowAction,
  worktreeOffer,
  aloneInTab,
  afterDelete,
  tabCommand,
  whereIs,
  worktreeActions,
  worktreeSessions,
  planForget,
} from "./lib/actions.js";
import { trackStates, freshState, nudging, popping } from "./lib/attention.js";
import { PORTS_SCRIPT, parsePorts, portUrl, portAt } from "./lib/ports.js";
import { LIST_APPS, installedEditors, openIn, defaultOpen, ICON_SCRIPT, APP_ICONS, iconArgs, withIcons } from "./lib/editors.js";
import { PORT_HIT, STAR_HIT } from "./views/row.js";
import { waitingRows, clearRows } from "./lib/waiting.js";
import { upNext, readsDue, mergeReplies, MAX_READS } from "./lib/upnext.js";
import { awayText } from "./lib/alerts.js";
import { TRANSCRIPT, lastReply, replyLine } from "./lib/reply.js";
import { iconFor } from "./lib/icons.js";
import { projectIcon } from "./lib/icon-view.js";
import {
  OTHER,
  NEW_SESSION,
  LABEL,
  buildBoard,
  stopsOf,
  stepCursor,
  placeCursor,
  attentionTarget,
  agentOrder,
  projectColumns,
  parseWt,
  objectsOnly,
} from "./lib/viewmodel.js";
import { arrange, cleanSort, moveRow, SORTS, SORT_TITLE, SORT_TIP } from "./lib/arrange.js";
import { tabOf, scopeModel, tabKey, landOn, foldAllState, allFolded, cursorTick } from "./lib/tabs.js";
import * as tree from "./views/tree.js";
import * as cards from "./views/cards.js";
import * as columns from "./views/columns.js";
import { fs, rh, setTextScale } from "./lib/scale.js";
import { setReduceMotion, reduced, animate, trackEntering, enterPhase, SPRING } from "./lib/motion.js";

const VIEWS = [
  { id: "tree", view: tree, virtual: true },
  { id: "cards", view: cards },
  { id: "columns", view: columns },
];
const viewOf = (id) => VIEWS.find((v) => v.id === id) ?? VIEWS[0];

const ROW_KEYS = { r: "rename", a: "archive", u: "unarchive", d: "delete", z: "sleep" };
const rowActionOf = (k, m) => {
  if (k === "enter") return m.shift ? "folder" : null;
  if (k === "P" || (k === "p" && m.shift)) return "relaunch";
  if (k === "R" || (k === "r" && m.shift)) return "resume";
  return m.shift ? null : (ROW_KEYS[k] ?? null);
};

const COLUMN_TYPES = ["project", "worktree", "session"];
const DOUBLE_CLICK_MS = 400;
const STAY_MS = 4000; // after a delete, how long the board keeps to that project while Herdr refocuses (deleteProps)
const ICONS_EVERY = 10 * 60000; // how often the board looks again for each project's logo file
const ARROW_HIT = 8 + 10 + 10; // the list's padding, the header arrow's width, and some slack: a worktree folds left of this
const PORTS_EVERY = 5000; // how often the board looks for listening ports
const KEEP_MS = 250; // after a click shows an agent, when the board asks for the keys back again
const COMPACT_BELOW = 500;
const REFRESH_EVERY = 60000;
const MIN_GAP = 5000;
// False only while the platform is not presenting the window; null (no window, `herdr-app check`) counts as on screen.
const onScreen = () => window()?.visible !== false;

const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "") ?? fallback;
  } catch {
    return fallback;
  }
};

const store = () => shared(STORE) ?? {};
const box = (width, height, props) => openOverlay({ mod: "nebula-box", kind: "dialog", modal: true, width, height, props });

const keep = (map, root, value) => {
  if (value === null || JSON.stringify(map[root]) === JSON.stringify(value)) return false;
  map[root] = value;
  return true;
};

export class Board {
  init(cx) {
    this.handle = cx.focus_handle();
    this.scroll = VirtualListScrollHandle.new();
    this.has = false;
    this.asked = shared(FOCUS_BOARD);
    this.acted = shared(ROW_ACTION)?.n ?? 0;
    this.deletedN = shared(DELETED)?.n ?? 0;
    this.flashN = shared(FLASH)?.n ?? 0;
    this.gotoN = shared(GOTO)?.n ?? 0;
    this.flash = null; // the status line's message: { text, until } (lib/flash.js)
    this.undo = null; // the last archive `u` takes back: { tab, title }
    this.previewToken = 0; // a newer cursor move cancels the preview waiting for its 150 ms
    this.epoch = 0; // Esc or stepping in cancels the refocus a preview still has waiting
    this.holdUntil = 0; // the board keeps saying it has the keys while Herdr moves focus for a preview
    this.previewed = null; // the row last shown by a preview or by stepping in: where Esc hands the keys
    this.lastPane = null; // the pane that had the keys before the board did
    this.view = viewOf(load("view", mergeSettings(shared(SETTINGS)).view)).id;
    // Settings' Board view is this view, kept in step both ways (it used to be only the first-run default, which read
    // as a setting that did nothing).
    this.settingsView = this.view;
    if (mergeSettings(shared(SETTINGS)).view !== this.view) setShared(SETTINGS, { ...(shared(SETTINGS) ?? {}), view: this.view });
    // Folds, sort and Columns mode are shared by every window (BOARD_UI, kept in step by lib/globalstate.js);
    // this window's localStorage is the fallback from before.
    const ui = shared(BOARD_UI) ?? {};
    this.folded = new Set(ui.folded ?? load("tree.folded", []));
    this.bandsFolded = new Set(ui.bandsFolded ?? load("bands.folded", [])); // worktree band paths, in every view but Columns
    this.starred = new Set(ui.starred ?? []); // the worktree paths the user starred
    this.showArchived = false;
    this.sort = cleanSort(ui.sort ?? load("sort", "status"));
    this.manualOrder = Array.isArray(ui.order) ? ui.order : []; // Manual sort: session ids in the order ⌥↑ ⌥↓ made
    this.filter = ""; // not persisted
    this.filtering = false; // the filter input has the keyboard
    this.leftAt = 0;
    this.input = InputState.new({ placeholder: "Filter · f" });
    this.input.on("change", (_e, cx) => {
      this.filter = this.input.value();
      cx.notify();
    });
    this.input.on("focus", (_e, cx) => {
      this.filtering = true;
      cx.notify();
    });
    this.input.on("blur", (_e, cx) => {
      this.filtering = false;
      cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.leaveFilter(cx, true));
    this.colMode = (ui.colMode ?? load("columns.mode", "status")) === "projects" ? "projects" : "status";
    this.uiKey = JSON.stringify(ui);
    if (!shared(BOARD_UI)) this.saveUi(); // first run: this window's own folds become the shared ones
    this.col = 0;
    this.cols = {};
    this.pc = null;
    this.cursor = null;
    this.index = 0;
    this.last = { key: null, at: 0 };
    this.range = null;
    this.repo = shared(REPO);
    this.tab = ALL; // the shown tab: a project root or ALL (sync derives it from the shared value)
    this.tabRoots = []; // the project tabs, in order
    const f = focused();
    this.lastTerm = f?.terminal ?? f?.agent ?? null; // the last focused terminal seen, for follow focus
    this.starting = true; // the cursor has no place yet (lib/tabs.js cursorTick)
    this.open = []; // the open project roots, in tab order (sync keeps it)
    this.seen = null; // the ids that needed you at the last sync (lib/open.js)
    this.checkouts = {};
    this.wt = {};
    this.common = {};
    this.loading = new Set();
    this.pending = new Set();
    this.watching = new Set();
    this.refreshed = {};
    this.rootsKey = "";
    this.picks = {}; // { [root]: { hash, ext } | null } the icon file picked for each project (lib/icon-scan.js)
    this.iconsKey = null; // the project list the published icons were worked out for
    this.iconsBusy = false;
    this.order = "";
    this.click = (key, c) => this.onClick(key, c);
    this.menu = (key, e, c) => this.rowMenu(key, e, c);
    // Drag a session onto another worktree (Cards and Columns, where rows are their own elements): continue it there.
    this.drag = null; // { id, x, y, moved }
    this.dragStart = (id, e) => {
      this.drag = { id, x: e.position?.x ?? 0, y: e.position?.y ?? 0, moved: false };
    };
    this.dropOn = (key, cx) => this.dropSession(key, cx);
    this.star = (path, c) => this.toggleStar(path, c);
    this.openPort = (port, c) => this.openUrl(portUrl(port), c);
    this.items = [];
    this.stops = [];
    this.byKey = new Map();
    this.model = { repos: [] };
    this.hasNebula = false; // nebula's db or config exists: the empty state then offers an import
    this.nebula = []; // resumable sessions no tab holds (lib/history.js): nebula's, and Herdr ones whose tab closed
    this.seenSessions = null; // { address -> { row, repo, band, claude } } the sessions with a conversation at the last sync
    this.deleting = new Set(); // addresses the delete confirm ended on purpose (DELETED): not remembered as closed
    this.sleepingNow = new Set(); // archived agents being put to sleep (sleepArchived)
    this.archSleptAt = 0;
    this.subsView = {}; // { [terminal]: "folded" | "all" }: how a session's sub-agents show (lib/subagents.js subLines)
    this.archivedCounts = {}; // { [project root]: archived sessions } for the Archived bar
    this.nebulaBusy = false;
    this.nebulaAt = 0;
    this.ports = {}; // { [terminal]: [port] } its programs listen on (lib/ports.js), read by loadPorts
    this.portsBusy = false;
    this.visible = findNode(layout(), "board")?.hidden !== true;
    this.resuming = new Set();
    this.stateTrack = new Map(); // when each row entered its state, for tabs with no change time (lib/attention.js)
    this.changeAt = {};
    this.entering = null; // the rows seen so far and the ones still fading in (lib/motion.js trackEntering)
    this.enters = new Map(); // { [row id]: "from" | "to" } for the rows fading in now, read by the views
    this.waitQueue = []; // what waits on you across the open projects, the Up next order (lib/waiting.js; sync keeps it)
    this.upnext = null; // the Up next card's content (lib/upnext.js)
    this.reading = new Set(); // the rows whose transcript is being read now (readReplies)
    this.viewing = new Set(); // the terminals the user is looking at: a row that needs you stops breathing there
    this.motionKey = ""; // the fresh rows and noted times the last render drew; a change redraws
    this.shift = false; // shift was held at the last left press (the virtual lists report clicks without modifiers)
    if (!shared(PINNED)) setShared(PINNED, pinnedIn(layout())); // the layout may have kept the pin
    this.findNebula(cx);
    this.editors = null; // set by findEditors
    this.findEditors(cx);
    cx.timer.every(100, (c) => this.watch(c));
    // mod.json makes this mod focusable: Herdr's pane.go (left from the terminal) hands the board the keys.
    cx.spawn(async (cx) => {
      for (;;) {
        const c = String(await nextCommand());
        if (c === "focus") this.handle.focus();
        else if (c === "new" && this.has)
          this.openLaunch(); // ⌘K while the board has the keys: like p (the rail opens it otherwise)
        else if (c === "terminal" && this.has)
          this.askTerminal(cx); // ⌘⇧T: the selected row's worktree
        else continue;
        cx.notify();
      }
    });
    // The polling skips while the window is off screen (minimized, hidden, covered); watch() catches up when it is back.
    cx.timer.every(REFRESH_EVERY, (c) => {
      if (!onScreen()) {
        this.missed = true;
        return;
      }
      this.loadAll(c);
      this.loadNebula(c);
    });
    cx.timer.every(30000, (c) => onScreen() && c.notify());
    cx.timer.every(PORTS_EVERY, (c) => {
      if (!onScreen()) {
        this.missed = true;
        return;
      }
      this.loadPorts(c);
      this.syncTitles(c);
    });
    this.loadAll(cx);
    this.loadNebula(cx);
    this.loadPorts(cx);
  }

  // The ports each terminal listens on (a dev server an agent started), drawn on its row.
  loadPorts(cx) {
    if (this.portsBusy || !this.visible) return;
    this.portsBusy = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("/bin/sh", ["-c", PORTS_SCRIPT], { timeout: 15000 }).catch(() => null);
        if (r?.code !== 0) return;
        const ports = parsePorts(r.stdout);
        if (JSON.stringify(ports) !== JSON.stringify(this.ports)) {
          this.ports = ports;
          cx.notify();
        }
      } finally {
        this.portsBusy = false;
      }
    });
  }

  // A /rename inside Claude is not a prompt, so the prompt hook never sees it: read each live Claude conversation's
  // custom-title.json and give its tab the new name (lib/labels.js renamedTitle decides when).
  syncTitles(cx) {
    if (this.titlesBusy) return;
    this.titlesBusy = true;
    const tabs = new Map(
      spaces()
        .flatMap((sp) => sp.tabs ?? [])
        .map((tb) => [tb.id, tb]),
    );
    cx.spawn(async () => {
      try {
        for (const t of terminals()) {
          const l = t.labels ?? {},
            s = sessionOf(l[SESSION]),
            tab = tabs.get(l["herdr.tab"]);
          if (s?.app !== "claude" || !tab) continue;
          let launch = null;
          try {
            launch = JSON.parse(l["nebula.launch"] ?? "null");
          } catch {}
          let text = null;
          for (const folder of [...new Set([launch?.origin, launch?.checkout, t.cwd].filter(Boolean))]) {
            text = await readTextFile(claudeTitleFile(home(), folder, s.id)).catch(() => null);
            if (text) break;
          }
          const placeholder = !tab.named || tab.name === l[LAUNCHNAME] || tab.name === l[AUTOTITLE];
          const title = text && renamedTitle(text, l[CLAUDETITLE], placeholder);
          if (!title) continue;
          await hc(["label", t.address, `${CLAUDETITLE}=${title}`]).catch(() => null);
          if (tab.name !== title) run("tab.rename", { id: tab.id, name: title });
        }
      } finally {
        this.titlesBusy = false;
      }
    });
  }

  // The conversations open in a terminal now, so a history entry for one of them is not listed twice.
  liveClaude() {
    return new Set(
      terminals()
        .map((t) => sessionOf(t.labels?.["nebula.session"])?.id)
        .filter(Boolean),
    );
  }

  // A session with a known conversation whose terminal went away (its tab closed, or ⌘W on its pane, which ends
  // it) is remembered in the history, so the board still lists it to resume. A delete from the board is not.
  trackClosed() {
    const now = new Map();
    for (const repo of this.all.repos)
      for (const band of repo.bands)
        for (const row of band.rows) {
          const s = row.kind !== "nebula" && row.address ? sessionOf(row.session) : null;
          // A closing tab goes a moment before its terminal: that last look reads "New session", so keep the name
          // seen before it.
          const prev = this.seenSessions?.get(row.address)?.row.title;
          const named = genericName(row.title) && prev && !genericName(prev) ? { ...row, title: prev } : row;
          if (s?.app === "claude") now.set(row.address, { row: named, repo, band, claude: s.id });
        }
    const deleted = shared(DELETED);
    if (deleted && deleted.n !== this.deletedN) {
      this.deletedN = deleted.n;
      for (const a of deleted.terminals ?? []) this.deleting.add(a);
    }
    if (this.seenSessions && terminals().length)
      for (const [address, x] of this.seenSessions) {
        if (now.has(address)) continue;
        if (this.deleting.has(address)) this.deleting.delete(address);
        else this.rememberClosed(x);
      }
    this.seenSessions = now;
  }

  rememberClosed(x) {
    const entry = closedEntry(x);
    this.nebula = addToHistory(this.nebula, entry);
    const file = `${home()}/${HISTORY}`;
    readTextFile(file)
      .catch(() => null)
      .then((cur) => writeTextFile(file, `${JSON.stringify(addToHistory(parseHistory(cur ?? "") ?? [], entry))}\n`, cur))
      .catch(() => null);
  }

  // Past nebula sessions, from herdr-nebula's own history file (lib/history.js). The first run copies nebula's list
  // into it once; after that nebula itself is never read.
  loadNebula(cx) {
    if (this.nebulaBusy) return;
    this.nebulaBusy = true;
    cx.spawn(async (cx) => {
      try {
        const file = `${home()}/${HISTORY}`,
          text = await readTextFile(file).catch(() => null);
        let list = text === null ? null : parseHistory(text);
        if (text === null) {
          // Saved once: what nebula lists, or nothing when nebula is not installed. nebula installed but not
          // readable now (its daemon is off) saves nothing, so a later start tries again.
          const got = await readNebulaSessions(exec, home()),
            installed = got === null && (await exec("/bin/test", ["-e", nebulaFiles(home()).db]).catch(() => ({ code: 1 }))).code === 0;
          list = got ?? [];
          if (!installed) await writeTextFile(file, `${JSON.stringify(list)}\n`, null).catch(() => null);
        }
        list ??= [];
        // An entry saved with no real name gets Claude's own title for that conversation (its /rename, or the title
        // the board gave it), from custom-title.json, once; the file is written back with it.
        let named = false;
        for (const e of list) {
          if (!e.claude || !genericName(e.name) || !e.worktree) continue;
          const text = await readTextFile(claudeTitleFile(home(), e.worktree, e.claude)).catch(() => null);
          const title = text ? renamedTitle(text, "", true) : null;
          if (title) {
            e.name = title;
            named = true;
          }
        }
        if (named) await writeTextFile(file, `${JSON.stringify(list)}\n`, text).catch(() => null);
        if (JSON.stringify(list) !== JSON.stringify(this.nebula)) {
          this.nebula = list;
          cx.notify();
        }
      } finally {
        this.nebulaBusy = false;
        this.nebulaAt = Date.now();
      }
    });
  }

  findNebula(cx) {
    const f = nebulaFiles(home());
    cx.spawn(async (cx) => {
      const r = await exec("/bin/sh", ["-c", 'test -e "$1" || test -e "$2"', "sh", f.db, f.config]).catch(() => null);
      if (r?.code === 0) {
        this.hasNebula = true;
        cx.notify();
      }
    });
  }

  repos() {
    return reposWith(store(), this.checkouts);
  }

  listed(root) {
    return projectList(store()).some((p) => p.root === root);
  }

  loadAll(cx) {
    const roots = projectList(store()).map((p) => p.root),
      key = rootsKey(store());
    if (key !== this.rootsKey) cx.notify();
    this.rootsKey = key;
    for (const map of [this.checkouts, this.wt, this.common, this.refreshed]) {
      for (const root of Object.keys(map)) if (!roots.includes(root)) delete map[root];
    }
    for (const root of roots) this.load(root, cx);
  }

  load(root, cx) {
    if (this.loading.has(root)) return;
    this.loading.add(root);
    cx.spawn(async (cx) => {
      try {
        await Promise.all([
          listCheckouts(exec, root).then((list) => {
            if (keep(this.checkouts, root, list)) cx.notify();
          }),
          exec("wt", ["-C", root, "list", "--format", "json"], { timeout: 60000 })
            .catch(() => null)
            .then((w) => {
              if (w?.code === 0 && keep(this.wt, root, parseWt(w.stdout))) cx.notify();
            }),
          this.common[root]
            ? null
            : commonDirOf(exec, root).then((c) => {
                if (c?.code === 0 && c.stdout.trim()) {
                  this.common[root] = c.stdout.trim();
                  this.watchGit(root, cx);
                }
              }),
        ]);
      } finally {
        this.loading.delete(root);
        this.refreshed[root] = Date.now();
      }
    });
  }

  watchGit(root, cx) {
    const dir = this.common[root];
    if (this.watching.has(dir)) return;
    this.watching.add(dir);
    cx.spawn(async (cx) => {
      try {
        while (this.listed(root)) {
          const paths = await watchFolder(dir);
          if (!objectsOnly(paths, dir)) this.queue(root, cx);
        }
      } catch {}
      this.watching.delete(dir);
    });
  }

  queue(root, cx) {
    if (this.pending.has(root)) return;
    this.pending.add(root);
    cx.timer.after(Math.max(0, MIN_GAP - (Date.now() - (this.refreshed[root] ?? 0))), () => {
      this.pending.delete(root);
      if (this.listed(root)) this.load(root, cx);
    });
  }

  // Archived sessions sleep (the user's model: put away, not running, restorable): every few seconds an archived
  // agent that can sleep (idle or done, with a conversation to resume) is put to sleep. Unarchive resumes it.
  sleepArchived(cx) {
    const now = Date.now();
    if (now - this.archSleptAt < 5000) return;
    this.archSleptAt = now;
    const full = buildBoard(this.boardArgs(true));
    const counts = {};
    for (const repo of full.repos) counts[repo.root] = repo.rows.filter((r) => r.archived).length;
    if (JSON.stringify(counts) !== JSON.stringify(this.archivedCounts)) {
      this.archivedCounts = counts;
      cx.notify();
    }
    for (const repo of full.repos)
      for (const row of repo.rows) {
        if (!row.archived || row.exited || sleepVerdict(row) || this.sleepingNow.has(row.address)) continue;
        this.sleepingNow.add(row.address);
        cx.spawn(async (cx) => {
          await putToSleep(row.address, cx).catch(() => null);
          this.sleepingNow.delete(row.address);
        });
      }
  }

  watch(cx) {
    this.sleepArchived(cx);
    // Shared writes happen here, not in render, where Herdr does not keep them reliably.
    if (this.pendingOpen) {
      const o = this.pendingOpen;
      this.pendingOpen = null;
      setShared(OPEN, o);
    }
    if (this.pendingIcons) {
      const i = this.pendingIcons;
      this.pendingIcons = null;
      setShared(ICONS, i);
    }
    this.syncIcons(cx);
    if (this.all) {
      const summary = JSON.stringify(summarize(this.all));
      if (summary !== this.summaryKey) {
        this.summaryKey = summary;
        setShared(SUMMARY, JSON.parse(summary));
      }
    }
    if (this.all) {
      this.watchMotion(cx);
      this.readReplies(cx);
    }
    const asked = shared(FOCUS_BOARD);
    if (asked !== this.asked) {
      this.asked = asked;
      this.handle.focus();
      for (const ms of REFOCUS_MS) cx.timer.after(ms, () => this.handle.focus());
    }
    const real = this.handle.is_focused();
    if (real) this.holdUntil = 0;
    const has = real || Date.now() < this.holdUntil;
    if (has !== this.has) {
      this.has = has;
      setShared(BOARD_KEYS, has);
      cx.notify();
    }
    const f = focused(),
      term = f?.terminal ?? f?.agent ?? null;
    if (!has) {
      if (f?.pane) this.lastPane = f.pane;
      if (this.previewed && f?.terminal && f.terminal !== this.previewed.address) this.previewed = null; // the user went elsewhere
    }
    // A project pick (its icon, ⌘n) or a change of focused terminal moves the cursor (lib/tabs.js cursorTick).
    const repo = shared(REPO),
      tabPicked = repo !== this.repo ? repo : null;
    if (tabPicked !== null || ((term !== this.lastTerm || this.starting) && this.all)) {
      const r = cursorTick({
        terminal: term,
        last: this.lastTerm,
        boardKeys: has,
        model: this.all ?? { repos: [] },
        picked: tabPicked,
        starting: this.starting ? this.tab : null,
      });
      this.lastTerm = r.last;
      this.starting = this.starting && !r.id && !r.reset && !has;
      if (r.reset) {
        this.repo = repo;
        this.place(null);
        this.cols = {};
      }
      const away = !r.reset && r.id && this.stay && Date.now() < this.stay.until && whereIs(this.all, r.id)?.repo.root !== this.stay.root;
      if (r.id && !away) this.goTo(r.id, cx);
      else if (r.reset && this.view === "tree" && repo && repo !== ALL) {
        this.unfold(repo);
        this.cursor = `repo:${repo}`;
        this.reveal(cx, this.cursor, "top");
      }
      if (!this.starting) cx.notify();
    }
    if (rootsKey(store()) !== this.rootsKey) this.loadAll(cx);
    if (this.missed && onScreen()) {
      this.missed = false;
      this.loadAll(cx);
      this.loadNebula(cx);
      this.loadPorts(cx);
      this.syncTitles(cx);
    }
    const visible = findNode(layout(), "board")?.hidden !== true;
    if (visible && !this.visible && Date.now() - this.nebulaAt > MIN_GAP) this.loadNebula(cx);
    this.visible = visible;
    const pinned = shared(PINNED),
      live = terminals();
    if (
      live.length &&
      pinGone(
        pinned,
        live.map((t) => t.address),
      )
    ) {
      this.setPin(null);
      cx.notify();
    }
    const said = shared(FLASH);
    if (said && said.n !== this.flashN) {
      this.flashN = said.n;
      this.say(said.text, said.undo, cx);
    }
    const jumped = shared(GOTO);
    if (jumped && jumped.n !== this.gotoN) {
      this.gotoN = jumped.n;
      if (this.all) {
        this.goTo(jumped.id, cx);
        cx.notify();
      }
    }
    if (this.flash && !liveFlash(this.flash)) {
      this.flash = null;
      cx.notify();
    }
    const picked = shared(ROW_ACTION);
    if (picked && picked.n !== this.acted) {
      this.acted = picked.n;
      if (String(picked.id).startsWith("band:")) this.worktreeAct(String(picked.id).slice(5), picked.action, cx);
      const row = this.byKey.get(picked.id)?.row;
      if (row) this.act(picked.action, row, cx);
    }
  }

  // A row whose state just changed (needs you, working, finished unseen) pulses for a few seconds and then holds
  // still, so the board redraws when a row enters or leaves that window. A tab with no change time gets the moment
  // the board saw its row change. Also redraws when a setting that changes the rows is flipped.
  watchMotion(cx) {
    const now = Date.now(),
      rows = this.all.repos.flatMap((r) => r.rows).filter((r) => r.kind !== "nebula");
    const u = trackStates(
      this.stateTrack,
      rows.map((r) => ({ id: r.id, status: r.status })),
      now,
    );
    this.stateTrack = u.state;
    this.changeAt = u.at;
    const f = focused();
    this.viewing = new Set([f?.terminal, f?.shown, f?.agent].filter(Boolean));
    const cfg = this.config();
    const key = JSON.stringify([
      u.at,
      rows.filter((r) => freshState(r.status, r.archived, r.stateSince, now)).map((r) => r.id),
      rows.filter((r) => nudging(r, now) || popping(r, now)).map((r) => r.id),
      [...enterPhase(this.entering, now)],
      [...this.viewing],
      cfg.promptLine,
      cfg.showEmptyWorktrees,
      cfg.reduceMotion,
    ]);
    if (key !== this.motionKey) {
      this.motionKey = key;
      cx.notify();
    }
  }

  config() {
    return mergeSettings(shared(SETTINGS));
  }

  liveIds() {
    return this.all.repos.flatMap((r) => r.rows.map((x) => x.id));
  }

  // Reads what the agents that wait on you last said, off the render path (lib/reply.js): the tail of each one's
  // transcript, once per row per state change (the cached key is the row's clearKey), at most MAX_READS at a time.
  // A row with no conversation label gets no line, so its prompt shows instead. The shared map keeps live rows only.
  readReplies(cx) {
    const have = shared(REPLIES) ?? {},
      kept = mergeReplies(have, {}, this.liveIds());
    if (Object.keys(kept).length !== Object.keys(have).length) setShared(REPLIES, kept);
    const due = readsDue(this.waitQueue, kept).filter((d) => !this.reading.has(d.id));
    for (const d of due.slice(0, Math.max(0, MAX_READS - this.reading.size))) {
      this.reading.add(d.id);
      cx.spawn(async (cx) => {
        try {
          const r = await exec("/bin/sh", ["-c", TRANSCRIPT[d.s.app], "sh", d.s.id], { timeout: 5000 }).catch(() => null);
          const line = r?.code === 0 ? (replyLine(lastReply(r.stdout), d.status) ?? "") : ""; // "": read, nothing to quote
          setShared(REPLIES, mergeReplies(shared(REPLIES), { [d.id]: { key: d.key, line } }, this.liveIds()));
          cx.notify();
        } finally {
          this.reading.delete(d.id);
        }
      });
    }
  }

  // `e` clears the Up next item, `E` everything waiting: the shared "nebula.cleared" map (lib/waiting.js). A cleared
  // row comes back when it changes state. Going to an agent marks it seen in Herdr, so opening one needs no clear.
  clear(all, cx) {
    const rows = (all ? this.waitQueue : this.waitQueue.slice(0, 1)).map((x) => x.row);
    if (!rows.length) this.say(NOTHING_WAITING, undefined, cx);
    else {
      setShared(CLEARED, clearRows(shared(CLEARED), rows, this.liveIds()));
      this.say(all ? `Cleared ${rows.length} waiting` : `Cleared ${rows[0].title}`, undefined, cx);
    }
    cx?.notify();
  }

  // The icons of the listed projects, off the render path: a project's file is looked for once (when it
  // first appears in the list), then buildIcons applies the framework-default filter over all of them.
  syncIcons(cx) {
    const list = projectList(store()),
      key = JSON.stringify(list.map((p) => [p.root, p.name])),
      stale = Date.now() - (this.iconsAt ?? 0) > ICONS_EVERY; // a project's logo changed on disk (a new commit)
    if ((key === this.iconsKey && !stale) || this.iconsBusy) return;
    this.iconsBusy = true;
    this.iconsAt = Date.now();
    if (stale) this.picks = {};
    for (const root of Object.keys(this.picks)) if (!list.some((p) => p.root === root)) delete this.picks[root];
    const todo = list.filter((p) => !(p.root in this.picks));
    cx.spawn(async () => {
      try {
        // One project at a time: Herdr runs with a 256 open-file limit, and scanning every project at
        // once ran it out ("Too many open files").
        for (const p of todo) this.picks[p.root] = await pickIcon(exec, p.root, appHome());
        const icons = JSON.stringify(buildIcons(list, this.picks));
        if (icons !== this.iconsJson) {
          this.iconsJson = icons;
          this.pendingIcons = JSON.parse(icons);
        }
        this.iconsKey = key;
      } finally {
        this.iconsBusy = false;
      }
    });
  }

  reveal(cx, key, strategy = "center") {
    if (!viewOf(this.view).virtual) return;
    cx.timer.after(60, () => {
      const i = this.items.findIndex((it) => it.key === key);
      const r = this.range;
      if (i < 0 || (r && i > r.start && i < r.end - 1)) return;
      this.scroll.scroll_to_item(i, strategy);
    });
  }

  setView(id, cx) {
    this.view = id;
    this.range = null;
    localStorage.setItem("view", JSON.stringify(id));
    this.settingsView = id;
    if (this.config().view !== id) setShared(SETTINGS, { ...(shared(SETTINGS) ?? {}), view: id });
    cx?.notify();
  }

  // Shares the folds, sort and Columns mode with every window (and keeps them in localStorage too).
  saveUi() {
    const live = new Set((this.base?.repos ?? []).flatMap((r) => r.rows.map((x) => x.id)));
    if (live.size) this.manualOrder = this.manualOrder.filter((id) => live.has(id)); // gone sessions leave the order
    const ui = {
      folded: [...this.folded],
      bandsFolded: [...this.bandsFolded],
      starred: [...this.starred],
      sort: this.sort,
      colMode: this.colMode,
      order: this.manualOrder,
    };
    this.uiKey = JSON.stringify(ui);
    setShared(BOARD_UI, ui);
  }

  // Another window changed them: take its folds, sort and Columns mode.
  takeUi() {
    const ui = shared(BOARD_UI);
    if (!ui || JSON.stringify(ui) === this.uiKey) return;
    this.uiKey = JSON.stringify(ui);
    this.folded = new Set(ui.folded ?? []);
    this.bandsFolded = new Set(ui.bandsFolded ?? []);
    this.starred = new Set(ui.starred ?? []);
    this.sort = cleanSort(ui.sort ?? this.sort);
    if (Array.isArray(ui.order)) this.manualOrder = ui.order;
    this.colMode = ui.colMode === "projects" ? "projects" : "status";
  }

  setMode(mode, cx) {
    this.colMode = mode;
    this.col = 0;
    this.place(null);
    localStorage.setItem("columns.mode", JSON.stringify(mode));
    this.saveUi();
    cx.notify();
  }

  // ⌥↑ / ⌥↓: the selected session one place up or down in its worktree; the sort turns Manual, starting from the
  // order on screen.
  moveSession(dir, cx) {
    const item = this.byKey.get(this.cursor);
    if (item?.type !== "session" || !this.model) return;
    const next = moveRow(this.manualOrder, this.model, item.key, dir);
    if (!next) return;
    this.manualOrder = next;
    this.setSort("manual", cx);
  }

  setSort(sort, cx) {
    this.sort = sort;
    localStorage.setItem("sort", JSON.stringify(sort));
    this.saveUi();
    cx.notify();
  }

  // Hands the keyboard back to the board (Esc clears the filter first). Enter also puts the
  // cursor on the first match; `leftAt` stops the same Enter from then acting on that row.
  leaveFilter(cx, toFirst) {
    if (!this.filtering) return;
    this.filtering = false;
    this.leftAt = Date.now();
    this.handle.focus();
    if (toFirst) {
      const first = this.stops.find((id) => this.byKey.get(id)?.type === "session") ?? this.stops[0];
      if (this.pc) this.choose(this.stops[0]);
      else if (first) {
        this.place(first);
        this.reveal(cx, first);
      }
    }
    cx.notify();
  }

  // Keys while the filter input has the keyboard: only Esc and Enter are the board's.
  filterKey(k, cx) {
    if (k === "escape") {
      this.input.set_value("");
      this.filter = "";
      this.leaveFilter(cx, false);
      cx.stop_propagation();
    } else if (k === "enter") this.leaveFilter(cx, true);
  }

  // Collapse all / Expand all, on what is shown (lib/tabs.js): All folds the project headers, a project tab its worktree
  // bands. Collapsing folds the Archived section too.
  foldAll(fold) {
    const r = foldAllState({ folded: this.folded, bands: this.bandsFolded }, this.scoped.repos, fold, this.tab);
    this.folded = r.folded;
    this.bandsFolded = r.bands;
    this.persistFolds();
    this.persistBands();
    if (fold && this.showArchived) {
      this.showArchived = false;
      this.sync();
    }
  }

  persistFolds() {
    localStorage.setItem("tree.folded", JSON.stringify([...this.folded]));
    this.saveUi();
  }
  persistBands() {
    localStorage.setItem("bands.folded", JSON.stringify([...this.bandsFolded]));
    this.saveUi();
  }
  unfoldBand(path) {
    if (this.bandsFolded.delete(path)) this.persistBands();
  }
  toggleBand(path) {
    if (!this.bandsFolded.delete(path)) this.bandsFolded.add(path);
    this.persistBands();
  }
  // Stars a worktree or takes the star off: the user's own mark, which also puts it on top; from its header's star, * on any of its rows, or its menu.
  toggleStar(path, cx) {
    const band = path && this.all.repos.flatMap((r) => r.bands).find((b) => b.path === path);
    if (!band) return;
    const on = !this.starred.delete(path);
    if (on) this.starred.add(path);
    this.saveUi();
    this.say(starFlash(band.label, on), undefined, cx);
  }
  // ← on a row folds its worktree and leaves the cursor on the header; → there opens it, on its first row. Nothing where no
  // header shows (Columns, sessions in no worktree), for an archived row (it sits under Archived) or in a filter (it shows every match).
  foldRow(item, fold, cx) {
    const key = `band:${(item.band ?? whereIs(this.model, item.key)?.band)?.path}`,
      head = this.byKey.get(key);
    if (!head || item.row?.archived || this.filter || head.folded === fold) return;
    this.toggleBand(head.band.path);
    if (!fold) return; // the header stops being a stop, and the next draw puts the cursor on what took its place: the first row
    this.cursor = key;
    this.reveal(cx, key);
  }
  unfold(root) {
    if (this.folded.delete(root)) this.persistFolds();
  }
  toggle(root) {
    if (!this.folded.delete(root)) this.folded.add(root);
    this.persistFolds();
  }

  // The status line says `text` for a few seconds; `undo` is the archive `u` takes back.
  say(text, undo, cx) {
    this.flash = makeFlash(text, undo);
    if (undo) this.undo = undo;
    cx?.notify();
  }

  // Preview while moving: shows the highlighted agent in the main area (pane.focus selects its tab and
  // marks it seen) and takes the keys straight back, polling every POLL_MS for a while unless Esc, Enter or
  // a click elsewhere has taken them (this.epoch). lib/preview.js has the reasoning.
  schedulePreview(cx) {
    if (!this.config().preview) return;
    const token = ++this.previewToken;
    cx.timer.after(PREVIEW_MS, () => {
      if (token === this.previewToken) this.preview(cx);
    });
  }

  // `clicked`: the board was just given the keys by the click, which watch() has not seen yet.
  preview(cx, clicked = false) {
    const row = previewTarget(this.byKey.get(this.cursor));
    if (!row || !(clicked || this.has)) return;
    const epoch = this.epoch,
      take = () => this.handle.focus();
    this.previewed = row;
    this.lastTerm = row.address; // so follow focus does not take the move for the user's own
    this.holdUntil = Date.now() + HOLD_MS;
    const c = focusCommand(row);
    run(c.name, c.args);
    take();
    // Herdr hands the keys to the shown agent a frame or a few hundred ms later (measured: tab.select
    // and pane.focus both do), so the board watches closely and takes them straight back each time.
    // After the first take-back it watches only 300 ms more, so a click into the agent a moment later
    // stays the user's.
    let until = Date.now() + HOLD_MS + 500;
    const poll = () => {
      if (epoch !== this.epoch || Date.now() > until) return;
      if (refocusDue({ focused: focused(), row, has: this.handle.is_focused() })) {
        take();
        until = Math.min(until, Date.now() + 300);
      }
      cx.timer.after(POLL_MS, poll);
    };
    cx.timer.after(POLL_MS, poll);
  }

  // Esc: the keys go back to the agent in the main area; the board stays shown.
  giveBack(cx) {
    this.previewToken++;
    this.epoch++;
    this.holdUntil = 0;
    const c = giveBackTarget({ previewed: this.previewed, lastPane: this.lastPane, panes: panes() });
    if (c) run(c.name, c.args);
    cx.notify();
  }

  // `u` with no archived row under the cursor: brings back the last archived session.
  undoArchive(u, cx) {
    if (u.kind === "undo") {
      const c = tabCommand("unarchive", u.tab);
      run(c.name, c.args);
      this.undo = null;
      this.say(unarchivedFlash(u.title), undefined, cx);
    } else this.say(NOTHING_TO_UNARCHIVE, undefined, cx);
  }

  // Resumes a nebula session in Herdr: a new tab (or space) in its worktree running
  // `claude --resume`, as a fork while nebula still runs it, named after it. Then shows it.
  // Already resumed here: shows that copy instead of forking another.
  resume(row, cx) {
    const s = row.nebula;
    const have = resumedTerminal(shared(RESUMED), s.id, new Set(terminals().map((t) => t.address)));
    if (have) {
      run("pane.focus", { terminal: have });
      return;
    }
    if (this.resuming.has(s.id)) return;
    this.resuming.add(s.id);
    this.say(resumingFlash(s.name), undefined, cx);
    const plan = planLaunch({
      checkouts: [...this.repos().flatMap((r) => r.checkouts), { path: s.worktree, branch: s.branch }],
      checkout: s.worktree,
      spaces: placedSpaces(spaces(), panes()),
      harness: "claude",
      model: s.model,
      effort: s.effort,
      argv: resumeArgv(s),
      name: s.name,
      from: "board",
    });
    cx.spawn(async (cx) => {
      const r = await runSteps(plan.steps, exec);
      this.resuming.delete(s.id);
      if (r.error || !r.terminal) {
        notify({ title: "Could not resume in Herdr", body: r.error || s.name, level: "error" });
        return;
      }
      setShared(RESUMED, recordResumed(shared(RESUMED), s.id, r.terminal, new Set(terminals().map((t) => t.address))));
      // Its conversation and name, so the row is titled right and it can sleep again (the prompt hook would only
      // write the session on the next prompt).
      if (s.claude) await hc(["label", r.terminal, `${SESSION}=claude:${s.claude}`, `${AUTOTITLE}=${s.name}`, `${CLAUDETITLE}=${s.name}`]).catch(() => null);
      const ask = () => run("pane.focus", { terminal: r.terminal });
      ask();
      for (const ms of REFOCUS_MS) cx.timer.after(ms, ask);
      cx.notify();
    });
  }

  // Pins one agent's terminal beside the active tab (null: unpins). Herdr can only take a
  // whole layout tree, so lib/pin.js edits a copy of layout() and layout.set applies it.
  setPin(address) {
    const next = withPin(layout(), address);
    if (!next) return;
    setShared(PINNED, address);
    run("layout.set", { layout: next });
  }

  pinRow(row) {
    if (pinnable(row)) this.setPin(togglePin(shared(PINNED), row.address));
  }

  // Types the resume command into the row's own terminal, whose shell is left at a prompt after
  // the agent exited (a crash, `/exit`, a reboot or a sleep), and clears the asleep mark. The
  // terminal is looked at again first, so a stale row never types into a running agent.
  resumeHere(row, cx) {
    const cmd = resumeCommand(row.session, row.launch);
    if (!cmd || !hasExited(row.address) || this.resuming.has(row.address)) return;
    this.resuming.add(row.address);
    this.say(resumingFlash(row.title), undefined, cx);
    cx.spawn(async (cx) => {
      const r = await hc(["send", row.address, cmd]).catch(() => null);
      this.resuming.delete(row.address);
      if (r?.code !== 0) {
        notify({ title: "Could not resume", body: row.title, level: "error", timeout: 4000 });
        return;
      }
      if (row.asleep) await hc(["label", row.address, `${ASLEEP}=`]).catch(() => null);
      cx.notify();
    });
  }

  // Continue a session in another worktree of its project: asks first (archive the original, or keep both).
  askContinue(row, path) {
    const to = continueTargets(this.all, row.id).find((x) => x.path === path);
    const from = whereIs(this.all, row.id)?.band;
    if (!to || !from) return;
    box(480, 150 + rh(120), { role: "continue", id: row.id, title: row.title, from: from.label || from.path, to: to.label, path });
  }

  // The new session in `path`, told where this one got to (lib/handoff.js); the original is archived (it sleeps)
  // when asked, so it reads as a move, or kept (both run).
  continueIn(row, path, archive, cx) {
    const from = whereIs(this.all, row.id)?.band,
      to = continueTargets(this.all, row.id).find((x) => x.path === path);
    if (!from || !to) return;
    const launch = (() => {
      try {
        return typeof row.launch === "object" && row.launch ? row.launch : (JSON.parse(row.launch ?? "null") ?? {});
      } catch {
        return {};
      }
    })();
    const task = handoffTask({ title: row.title, prompt: row.prompt, said: row.said, fromPath: from.path, fromLabel: from.label || from.path });
    const plan = planLaunch({
      checkouts: this.repos().flatMap((r) => r.checkouts),
      checkout: path,
      spaces: placedSpaces(spaces(), panes()),
      harness: launch.harness ?? "claude",
      model: launch.model ?? null,
      effort: launch.effort ?? null,
      task,
      name: row.title,
      from: "board",
    });
    this.say(`Continuing ${row.title} in ${to.label}`, undefined, cx);
    cx.spawn(async (cx) => {
      const r = await runSteps(plan.steps, exec);
      if (r.error || !r.terminal) {
        notify({ title: `Could not continue in ${to.label}`, body: r.error || row.title, level: "error", timeout: 5000 });
        return;
      }
      if (archive && row.tab) {
        const c = tabCommand("archive", row.tab);
        run(c.name, c.args); // it sleeps too (sleepArchived)
      }
      cx.notify();
    });
  }

  // A session dropped on a worktree (its header in Cards, or the WORKTREES column): continue it there.
  dropSession(key, cx) {
    const d = this.drag;
    this.drag = null;
    if (!d?.moved) return;
    const path = String(key).replace(/^(band|wt|vacant):/, "");
    const row = this.byKey.get(d.id)?.row ?? this.all.repos.flatMap((r) => r.rows).find((r) => r.id === d.id);
    if (!row || row.kind === "nebula") return;
    if (whereIs(this.all, row.id)?.band.path === path) return; // dropped on its own worktree
    this.askContinue(row, path);
    cx.notify();
  }

  // `z`: the agent's CLI exits (its shell stays) and Enter later resumes the conversation. Only
  // an agent that is done, with a conversation to resume; otherwise a toast says why. It asks first
  // (archive-confirm with `sleep`), whose Sleep comes back as the row action "sleep-go".
  sleep(row, cx, asked = false) {
    const why = sleepVerdict(row);
    if (why) {
      notify({ title: "Cannot sleep this agent", body: why, level: "info", timeout: 4500 });
      return;
    }
    if (!asked) {
      box(460, 150 + rh(110), { role: "archive-confirm", sleep: row.id, title: row.title });
      return;
    }
    cx.spawn(async (cx) => {
      const r = await putToSleep(row.address, cx);
      if (r === "stuck") notify({ title: "Could not stop the agent", body: `${row.title} is still running.`, level: "error", timeout: 5000 });
      else if (r === "asleep") this.say(asleepFlash(row.title), undefined, cx);
      cx.notify();
    });
  }

  // Shows the agent in the terminal (a parked one has no pane); a nebula row resumes, and so
  // does an exited or asleep agent with a known conversation, in its own terminal.
  show(row, cx) {
    this.previewToken++; // stepping in: a preview waiting for its 150 ms, or its refocus, must not take the keys back
    this.epoch++;
    this.holdUntil = 0;
    if (row.kind === "nebula") {
      this.resume(row, cx);
      return;
    }
    if (canResume(row)) this.resumeHere(row, cx);
    this.previewed = row;
    const c = focusCommand(row);
    run(c.name, c.args);
    // A tab of its own first (terminal.keep), then show it there once it has one.
    if (c.name === "terminal.keep") cx?.timer.after(400, () => run("agent.focus", { terminal: row.address }));
  }

  // Shows the agent in the main area and keeps the keys on the board. Herdr hands the keys to the terminal
  // it shows, a beat later, so the board asks for them back with Herdr's own pane.go, now and once more after
  // that beat. A nebula row or an exited agent steps in instead: showing it starts or resumes something.
  showKeep(row, cx) {
    // A stopped session (asleep, exited, closed) is only selected by a click: resuming starts an agent, so it takes
    // Enter, a double click or the menu's Resume.
    // One that still has a pane is shown as it is (a sleeping one holds its last exchange, sleeper.js), not resumed.
    if (row.kind === "nebula" || (canResume(row) && !row.pane)) {
      this.say(`${row.title} is stopped \u00b7 \u21a9 resumes it`, undefined, cx);
      return;
    }
    if (canResume(row)) {
      this.previewToken++;
      this.epoch++;
      this.holdUntil = 0;
      this.previewed = row;
      run("pane.focus", { pane: row.pane });
      if (row.asleep) cx.spawn(() => paintAsleep(row.address));
      this.say(`${row.title} is ${row.asleep ? "asleep" : "stopped"} \u00b7 \u21a9 resumes it`, undefined, cx);
    } else this.show(row, cx);
    const back = () => run("pane.go", { direction: "left" });
    back();
    cx.timer.after(KEEP_MS, back);
  }

  place(key) {
    this.cursor = key;
    this.index = Math.max(0, this.stops.indexOf(key));
  }

  // Shows a session's row: selects its project's tab (opening the project when it is closed; a stray
  // session goes to All; All stays), unfolds what hides it and puts the cursor on it.
  goTo(id, cx) {
    const at = whereIs(this.all, id);
    if (!at) return;
    const land = landOn(this.tab, this.tabRoots, at.repo.root);
    const open = land.open ? openProject(this.open, at.repo.root) : this.open;
    if (open !== this.open) setShared(OPEN, open);
    if (land.tab !== this.tab) {
      this.repo = land.tab;
      setShared(REPO, land.tab);
      this.cols = {};
    } // this.repo first, so watch() keeps the cursor
    if (this.pc) {
      this.cols = { project: at.repo.root, worktree: at.band.path };
      this.col = 2;
    }
    this.unfoldBand(at.band.path);
    this.unfold(at.repo.root);
    this.cursor = id;
    this.reveal(cx, id);
  }

  onClick(key, cx) {
    if (String(key).startsWith("archived:")) {
      // An "Archived" line (folded: "Archived · N"): shows or hides the archived sessions, as A does.
      this.showArchived = !this.showArchived;
      this.sync();
      cx.notify();
      return;
    }
    let item = this.byKey.get(key);
    if (!item) return;
    this.handle.focus();
    if (item.type === "sub" && item.part !== "row") {
      this.subsView = { ...this.subsView, [item.parent]: nextView(item) };
      this.sync();
      cx.notify();
      return;
    }
    const now = Date.now(),
      dbl = this.last.key === key && now - this.last.at < DOUBLE_CLICK_MS;
    this.last = { key, at: now };
    if (item.type === "session" && this.portClick(item.row, cx)) return;
    if (item.type === "sub") item = this.byKey.get(item.parent) ?? item;
    const shift = this.shift;
    this.shift = false;
    if (item.type === "session") {
      this.col = 2;
      this.place(item.key);
      if (shift) this.pinRow(item.row);
      else if (dbl)
        this.show(item.row, cx); // a double click (or Enter) steps in
      else this.showKeep(item.row, cx); // a click shows the agent; the keys stay on the board (the user's call)
    } else if (item.type === "vacant") this.place(item.key);
    else if (item.type === "project" || item.type === "worktree") this.choose(item.key);
    else if (item.type === "repo") {
      this.place(item.key);
      if (!dbl) this.toggle(item.repo.root);
    } else if (item.type === "band" && this.onStar()) this.toggleStar(item.band.path, cx);
    else if (item.type === "band" && this.onArrow()) this.toggleBand(item.band.path);
    cx.notify();
  }

  // A worktree header folds from its arrow only (the user: clicking the rest of the header should not collapse it).
  // Tree reports a click by row, so the press position (virtualList's listDown) says where it landed; the
  // other views draw the header with its own click and fold from anywhere on it.
  onArrow() {
    if (!viewOf(this.view).virtual) return true;
    const down = this.listDown;
    if (!down || Date.now() - down.at > 1500 || typeof down.fromLeft !== "number") return false;
    return down.fromLeft <= ARROW_HIT + (this.tab === ALL ? 24 : 10); // the header's indent (drawItem): 24 on All, else 10
  }
  // The star at the header's right end, found the same way (Cards draws it with a click of its own).
  onStar() {
    const down = this.listDown;
    return viewOf(this.view).virtual && down && Date.now() - down.at <= 1500 && down.fromRight <= STAR_HIT;
  }

  // The project (and checkout) the user is looking at, for the new session box to preselect:
  // Projects mode follows its columns, other views the highlighted row, else the selected tab's
  // project, else (All) the first open project.
  launchTarget() {
    const real = (root) => (root && root !== OTHER ? root : null);
    let root = null,
      checkout = null;
    if (this.pc) {
      root = real(this.pc.sel.project);
      if (root && this.col > 0) checkout = this.pc.sel.worktree;
    } else {
      const item = this.byKey.get(this.cursor);
      if (item?.type === "repo") root = real(item.repo.root);
      else if (item?.type === "vacant" || item?.type === "band") {
        root = real(item.root);
        checkout = item.band.path;
      } else if (item?.type === "session") {
        const at = whereIs(this.model, item.key);
        root = real(at?.repo.root);
        if (root) checkout = at.band.path || null;
      }
    }
    root = root ?? real(this.root) ?? real(this.open[0]); // All is no project: the highlighted row's, else the first open one
    return root ? { root, ...(checkout ? { checkout } : {}) } : null;
  }

  openLaunch(extra = {}) {
    const prefill = this.launchTarget();
    box(640, 460, { role: "launch", ...(prefill ? { prefill } : {}), ...extra });
  }

  openPresets() {
    box(600, 540, { role: "presets" });
  }

  deleteProps(row) {
    const full = buildBoard(this.boardArgs(true)),
      land = afterDelete(this.all, row.id);
    // Closing its tab lets Herdr focus a terminal anywhere: for a few seconds the board does not follow that out of
    // this project, and the dialog focuses `next`, a sibling session, once it is done.
    if (land.root) this.stay = { root: land.root, until: Date.now() + STAY_MS };
    return {
      next: land.next,
      title: row.title,
      worktree: whereIs(full, row.id)?.band.label ?? "",
      status: LABEL[row.status] ?? row.status,
      terminal: row.address,
      tab: row.tab,
      alone: aloneInTab(panes(), row.tab, row.address),
      offer: worktreeOffer(full, row.id),
    };
  }

  // The worktree (band) at `path` in the full model (archived sessions too), with its project root, or null.
  bandAt(path) {
    const full = buildBoard(this.boardArgs(true));
    for (const repo of full.repos) for (const band of repo.bands) if (band.path === path) return { band, root: repo.root };
    return null;
  }

  // A worktree header's right-click menu (lib/actions.js worktreeActions): open its folder, or remove it.
  worktreeMenu(path, cx) {
    const at = this.bandAt(path);
    if (!at) return;
    const sessions = worktreeSessions(at.band, panes()).length,
      list = worktreeActions({ editors: this.editors, editor: shared(SETTINGS)?.editor, deletable: at.band.deletable, sessions, starred: at.band.starred });
    const height = 10 + list.length * 31 + list.filter((a) => a.sep).length * 9;
    openOverlay({
      mod: "nebula-box",
      kind: "popup",
      at: "pointer",
      width: 300,
      height,
      props: { role: "menu", kind: "worktree", id: `band:${path}`, editors: this.editors, deletable: at.band.deletable, sessions, starred: at.band.starred },
    });
    cx?.notify();
  }

  // A worktree menu's pick: open the folder, reveal it, or remove the worktree (ending its sessions first).
  worktreeAct(path, action, cx) {
    if (action === "folder") this.openFolder(defaultOpen(shared(SETTINGS)?.editor, this.editors, path), cx);
    else if (action.startsWith("editor:")) this.openFolder(openIn(action.slice(7), path), cx);
    else if (action === "star") this.toggleStar(path, cx);
    else if (action === "terminal") this.openTerminal(path, cx);
    else if (action === "removeWorktree" || action === "delete") this.removeWorktree(path);
  }

  // ⌃T on the board, or ⌘⇧T while it has the keys: asks, then opens a shell in the selected row's worktree (a session's
  // or a worktree's line), the selected project's folder, or the shown project's. ⌃T is board only: in a terminal it is
  // the shell's and Claude Code's; ⌘⇧T from a terminal is the icon bar's (its folder).
  askTerminal(cx) {
    const item = this.byKey.get(this.cursor),
      band = item?.type === "session" ? whereIs(this.all, item.row.id)?.band : (item?.band ?? null),
      root = item?.type === "repo" ? item.repo.root : this.tab !== ALL ? this.tab : null,
      repo = this.all.repos.find((r) => r.root === root),
      folder = band?.path || root;
    if (!folder) {
      this.say("Select a project or worktree first", undefined, cx);
      return;
    }
    const label = band?.label || repo?.name || folder.split("/").pop();
    box(440, 170, { role: "terminal", folder, label, where: tilde(folder, home()), checkouts: this.repos().flatMap((r) => r.checkouts) });
  }

  // Open terminal (a worktree's menu): a shell in its folder, in the workspace that already shows it, then focused.
  openTerminal(path, cx) {
    const steps = planTerminal({ folder: path, checkouts: this.repos().flatMap((r) => r.checkouts), spaces: placedSpaces(spaces(), panes()) });
    cx.spawn(async () => {
      const r = await runSteps(steps, exec);
      if (r.error) notify({ title: "Could not open a terminal", body: r.error, level: "error", timeout: 5000 });
      else if (r.terminal) run("pane.focus", { terminal: r.terminal });
    });
  }

  // The delete confirm for a whole worktree: the same git check, its sessions ended, then `wt remove` (by path). A
  // worktree whose folder is already gone only lingers through old nebula sessions: those are hidden and git prunes it.
  removeWorktree(path) {
    const at = this.bandAt(path);
    if (at)
      exec("/bin/test", ["-d", path])
        .catch(() => ({ code: 1 }))
        .then((r) => {
          if (r?.code === 0) this.confirmRemove(path, at);
          else this.forgetWorktree(path, at);
        });
  }

  // The folder is gone: hide its nebula sessions, let git forget it, and say so.
  forgetWorktree(path, at) {
    const plan = planForget(at.band, at.root);
    let hidden = shared(HIDDEN);
    for (const id of plan.hide) hidden = withHidden(hidden, id);
    if (plan.hide.length) setShared(HIDDEN, hidden);
    exec(plan.prune.cmd, plan.prune.args).catch(() => null);
    notify({ title: "That worktree was already gone", body: `${tilde(path, home())} is off the board now.`, level: "info", timeout: 3500 });
  }

  confirmRemove(path, at) {
    const offer = at.band.deletable && at.band.branch ? { root: at.root, path, branch: at.band.branch } : null;
    if (!offer) {
      notify({ title: "This checkout stays", body: "The repo's own checkout and the default branch are not removed here.", level: "info", timeout: 3500 });
      return;
    }
    const sessions = worktreeSessions(at.band, panes());
    box(520, 460 + Math.min(sessions.length, 4) * 18, {
      role: "confirm",
      worktreeOnly: true,
      title: offer.branch,
      worktree: tilde(path, home()),
      status: "",
      offer,
      sessions,
    });
  }

  // `d` on a band with no session: the same as its right-click Remove worktree.
  deleteBand(item) {
    this.removeWorktree(item.band.path);
  }

  act(action, row, cx) {
    const launch = row.launch;
    action = rowAction(row, action);
    if (action.startsWith("continue:")) {
      this.askContinue(row, action.slice("continue:".length));
      return;
    }
    if (action.startsWith("continue-go:")) {
      const [, mode, ...path] = action.split(":");
      this.continueIn(row, path.join(":"), mode === "archive", cx);
      return;
    }
    if (action.startsWith("editor:")) {
      this.openFolder(openIn(action.slice(7), whereIs(this.model, row.id)?.band.path || row.cwd), cx);
      return;
    }
    if (action === "sleep" || action === "sleep-go") {
      this.sleep(row, cx, action === "sleep-go");
      return;
    }
    if (action === "pin") {
      this.pinRow(row);
      return;
    }
    if (action === "awake") {
      // Herdr's own pin: the sleep timer counts a pinned agent as in view (rail.js inView).
      if (!pinnable(row)) return;
      const on = !row.awake;
      run("terminal.pin", { terminal: row.address, pinned: on });
      this.say(awakeFlash(row.title, on), undefined, cx);
      return;
    }
    if (!actionsFor(row, Boolean(launch)).some((a) => a.id === action)) return;
    if (action === "hide") {
      // Nothing brings a hidden session back, so it asks, as Delete does.
      box(460, 150 + rh(110), { role: "archive-confirm", hide: row.nebula.id, title: row.title });
    } else if (action === "resume") this.show(row, cx);
    else if (action === "rename") box(460, 190, { role: "rename", tab: row.tab, name: row.title === NEW_SESSION ? "" : (row.tabName ?? row.title) });
    else if (action === "archive" && mergeSettings(shared(SETTINGS)).confirmArchive)
      box(460, 150 + rh(110), { role: "archive-confirm", tab: row.tab, title: row.title });
    else if (action === "archive" || action === "unarchive") {
      const c = tabCommand(action, row.tab);
      run(c.name, c.args);
      if (action === "archive") this.say(archivedFlash(row.title), { tab: row.tab, title: row.title }, cx);
      else {
        if (this.undo?.tab === row.tab) this.undo = null;
        this.say(unarchivedFlash(row.title), undefined, cx);
        if (canResume(row)) this.resumeHere(row, cx); // archived sessions sleep: bringing one back resumes it
      }
    } else if (action === "delete") {
      const p = this.deleteProps(row);
      box(520, p.offer ? 460 : 250, { role: "confirm", ...p });
    } else if (action === "relaunch") {
      const root = whereIs(this.model, row.id)?.repo.root;
      this.openLaunch({ prefill: { ...launch, ...(root && root !== OTHER ? { root } : {}) } });
    } else if (action.startsWith("port:")) this.openUrl(portUrl(action.slice(5)), cx);
    else if (action === "folder") this.openFolder(defaultOpen(shared(SETTINGS)?.editor, this.editors, whereIs(this.model, row.id)?.band.path || row.cwd), cx);
    cx.notify();
  }

  // A click in Tree that landed on one of the row's port cells opens that port (views/row.js).
  portClick(row, cx) {
    const down = this.listDown;
    this.listDown = null;
    if (!down || Date.now() - down.at > 1500 || !row.ports?.length || !viewOf(this.view).virtual) return false;
    const port = portAt(row.ports, down.fromRight, PORT_HIT());
    if (!port) return false;
    this.openPort(port, cx);
    return true;
  }

  openFolder(c, cx) {
    if (!c) return;
    cx.spawn(async () => {
      await exec(c.cmd, c.args).catch(() => null);
    });
  }

  // The editors installed on this Mac, for the row menu's Open in items (lib/editors.js).
  findEditors(cx) {
    cx.spawn(async (cx) => {
      const r = await exec("/bin/sh", ["-c", LIST_APPS]).catch(() => null);
      const installed = installedEditors(r?.stdout ?? "");
      this.editors = installed;
      cx.notify();
      // Their app icons for the menu (made once, then kept under the Herdr home).
      const icons = await exec("/bin/sh", ["-c", ICON_SCRIPT, "sh", `${appHome()}/${APP_ICONS}`, ...iconArgs(installed)], { timeout: 20000 }).catch(() => null);
      this.editors = withIcons(installed, icons?.stdout);
      cx.notify();
    });
  }

  openUrl(url, cx) {
    cx.spawn(async () => {
      await exec(window()?.platform === "macos" ? "open" : "xdg-open", [url]).catch(() => null);
    });
  }

  rowMenu(key, _e, cx) {
    const wt = /^(band|vacant|wt):(.+)$/.exec(String(key));
    if (wt) {
      this.worktreeMenu(wt[2], cx);
      return;
    }
    let item = this.byKey.get(key);
    if (item?.type === "sub") item = this.byKey.get(item.parent);
    if (item?.type !== "session") return;
    this.handle.focus();
    this.col = 2;
    this.place(item.key);
    const row = item.row,
      continueTo = continueTargets(this.all, row.id),
      pinned = shared(PINNED) === row.address,
      awake = Boolean(row.awake),
      list = actionsFor({ ...row, editors: this.editors, editor: shared(SETTINGS)?.editor, continueTo, pinned }, Boolean(row.launch));
    const sub = continueItems(continueTo); // the Move to › submenu, shown in the same popup
    const height = 10 + Math.max(list.length * 31 + list.filter((a) => a.sep).length * 9, continueTo.length ? sub.length * 31 + 9 : 0);
    openOverlay({
      mod: "nebula-box",
      kind: "popup",
      at: "pointer",
      width: 270,
      height,
      props: {
        role: "menu",
        id: row.id,
        kind: row.kind,
        archived: row.archived,
        tab: row.tab,
        launch: list.some((a) => a.id === "relaunch"),
        exited: row.exited,
        session: row.session,
        ports: row.ports,
        editors: this.editors,
        continueTo,
        pinned,
        awake,
      },
    });
    cx.notify();
  }

  // Projects mode of Columns: the cursor sits in one column (this.col 0 to 2) and moving it in
  // the project or worktree column selects that item, so the columns to its right follow.
  choose(key) {
    const it = this.byKey.get(key);
    if (!it) return;
    if (it.type === "project") {
      this.cols = { project: it.project.key, worktree: it.project.key === this.cols.project ? this.cols.worktree : null };
    } else if (it.type === "worktree") this.cols = { ...this.cols, worktree: it.worktree.key };
    this.col = COLUMN_TYPES.indexOf(it.type);
    this.place(key);
  }

  enterColumn(col) {
    const sel = this.cols;
    this.choose(col === 0 ? `proj:${sel.project}` : col === 1 ? `wt:${sel.worktree}` : this.pc.sessions[0]?.id);
  }

  columnKey(k, m) {
    const dir = moveStep(k, m.shift);
    if (m.shift && !dir) return false;
    if (dir) {
      const stops = this.items.filter((i) => i.type === COLUMN_TYPES[this.col]).map((i) => i.key);
      this.choose(stepCursor(stops, this.cursor, dir));
    } else if (k === "h" || k === "left") {
      // With one worktree its column is left out: from SESSIONS, h goes to PROJECTS.
      const to = this.col === 2 && this.pc.single ? 0 : this.col - 1;
      if (to >= (this.pc.scoped ? 1 : 0) && to !== this.col) this.enterColumn(this.pc.single && to === 1 ? this.col : to);
    } else if (k === "l" || k === "right" || (k === "enter" && this.col < 2)) {
      if (this.col < 2) this.enterColumn(this.pc.single ? 2 : this.col + 1);
    } else return false;
    return true;
  }

  // After a refresh: keep the cursor in the focused column, on that column's selection.
  fitColumn() {
    this.col = Math.max(this.col, this.pc.scoped ? 1 : 0); // a project tab has no PROJECTS column
    if (this.pc.single && this.col === 1) this.col = 2; // nor a WORKTREES column with one worktree
    if (this.col === 2 && !this.pc.sessions.length) this.col = 1;
    const sel = this.pc.sel;
    const key =
      this.col === 0
        ? `proj:${sel.project}`
        : this.col === 1
          ? `wt:${sel.worktree}`
          : this.byKey.get(this.cursor)?.type === "session"
            ? this.cursor
            : this.pc.sessions[0]?.id;
    this.place(this.byKey.has(key) ? key : null);
  }

  // A key on the board; a move of the cursor then shows the agent under it (after the 150 ms).
  key(e, cx) {
    const before = this.cursor;
    this.onKey(e, cx);
    if (this.cursor !== before && !this.filtering) this.schedulePreview(cx);
  }

  onKey(e, cx) {
    const m = e.modifiers ?? {};
    if (this.filtering) {
      this.filterKey(e.key, cx);
      return;
    }
    if (m.control && !m.alt && !m.platform && e.key === "t") {
      this.askTerminal(cx);
      return;
    }
    if (m.alt && !m.control && !m.platform && (e.key === "up" || e.key === "down")) {
      this.moveSession(e.key === "up" ? -1 : 1, cx);
      return;
    }
    if (m.control || m.alt || m.platform) return;
    if (e.key === "enter" && Date.now() - this.leftAt < 150) return;
    const k = e.key,
      item = this.byKey.get(this.cursor),
      act = rowActionOf(k, m);
    if (k === "escape") {
      this.giveBack(cx);
      return;
    }
    if (this.pc && this.columnKey(k, m)) {
      cx.notify();
      return;
    }
    const u = k === "u" && !m.shift ? uKey(item?.type === "session" ? item.row : null, this.undo) : null;
    const step = moveStep(k, m.shift);
    if (step) {
      this.place(stepCursor(this.stops, this.cursor, step));
      this.reveal(cx, this.cursor);
    } else if (u && u.kind !== "row") this.undoArchive(u, cx);
    else if (act && item?.type === "session") this.act(act, item.row, cx);
    else if (act === "delete" && item?.type === "vacant") this.deleteBand(item);
    else if (act === "delete" && item?.type === "band") this.removeWorktree(item.band.path);
    else if (k === "enter") {
      if (item?.type === "session") this.show(item.row, cx);
      else if (item?.type === "repo") this.toggle(item.repo.root);
      else if (item?.type === "band") this.foldRow(item, false, cx);
    } else if ((k === "left" || k === "right") && ["session", "vacant", "band"].includes(item?.type)) {
      this.foldRow(item, k === "left", cx);
    } else if ((k === "left" || k === "right") && item?.type === "repo") {
      if (k === "left") {
        this.folded.add(item.repo.root);
        this.persistFolds();
      } else this.unfold(item.repo.root);
    } else if (k === "." || k === ",") {
      const id = attentionTarget(
        arrange(this.base, { sort: this.sort, order: this.manualOrder }),
        item?.type === "session" ? item.key : null,
        k === "." ? 1 : -1,
        undefined,
        shared(CLEARED),
      );
      if (id) this.goTo(id, cx);
      else this.say(NOTHING_WAITING, undefined, cx);
    } else if (k === ";") {
      const id = attentionTarget(
        arrange(this.base, { sort: this.sort, order: this.manualOrder }),
        item?.type === "session" ? item.key : null,
        1,
        ["unseen"],
        shared(CLEARED),
      );
      if (id) this.goTo(id, cx);
      else this.say(NOTHING_DONE, undefined, cx);
    } else if (k === "o") {
      this.setSort(cycleOf(SORTS, this.sort, 1), cx);
    } else if (k === "m") {
      if (this.view === "columns") this.setMode(this.colMode === "status" ? "projects" : "status", cx);
    } else if (k === "-" || k === "=") {
      if (this.canFoldAll()) this.foldAll(k === "-");
    } else if (k === "s") {
      if (item?.type === "session") this.pinRow(item.row);
    } else if (k === "*" || (k === "8" && m.shift)) {
      this.toggleStar(item?.worktree?.key ?? (item?.band ?? whereIs(this.model, item?.key)?.band)?.path, cx);
      this.reveal(cx, this.cursor); // it moved: starred worktrees sit on top
    } else if (k === "v") {
      this.setView(cycleOf(VIEW_IDS, this.view, 1), cx);
    } else if (k === "?" || (k === "/" && m.shift)) box(HELP_SIZE.width, HELP_SIZE.height, { role: "help" });
    else if (k === "/") this.openJump();
    else if (k === "f") {
      cx.timer.after(1, () => this.input.focus()); // after this key, so the "f" is not typed into it
      return;
    } else if (k === "p") this.openLaunch();
    else if (k === "t")
      this.openPresets(); // t for templates: e clears Up next, ⇧P relaunches a row
    else if (k === "E" || (k === "e" && m.shift)) this.clear(true, cx);
    else if (k === "e") this.clear(false, cx);
    else if (k === "A" || (k === "a" && m.shift)) this.showArchived = !this.showArchived;
    else {
      const to = tabKey(this.tabRoots, k);
      if (to === null) return;
      setShared(REPO, to);
    }
    cx.notify();
  }

  boardArgs(showArchived) {
    return {
      terminals: terminals(),
      agents: agents(),
      panes: panes(),
      spaces: spaces(),
      repos: this.repos(),
      wt: Object.assign({}, ...Object.values(this.wt)),
      now: Date.now(),
      showArchived,
      showEmpty: this.config().showEmptyWorktrees,
      changeAt: this.changeAt,
      nebula: shownSessions(this.nebula, shared(HIDDEN)).filter((s) => !this.liveClaude().has(s.claude)),
      resumed: shared(RESUMED) ?? {},
      ports: this.ports,
      replies: shared(REPLIES) ?? {},
      subsView: this.subsView,
      starred: this.starred,
    };
  }

  sync() {
    this.takeUi();
    // Settings' Board view changed: show that view.
    const asked = this.config().view;
    if (asked !== this.settingsView) {
      this.settingsView = asked;
      if (asked !== this.view) this.setView(asked);
    }
    const picked = shared(REPO);
    this.all = buildBoard(this.boardArgs(this.showArchived));
    this.trackClosed();
    // Archived sessions hidden: each project ends with a folded "Archived · N" line (lib/viewmodel.js).
    for (const repo of this.all.repos) repo.archivedHidden = this.showArchived ? 0 : (this.archivedCounts[repo.root] ?? 0);
    const now = Date.now();
    this.entering = trackEntering(
      this.entering,
      this.all.repos.flatMap((r) => r.rows.filter((x) => x.kind !== "nebula").map((x) => x.id)),
      now,
    );
    this.enters = reduced() ? new Map() : enterPhase(this.entering, now);
    const stored = shared(OPEN),
      r = syncOpen(stored, this.all, store(), this.seen);
    this.open = r.open ?? [];
    this.seen = r.seen;
    if (r.changed && r.open) this.pendingOpen = r.open; // first run, a gone project, a closed project that needs you; written by watch
    this.base = onlyOpen(this.all, this.open);
    this.tabRoots = this.base.repos.filter((r) => r.root !== OTHER).map((r) => r.root);
    this.tab = tabOf(this.tabRoots, picked);
    this.root = this.tab === ALL ? null : this.tab;
    this.scoped = scopeModel(this.base, this.tab); // the selected tab's part of the open projects: every view draws from it
    this.model = arrange(this.scoped, { filter: this.filter, sort: this.sort, order: this.manualOrder });
    this.waitQueue = waitingRows(this.base, shared(CLEARED)); // across every open project: the one count the card, the status line and ⌘] share
    this.upnext = upNext(this.waitQueue);
    // Coming back to Herdr after a while (the icon bar sets BACK): the stack opens with "While you were away".
    const back = shared(BACK);
    if (back?.at && back.at !== this.backSeen) {
      if (this.backSeen !== undefined && this.waitQueue.length) {
        this.stackOpen = true;
        this.backAway = back.away;
      }
      this.backSeen = back.at;
    }
    if (!this.waitQueue.length) this.closeStack();
    this.waiting = { needs: this.upnext?.needs ?? 0, unseen: this.upnext?.unseen ?? 0 };
    this.pinned = shared(PINNED);
    this.promptLine = this.config().promptLine;
    this.pc = this.view === "columns" && this.colMode === "projects" ? projectColumns(this.model, this.cols, this.root, this.tab !== ALL) : null;
    if (this.pc) this.cols = this.pc.sel;
    this.items = viewOf(this.view).view.items(this.model, this);
    this.byKey = new Map(this.items.map((i) => [i.key, i]));
    this.stops = stopsOf(this.items);
    const at = placeCursor(this.stops, this.cursor, this.index);
    this.cursor = at.id;
    this.index = at.index;
    if (this.pc) this.fitColumn();
    // the agent order ignores the filter: a hidden agent keeps its place
    const shown = agentOrder(
      this.filter ? arrange(this.scoped, { sort: this.sort, order: this.manualOrder }) : this.model,
      this.view,
      this.root,
      this.pc ? { mode: "projects", sel: this.cols } : {},
    );
    const order = [...shown, ...agentOrder(this.all, "tree", null).filter((id) => !shown.includes(id))]; // closed projects' agents follow
    const key = order.join("\n");
    if (key !== this.order) {
      this.order = key;
      setAgentOrder(order);
    }
  }

  // The jump palette (nebula-box, role "jump"): every agent of every project, open or closed.
  openJump() {
    const size = jumpSize();
    openOverlay({ mod: "nebula-box", kind: "dialog", width: size.width, height: size.height, props: { role: "jump" } });
  }

  openPicker() {
    openOverlay({
      mod: "nebula-box",
      kind: "popup",
      at: "pointer",
      width: 320,
      height: pickerHeight(projectList(store()).length),
      props: { role: "projects" },
    });
  }

  // One slim row: the four views as icons, the filter, the sort and New session. Presets (t) and folding are keys.
  header(t) {
    const compact = (this.width ?? 9999) < COMPACT_BELOW;
    return h_flex()
      .h(42)
      .flex_none()
      .items_center()
      .gap(8)
      .pl(20)
      .pr(14)
      .border_b(1)
      .border_color(t.border)
      .child(
        h_flex()
          .flex_none()
          .relative()
          .border_1()
          .border_color(t.border)
          .rounded(6)
          .p(1)
          .bg(t.background)
          // The pill behind the selected icon slides to the one picked (22 px icons, 1 px of padding around them).
          .child(
            animate(
              div()
                .id("view-pill")
                .absolute()
                .top(1)
                .left(
                  1 +
                    22 *
                      Math.max(
                        0,
                        VIEWS.findIndex((v) => v.id === this.view),
                      ),
                )
                .size(22)
                .rounded(4)
                .bg(t.selected),
              (el) => el.spring("left", SPRING),
            ),
          )
          .children(
            VIEWS.map((v) => {
              const on = v.id === this.view;
              return h_flex()
                .id(`view-${v.id}`)
                .size(22)
                .items_center()
                .justify_center()
                .rounded(4)
                .cursor_pointer()
                .text_color(on ? t.foreground : t.muted)
                .when(!on, (el) => el.hover((s) => s.bg(t.hover)))
                .tooltip(`${VIEW_TITLE[v.id]} · v`)
                .on_mouse_down("left", (_e, cx) => {
                  cx.stop_propagation();
                  this.handle.focus();
                  this.setView(v.id, cx);
                })
                .child(svg(`mods/nebula/icons/${v.id}.svg`).size(13).flex_none());
            }),
          ),
      )
      .child(this.filterBox(t))
      .child(this.sortButton(t))
      .child(
        this.headerButton(
          t,
          "new-session",
          "plus",
          "New session",
          shortcutLabel(keys(), window()?.platform === "macos")({ action: "nebula.new", def: "⌘K" }),
          compact,
          () => this.openLaunch(),
        ),
      );
  }

  filterBox(t) {
    return h_flex()
      .id("filter")
      .flex_1()
      .min_w(0)
      .h(24)
      .items_center()
      .gap(6)
      .px(8)
      .rounded(6)
      .border_1()
      .border_color(this.filtering ? t.accent : t.border)
      .bg(t.background)
      .cursor_text()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .child(svg("mods/nebula/icons/search.svg").size(13).flex_none().text_color(t.dim))
      .child(Input.new(this.input).flex_1().min_w(0).h_full().text_size(fs(12)).text_color(t.foreground));
  }

  // One small button that cycles the sort: Urgent (needs you first) or A-Z.
  sortButton(t) {
    return h_flex()
      .id("sort")
      .flex_none()
      .h(24)
      .min_w(rh(54))
      .px(8)
      .items_center()
      .justify_center()
      .rounded(6)
      .border_1()
      .border_color(t.border)
      .bg(t.background)
      .text_size(fs(12))
      .text_color(t.muted)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(`${SORT_TIP[this.sort]} · o`)
      .on_mouse_down("left", (_e, cx) => {
        cx.stop_propagation();
        this.handle.focus();
        this.setSort(cycleOf(SORTS, this.sort, 1), cx);
      })
      .gap(5)
      .child(svg("mods/nebula/icons/arrow-up-down.svg").size(12).flex_none())
      .child(SORT_TITLE[this.sort]);
  }

  // Words joined by " · ": a count in its color (red for needs you, cyan for done), the rest muted. Used by the
  // Up next card's second line and the status line while the terminal has the keys.
  partsRow(t, parts) {
    const tone = { needs: t.ansi1, unseen: t.ansi6, plain: t.muted };
    return h_flex()
      .min_w(0)
      .items_center()
      .gap(6)
      .text_size(fs(12))
      .children(
        parts.flatMap((p, i) => [
          ...(i ? [div().flex_none().text_color(t.dim).child("·")] : []),
          div()
            .flex_none()
            .text_color(tone[p.tone])
            .when(p.tone !== "plain", (el) => el.font_semibold())
            .child(p.text),
        ]),
      );
  }

  // A project's ⌘ digit as the icon bar draws it (pins first, lib/rail.js railOrder), or 0 when it has none.
  railDigit(root) {
    return railOrder(this.open, shared(PINNED_PROJECTS) ?? []).indexOf(root) + 1;
  }

  // Under the toolbar: where you are, so nothing below reads as another workspace's title. A project tab shows its
  // icon, name and ⌘ key; All says All projects (⌘0).
  whereHeader(t) {
    const all = this.tab === ALL,
      repo = all ? null : this.base.repos.find((r) => r.root === this.tab),
      n = all ? 0 : this.railDigit(this.tab);
    if (!all && !repo) return div();
    const face = all
      ? div()
          .size(22)
          .rounded(6)
          .flex()
          .items_center()
          .justify_center()
          .bg(t.raised)
          .child(svg("mods/nebula/icons/layout-grid.svg").size(13).text_color(t.foreground))
      : projectIcon({ icon: iconFor(shared(ICONS) ?? {}, repo.root, repo.name), size: 22 });
    return h_flex()
      .id("where")
      .flex_none()
      .h(rh(38))
      .px(20)
      .gap(10)
      .items_center()
      .border_b(1)
      .border_color(t.border)
      .child(face)
      .child(
        div()
          .flex_1()
          .min_w(0)
          .truncate()
          .text_size(fs(13))
          .font_semibold()
          .text_color(t.foreground)
          .child(all ? "All projects" : repo.name),
      )
      .when(all || (n > 0 && n <= 9), (el) => el.child(div().flex_none().text_size(fs(11)).text_color(t.dim).child(`\u2318${n}`)))
      .when(this.canFoldAll(), (el) => el.child(this.foldButton(t)));
  }

  // Collapse all (-) or, when everything is folded, expand all (=): projects on All, worktrees on a project tab.
  foldButton(t) {
    const folded = allFolded({ folded: this.folded, bands: this.bandsFolded }, this.scoped.repos, this.tab);
    return div()
      .id("fold-all")
      .flex_none()
      .size(22)
      .flex()
      .items_center()
      .justify_center()
      .rounded(6)
      .text_color(t.muted)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(folded ? "Expand all · =" : "Collapse all · -")
      .on_mouse_down("left", (_e, cx) => {
        cx.stop_propagation();
        this.handle.focus();
        this.foldAll(!folded);
        cx.notify();
      })
      .child(svg(`mods/nebula/icons/${folded ? "chevrons-up-down" : "chevrons-down-up"}.svg`).size(14));
  }

  // Docked at the bottom, above the status line: Up next as a stack of cards, across every open project (top is where
  // you are, bottom is what calls you). Collapsed, the top card is the one item
  // that most deserves you (a question first, else the newest finish: its project's icon, title, `project · asks you ·
  // 2m`, what the agent said) with "N more" on it and the edges of the rest peeking under it; either opens the stack.
  // Coming back to Herdr after a while (the icon bar sets shared BACK) opens it with "While you were away". The open
  // stack's × turns Up next off (Settings, Up next stack, turns it back on). Nothing waits: nothing here, no empty box.
  upNextCard(t) {
    const u = this.upnext;
    if (!u || this.config().upNext === false) return null;
    const elsewhere = this.tab !== ALL && u.item.root !== this.tab;
    const label = div()
      .px(2)
      .pb(6)
      .text_size(fs(11))
      .font_semibold()
      .text_color(t.dim)
      .child(elsewhere ? "UP NEXT \u00b7 ELSEWHERE" : "UP NEXT");
    const wrap = v_flex().id("up-next").flex_none().px(20).pt(8).pb(10).border_t(1).border_color(t.border);
    if (this.stackOpen && this.waitQueue.length) {
      const head = this.backAway ? `While you were away · ${awayText(this.backAway)}` : `Waiting on you · ${this.waitQueue.length}`;
      const off = this.stackButton(t, "up-next-off", "×", "Turn Up next off (Settings turns it back on)", (cx) => {
        setShared(SETTINGS, { ...(shared(SETTINGS) ?? {}), upNext: false });
        this.say("Up next is off: Settings, Up next stack, turns it back on", undefined, cx);
      });
      return wrap
        .gap(6)
        .child(
          h_flex()
            .items_center()
            .gap(8)
            .child(div().flex_1().min_w(0).truncate().text_size(fs(12)).font_semibold().text_color(t.muted).child(head))
            .child(this.stackButton(t, "up-next-less", "Show less", "Back to one card", (cx) => this.closeStack(cx)))
            .child(off),
        )
        .child(
          v_flex()
            .id("up-next-list")
            .gap(6)
            .max_h(rh(66) * 4)
            .overflow_y_scrollbar()
            .children(this.waitQueue.map((entry, i) => this.waitCard(t, entry, i === 0))),
        );
    }
    const open = (cx) => {
      this.stackOpen = true;
      cx.notify();
    };
    const peek = (i) =>
      div()
        .mx(14 * i)
        .h(5)
        .rounded_b(6)
        .border_x(1)
        .border_b(1)
        .border_color(t.border)
        .bg(t.raised)
        .opacity(i === 1 ? 0.8 : 0.5);
    return wrap
      .child(label)
      .child(this.waitCard(t, u.item, true, u.more, open))
      .when(u.more > 0, (el) =>
        el.child(
          v_flex()
            .id("up-next-peek")
            .cursor_pointer()
            .tooltip(`Show all ${u.more + 1}`)
            .on_click((_e, cx) => open(cx))
            .child(peek(1))
            .when(u.more > 1, (p) => p.child(peek(2))),
        ),
      );
  }

  // One card of the stack, the top one bigger. A click anywhere on it goes to its agent (the keys stay on the board)
  // and clears the card; its × only clears it (e for the top one). `more` > 0 adds "N more", which runs `open`.
  waitCard(t, entry, top, more = 0, open = null) {
    const u = upNext([entry]),
      { row, root, project } = entry;
    // Another workspace's item says which one: its project name gets that tab's ⌘ key.
    const n = this.railDigit(root);
    if (this.tab !== ALL && root !== this.tab && n > 0 && n <= 9)
      u.subtitle = [{ ...u.subtitle[0], text: `${u.subtitle[0].text} \u2318${n}` }, ...u.subtitle.slice(1)];
    const clear = (cx, quiet = false) => {
      setShared(CLEARED, clearRows(shared(CLEARED), [row], this.liveIds()));
      if (this.waitQueue.length <= 1) this.closeStack(); // the last one: the next arrival starts folded
      if (!quiet) this.say(`Cleared ${row.title}`, undefined, cx);
      cx.notify();
    };
    const go = (cx) => {
      this.handle.focus();
      this.goTo(row.id, cx);
      this.showKeep(row, cx);
      clear(cx, true);
    };
    return h_flex()
      .id(`up-next-${row.id}`)
      .items_start()
      .gap(top ? 12 : 10)
      .py(top ? 11 : 8)
      .pl(top ? 12 : 10)
      .pr(6)
      .rounded(10)
      .border_1()
      .border_color(t.border) // red stays on "asks you", not the whole card
      .bg(t.raised)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => go(cx))
      .child(
        div()
          .mt(2)
          .child(projectIcon({ icon: iconFor(shared(ICONS) ?? {}, root, project), size: top ? 28 : 22 })),
      )
      .child(
        v_flex()
          .flex_1()
          .min_w(0)
          .gap(2)
          .child(
            div()
              .min_w(0)
              .truncate()
              .text_size(fs(top ? 14 : 13))
              .font_semibold()
              .text_color(t.foreground)
              .child(u.title),
          )
          .child(this.partsRow(t, u.subtitle))
          .when(Boolean(u.line), (el) => el.child(div().min_w(0).truncate().text_size(fs(12)).text_color(t.muted).tooltip(u.line).child(u.line))),
      )
      .child(
        h_flex()
          .flex_none()
          .items_center()
          .gap(2)
          .when(more > 0, (el) => el.child(this.stackButton(t, "up-next-more", `${more} more`, `Show all ${more + 1}`, open)))
          .child(this.stackButton(t, `up-next-clear-${row.id}`, "×", top ? "Clear · e" : "Clear", (cx) => clear(cx))),
      );
  }

  // A quiet text button for the stack (×, Show less); its press never reaches the card under it.
  // A quiet text button for the stack with an icon: × is the x icon alone, "N more" gets layers, Show less a chevron.
  stackButton(t, id, text, tip, action) {
    const icon = text === "\u00d7" ? "x" : /more$/.test(text) ? "layers" : /^Show less/.test(text) ? "chevron-up" : null;
    return h_flex()
      .id(id)
      .flex_none()
      .items_center()
      .gap(4)
      .px(6)
      .py(2)
      .rounded(5)
      .text_size(fs(11))
      .text_color(t.muted)
      .cursor_pointer()
      .tooltip(tip)
      .hover((s) => s.text_color(t.foreground).bg(t.hover))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        action(cx);
      })
      .when(Boolean(icon), (el) =>
        el.child(
          svg(`mods/nebula/icons/${icon}.svg`)
            .size(icon === "x" ? 13 : 12)
            .flex_none(),
        ),
      )
      .when(icon !== "x", (el) => el.child(text));
  }

  // Back to one card: the stack folds and forgets "While you were away".
  closeStack(cx) {
    this.stackOpen = false;
    this.backAway = null;
    cx?.notify();
  }

  // At the left of the status line: KEYS (accent) while the board has the keyboard, so a stray letter is never a
  // surprise (Esc gives them back), FILTER while the filter field has them, else a dim TERMINAL.
  keyCap(t, ctx, label) {
    const mine = ctx === "filter" || this.has;
    return h_flex()
      .id("keys-chip")
      .flex_none()
      .h(rh(20))
      .px(6)
      .mr(10)
      .items_center()
      .rounded(4)
      .border_1()
      .border_color(mine ? t.accent : t.border)
      .text_size(fs(11))
      .font_semibold()
      .text_color(mine ? t.accent : t.dim)
      .tooltip(
        mine
          ? "The board has the keys. Esc hands them back to the terminal."
          : `The terminal has the keys. Click the board, or ${label({ action: "nebula.keys", def: "⌃`" })}, to give them to the board.`,
      )
      .child(ctx === "filter" ? "FILTER" : this.has ? "KEYS" : "TERMINAL");
  }

  // The bottom strip: what the last action did (a few seconds); else, while the terminal has the keys, what
  // waits and the keys to go there; else the hints for where you are (four and "? more").
  statusLine(t) {
    const said = liveFlash(this.flash),
      item = this.byKey.get(this.cursor);
    const label = shortcutLabel(keys(), window()?.platform === "macos");
    const ctx = hintContext({ has: this.has, filtering: this.filtering, item, pc: this.pc, col: this.col });
    const text = (color, s) => div().min_w(0).truncate().text_color(color).child(s);
    let body;
    if (said) body = text(t.foreground, said.text);
    else if (ctx === "away") body = this.partsRow(t, awayParts(this.waiting, label));
    else {
      const pairs = hintPairs(ctx, {
        preview: this.config().preview,
        deletable: ["vacant", "band"].includes(item?.type) && Boolean(item.band.deletable),
      });
      body = text(t.muted, hintLine(pairs, label));
    }
    return h_flex()
      .id("status-line")
      .flex_none()
      .h(rh(26))
      .px(20)
      .items_center()
      .border_t(1)
      .border_color(t.border)
      .text_size(fs(12))
      .child(this.keyCap(t, ctx, label))
      .child(body);
  }

  canFoldAll() {
    return this.view !== "columns" && this.scoped.repos.length > 0;
  }

  headerButton(t, id, icon, label, hint, compact, action) {
    return h_flex()
      .id(id)
      .h(24)
      .items_center()
      .gap(7)
      .pl(10)
      .pr(6)
      .border_1()
      .border_color(t.border)
      .rounded(6)
      .bg(t.raised)
      .text_size(fs(12))
      .text_color(t.foreground)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => action())
      .when(compact, (el) => el.tooltip(label))
      .child(svg(`mods/nebula/icons/${icon}.svg`).size(13).flex_none())
      .when(!compact, (el) => el.child(div().child(label)))
      .child(div().px(4).border_1().border_color(t.selected).rounded(3).text_size(fs(11)).text_color(t.muted).child(hint));
  }

  // No project to show: a centered empty state when there is nothing else to list, or a
  // slim banner above the stray sessions (the Other group) when there is. With projects in the
  // store but none open, it offers the picker instead of adding.
  noProjects(t, alone, listed) {
    const action = (id, text, kind, role, w, h) =>
      h_flex()
        .id(id)
        .h(30)
        .px(14)
        .items_center()
        .rounded(6)
        .border_1()
        .text_size(fs(12))
        .cursor_pointer()
        .border_color(kind === "primary" ? t.solid : t.border)
        .bg(kind === "primary" ? t.solid : t.raised)
        .text_color(kind === "primary" ? t.solid_foreground : t.foreground)
        .hover((s) => s.opacity(0.88))
        .on_click(() => (role ? box(w, h, { role }) : this.openPicker()))
        .child(text);
    const buttons = listed
      ? h_flex()
          .gap(8)
          .flex_none()
          .child(action("empty-open", "Open a project", "primary", null))
      : h_flex()
          .gap(8)
          .flex_none()
          .when(this.hasNebula, (el) => el.child(action("empty-import", "Import from nebula", "primary", "import", 520, 490)))
          .child(action("empty-add", "Add a project", this.hasNebula ? "plain" : "primary", "add", 460, 240));
    if (!alone) {
      return h_flex()
        .id("board-banner")
        .flex_none()
        .mx(12)
        .mt(10)
        .px(14)
        .py(10)
        .gap(12)
        .items_center()
        .rounded(10)
        .border_1()
        .border_color(t.border)
        .bg(t.raised)
        .child(
          div()
            .flex_1()
            .min_w(0)
            .truncate()
            .text_size(fs(12))
            .text_color(t.muted)
            .child(listed ? "No project open" : "No projects yet"),
        )
        .child(buttons);
    }
    return v_flex()
      .id("board-empty")
      .flex_1()
      .items_center()
      .justify_center()
      .gap(14)
      .child(
        div()
          .text_size(fs(13))
          .text_color(t.muted)
          .child(listed ? "No project open" : "No projects yet"),
      )
      .child(buttons);
  }

  render() {
    setTextScale(settings(), mergeSettings(shared(SETTINGS)).textSize);
    setReduceMotion(this.config().reduceMotion);
    const t = theme();
    this.sync();
    return v_flex()
      .id("board")
      .track_focus(this.handle)
      .size_full()
      .bg(t.chrome)
      .text_size(fs(13))
      .text_color(t.muted)
      .on_size_change((size, cx) => {
        const was = this.width;
        this.width = Math.round(size.width);
        if (was !== this.width) cx.notify(); // the compact header depends on the width
      })
      .border_r(1)
      .border_color(this.has ? t.accent : t.chrome)
      .on_mouse_down("left", (e) => {
        this.shift = Boolean(e.modifiers?.shift);
        this.handle.focus();
      })
      .on_mouse_move((e, cx) => {
        const d = this.drag;
        if (!d || d.moved) return;
        if (Math.abs((e.position?.x ?? 0) - d.x) + Math.abs((e.position?.y ?? 0) - d.y) > 8) {
          d.moved = true;
          this.say("Drop on another worktree to continue the session there", undefined, cx);
        }
      })
      .on_mouse_up("left", () => {
        this.drag = null; // a drop target, if any, ran first
      })
      .on_key_down((e, cx) => this.key(e, cx))
      .child(this.header(t))
      .when(this.base.repos.length > 0 && this.open.length > 0, (el) => el.child(this.whereHeader(t)))
      .when(!this.base.repos.length || !this.open.length, (el) => el.child(this.noProjects(t, !this.base.repos.length, projectList(store()).length > 0)))
      .when(this.base.repos.length > 0, (el) => el.child(v_flex().flex_1().min_h(0).child(viewOf(this.view).view.body(this, t))))
      .when(this.base.repos.length > 0 && this.open.length > 0 && Boolean(this.upnext) && this.config().upNext !== false, (el) => el.child(this.upNextCard(t)))
      .child(this.statusLine(t));
  }
}
