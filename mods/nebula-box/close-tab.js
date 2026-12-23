// CloseTab asks before ⌘W or a tab's × (scripts/tab-bar.mjs) closes a tab (role "close-tab"; props: { tab }). Herdr itself only asks before closing a workspace's last tab, and
// closing a tab ends what runs in it. Enter closes it, Esc (or ⌘W again) keeps it, and A archives a session instead
// (kept, out of the way).
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, theme, run, spaces, terminals } from "herdr";
import { button, dialogTitle, escapeKey } from "./ui.js";
import { fs } from "./lib/scale.js";
import { sessionsIn } from "./lib/status.js";

export class CloseTab {
  init(cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(300, () => this.handle.focus());
  }

  // The command first, then close: a closed dialog's code stops.
  act(name) {
    const p = props() ?? {};
    run(name, name === "tab.close" ? { id: p.tab, confirmed: true } : { id: p.tab });
    closeOverlay(p.overlay);
  }

  render() {
    const t = theme(),
      p = props() ?? {},
      n = sessionsIn(terminals(), p.tab), // 0 for a plain terminal
      name = spaces()
        .flatMap((s) => s.tabs ?? [])
        .find((x) => x.id === p.tab)?.name;
    return v_flex()
      .id("close-tab")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (escapeKey(e, cx, p.overlay)) return;
        if (e.key === "enter") this.act("tab.close");
        else if (e.key === "a" && n) this.act("tab.settle");
        else return;
        cx.stop_propagation();
      })
      .size_full()
      .p(20)
      .gap(14)
      .bg(t.popover)
      .text_color(t.foreground)
      .child(dialogTitle(t, `Close ${name || "this tab"}?`))
      .child(
        div()
          .text_size(fs(12))
          .text_color(t.muted)
          .child(
            n
              ? `Ends its ${n === 1 ? "session" : `${n} sessions`}. Archive keeps ${n === 1 ? "it" : "them"}, out of the way (A).`
              : "Ends whatever runs in it.",
          ),
      )
      .child(div().flex_1())
      .child(
        h_flex()
          .gap(8)
          .justify_end()
          .child(button(t, "ct-cancel", "Cancel", "plain", () => closeOverlay(p.overlay)))
          .when(n > 0, (el) => el.child(button(t, "ct-archive", "Archive", "plain", () => this.act("tab.settle"))))
          .child(button(t, "ct-close", "Close", "danger", () => this.act("tab.close"))),
      );
  }
}
