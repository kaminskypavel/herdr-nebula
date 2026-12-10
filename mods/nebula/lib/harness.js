// How each agent CLI takes its model, effort and first prompt: nebula's harness table
// (nebula-core/src/harness.rs) and argv order (nebula-daemon/src/registry.rs), without
// the resume, system-prompt and permission flags a board launch does not use. No
// herdr imports.
//
// program: the command. pre: flags every launch starts with. model/effort: the flag
// that carries them (effort `config` is Codex's `-c key=value` pair). compose: model
// and effort join into one id (Cursor). promptFlag: the flag that carries the first
// prompt where the positional is something else (OpenCode's is the project path).
// models/efforts: the choices a picker offers, before "default".
const list = (s) => s.split(" ");
// Claude's appended system prompt: how to move this session into a worktree so the board files it there
// (lib/move.js). Never an apostrophe: the line is single-quoted into shell commands.
export const WORKTREE_NOTE =
  "[nebula] To work in a worktree (the user asks for one, or the task needs its own checkout), do not use the EnterWorktree tool and do not run `git worktree add` yourself. Run `herdr-nebula worktree <branch>` once instead (`--base <ref>` picks the start point): it creates or reuses the worktree and moves this session into it when your turn ends. So when it succeeds, end your turn at once: say in one line that the session is moving, with no more tool calls or edits. You will be resumed inside the worktree. Worktrees you make for subagents or other sessions stay as before.";
export const HARNESSES = {
  claude: {
    label: "Claude",
    program: "claude",
    pre: ["--append-system-prompt", WORKTREE_NOTE],
    model: "--model",
    effort: { flag: "--effort" },
    models: list("fable opus sonnet haiku"),
    efforts: list("low medium high xhigh max"),
  },
  codex: {
    label: "Codex",
    program: "codex",
    pre: ["--no-daemon"],
    model: "--model",
    effort: { config: ["-c", "model_reasoning_effort"] },
    models: list("gpt-5.6-sol gpt-5.6-terra gpt-5.6-luna gpt-5.5"),
    efforts: list("minimal low medium high xhigh"),
  },
  cursor: { label: "Cursor", program: "cursor-agent", model: "--model", compose: true, models: [], efforts: [] },
  pi: {
    label: "Pi",
    program: "pi",
    model: "--model",
    effort: { flag: "--thinking" },
    models: list("opus sonnet haiku gpt-5.5"),
    efforts: list("off minimal low medium high xhigh max"),
  },
  muse: { label: "Muse", program: "muse", model: "--model", models: [], efforts: [] },
  // Google Antigravity's CLI: `--prompt` is print mode, so the first prompt goes in with -i (interactive). Its model
  // ids carry an effort already (`agy models`); --effort sets one apart.
  antigravity: {
    label: "Antigravity",
    program: "agy",
    model: "--model",
    effort: { flag: "--effort" },
    promptFlag: "-i",
    models: list("gemini-4-neon-high gemini-4-carbon-high gemini-4-hydrogen-high gemini-pro-orchestrator claude-opus-5-5-high claude-sonnet-5-5-high"),
    efforts: list("low medium high xhigh max"),
  },
  grok: { label: "Grok Build", program: "grok", model: "--model", effort: { flag: "--reasoning-effort" }, models: [], efforts: [] },
  opencode: {
    label: "OpenCode",
    program: "opencode",
    model: "--model",
    promptFlag: "--prompt",
    models: list("opencode/big-pickle anthropic/claude-fable-5-1 anthropic/claude-opus-5 anthropic/claude-sonnet-5 openai/gpt-5.5"),
    efforts: [],
  },
};

const choice = (v) => {
  const s = String(v ?? "").trim();
  return s && s.toLowerCase() !== "default" ? s : null;
};

/** @param {{ harness: string, model?: string | null, effort?: string | null, task?: string }} o */
export function buildArgv({ harness, model, effort, task }) {
  const h = HARNESSES[harness];
  const m = choice(model),
    e = choice(effort),
    t = String(task ?? "").trim();
  const argv = [h.program, ...(h.pre ?? [])];
  if (m && h.model) argv.push(h.model, h.compose && e ? `${m}-${e}` : m);
  if (e && !h.compose && h.effort) argv.push(...(h.effort.flag ? [h.effort.flag, e] : [h.effort.config[0], `${h.effort.config[1]}=${e}`]));
  // Codex reads a task starting with "-" (a markdown bullet) as a flag, so "--" ends its options.
  if (t) argv.push(...(h.promptFlag ? [h.promptFlag, t] : [...(harness === "codex" && t.startsWith("-") ? ["--"] : []), t]));
  return argv;
}

export const runProgram = (entry) =>
  String(entry.run?.[0] ?? "")
    .split("/")
    .pop();
