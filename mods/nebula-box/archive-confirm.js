// ArchiveConfirm is the small confirm the board opens for `a` while "ask before
// archiving" is on (role "archive-confirm"; props: { title, tab }). With `hide` (a closed session's id in the history)
// it asks before that session leaves the board instead. With `sleep` (a row id) it asks before `z` puts that agent to
// sleep, and the board does it (row action "sleep-go").
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, theme, run, shared, setShared } from "herdr";
import { tabCommand } from "./lib/actions.js";
import { archivedFlash, flashValue, HIDDEN_TEXT } from "./lib/flash.js";
import { withHidden } from "./lib/nebula-sessions.js";
import { FLASH, HIDDEN, ROW_ACTION } from "./lib/shared.js";
import { button, dialogTitle, escapeKey } from "./ui.js";
import { fs } from "./lib/scale.js";

// [title, line under the session name, button, button kind]
const ARCHIVE = [
  "Archive this session?",
  "Puts the agent to sleep and hides it. The Archived bar under the list (or A) shows it; u brings it back and resumes it.",
  "Archive",
  "primary",
];
const HIDE = [
  "Remove this session from the board?",
  "The board stops listing it and cannot bring it back. Its conversation stays on disk.",
  "Remove",
  "danger",
];
const SLEEP = ["Put this agent to sleep?", "Its CLI exits; the pane keeps its last exchange. Enter there resumes the conversation.", "Sleep", "primary"];

export class ArchiveConfirm {
  init(cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(300, () => this.handle.focus());
  }

  submit() {
    const p = props() ?? {};
    if (p.sleep) {
      setShared(ROW_ACTION, { id: p.sleep, action: "sleep-go", n: Date.now() });
      closeOverlay(p.overlay);
      return;
    }
    if (p.hide) {
      setShared(HIDDEN, withHidden(shared(HIDDEN), p.hide));
      setShared(FLASH, flashValue(HIDDEN_TEXT));
      closeOverlay(p.overlay);
      return;
    }
    const c = tabCommand("archive", p.tab);
    closeOverlay(p.overlay);
    run(c.name, c.args);
    setShared(FLASH, flashValue(archivedFlash(p.title), { tab: p.tab, title: p.title }));
  }

  render() {
    const t = theme(),
      p = props() ?? {},
      [title, body, label, kind] = p.sleep ? SLEEP : p.hide ? HIDE : ARCHIVE;
    return v_flex()
      .id("archive-confirm")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (escapeKey(e, cx, p.overlay)) return;
        if (e.key === "enter") {
          this.submit();
          cx.stop_propagation();
        }
      })
      .size_full()
      .p(20)
      .gap(14)
      .bg(t.popover)
      .text_color(t.foreground)
      .child(dialogTitle(t, title))
      .child(
        v_flex()
          .gap(3)
          .child(
            div()
              .min_w(0)
              .truncate()
              .text_size(fs(13))
              .font_medium()
              .child(p.title ?? ""),
          )
          .child(div().text_size(fs(12)).text_color(t.muted).child(body)),
      )
      .child(div().flex_1())
      .child(
        h_flex()
          .gap(8)
          .justify_end()
          .child(button(t, "ac-cancel", "Cancel", "plain", () => closeOverlay(p.overlay)))
          .child(button(t, "ac-archive", label, kind, () => this.submit())),
      );
  }
}
