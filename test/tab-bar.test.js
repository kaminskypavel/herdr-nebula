import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { askOnClose } from "../scripts/tab-bar.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HERDR = `import { spaces, run, openOverlay } from "herdr";
el.on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); });
run("tab.select", { id: c.id });
`;

// A Herdr home with this tab bar, installed twice: what is in it after, and whether the second run wrote anything.
function install(tabs) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "hn-tabs-"));
  fs.mkdirSync(path.join(home, "mods", "tabs"), { recursive: true });
  if (tabs) fs.writeFileSync(path.join(home, "mods", "tabs", "main.js"), tabs);
  const run = () => spawnSync(process.execPath, [path.join(root, "scripts", "tab-bar.mjs"), home], { encoding: "utf8" });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const layout = path.join(home, "layouts", "nebula.json"),
    at = fs.statSync(layout).mtimeMs;
  assert.equal(run().status, 0);
  assert.equal(fs.statSync(layout).mtimeMs, at);
  const bar = path.join(home, "mods", "nebula-tabs", "main.js");
  return { out: first.stdout, layout: fs.readFileSync(layout, "utf8"), bar: fs.existsSync(bar) ? fs.readFileSync(bar, "utf8") : null };
}

test("the tab bar's × opens the close dialog for its tab; the rest stays Herdr's", () => {
  const out = askOnClose(HERDR);
  assert.match(out, /openOverlay\(\{ mod: "nebula-box".*role: "close-tab", tab: c\.id/);
  assert.equal(out.includes("tab.close"), false);
  assert.match(out, /run\("tab\.select", \{ id: c\.id \}\)/);
});

test("the installer puts nebula's tab bar in the layout", () => {
  const { layout, bar } = install(HERDR);
  assert.equal(bar, askOnClose(HERDR));
  assert.match(layout, /"mod": "nebula-tabs"/);
  assert.doesNotMatch(layout, /"mod": "tabs"/);
  JSON.parse(layout);
});

test("a tab bar nebula does not know, or none, leaves Herdr's own in the layout and says so", () => {
  for (const tabs of [HERDR.replace("c.id }); });", "tab.id }); });"), HERDR.replace(", openOverlay", ""), ""]) {
    const { out, layout, bar } = install(tabs);
    assert.equal(bar, null);
    assert.match(layout, /"mod": "tabs"/);
    assert.match(out, /closes without asking/);
  }
});
