// Puts one agent to sleep: its CLI exits, its terminal stays as a shell and is marked
// nebula.asleep. The rail's sweep and the board's `z` both call it. The order of steps and
// the grace are in lib/sleep.js (sleepAgent); this file only wires them to hc.
import { terminals, hc } from "herdr";
import { ASLEEP, LAUNCH, MOVE, readLabels } from "./lib/labels.js";
import { ASLEEP_FOOTER } from "./lib/reply.js";
import { sleepScreen } from "./lib/resume.js";
import { statusOf, atPrompt } from "./lib/status.js";
import { sleepAgent } from "./lib/sleep.js";
import { moveCommand } from "./lib/move.js";

const busy = new Set();
// When each pane was last painted. ponytail: one try per address per 5 minutes, so a pane that cannot hold the
// sleep screen (no herdr-nebula on the shell's PATH) is not retyped every sweep; a per-pane failure count if it matters.
const PAINT_EVERY_MS = 300000;
const painted = new Map();
// The shell the CLI left needs a beat before it reads input: a line typed sooner can be eaten by the CLI's exit.
const SETTLE_MS = 600;

/** The terminal is gone, or its program is a shell again. */
export const hasExited = (address) => {
  const t = terminals().find((x) => x.address === address);
  return !t || statusOf(t) === "exited";
};

/**
 * Shows a sleeping agent's sleep screen (lib/resume.js sleepScreen: its last exchange, faded, until Enter wakes
 * it) unless its pane shows it already: herdr restarting the shell, or a line that raced the CLI's exit, leaves a
 * bare prompt. Ctrl+c first ends any half-typed line or older wait, so the new line is never read as an Enter.
 * A pane the user left with ctrl+c still holds the footer above its prompt, so it is left alone.
 */
export async function paintAsleep(address) {
  const t = terminals().find((x) => x.address === address),
    l = readLabels(t?.labels);
  // Only over a shell: a program the user started there (a dev server) must never get the ctrl+c.
  const line = t && l.asleep && atPrompt(t) && sleepScreen(l.session, l.launch, address);
  if (!line || Date.now() - (painted.get(address) ?? 0) < PAINT_EVERY_MS) return;
  const screen = await hc(["read", address]).catch(() => null);
  if (screen?.code !== 0 || screen.stdout.includes(ASLEEP_FOOTER)) return;
  painted.set(address, Date.now());
  await hc(["keys", address, "ctrl+c"]).catch(() => null);
  await hc(["send", address, line]).catch(() => null);
}

/**
 * Moves a session into the worktree `herdr-nebula worktree` marked (nebula.move; lib/move.js): its CLI exits as
 * for a sleep, then the same terminal resumes the conversation inside the worktree on a carry-on prompt. The mark
 * goes first, so a failed move is not retried every tick. The launch label's checkout follows; `origin` keeps the
 * folder the conversation began in (Claude keeps its files there). -> "moved" | "stuck" | "busy" | "gone".
 */
export async function relocate(address, cx) {
  const t = terminals().find((x) => x.address === address),
    l = readLabels(t?.labels),
    to = t?.labels?.[MOVE];
  if (!to) return "gone";
  if (busy.has(address)) return "busy";
  busy.add(address);
  const wait = (ms) => new Promise((done) => cx.timer.after(ms, () => done(undefined)));
  try {
    await hc(["label", address, `${MOVE}=`]).catch(() => null);
    const line = moveCommand(l.session, l.launch, to);
    if (!line) return "gone";
    const r = await sleepAgent({
      exited: () => hasExited(address),
      send: (text) => hc(["send", address, text]),
      keys: (...keys) => hc(["keys", address, ...keys]),
      mark: () => Promise.resolve(),
      wait,
    });
    if (r === "stuck") return "stuck";
    await wait(SETTLE_MS);
    await hc(["send", address, line]);
    const launch = { ...(l.launch ?? { harness: l.session.split(":")[0] }), checkout: to, origin: l.launch?.origin ?? l.launch?.checkout ?? t.cwd };
    await hc(["label", address, `${LAUNCH}=${JSON.stringify(launch)}`]).catch(() => null);
    return "moved";
  } finally {
    busy.delete(address);
  }
}

/** -> "asleep" | "gone" | "stuck" | "busy". `cx` is the task's context (its timer is the wait). */
export async function putToSleep(address, cx) {
  if (busy.has(address)) return "busy";
  busy.add(address);
  const wait = (ms) => new Promise((done) => cx.timer.after(ms, () => done(undefined)));
  try {
    const r = await sleepAgent({
      exited: () => hasExited(address),
      send: (text) => hc(["send", address, text]),
      keys: (...keys) => hc(["keys", address, ...keys]),
      mark: () => hc(["label", address, `${ASLEEP}=1`]),
      wait,
    });
    // The CLI cleared its screen on the way out: the sleep screen takes its place, so the pane is worth showing.
    if (r === "asleep") {
      await wait(SETTLE_MS);
      painted.delete(address);
      await paintAsleep(address);
    }
    return r;
  } finally {
    busy.delete(address);
  }
}
