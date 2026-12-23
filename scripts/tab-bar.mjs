// Writes the nebula layout and its tab bar into a Herdr home: node scripts/tab-bar.mjs <herdr-home>
//
// The tab bar is Herdr's own `tabs` mod, except that a tab's × asks first (nebula-box close-tab.js), as ⌘W does. A mod
// cannot import another mod's files, and Herdr puts back the mods it ships, so mods/nebula-tabs is a copy of it with
// that one call changed. When the call is not there (another Herdr version), the layout keeps Herdr's own tab bar.
// ponytail: a tab bar changed by a Herdr update reaches nebula at the next install.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLOSE = 'run("tab.close", { id: c.id })';
const ASK = 'openOverlay({ mod: "nebula-box", kind: "dialog", modal: true, width: 460, height: 170, props: { role: "close-tab", tab: c.id } })';

/** Herdr's tab bar with its × asking first, or null when `source` is not the one this knows. */
export const askOnClose = (source) =>
  source.split(CLOSE).length === 2 && /import \{[^}]*\bopenOverlay\b[^}]*\} from "herdr"/.test(source) ? source.replace(CLOSE, ASK) : null;

/** The nebula layout with nebula's tab bar in place of Herdr's. */
export const withTabBar = (layout) => layout.replace('"mod": "tabs"', '"mod": "nebula-tabs"');

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");

// Unchanged files stay untouched, so Herdr does not reload for nothing.
function write(file, text) {
  if (read(file) === text) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const home = process.argv[2];
  const layout = fs.readFileSync(new URL("../layouts/nebula.json", import.meta.url), "utf8");
  const bar = askOnClose(read(path.join(home, "mods", "tabs", "main.js")));
  if (bar) {
    write(path.join(home, "mods", "nebula-tabs", "main.js"), bar);
    write(path.join(home, "mods", "nebula-tabs", "mod.json"), '{ "place": "none", "title": "Tabs (nebula)" }\n');
  } else console.log("tab bar: kept Herdr's own, so a tab's × closes without asking (its code is not the one nebula knows)");
  write(path.join(home, "layouts", "nebula.json"), bar ? withTabBar(layout) : layout);
}
