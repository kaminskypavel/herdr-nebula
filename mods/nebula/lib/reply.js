// What an agent last said: the conversation the prompt hook saved on its terminal ("nebula.session" label), the
// shell command that reads that transcript's tail, and the one line worth quoting from the agent's last reply.
// Used by the board's Up next card and rows, the welcome-back card and the macOS notification. Pure; no herdr
// imports, so node can test it. Reading it: exec("/bin/sh", ["-c", TRANSCRIPT[s.app], "sh", s.id]) with
// s = sessionOf(terminal.labels["nebula.session"]).

// The conversation the prompt hook saved on the terminal ("claude:<id>" / "codex:<id>"), or null.
export function sessionOf(label) {
  const m = String(label ?? "").match(/^(claude|codex):([A-Za-z0-9-]+)$/);
  return m ? { app: m[1], id: m[2] } : null;
}

// Finds that conversation's transcript as $f ($1 is the id).
const FOUND = {
  claude: `f=$(ls "$HOME"/.claude/projects/*/"$1".jsonl 2>/dev/null | head -n 1); [ -n "$f" ] &&`,
  codex: `f=$(ls -t "$HOME"/.codex/sessions/*/*/*/*"$1".jsonl 2>/dev/null | head -n 1); [ -n "$f" ] &&`,
};
// The shell command that prints its tail.
// A session that ends on large attachment lines has no reply in the default tail; the recap reads a longer one.
export const transcriptTail = (bytes = 300000) => ({
  claude: `${FOUND.claude} tail -c ${bytes} "$f"`,
  codex: `${FOUND.codex} tail -c ${bytes} "$f"`,
});
// The same, for its last lines with a markdown link, from the last 20 MB: one screenshot or a long tool result can
// push a link that is still on screen out of a short tail. dd, because macOS's tail -c takes half a second for that.
const LAST_20MB = `{ n=$(($(wc -c < "$f") / 1048576 - 20)); dd if="$f" bs=1048576 skip=$((n > 0 ? n : 0)) 2>/dev/null; }`;
const LINK_LINES = `${LAST_20MB} | LC_ALL=C grep -F '](' | LC_ALL=C grep -E '"(assistant|agent_message|task_complete)"' | tail -n 300`;
export const TRANSCRIPT_LINKS = { claude: `${FOUND.claude} ${LINK_LINES}`, codex: `${FOUND.codex} ${LINK_LINES}` };
// Where the agent works now: its transcript's latest cwd, as its checkout's top folder (the terminal's folder and
// the launch label can be stale: an agent that went into a worktree itself, or a shell that never printed its new
// folder). Prints nothing when the folder is gone.
const CWD = `d=$(${LAST_20MB} | LC_ALL=C grep -oE '"cwd": ?"[^"]*"' | tail -n 1 | sed -E 's/^"cwd": ?"//; s/"$//') && [ -d "$d" ] && { git -C "$d" rev-parse --show-toplevel 2>/dev/null || echo "$d"; }`;
export const WORKS_IN = { claude: `${FOUND.claude} ${CWD}`, codex: `${FOUND.codex} ${CWD}` };
export const TRANSCRIPT = transcriptTail();

// The agent's last reply in a transcript tail (JSON lines; the first may be cut), or null.
// Claude: { type: "assistant", message: { content: [{ type: "text", text }] } }. Codex:
// response_item messages with output_text, agent_message events, task_complete's last_agent_message.
export function lastReply(text) {
  return repliesIn(text).next().value ?? null;
}

// Every reply in a transcript tail, the newest first.
export function* repliesIn(text) {
  const lines = String(text ?? "").split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    let d;
    try {
      d = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    const said = replyIn(d);
    if (said) yield said;
  }
}

// What the user last typed in a Claude transcript tail (not a tool result, a command wrapper or a hook note), or null.
export function lastPrompt(text) {
  const lines = String(text ?? "").split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    let d;
    try {
      d = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    if (d?.type === "last-prompt" && typeof d.lastPrompt === "string" && d.lastPrompt.trim()) return d.lastPrompt.trim();
    if (d?.type !== "user" || d.isMeta) continue;
    const c = d.message?.content;
    const said = typeof c === "string" ? c : lastText(c, "text");
    if (said?.trim() && !said.trimStart().startsWith("<")) return said.trim();
  }
  return null;
}

// What a sleeping agent's shell shows in place of the screen its CLI cleared: the last prompt and the last reply
// (`herdr-nebula recap` prints it faded, then ASLEEP_FOOTER).
export function recap(text) {
  const you = lastPrompt(text),
    said = lastReply(text);
  if (!you && !said) return null;
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  return [you && `You: ${cut(you, 600)}`, said && cut(said.trim(), 4000)].filter(Boolean).join("\n\n");
}

// The line under the recap, always printed: the board reads a pane for it to tell a painted sleep screen from a bare
// prompt (sleeper.js paintAsleep), so the sleep screen's own command line must never contain it.
export const ASLEEP_FOOTER = "Asleep. Enter wakes it, ctrl+c leaves a plain shell.";

function replyIn(d) {
  if (d?.type === "assistant") return lastText(d.message?.content, "text");
  const p = d?.payload;
  if (p?.type === "message" && p.role === "assistant") return lastText(p.content, "output_text");
  if (p?.type === "agent_message") return p.message || null;
  if (p?.type === "task_complete") return p.last_agent_message || null;
  return null;
}

function lastText(content, kind) {
  const texts = (Array.isArray(content) ? content : []).filter((c) => c?.type === kind && c.text?.trim()).map((c) => c.text);
  return texts.at(-1) ?? null;
}

// A reply's prose lines: code blocks dropped, and no table rows, rules or separators.
function proseLines(reply) {
  return String(reply ?? "")
    .replace(/```[\s\S]*?(```|$)/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^(\||[-*_]{3,}$|[┈┄─╼━]{3})/.test(l));
}

// A line without markdown marks, at most `max` characters.
function plain(line, max) {
  const text = line
    .replace(/^#+\s*|^>\s*|^[-*]\s+|^\d+\.\s+/, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text || null;
}

// One line from a reply: its first prose line, without markdown marks, at most `max` characters.
export function gist(reply, max = 140) {
  const line = proseLines(reply)[0];
  return line ? plain(line, max) : null;
}

// The question an agent that needs you asked: the last sentence ending in "?" in its reply, or null.
export function question(reply, max = 140) {
  const line = proseLines(reply)
    .reverse()
    .find((l) => l.includes("?"));
  if (!line) return null;
  const asked = plain(line, 1000)
    ?.split(/(?<=[.!?])\s+/)
    .reverse()
    .find((x) => x.endsWith("?"));
  return asked ? plain(asked, max) : null;
}

// The line to quote: for an agent that needs you the question it asked (else its first prose line), for a finished
// one its first prose line. status: the board's ("needs", "unseen", ...).
export const replyLine = (reply, status) => (status === "needs" ? (question(reply) ?? gist(reply)) : gist(reply));
