// The links an agent's pane shows, for the terminal right-click menu (mods/nebula-menu). A terminal link is a label
// with a hidden address (OSC 8), and Herdr gives a mod the text on screen but not the address. The agent's transcript
// has both ("[Plan](file:///...)"), so the links on screen are the transcript's links whose label is in the visible
// text. Pure; no herdr imports, so node can test it.
import { repliesIn } from "./reply.js";

const LINK = /\[([^\]\n]+)\]\(<?((?:file|https?):\/\/[^)\s>]+)>?\)/g;
const MAX = 8;

// Without whitespace and markdown marks: the CLI wraps a long label over lines and drops its ** and `.
const squash = (s) => String(s ?? "").replace(/[\s*`]+/g, "");

/**
 * The links of the agent's replies whose label is in `screen` (the visible text), in screen order. Two links with one
 * label: the newest wins.
 * ponytail: a label that also reads as plain text on screen is listed too; the menu shows the label, so it is visible.
 * @returns {{ label: string, url: string }[]}
 */
export function linksOnScreen(transcript, screen) {
  const text = squash(screen),
    found = new Map();
  // The screen first: a sleep screen prints a link as it was written, address included.
  for (const reply of [String(screen ?? ""), ...repliesIn(transcript)]) {
    // Within one reply the last one is the newest.
    for (const [, label, url] of [...reply.matchAll(LINK)].reverse()) {
      const key = squash(label),
        at = key.length > 2 ? text.lastIndexOf(key) : -1;
      if (at >= 0 && !found.has(key)) found.set(key, { label: label.replace(/[*`]/g, "").trim(), url, at });
    }
  }
  const all = [...found].map(([key, l]) => ({ ...l, end: l.at + key.length }));
  return all
    .filter((l) => !all.some((o) => o !== l && o.at <= l.at && o.end >= l.end)) // an older, shorter label inside a longer one
    .sort((a, b) => a.at - b.at)
    .slice(-MAX)
    .map(({ label, url }) => ({ label, url }));
}

/** What copying a link puts on the clipboard: a file's full path, any other link's address. */
export function copyText(url) {
  if (!url.startsWith("file://")) return url;
  const path = url.replace(/^file:\/\/[^/]*/, "").replace(/[?#].*$/, "");
  try {
    return decodeURIComponent(path);
  } catch {
    return path; // a stray % in the name
  }
}

/** A key binding as the menu shows it: "cmd-shift-d" -> "⇧⌘D". */
export function keyLabel(keys) {
  const parts = String(keys ?? "")
      .toLowerCase()
      .split("-"),
    key = parts.pop() || "-";
  const held = [
    ["⌃", "ctrl"],
    ["⌥", "alt"],
    ["⇧", "shift"],
    ["⌘", "cmd", "super", "secondary"],
  ].filter(([, ...names]) => names.some((n) => parts.includes(n)));
  return keys ? held.map(([glyph]) => glyph).join("") + key[0].toUpperCase() + key.slice(1) : "";
}
