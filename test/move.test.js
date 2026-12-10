import test from "node:test";
import assert from "node:assert/strict";
import { branchOk, worktreePath, worktreePlan, moveCommand, movedPrompt } from "../mods/nebula/lib/move.js";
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
