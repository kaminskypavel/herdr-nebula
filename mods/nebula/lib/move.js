// Moving a session into a worktree, as nebula does (nebula-daemon registry.rs CLAUDE_WORKTREE_GUIDANCE and
// lifecycle.rs relocate_into): the agent runs `herdr-nebula worktree <branch>` (harness.js WORKTREE_NOTE asks it
// to), which creates or reuses the worktree with plain git and marks the terminal nebula.move=<path>. Once the
// turn ends the rail stops the CLI and resumes the same conversation inside the worktree (sleeper.js relocate),
// so the terminal's folder, and with it the board's band, is the worktree's. Claude keeps writing the transcript
// where it began, so lookups by session id still find it. Pure; no herdr imports.
import { parseSession, resumeCommand } from "./resume.js";

// A branch name the command accepts: git's rules, narrowed to what reads well as a folder.
const BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/;
export const branchOk = (name) => BRANCH.test(String(name ?? "")) && !name.includes("..") && !name.endsWith("/") && !name.endsWith(".lock");

// Where a new worktree goes: beside the repo, `<repo>-worktrees/<branch>` (a / in the branch becomes -), the
// layout wt and the board's New worktree already use.
export const worktreePath = (root, branch) => `${root.replace(/\/+$/, "")}-worktrees/${branch.replace(/\//g, "-")}`;

/**
 * What `herdr-nebula worktree` does. `porcelain` is `git worktree list --porcelain`, `exists` whether the branch
 * is there already, `start` the commit a new branch starts from. -> { path, args } where args is the git command
 * to run, or null when a worktree already has the branch (it is reused).
 */
export function worktreePlan(porcelain, { root, branch, exists, start }) {
  const has = String(porcelain ?? "")
    .split("\n\n")
    .map((block) => ({ path: block.match(/^worktree (.+)$/m)?.[1], branch: block.match(/^branch (.+)$/m)?.[1] }))
    .find((w) => w.path && w.branch === `refs/heads/${branch}`);
  if (has) return { path: has.path, args: null };
  const path = worktreePath(root, branch);
  return { path, args: exists ? ["worktree", "add", path, branch] : ["worktree", "add", "-b", branch, path, start] };
}

// The prompt the moved session resumes on, so it carries on without the user typing "continue".
export const movedPrompt = (path) =>
  `[nebula] This session moved into the worktree ${path}. Your shell and files are there now. Carry on with the task from where you stopped.`;

/** The shell line that resumes the conversation inside the worktree, or null when the session is unknown. */
export function moveCommand(sessionLabel, launch, path) {
  const cmd = resumeCommand(sessionLabel, launch);
  if (!cmd || !path || !parseSession(sessionLabel)) return null;
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  return `cd ${q(path)} && ${cmd} ${q(movedPrompt(path))}`;
}
