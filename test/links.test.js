import { test } from "node:test";
import assert from "node:assert/strict";
import { linksOnScreen, copyText, keyLabel } from "../mods/nebula/lib/links.js";

const said = (text) => JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text }] } });

test("linksOnScreen lists the links whose label is on screen, in screen order, the newest of two with one label", () => {
  const transcript = [
    said("[🔗 Plan](file:///old/plan.html) and [🔗 Gone](file:///gone.html)"),
    said("[🔗 Docs hub](https://example.com/docs)\n[🔗 Plan](file:///new/plan.html)\n[x](https://short.example)"),
  ].join("\n");
  assert.deepEqual(linksOnScreen(transcript, "⏺ Done:\n  🔗 Plan\n  🔗 Docs hub\n x"), [
    { label: "🔗 Plan", url: "file:///new/plan.html" },
    { label: "🔗 Docs hub", url: "https://example.com/docs" },
  ]);
  assert.deepEqual(linksOnScreen(transcript, "nothing here"), []);
  assert.deepEqual(linksOnScreen(null, "🔗 Plan"), []);
  // A sleep screen prints the link as it was written.
  assert.deepEqual(linksOnScreen(null, "[🔗 Film](file:///film.mp4)"), [{ label: "🔗 Film", url: "file:///film.mp4" }]);
});

test("linksOnScreen leaves out a label that is only part of a longer one on screen", () => {
  const transcript = [said("[Small studios](https://old.example)"), said("[🔗 Small studios](file:///new.html)")].join("\n");
  assert.deepEqual(linksOnScreen(transcript, "🔗 Small studios"), [{ label: "🔗 Small studios", url: "file:///new.html" }]);
});

test("linksOnScreen finds a label the CLI wrapped over two lines, or drew without its markdown marks", () => {
  const transcript = said("[🔗 Who could **buy** it, round 2 (limits in `its` appendix)](file:///a.html)");
  assert.deepEqual(linksOnScreen(transcript, "  🔗 Who could buy it, round 2 (limits in\n  its appendix)\n"), [
    { label: "🔗 Who could buy it, round 2 (limits in its appendix)", url: "file:///a.html" },
  ]);
});

test("copyText is a file's full path, or a web link as it is", () => {
  assert.equal(copyText("file:///Users/x/my%20docs/a.html#round-2"), "/Users/x/my docs/a.html");
  assert.equal(copyText("file://localhost/tmp/100%.txt"), "/tmp/100%.txt");
  assert.equal(copyText("http://127.0.0.1:4100/?a=1#b"), "http://127.0.0.1:4100/?a=1#b");
});

test("keyLabel draws a binding as the Mac menus do", () => {
  assert.equal(keyLabel("cmd-shift-d"), "⇧⌘D");
  assert.equal(keyLabel("shift-cmd-enter"), "⇧⌘Enter");
  assert.equal(keyLabel(undefined), "");
});
