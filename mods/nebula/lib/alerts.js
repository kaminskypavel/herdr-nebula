// What the icon bar says about waiting agents, apart from the window that draws it: each project's red count and
// finish ring, the rows that just started waiting (the bounce and the macOS notification), and the welcome-back
// card's items. All of it reads lib/waiting.js, so the bar, the board and ⌘] agree. Pure; no herdr imports, so
// node can test it.
import { waits, ringing, clearKey, RING_MS } from "./waiting.js";

// The ring dims over its last minute, so it fades out instead of vanishing.
const FADE_MS = 60 * 1000;

/** The ring's opacity for a finish still ringing at `now`: 1, then down to 0.2 over the last minute (steps of 0.1). */
export function ringOpacity(row, now) {
  const left = RING_MS - (now - (row.changedAt || row.stateSince));
  return left >= FADE_MS ? 1 : Math.max(0.2, Math.round((left / FADE_MS) * 10) / 10);
}

/** A project's alerts from its rows: { needs (agents that need you), ring (the ring's opacity, 0 for none) }. */
// `seenAt`: when you last had this project in front (its tab selected). A finish before that does not ring: you
// have seen the project since (all icons wore a check at once otherwise). 0: never.
export function projectAlerts(rows, cleared, now, seenAt = 0) {
  let needs = 0,
    ring = 0;
  for (const r of rows) {
    if (!waits(r, cleared)) continue;
    if (r.status === "needs") needs++;
    else if (ringing(r, now) && (r.changedAt || r.stateSince || 0) > seenAt) ring = Math.max(ring, ringOpacity(r, now));
  }
  return { needs, ring };
}

/**
 * The rows that began waiting since the last call. `prev` is the last call's state (null the first time, which
 * only takes a look), `rows` the board's rows. A row seen for the first time never counts: it got there before
 * we looked. -> { state, arrived: [row] }.
 */
export function trackArrivals(prev, rows, cleared) {
  const state = new Map(rows.map((r) => [r.id, r.status]));
  const arrived = prev ? rows.filter((r) => prev.has(r.id) && prev.get(r.id) !== r.status && waits(r, cleared)) : [];
  return { state, arrived };
}

/** The check's opacity on a project whose finish you have seen: still there for RING_MS, but quiet. */
export const SEEN_RING = 0.4;

/**
 * A project's alerts with that dim check added, for one drawn on top (the busyFirst setting) because an agent there
 * finished at `finishedAt`: it says why the icon is up there. Not while an agent there works: its star says it already,
 * and a check beside it read as "all done". An unseen finish keeps its own bright check either way.
 */
export const withSeenFinish = (alerts, working, finishedAt, now) =>
  !working && !alerts.ring && finishedAt && now - finishedAt < RING_MS ? { ...alerts, ring: SEEN_RING } : alerts;

/**
 * When each project last had an agent finish, whether you have seen it or not: a row at work at the last call that is
 * done now. `prev` is the last call's state (null the first time). -> { working: Set of row ids, at: { [root]: ms } }.
 */
export function trackFinishes(prev, repos, now) {
  const working = new Set(),
    at = { ...prev?.at };
  for (const repo of repos)
    for (const r of repo.rows) {
      if (r.status === "working") working.add(r.id);
      else if (prev?.working.has(r.id) && (r.status === "unseen" || r.status === "seen")) at[repo.root] = now;
    }
  return { working, at };
}

/** Since when a project is busy, for the order among the busy ones: its latest start, else its latest question, else its latest finish. */
export function busySince(rows, finishedAt = 0) {
  const latest = (status) => Math.max(0, ...rows.filter((r) => r.status === status && !r.archived).map((r) => r.stateSince || 0));
  return latest("working") || latest("needs") || Math.max(latest("unseen"), finishedAt);
}

// The welcome-back card lists at most this many rows (the dialog's height is fitted to them).
export const AWAY_MAX = 8;

// The line under a row on the card: what the agent last said when that reply is for the state it is in now, else
// its last prompt, else nothing.
function lineOf(row, replies) {
  const r = replies?.[row.id];
  if (r?.line && r.key === clearKey(row)) return r.line;
  return row.prompt ? `› ${row.prompt}` : "";
}

/**
 * The rows for the welcome-back card: what waits (`hits` is lib/waiting.js waitingRows, in its order) and began
 * waiting at or after `awayAt`. -> [{ id, root, project, session, status, since, line }].
 */
export function awayItems(hits, awayAt, replies) {
  return hits
    .filter(({ row }) => (row.changedAt || row.stateSince || 0) >= awayAt)
    .slice(0, AWAY_MAX)
    .map(({ row, project, root }) => ({
      id: row.id,
      root,
      project,
      session: row.title,
      status: row.status,
      since: row.changedAt || row.stateSince || 0,
      line: lineOf(row, replies),
    }));
}

/** How long the user was away, as the card's header says it: "14 min", "1 h 5 min". */
export function awayText(ms) {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`;
}
