// The terminal right-click menu of the nebula layout (its root names this mod as "terminal_menu"; Herdr's own menu
// mod is untouched and still does the tab and space menus). First the links on the pane's screen, to copy a file's full
// path or a web address (lib/links.js), then the items of Herdr's own pane menu.
// props from Herdr: { tab: "pane", target: { pane, terminal }, overlay }. ↑/↓ move, Enter runs, Esc closes.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, theme, keys, terminals, terminalRows, panes, exec, shared, settings } from "herdr";
import { linksOnScreen, copyText, keyLabel } from "./lib/links.js";
import { sessionOf, TRANSCRIPT_LINKS } from "./lib/reply.js";
import { fs, setTextScale } from "./lib/scale.js";
import { mergeSettings } from "./lib/settings.js";
import { SETTINGS } from "./lib/shared.js";

const chrome = (name) => `mods/workspace-chrome/${name}.svg`;

// The text a pane shows now: the scrolled view of its history, else its last screen.
function visibleText(target, rows) {
  const total = terminalRows(target.terminal, 0, 1)?.total;
  if (!total) return "";
  const scroll = panes().find((p) => p.pane === target.pane)?.scroll;
  const count = Math.min(128, scroll?.len ?? rows ?? 128);
  const got = terminalRows(target.terminal, scroll?.offset ?? Math.max(0, total - count), count);
  return (got?.rows ?? []).map((r) => r.cells.map((c) => c.text || " ").join("")).join("\n");
}

// Herdr's own pane items (mods/menu/main.js in its home), as [label, command, args, icon].
function paneItems({ pane, terminal }) {
  const all = terminals(),
    term = all.find((t) => t.address === terminal),
    parent = term?.parent && all.find((t) => t.address === term.parent);
  // Once right-clicks go to the program, Shift+right-click still opens this menu.
  const toProgram = term?.labels?.["herdr.right-click"] === "program";
  // A terminal outside a tab (a window, a peek) has no pane to split, zoom or close.
  const inTab = panes().some((p) => p.pane === pane);
  return [
    ...(inTab
      ? [
          ["Rename", "pane.rename", { pane }, chrome("square-pen")],
          ["Split right", "pane.split", { direction: "right", pane }, chrome("panel-right")],
          ["Split down", "pane.split", { direction: "down", pane }, chrome("panel-bottom")],
          ["Zoom", "pane.zoom", { pane }, chrome("square")],
        ]
      : []),
    ...(term
      ? [
          toProgram
            ? ["Use Herdr right-click menu", "terminal.right_click", { terminal, to: "menu" }, chrome("terminal")]
            : ["Send right-clicks to pane", "terminal.right_click", { terminal, to: "program" }, chrome("terminal")],
        ]
      : []),
    ...(parent ? [[`Send back to ${parent.name || parent.address}`, "terminal.park", { terminal }, chrome("terminal")]] : []),
    ...(inTab ? [["Close pane", "pane.close", { pane }, chrome("x")]] : []),
  ];
}

function shortcut(command, args) {
  const bound = keys().find((b) => b.section === "global" && (b.action === command || b.action === `${command}:${args.direction}`));
  return keyLabel(bound?.keys);
}

export default class NebulaMenu extends View {
  init(_props, cx) {
    this.at = 0;
    this.links = null; // null while they are read: the items wait for them, so none moves under the pointer
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(async (cx) => {
      this.links = await this.readLinks().catch(() => []);
      cx.notify();
    });
  }

  async readLinks() {
    const target = props()?.target ?? {},
      term = terminals().find((t) => t.address === target.terminal),
      s = sessionOf(term?.labels?.["nebula.session"]);
    if (!s) return [];
    const screen = visibleText(target, term.rows);
    const r = await exec("/bin/sh", ["-c", TRANSCRIPT_LINKS[s.app], "sh", s.id], { timeout: 1000 });
    return linksOnScreen(r?.stdout, screen);
  }

  /** @returns {any[]} */
  items() {
    if (!this.links) return [];
    const links = this.links.map(({ label, url }) => ({
      label: url.startsWith("file://") ? "Copy path" : "Copy link",
      of: label,
      icon: "mods/nebula/icons/copy.svg",
      copy: copyText(url),
    }));
    const pane = paneItems(props()?.target ?? {}).map(([label, command, args, icon], i) => ({
      label,
      icon,
      key: shortcut(command, args),
      sep: (i === 0 && links.length > 0) || (i > 0 && command === "pane.close"),
      act: () => run(command, args),
    }));
    return [...links, ...pane];
  }

  choose(i, cx) {
    const it = this.items()[i];
    if (!it) return;
    if (it.copy) cx.write_to_clipboard(it.copy);
    closeOverlay(props()?.overlay);
    it.act?.();
  }

  render() {
    setTextScale(settings(), mergeSettings(shared(SETTINGS)).textSize);
    const t = theme(),
      list = this.items();
    return v_flex()
      .id("pane-menu")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(5)
      .bg(t.popover)
      .text_size(fs(13))
      .on_key_down((e, cx) => {
        if (e.key === "escape") closeOverlay(props()?.overlay);
        else if (!list.length) return;
        else if (e.key === "down") this.at = (this.at + 1) % list.length;
        else if (e.key === "up") this.at = (this.at + list.length - 1) % list.length;
        else if (e.key === "enter") this.choose(this.at, cx);
        else return;
        cx.notify();
      })
      .children(
        list.map((it, i) =>
          v_flex()
            .when(Boolean(it.sep), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
            .child(
              h_flex()
                .id(`pane-menu-${i}`)
                .h(31)
                .px(8)
                .gap(9)
                .rounded(7)
                .items_center()
                .text_color(t.foreground)
                .when(i === this.at, (el) => el.bg(t.selected))
                .hover((s) => s.bg(t.hover))
                .on_click((_e, cx) => this.choose(i, cx))
                .child(svg(it.icon).size(14).flex_none().text_color(t.muted))
                .child(div().flex_none().child(it.label))
                .child(
                  div()
                    .flex_1()
                    .min_w(0)
                    .truncate()
                    .text_color(t.muted)
                    .child(it.of ?? ""),
                )
                .child(
                  div()
                    .flex_none()
                    .text_size(fs(11))
                    .text_color(t.dim)
                    .child(it.key ?? ""),
                ),
            ),
        ),
      );
  }
}
