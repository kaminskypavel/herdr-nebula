// Puts one agent to sleep: its CLI exits, its terminal stays as a shell and is marked
// nebula.asleep. The rail's sweep and the board's `z` both call it. The order of steps and
// the grace are in lib/sleep.js (sleepAgent); this file only wires them to hc.
import { terminals, hc, spaces, panes, focused, exec, setShared } from "herdr";
import { ASLEEP, MOVE, readLabels } from "./lib/labels.js";
import { ASLEEP_FOOTER } from "./lib/reply.js";
import { sleepScreen } from "./lib/resume.js";
import { statusOf, atPrompt } from "./lib/status.js";
import { sleepAgent } from "./lib/sleep.js";
import { moveCommand, moveArgv, movedLabels, spaceAt } from "./lib/move.js";
import { resumeCommand } from "./lib/resume.js";
import { runSteps } from "./lib/launch.js";
import { aloneInTab, planDelete } from "./lib/actions.js";
import { DELETED } from "./lib/shared.js";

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
 * Moves a session into the worktree `to`: its CLI exits as for a sleep, then the conversation resumes in a new tab
 * in that worktree's Herdr space (made when there is none), named as before and carrying its nebula labels, and the
 * old tab ends. A sleeping one is not woken: the new tab is a shell marked asleep, which the rail gives its sleep
 * screen (paintAsleep). Herdr cannot move a tab between spaces, and its phone app lists tabs by space. `to` is the
 * nebula.move mark `herdr-nebula worktree` left (lib/move.js), and the agent is told to carry on; with `refile` (the
 * rail found it working in a checkout its space is not for) it resumes waiting, as it was. The mark goes first, so a
 * failed move is not retried every tick; a tab that cannot open resumes it in the old terminal instead.
 * The launch label's checkout follows; `origin` keeps the folder the conversation began in (Claude keeps its files
 * there). -> "moved" | "stuck" | "busy" | "gone".
 */
export async function relocate(address, cx, refile = null) {
  const t = terminals().find((x) => x.address === address),
    l = readLabels(t?.labels),
    to = refile ?? t?.labels?.[MOVE];
  if (!to) return "gone";
  if (busy.has(address)) return "busy";
  busy.add(address);
  const wait = (ms) => new Promise((done) => cx.timer.after(ms, () => done(undefined)));
  try {
    if (!refile) await hc(["label", address, `${MOVE}=`]).catch(() => null);
    const asleep = Boolean(l.asleep) && hasExited(address),
      argv = asleep ? undefined : moveArgv(l.session, l.launch, to, !refile);
    if (!asleep && !argv) return "gone";
    if (!asleep) {
      const r = await sleepAgent({
        exited: () => hasExited(address),
        send: (text) => hc(["send", address, text]),
        keys: (...keys) => hc(["keys", address, ...keys]),
        mark: () => Promise.resolve(),
        wait,
      });
      if (r === "stuck") return "stuck";
    }
    const tab = panes().find((p) => p.terminal === address)?.tab,
      name = spaces()
        .flatMap((s) => s.tabs ?? [])
        .find((x) => x.id === tab)?.name,
      f = focused(),
      focus = f?.terminal === address || f?.shown === address, // only a session you were looking at takes the screen
      space = spaceAt(spaces(), to);
    const made = await runSteps(
      [
        space
          ? { type: "do", name: "tab.new", args: { space, folder: to, ...(argv ? { argv } : {}), ...(name ? { name } : {}), focus }, launch: true }
          : { type: "do", name: "space.new", args: { folder: to, ...(argv ? { argv } : {}), ...(name ? { tab: name } : {}), focus }, launch: true },
      ],
      exec,
    );
    if (!made.terminal) {
      if (asleep) return "gone"; // it stays where it is, asleep
      await wait(SETTLE_MS);
      await hc(["send", address, refile ? resumeCommand(l.session, l.launch) : moveCommand(l.session, l.launch, to)]);
      return "moved";
    }
    const labels = Object.entries(movedLabels(t.labels, to, asleep)).map(([k, v]) => `${k}=${v}`);
    await hc(["label", made.terminal, ...labels]).catch(() => null);
    setShared(DELETED, { terminals: [address], n: Date.now() }); // the board does not list the old one as closed
    for (const step of planDelete({ terminal: address, tab, alone: aloneInTab(panes(), tab, address) }))
      await exec("herdr-app", ["do", step.name, JSON.stringify(step.args)]).catch(() => null);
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
