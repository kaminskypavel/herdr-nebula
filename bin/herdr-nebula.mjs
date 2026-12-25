#!/usr/bin/env node
// herdr-nebula: the command behind the nebula board's prompt hook, session titles and hook
// installation. Dependency-free. Usage:
//   herdr-nebula title <3-4 Title Case words>   the agent names its own tab, only while unnamed
//   herdr-nebula hook prompt claude|codex       the UserPromptSubmit hook (stdin: the hook JSON)
//   herdr-nebula hook subagent claude start|stop  the SubagentStart / SubagentStop hooks (stdin: the hook JSON)
//   herdr-nebula recap <app>:<id>               print a conversation's last prompt and reply (a sleeping agent's shell)
//   herdr-nebula worktree [<branch>] [--base <ref>]  move this agent's session into a worktree once its turn ends
//   herdr-nebula install-hooks                  merge the hooks into Claude and Codex settings
//   herdr-nebula window                         open a second Herdr window on the same core
//   herdr-nebula update [--check [--json]]      pull the latest herdr-nebula and reinstall (or only report)
// The hook prints nothing and exits 0 on every path that is not a reply to the agent.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { ASLEEP, AUTOTITLE, CLAUDETITLE, LAUNCHNAME, MOVE, PROMPT, SESSION, tabFromWhere } from "../mods/nebula/lib/labels.js";
import { branchOk, worktreePlan } from "../mods/nebula/lib/move.js";
import { transcriptTail, recap, sessionOf, ASLEEP_FOOTER } from "../mods/nebula/lib/reply.js";
import { nextSession } from "../mods/nebula/lib/resume.js";
import { SETTINGS } from "../mods/nebula/lib/shared.js";
import { SUB_PREFIX } from "../mods/nebula/lib/subagents.js";
import { parseCheck, updateState, notesSince, notesOf } from "../mods/nebula/lib/update.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOKS_DIR = path.join(HERE, "..", "hooks");

// The hook must answer well inside Claude's 5 second limit: every child call shares one budget. Tests raise it
// (HERDR_NEBULA_BUDGET_MS): under a full parallel test run, process start-up alone can use 1.8 s.
const BUDGET_MS = Number(process.env.HERDR_NEBULA_BUDGET_MS) || 1800;
let deadline = Date.now() + BUDGET_MS;
function run(cmd, args, env = process.env) {
  const left = deadline - Date.now();
  if (left <= 0) throw new Error("out of time");
  return execFileSync(cmd, args, { encoding: "utf8", timeout: left, env, stdio: ["ignore", "pipe", "ignore"] });
}

const hcLabels = (term) => JSON.parse(run("hc", ["get", term, "--json"])).labels ?? {};
const setLabel = (term, key, value) => run("hc", ["label", term, `${key}=${value}`]);

// The tab with this id, as { name, named }. `herdr-app ls` does not say whether a tab was
// named; an unnamed tab shows its position ("2"), so that is the test.
// ponytail: a tab the user names with its own position number reads as unnamed.
// Asks each Herdr window in turn (appHomes): the first whose app has the tab is the one renamed.
let tabHome = null;
function findTab(id) {
  for (const home of appHomes()) {
    let spaces;
    try {
      spaces = JSON.parse(run("herdr-app", ["ls"], { ...process.env, HERDR_APP_HOME: home })).spaces ?? [];
    } catch {
      continue; // that window is closed
    }
    for (const space of spaces) {
      const i = (space.tabs ?? []).findIndex((t) => t.id === id);
      if (i >= 0) {
        tabHome = home;
        const name = String(space.tabs[i].name ?? "");
        return { name, named: name !== String(i + 1) };
      }
    }
  }
  // Herdr 0.1.16's `herdr-app ls` prints null: the core still knows the tab's name (hc ls --json, "space / tab").
  try {
    const t = (JSON.parse(run("hc", ["ls", "--json", "--label", `herdr.tab=${id}`])).terminals ?? [])[0];
    return tabFromWhere(t?.where);
  } catch {
    return null;
  }
}
const renameTab = (id, name) => run("herdr-app", ["do", "tab.rename", JSON.stringify({ id, name })], { ...process.env, HERDR_APP_HOME: tabHome ?? appHome() });

// The Herdr homes to ask: HERDR_APP_HOME when set, else ~/.config/herdr-app and its siblings with a socket
// (herdr-app-2 is the second window `herdr-nebula window` makes). Terminals do not say which window shows
// them, and a closed window's socket file can stay behind, so findTab tries each. None with a socket: the default.
function appHomes() {
  if (process.env.HERDR_APP_HOME) return [process.env.HERDR_APP_HOME];
  const base = path.join(os.homedir(), ".config");
  let names = [];
  try {
    names = fs.readdirSync(base).filter((n) => /^herdr-app(-\d+)?$/.test(n));
  } catch {}
  const live = names
    .sort()
    .map((n) => path.join(base, n))
    .filter((h) => fs.existsSync(path.join(h, "herdr-app.sock")));
  return live.length ? live : [appHome()];
}

const clean = (s) =>
  String(s)
    .replace(/[\p{Cc}]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");

const sanitizeTitle = (s) => Array.from(clean(s)).slice(0, 60).join("").trimEnd();

const INJECTED = ["[nebula]", "[herdr-nebula]", "[Cross-session idle notice]", "<cross-session-message", "<task-notification", "<agent-message"];
const MAX_PROMPT = 200;

function condense(raw) {
  const text = clean(raw ?? "");
  if (!text || INJECTED.some((p) => text.startsWith(p))) return null;
  const chars = Array.from(text);
  return chars.length > MAX_PROMPT ? `${chars.slice(0, MAX_PROMPT - 1).join("")}…` : text;
}

export const TITLE_INSTRUCTION =
  "[herdr-nebula] Before addressing the user's request, run this shell command exactly once:\n\n  herdr-nebula title <title>\n\nReplace <title> with 3-4 Title Case words describing the user's request, unquoted (example: herdr-nebula title Fix Login Redirect). If it reports the session is already titled, accept that and move on. Then continue with the request. Don't mention the rename to the user.";

const appHome = () => process.env.HERDR_APP_HOME || path.join(os.homedir(), ".config", "herdr-app");

function autoTitleOn() {
  try {
    const shared = JSON.parse(fs.readFileSync(path.join(appHome(), "shared.json"), "utf8"));
    return shared?.[SETTINGS]?.autoTitle !== false;
  } catch {
    return true;
  }
}

// The title Claude holds for the session (`/rename`), from the file it keeps beside the transcript.
function claudeTitle(input) {
  if (!input.transcript_path || !input.session_id) return "";
  try {
    const file = path.join(path.dirname(input.transcript_path), input.session_id, "custom-title.json");
    return sanitizeTitle(JSON.parse(fs.readFileSync(file, "utf8")).customTitle ?? "");
  } catch {
    return "";
  }
}

// Antigravity's (agy) PreInvocation hook runs before every model call of a turn (invocationNum 0 is the turn's start)
// with camelCase fields, and reads its stdout strictly as JSON: it always gets {} back. It labels the terminal like the
// others (prompt, conversation id, end of a sleep); the auto-title is Claude's and Codex's only.
function hookAgy() {
  let input = {};
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {}
  try {
    if (process.env.HC_TERMINAL_ID && !input.invocationNum) hookPrompt("antigravity", { prompt: input.lastUserInput, session_id: input.conversationId });
  } finally {
    process.stdout.write("{}");
  }
}

function hookPrompt(app, given = null) {
  const term = process.env.HC_TERMINAL_ID;
  if (!term) return;
  let input = given ?? {};
  if (!given)
    try {
      input = JSON.parse(fs.readFileSync(0, "utf8"));
    } catch {}
  if (input.agent_id) return;

  const labels = hcLabels(term);
  const tabId = labels["herdr.tab"];
  const prompt = condense(input.prompt);
  // One call for every label this prompt changes: the last prompt, the CLI's conversation id (so
  // the board can resume it after an exit, a crash or a reboot; lib/resume.js) and the end of a sleep.
  const pairs = [];
  if (prompt && prompt !== labels[PROMPT]) pairs.push(`${PROMPT}=${prompt}`);
  const session = nextSession(app, labels[SESSION], input.session_id);
  if (session) pairs.push(`${SESSION}=${session}`);
  if (labels[ASLEEP]) pairs.push(`${ASLEEP}=`);
  if (pairs.length) run("hc", ["label", term, ...pairs]);
  if (app === "antigravity") return;
  const auto = autoTitleOn();
  if (app === "codex" && !auto) return;

  let tab = tabId ? findTab(tabId) : null;
  if (!tab) return;
  // A name the board gave the tab from the task at launch is a placeholder: the tab counts as unnamed.
  if (tab.named && labels[LAUNCHNAME] && tab.name === labels[LAUNCHNAME]) tab = { ...tab, named: false };

  let held = labels[CLAUDETITLE] ?? "";
  if (app === "claude") {
    const theirs = claudeTitle(input);
    if (theirs && theirs !== held && (!tab.named || held)) {
      if (tab.name !== theirs) renameTab(tabId, theirs);
      tab = { name: theirs, named: true };
      setLabel(term, CLAUDETITLE, theirs);
      held = theirs;
    }
  }

  const out = {};
  if (!tab.named && auto) {
    out.additionalContext = TITLE_INSTRUCTION;
  } else if (app === "claude" && tab.named && tab.name !== held) {
    out.sessionTitle = tab.name;
    setLabel(term, CLAUDETITLE, tab.name);
  }
  if (Object.keys(out).length) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", ...out } }));
}

// Claude Code's SubagentStart / SubagentStop hooks. Documented stdin fields (code.claude.com
// /docs/en/hooks): session_id, transcript_path, cwd, hook_event_name, agent_id, agent_type
// (SubagentStop adds agent_transcript_path, last_assistant_message). The payload has no
// description or model, so those come from the sub-agent's meta file that Claude Code keeps
// beside the transcript: <dir of transcript_path>/<session_id>/subagents/agent-<id>.meta.json
// with { agentType, description, model? }. Start labels the terminal (see lib/subagents.js
// for the label format); stop removes the label.
// Claude Code writes that file only after this hook returns (35 ms after it read, measured 2026-12-19), so waiting
// here cannot work: start labels the type at once and leaves a detached `describe` behind to add the rest.
// The effort is in no hook or meta file, only on each reply in the sub-agent's own transcript (agent-<id>.jsonl beside
// the meta file), with the exact model. The first reply lands 2.4 s after the start, 6.4 s at most (343 sub-agents,
// measured 2026-12-22).
const MODEL = /(opus|sonnet|haiku|fable)(?:-(\d{1,2})(?:-(\d{1,2}))?(?!\d))?/i;
const META_WAIT_MS = 3000;
const REPLY_WAIT_MS = 15000;

// "claude-opus-5-6" -> "opus 5.6", "sonnet" -> "sonnet"; "inherit" (its parent's) says nothing yet.
function modelName(id) {
  const m = MODEL.exec(id);
  if (m) return [m[1].toLowerCase(), [m[2], m[3]].filter(Boolean).join(".")].filter(Boolean).join(" ");
  return id === "inherit" ? "" : clean(id).slice(0, 40);
}

function metaFile(input, id) {
  if (!input.transcript_path || !input.session_id) return "";
  return path.join(path.dirname(input.transcript_path), input.session_id, "subagents", `agent-${id.replace(/^agent-/, "")}.meta.json`);
}

function readMeta(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) ?? {};
  } catch {
    return {};
  }
}

// What the sub-agent's first reply says it runs on: { model, effort }, or null before that reply.
function ranOn(transcript) {
  let text = "";
  try {
    text = fs.readFileSync(transcript, "utf8");
  } catch {}
  for (const line of text.split("\n")) {
    if (!line.includes('"effort":')) continue;
    try {
      const d = JSON.parse(line);
      if (d.type === "assistant" && typeof d.effort === "string")
        return { model: modelName(String(d.message?.model ?? "")), effort: clean(d.effort).slice(0, 12) };
    } catch {} // a line still being written
  }
  return null;
}

// `read`'s first truthy value, tried every `every` ms for `ms`; else its last.
async function poll(ms, every, read) {
  for (const until = Date.now() + ms; ; await sleep(every)) {
    const v = read();
    if (v || Date.now() >= until) return v;
  }
}

function described(meta) {
  return {
    desc: Array.from(clean(meta.description ?? ""))
      .slice(0, 120)
      .join(""),
    model: modelName(String(meta.model ?? "")),
  };
}

// A sub-agent that stops while `describe` is between reading its label and writing it back would get the label again,
// for good: the stop hook leaves this mark before it clears the label, and `describe` looks for it after its write.
const stoppedMark = (key) => path.join(os.tmpdir(), "herdr-nebula-stopped", key);
function markStopped(key) {
  try {
    fs.mkdirSync(path.dirname(stoppedMark(key)), { recursive: true });
    fs.writeFileSync(stoppedMark(key), "");
  } catch {}
}

// Adds `more` to a running sub-agent's label. A label already gone (the sub-agent stopped) stays gone: false.
function addToLabel(term, key, more) {
  deadline = Date.now() + BUDGET_MS;
  const label = hcLabels(term)[key];
  if (!label) return false;
  setLabel(term, key, JSON.stringify({ ...JSON.parse(label), ...more }));
  if (!fs.existsSync(stoppedMark(key))) return true;
  setLabel(term, key, "");
  return false;
}

// Completes a running sub-agent's label: its description and model once the meta file is there, then its effort and
// exact model once it has replied.
async function describeSubagent(key, file) {
  const term = process.env.HC_TERMINAL_ID;
  if (!term || !key?.startsWith(SUB_PREFIX) || !file) return;
  const meta = await poll(META_WAIT_MS, 50, () => {
    const m = readMeta(file);
    return m.description ? m : null;
  });
  if (!meta || !addToLabel(term, key, described(meta))) return;
  const on = await poll(REPLY_WAIT_MS, 250, () => ranOn(file.replace(/\.meta\.json$/, ".jsonl")));
  if (on) addToLabel(term, key, { effort: on.effort, ...(on.model && { model: on.model }) });
}

function hookSubagent(phase) {
  const term = process.env.HC_TERMINAL_ID;
  if (!term) return;
  let input = {};
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {}
  const id = String(input.agent_id ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!id) return;
  const key = SUB_PREFIX + id;
  if (phase === "stop") {
    markStopped(key);
    setLabel(term, key, "");
    return;
  }
  const file = metaFile(input, id),
    meta = readMeta(file);
  fs.rmSync(stoppedMark(key), { force: true }); // a sub-agent can be started again
  setLabel(term, key, JSON.stringify({ type: clean(input.agent_type ?? meta.agentType ?? "").slice(0, 60), ...described(meta), at: Date.now() }));
  if (file)
    spawn(process.execPath, [fileURLToPath(import.meta.url), "hook", "subagent", "claude", "describe", key, file], { detached: true, stdio: "ignore" }).unref();
}

function title(words) {
  const term = process.env.HC_TERMINAL_ID;
  const name = sanitizeTitle(words.join(" "));
  if (!name) {
    console.error("usage: herdr-nebula title <3-4 Title Case words>");
    process.exitCode = 2;
    return;
  }
  if (!term) {
    console.log("Not inside a Herdr terminal, nothing renamed.");
    return;
  }
  deadline = Date.now() + 10000;
  const labels = hcLabels(term);
  const tabId = labels["herdr.tab"];
  const tab = tabId ? findTab(tabId) : null;
  if (!tab) {
    console.log("Could not find this session's tab, nothing renamed.");
    return;
  }
  if (tab.named && tab.name !== (labels[AUTOTITLE] ?? "") && tab.name !== (labels[LAUNCHNAME] ?? "")) {
    console.log(`Session is already titled "${tab.name}". Leave it.`);
    return;
  }
  setLabel(term, AUTOTITLE, name);
  renameTab(tabId, name);
  console.log(`Session titled "${name}".`);
}

const readTemplate = (file) => JSON.parse(fs.readFileSync(path.join(HOOKS_DIR, file), "utf8"));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Older installs wrote untagged groups, so a group whose every hook runs `herdr-nebula hook` is ours too.
const ours = (h) => typeof h?.command === "string" && /\bherdr-nebula hook /.test(h.command);
const managed = (g) => g && typeof g === "object" && (g._herdrNebulaManaged === true || (Array.isArray(g.hooks) && g.hooks.length > 0 && g.hooks.every(ours)));

function merge(settings, template) {
  const next = structuredClone(settings);
  for (const [event, groups] of Object.entries(template.hooks ?? {})) {
    next.hooks ??= {};
    next.hooks[event] ??= [];
    if (!Array.isArray(next.hooks[event])) throw new Error(`hooks.${event} is not a list`);
    const list = next.hooks[event];
    const at = list.findIndex(managed);
    const rest = list.filter((g) => !managed(g));
    rest.splice(at < 0 ? rest.length : at, 0, ...groups);
    next.hooks[event] = rest;
  }
  for (const rule of template.permissions?.allow ?? []) {
    next.permissions ??= {};
    next.permissions.allow ??= [];
    const allow = next.permissions.allow;
    if (!Array.isArray(allow)) throw new Error("permissions.allow is not a list");
    if (!allow.includes(rule)) allow.push(rule);
  }
  return next;
}

// Antigravity keeps hooks as named groups ({ "<name>": { "<Event>": [...] } }): ours is the group herdr-nebula.
const mergeNamed = (settings, template) => ({ ...settings, ...template });

function installOne(label, file, templateFile, mergeWith = merge) {
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) {
    console.log(`${label}: ${dir} not found, skipped.`);
    return true;
  }
  const { _comment, ...template } = readTemplate(templateFile);
  const exists = fs.existsSync(file);
  let current = {};
  if (exists) {
    try {
      current = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (e) {
      console.error(`${label}: ${file} is not valid JSON (${e.message}). Nothing changed.`);
      return false;
    }
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      console.error(`${label}: ${file} is not a JSON object. Nothing changed.`);
      return false;
    }
  }
  let next;
  try {
    next = mergeWith(current, template);
  } catch (e) {
    console.error(`${label}: ${file}: ${e.message}. Nothing changed.`);
    return false;
  }
  if (same(next, current)) {
    console.log(`${label}: already installed in ${file}.`);
    return true;
  }
  const real = exists ? fs.realpathSync(file) : file;
  if (exists) {
    const backup = `${file}.${new Date().toISOString().replace(/[:.]/g, "-")}.bak`;
    fs.copyFileSync(real, backup);
    console.log(`${label}: backed up to ${backup}`);
  }
  // Keep the file's permission bits (settings.json holds API tokens); a new file starts private.
  const mode = exists ? fs.statSync(real).mode & 0o777 : 0o600;
  const tmp = `${real}.herdr-nebula.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, { mode });
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, real);
  const events = template.hooks ?? Object.assign({}, ...Object.values(template));
  const added = [...Object.keys(events).map((e) => `${e} hook`), ...(template.permissions?.allow ?? []).map((r) => `allow rule ${r}`)];
  console.log(`${label}: updated ${file} (${added.join(", ")}).`);
  return true;
}

// Run by the agent (mods/nebula/lib/harness.js WORKTREE_NOTE asks Claude to): creates the worktree with plain git, or
// reuses the one that has the branch, and marks this terminal; the rail moves the session there once the turn ends.
function worktree(args) {
  const term = process.env.HC_TERMINAL_ID;
  if (!term) throw new Error("not in a Herdr terminal: run it from the agent's own shell");
  let branch = null,
    base = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--base") base = args[++i];
    else branch ??= args[i];
  }
  branch ??= `task-${Date.now().toString(36).slice(-5)}`;
  if (!branchOk(branch)) throw new Error(`not a branch name: ${branch}`);
  const git = (...a) => execFileSync("git", a, { encoding: "utf8", timeout: 300000, stdio: ["ignore", "pipe", "pipe"] }).trim();
  const root = path.dirname(git("rev-parse", "--path-format=absolute", "--git-common-dir"));
  const exists = spawnSync("git", ["-C", root, "show-ref", "--verify", "--quiet", `refs/heads/${branch}`]).status === 0;
  const plan = worktreePlan(git("-C", root, "worktree", "list", "--porcelain"), { root, branch, exists, start: git("rev-parse", base ?? "HEAD") });
  if (plan.args) git("-C", root, ...plan.args);
  execFileSync("hc", ["label", term, `${MOVE}=${plan.path}`], { stdio: "ignore", timeout: 10000 });
  console.log(`${plan.args ? "Created" : "Reusing"} ${plan.path} (branch ${branch}). This session moves into it when this turn ends: end your turn now.`);
}

// Printed into a sleeping agent's shell by the board (mods/nebula/sleeper.js): the last exchange faded (SGR 2), so it
// reads as a screen put away, then the footer at full strength, always (the board looks for it).
function printRecap(label) {
  const s = sessionOf(label);
  const r = s && spawnSync("/bin/sh", ["-c", transcriptTail(8000000)[s.app], "sh", s.id], { encoding: "utf8", timeout: 5000, maxBuffer: 1 << 24 });
  const text = r && recap(r.stdout);
  console.log(`${text ? `\x1b[2m${text}\x1b[22m\n\n` : ""}${ASLEEP_FOOTER}`);
}

function installHooks() {
  const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  const codexDir = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const agyDir = path.join(os.homedir(), ".gemini", "config");
  const ok = [
    installOne("Claude", path.join(claudeDir, "settings.json"), "claude.json"),
    installOne("Codex", path.join(codexDir, "hooks.json"), "codex.json"),
    installOne("Antigravity", path.join(agyDir, "hooks.json"), "antigravity.json", mergeNamed),
  ];
  if (!ok.every(Boolean)) process.exitCode = 1;
}

// A second Herdr window: another app instance with its own home and app id, on the same
// herdr-core, so it shows the same agents with its own board, tabs and focus. The home
// follows the main one (one-way copy on every run). Env overrides, for tests:
//   HERDR_NEBULA_WINDOW_HOME  the second home    HERDR_NEBULA_WINDOW_APP  the app binary
//   HERDR_NEBULA_WINDOW_DRY=1 print the launch command instead of running it
const MAIN_HOME = path.join(os.homedir(), ".config", "herdr-app");
const WINDOW_ID = "dev.herdr.app2";
const WINDOW_DIRS = ["layouts", "mods", "themes", "icons"];
const WINDOW_FILES = ["keys.json", "settings.json"];

function appBinary() {
  if (process.env.HERDR_NEBULA_WINDOW_APP) return process.env.HERDR_NEBULA_WINDOW_APP;
  const home = os.homedir();
  const guesses = [path.join(home, "Applications/Herdr.app/Contents/MacOS/Herdr"), "/Applications/Herdr.app/Contents/MacOS/Herdr"];
  for (const dir of (process.env.PATH ?? "").split(path.delimiter).concat(path.join(home, ".local", "bin"))) {
    if (dir) guesses.push(path.join(dir, "herdr-app"));
  }
  for (const g of guesses) {
    try {
      return fs.realpathSync(g);
    } catch {}
  }
  return null;
}

// Copy only what changed (mods is ~20 MB), following symlinks.
const changed = (src, dest) => {
  try {
    const a = fs.statSync(src),
      b = fs.statSync(dest);
    return a.isDirectory() || a.size !== b.size || a.mtimeMs > b.mtimeMs;
  } catch {
    return true;
  }
};

function syncWindowHome(home2) {
  if (!fs.existsSync(MAIN_HOME)) throw new Error(`${MAIN_HOME} not found, is Herdr set up?`);
  fs.mkdirSync(home2, { recursive: true });
  for (const d of WINDOW_DIRS) {
    if (fs.existsSync(path.join(MAIN_HOME, d)))
      fs.cpSync(path.join(MAIN_HOME, d), path.join(home2, d), { recursive: true, dereference: true, filter: (s, t) => changed(s, t) });
  }
  for (const f of WINDOW_FILES) {
    if (fs.existsSync(path.join(MAIN_HOME, f))) fs.copyFileSync(path.join(MAIN_HOME, f), path.join(home2, f));
  }
  const shared = path.join(home2, "shared.json");
  if (!fs.existsSync(shared) && fs.existsSync(path.join(MAIN_HOME, "shared.json"))) fs.copyFileSync(path.join(MAIN_HOME, "shared.json"), shared);
}

function openWindow() {
  const home2 = process.env.HERDR_NEBULA_WINDOW_HOME || path.join(os.homedir(), ".config", "herdr-app-2");
  const app = appBinary();
  if (!app || !fs.existsSync(app)) {
    console.error("herdr-nebula: Herdr app not found (looked in ~/Applications, /Applications and for herdr-app on PATH).");
    process.exitCode = 1;
    return;
  }
  syncWindowHome(home2);
  const env = { ...process.env, HERDR_APP_HOME: home2 };
  const up = spawnSync(app, ["status"], { env, stdio: "ignore", timeout: 3000 });
  if (up.status === 0) {
    console.log("Second window is already open.");
    return;
  }
  // Nothing answers, so a leftover socket file is stale and would block the new window.
  fs.rmSync(path.join(home2, "herdr-app.sock"), { force: true });
  const home = os.homedir();
  const vars = [
    `HOME=${home}`,
    `USER=${os.userInfo().username}`,
    `LOGNAME=${os.userInfo().username}`,
    `SHELL=${process.env.SHELL || "/bin/zsh"}`,
    `LANG=${process.env.LANG || "en_US.UTF-8"}`,
    `TERM=${process.env.TERM || "xterm-256color"}`,
    `PATH=${home}/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`,
    `HERDR_APP_HOME=${home2}`,
    `HERDR_APP_ID=${WINDOW_ID}`,
  ];
  // A clean environment: whatever launched this (a Claude Code session) must not leak into every terminal the window opens.
  if (process.env.HERDR_NEBULA_WINDOW_DRY === "1") {
    console.log(["env", "-i", ...vars, app].join(" "));
    return;
  }
  spawn("env", ["-i", ...vars, app], { detached: true, stdio: "ignore" }).unref();
  console.log("Opened a second window.");
}

// The copy of herdr-nebula this command belongs to (the one-line installer's ~/.local/share/herdr-nebula,
// or a developer checkout), and what GitHub's main has that it does not (lib/update.js).
const REPO = path.join(HERE, "..");
const git = (args, timeout = 20000) => execFileSync("git", ["-C", REPO, ...args], { encoding: "utf8", timeout, stdio: ["ignore", "pipe", "pipe"] });
function checkReport() {
  git(["fetch", "--quiet", "--tags", "origin", "main"], 30000);
  const report = parseCheck({
    counts: git(["rev-list", "--left-right", "--count", "origin/main...HEAD"]),
    status: git(["status", "--porcelain", "--untracked-files=no"]),
    branch: git(["rev-parse", "--abbrev-ref", "HEAD"]),
    head: git(["rev-parse", "--short", "HEAD"]),
    latest: git(["rev-parse", "--short", "origin/main"]),
    version: git(["describe", "--tags", "--always"]),
    log: git(["log", "--format=%s", "-n", "20", "HEAD..origin/main"]),
  });
  // The release notes: what origin/main's CHANGELOG has past the installed version, and the installed one's own.
  const quiet = (args) => {
    try {
      return git(args).trim();
    } catch {
      return "";
    }
  };
  const remoteLog = quiet(["show", "origin/main:CHANGELOG.md"]),
    localLog = fs.existsSync(path.join(REPO, "CHANGELOG.md")) ? fs.readFileSync(path.join(REPO, "CHANGELOG.md"), "utf8") : "";
  return {
    ...report,
    latestVersion: quiet(["describe", "--tags", "--abbrev=0", "origin/main"]),
    notes: report.behind > 0 ? notesSince(remoteLog, report.version) : [],
    currentNotes: notesOf(localLog, report.version),
  };
}

function update(args) {
  const r = checkReport(),
    state = updateState(r);
  if (args.includes("--check")) {
    if (args.includes("--json")) console.log(JSON.stringify({ ...r, state }));
    else
      console.log(
        state === "current"
          ? `herdr-nebula is up to date (${r.head}).`
          : `${r.behind} change(s) on GitHub (${r.head} -> ${r.latest}): ${r.subjects.join("; ")}`,
      );
    return;
  }
  if (state === "current") return console.log(`herdr-nebula is up to date (${r.head}).`);
  if (state === "local") {
    console.log(`herdr-nebula in ${REPO} has its own changes (or is not on main), so it is left alone: pull it with git.`);
    process.exitCode = 3;
    return;
  }
  git(["pull", "--ff-only", "--quiet", "origin", "main"], 120000);
  // The main Herdr home, then every other one that has the layout (the second window's).
  const installer = path.join(REPO, "scripts", "install.sh");
  execFileSync("sh", [installer], { stdio: ["ignore", "ignore", "inherit"], timeout: 180000 });
  const base = path.join(os.homedir(), ".config");
  for (const n of fs.readdirSync(base).filter((x) => /^herdr-app-\d+$/.test(x))) {
    if (fs.existsSync(path.join(base, n, "mods", "nebula")))
      execFileSync("sh", [installer, path.join(base, n)], { stdio: ["ignore", "ignore", "inherit"], timeout: 180000 });
  }
  console.log(
    `Updated herdr-nebula to ${git(["rev-parse", "--short", "HEAD"]).trim()}: ${r.subjects.slice(0, 3).join("; ")}${r.subjects.length > 3 ? "; ..." : ""}`,
  );
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (cmd === "hook" && rest[0] === "prompt" && (rest[1] === "claude" || rest[1] === "codex")) {
    try {
      hookPrompt(rest[1]);
    } catch {}
  } else if (cmd === "hook" && rest[0] === "prompt" && rest[1] === "antigravity") {
    try {
      hookAgy();
    } catch {}
  } else if (cmd === "hook" && rest[0] === "subagent" && rest[1] === "claude" && (rest[2] === "start" || rest[2] === "stop")) {
    try {
      hookSubagent(rest[2]);
    } catch {}
  } else if (cmd === "hook" && rest[0] === "subagent" && rest[1] === "claude" && rest[2] === "describe") {
    try {
      await describeSubagent(rest[3], rest[4]);
    } catch {}
  } else if (cmd === "title") title(rest);
  else if (cmd === "recap") printRecap(rest[0]);
  else if (cmd === "worktree") worktree(rest);
  else if (cmd === "install-hooks") installHooks();
  else if (cmd === "window") openWindow();
  else if (cmd === "update") update(rest);
  else {
    console.error(
      "usage: herdr-nebula title <words> | hook prompt claude|codex | hook subagent claude start|stop | recap <app>:<id> | worktree [<branch>] [--base <ref>] | install-hooks | window | update [--check [--json]]",
    );
    process.exitCode = 2;
  }
} catch (e) {
  console.error(`herdr-nebula: ${e.message}`);
  process.exitCode = 1;
}
