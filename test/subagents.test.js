import test from "node:test";
import assert from "node:assert/strict";
import { hookSubs, subRow, subLines, nextView, duration, byParent, tree } from "../mods/nebula/lib/subagents.js";

const label = (o) => JSON.stringify({ at: 1000, ...o });

test("a sub-agent label with a description and model yields that text and badge", () => {
  const [h] = hookSubs({ "nebula.sub.a1": label({ type: "general-purpose", desc: "Doc review: coherence", model: "haiku" }) });
  assert.deepEqual(subRow(h), { text: "Doc review: coherence", badge: "haiku" });
  const [e] = hookSubs({ "nebula.sub.a1": label({ desc: "Build unit 2", model: "sonnet 5.6", effort: "high" }) });
  assert.equal(subRow(e).badge, "sonnet 5.6 \u00b7 high");
});

test("a sub-agent label without them falls back to its type and no badge", () => {
  const [h] = hookSubs({ "nebula.sub.a1": label({ type: "Explore" }) });
  assert.deepEqual(subRow(h), { text: "Explore", badge: "" });
});

// `n` running sub-agents, as the board's rows hold them.
const running = (n, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({
    key: `k${i}`,
    text: `Task ${i}`,
    type: "general-purpose",
    badge: "sonnet",
    status: "working",
    age: "6m",
    lines: [],
    ...extra,
  }));
const parts = (lines) => lines.map((l) => (l.sub ? l.sub.text : l.text));

test("eight sub-agents show as a header with what they share, three rows and the count of the rest", () => {
  const lines = subLines(running(8));
  assert.deepEqual(parts(lines), ["8 agents \u00b7 sonnet", "Task 0", "Task 1", "Task 2", "+5 more"]);
  assert.deepEqual([lines[0].age, lines[1].sub.age, lines[1].sub.badge], ["6m", "", ""]);
  assert.deepEqual(
    lines.map((l) => Boolean(l.last)),
    [false, false, false, false, true],
  );
  assert.equal(lines[1].sub.tip, "Task 0\ngeneral-purpose \u00b7 sonnet \u00b7 6m");
});

test("a row names its own model and age only where they differ from the others", () => {
  const subs = running(3);
  subs[1] = { ...subs[1], badge: "haiku", age: "2m" };
  const lines = subLines(subs);
  assert.deepEqual([lines[0].text, lines[0].age], ["3 agents", "6m"]);
  assert.deepEqual(
    lines.slice(1).map((l) => [l.sub.badge, l.sub.age]),
    [
      ["sonnet", ""],
      ["haiku", "2m"],
      ["sonnet", ""],
    ],
  );
});

test("one sub-agent has no header, four show without a count line, none shows nothing", () => {
  assert.deepEqual(
    subLines(running(1)).map((l) => [l.part, l.sub.age, l.sub.badge, l.last]),
    [["row", "6m", "sonnet", true]],
  );
  assert.equal(subLines(running(4)).length, 5);
  assert.deepEqual(subLines([]), []);
});

test("a sub-agent that needs you is never behind the count line, and marks a folded header", () => {
  const subs = running(8);
  subs[6] = { ...subs[6], status: "needs" };
  assert.deepEqual(parts(subLines(subs)), ["8 agents \u00b7 sonnet", "Task 0", "Task 1", "Task 2", "Task 6", "+4 more"]);
  const folded = subLines(subs, "folded");
  assert.deepEqual([folded.length, folded[0].folded, folded[0].needs], [1, true, true]);
});

test("a click on the count shows every row, one on the header folds and unfolds", () => {
  const lines = subLines(running(8));
  assert.equal(nextView(lines.at(-1)), "all");
  assert.equal(subLines(running(8), "all").length, 9);
  assert.equal(nextView(lines[0]), "folded");
  assert.equal(nextView(subLines(running(8), "folded")[0]), "");
});

test("labels that are not sub-agents or not JSON are skipped, oldest first", () => {
  const subs = hookSubs({
    "nebula.board": "1",
    "nebula.sub.bad": "{nope",
    "nebula.sub.b": label({ type: "B", at: 2000 }),
    "nebula.sub.a": label({ type: "A", at: 1000 }),
  });
  assert.deepEqual(
    subs.map((s) => s.type),
    ["A", "B"],
  );
});

test("a sub-agent older than 12 hours is dropped when the clock is given", () => {
  const labels = { "nebula.sub.old": label({ type: "Old", at: 1000 }) };
  assert.equal(hookSubs(labels, 1000 + 13 * 3600000).length, 0);
  assert.equal(hookSubs(labels, 1000 + 3600000).length, 1);
});

test("durations read as <1m, minutes, hours and days", () => {
  assert.deepEqual([30000, 5 * 60000, 3 * 3600000, 50 * 3600000].map(duration), ["<1m", "5m", "3h", "2d"]);
});

test("terminal sub-agents nest under their parent, depth first", () => {
  const all = [
    { address: "a", state: "live" },
    { address: "b", parent: "a", state: "live" },
    { address: "c", parent: "b", state: "live" },
    { address: "d", parent: "a", state: "live" },
  ];
  assert.deepEqual(
    tree(byParent(all), "a").map((r) => [r.k.address, r.lines.join("")]),
    [
      ["b", "├"],
      ["c", "│└"],
      ["d", "└"],
    ],
  );
});

test("the header says the model and effort all of them share; one still to reply does not split it", () => {
  const badges = (...bs) => {
    const lines = subLines(running(bs.length).map((s, i) => ({ ...s, badge: bs[i] })));
    return [lines[0].text, ...lines.slice(1).map((l) => l.sub.badge)];
  };
  const x = "opus 5.6 \u00b7 xhigh";
  assert.deepEqual(badges(x, x), [`2 agents \u00b7 ${x}`, "", ""]);
  assert.deepEqual(badges(x, "opus"), ["2 agents \u00b7 opus", x, ""]);
  assert.deepEqual(badges(x, "opus 5.6 \u00b7 high"), ["2 agents", x, "opus 5.6 \u00b7 high"]);
  assert.deepEqual(badges("opus 5", "opus 5.6"), ["2 agents", "opus 5", "opus 5.6"]);
  assert.deepEqual(badges(x, ""), ["2 agents", x, ""]); // a terminal's own sub-agent has none
});
