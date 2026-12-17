import test from "node:test";
import assert from "node:assert/strict";
import { branchOk, worktreePath, worktreePlan, moveCommand, movedPrompt, moveArgv, spaceAt, misfiled, movedLabels } from "../mods/nebula/lib/move.js";
import { resumeCommand } from "../mods/nebula/lib/resume.js";

test("branch names: plain git names pass; dots, a leading dash, a trailing slash, shell bits do not", () => {
  for (const ok of ["grow-wallet", "feat/x", "v1.2"]) assert.ok(branchOk(ok), ok);
  for (const bad of ["", "-x", "../x", "a..b", "x/", "x.lock", "a b", "x;rm", null]) assert.ok(!branchOk(bad), String(bad));
  assert.equal(worktreePath("/w/app/", "feat/x"), "/w/app-worktrees/feat-x");
});

test("worktreePlan reuses the worktree that has the branch, else adds one, with -b when the branch is new", () => {
  const porcelain = "worktree /w/app\nHEAD aaa\nbranch refs/heads/main\n\nworktree /w/app-worktrees/old\nHEAD bbb\nbranch refs/heads/grow\n";
  assert.deepEqual(worktreePlan(porcelain, { root: "/w/app", branch: "grow", exists: true, start: "c1" }), { path: "/w/app-worktrees/old", args: null });
  assert.deepEqual(worktreePlan(porcelain, { root: "/w/app", branch: "kept", exists: true, start: "c1" }), {
    path: "/w/app-worktrees/kept",
    args: ["worktree", "add", "/w/app-worktrees/kept", "kept"],
  });
  assert.deepEqual(worktreePlan(porcelain, { root: "/w/app", branch: "new", exists: false, start: "c1" }), {
    path: "/w/app-worktrees/new",
    args: ["worktree", "add", "-b", "new", "/w/app-worktrees/new", "c1"],
  });
});

test("the move line cds into the worktree and resumes the conversation on a carry-on prompt", () => {
  const line = moveCommand("claude:abc", null, "/w/app-worktrees/new");
  assert.equal(line, `cd '/w/app-worktrees/new' && ${resumeCommand("claude:abc", null)} '${movedPrompt("/w/app-worktrees/new")}'`);
  assert.equal(moveCommand("claude:x; rm", null, "/w"), null);
  assert.equal(moveCommand("claude:abc", null, ""), null);
});

test("moveArgv resumes the session in the worktree, with the carry-on prompt only when the agent asked to move", () => {
  const argv = moveArgv("claude:abc", null, "/w/app-worktrees/new");
  assert.deepEqual(argv.slice(0, 3), ["claude", "--resume", "abc"]);
  assert.equal(argv.at(-1), movedPrompt("/w/app-worktrees/new"));
  assert.ok(!moveArgv("claude:abc", null, "/w/x", false).includes(movedPrompt("/w/x")));
  assert.equal(moveArgv("claude:x; rm", null, "/w"), null);
  assert.equal(moveArgv("claude:abc", null, ""), null);
});

test("spaceAt finds this machine's space for exactly that folder", () => {
  const spaces = [
    { id: "a", folder: "/w/app" },
    { id: "b", folder: "/w/app-worktrees/new/" },
    { id: "r", folder: "/w/app-worktrees/new", machine: "box" },
  ];
  assert.equal(spaceAt(spaces, "/w/app-worktrees/new"), "b");
  assert.equal(spaceAt(spaces, "/w/app/sub"), null);
});

test("misfiled: a checkout and a space folder where neither holds the other", () => {
  assert.equal(misfiled("/w/app", "/w/app-worktrees/new"), true); // a worktree session in the main checkout's space
  assert.equal(misfiled("/w/app-worktrees/new", "/w/app"), true);
  assert.equal(misfiled("/w/app", "/w/app"), false);
  assert.equal(misfiled("/w/app/web", "/w/app"), false); // a space for a subfolder of the checkout
  assert.equal(misfiled("/w", "/w/app"), false);
  assert.equal(misfiled("/w/app", ""), false); // where it works is unknown: left alone
});

test("movedLabels carries the nebula labels but the move and asleep marks, and points the launch at the worktree", () => {
  const out = movedLabels(
    {
      "nebula.session": "claude:abc",
      "nebula.autotitle": "Fix login",
      "nebula.move": "/w/x",
      "nebula.asleep": "1",
      "herdr.tab": "tb1",
      "nebula.launch": JSON.stringify({ harness: "claude", checkout: "/w/app" }),
    },
    "/w/x",
  );
  assert.deepEqual(Object.keys(out).sort(), ["nebula.autotitle", "nebula.launch", "nebula.session"]);
  assert.deepEqual(JSON.parse(out["nebula.launch"]), { harness: "claude", checkout: "/w/x", origin: "/w/app" });
  assert.equal(movedLabels({ "nebula.asleep": "1" }, "/w/x", true)["nebula.asleep"], "1"); // moved asleep, not woken
});

test("movedLabels keeps Herdr's pin, so a kept-awake session stays awake after a move", () => {
  assert.equal(movedLabels({ "herdr.pinned": "1" }, "/w/x")["herdr.pinned"], "1");
  assert.equal(movedLabels({ "herdr.pinned": "" }, "/w/x")["herdr.pinned"], undefined); // unpinned: not carried
});
