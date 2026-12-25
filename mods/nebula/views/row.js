// The lines every view draws: a session, a sub-agent under it, a worktree band and a repo
// header. They only draw; lib/viewmodel.js decides what is
// there. A virtual list's renderer takes no handlers, so `click` is optional: the plain
// views (Cards, Columns) pass it, the lists answer on_item_click in the board instead.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { COLOR } from "../lib/status.js";
import { bandStats, bandSummary, keepsAwake, summaryParts, vacantHint, BAND_COLOR } from "../lib/viewmodel.js";
import { rowMeta } from "../lib/rowmeta.js";
import { rowText } from "../lib/prompt.js";
import { pulseOf, nudging, popping } from "../lib/attention.js";
import { animate, reduced, BOB, BREATHE, ENTER, ENTER_RISE, NUDGE, POP, SPRING, STAR, STAR_MS } from "../lib/motion.js";
import { rowLook } from "../lib/rowstyle.js";
import { fs, rh } from "../lib/scale.js";
import { portUrl } from "../lib/ports.js";

const PORTS_SHOWN = 3;

// Row heights, for the virtual lists, which place rows by stated sizes.
// `sessionTall` is a session row with the prompt line under its title.
// asleep: a stopped or asleep session, one small line (the 2026-11-22 rows pick); sessionTall: a live one with its prompt.
export const HEIGHT = { repo: 28, band: 30, session: 26, sessionTall: 38, asleep: 22, vacant: 26, sub: 22, shelf: 30, empty: 40 };

// The stated height of an item in a virtual list; opts: { promptLine } (the setting).
// One small line: a stopped or asleep agent, or a plain terminal.
const compact = (row) => (row.exited && !row.archived) || row.kind === "shell";
const rowHeight = (row, promptLine) => (compact(row) ? HEIGHT.asleep : rowText(row, promptLine).sub ? HEIGHT.sessionTall : HEIGHT.session);
export const itemHeight = (item, opts = {}) =>
  rh(item.type === "session" ? rowHeight(item.row, opts.promptLine !== false) : HEIGHT[item.type]) - (item.tight ? STRIP_TOP - TIGHT_TOP : 0);

const tone = (status, t) => t[COLOR[status]] ?? t.unknown;

// `hollow` (an archived session) draws a ring instead of a filled dot. A `fresh` dot (a state only seconds
// old: needs you, working, an unseen finish) pulses for those seconds (lib/attention.js).
export function ball(status, t, size = 8, hollow = false, fresh = false) {
  const b = div()
    .size(size)
    .rounded_full()
    .flex_none()
    .when(hollow, (el) => el.border(1.5).border_color(tone(status, t)))
    .when(!hollow, (el) => el.bg(tone(status, t)));
  const pulse = hollow ? null : pulseOf(status, fresh);
  return pulse ? animate(b, (el) => el.loop("opacity", pulse)) : b;
}

// A session row's dot. Working: Claude Code's star spinner in the working color, in the same box as the dot.
// Done, unseen and fresh: the dot is drawn big for its first moments and springs back to size (it renders once
// big, then small, so the spring has a start and a target). Still (the plain dot) when the row is archived or
// motion is reduced.
export function rowDot(row, t, size = 8) {
  // A plain terminal: the terminal icon, muted, where an agent's dot goes.
  if (row.kind === "shell" && !row.archived)
    return div()
      .size(size)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .child(svg("mods/nebula/icons/square-terminal.svg").size(11).flex_none().text_color(t.muted));
  // Asleep: a dim moon where the dot goes; stopped: a dim ring. Live rows keep their colored dot.
  if (row.exited && !row.archived)
    return div()
      .size(size)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .child(
        row.asleep ? svg("mods/nebula/icons/moon.svg").size(10).flex_none().text_color(t.dim) : div().size(7).rounded_full().border(1.5).border_color(t.dim),
      );
  if (row.archived || reduced()) return ball(row.status, t, size, row.archived, row.fresh);
  if (row.status === "unseen" && row.fresh) {
    const side = popping(row, Date.now()) ? POP : size,
      pulse = pulseOf("unseen", true);
    const dot = div().id(`pop-${row.id}`).w(side).h(side).flex_none().rounded_full().bg(tone(row.status, t)).spring("width", SPRING).spring("height", SPRING);
    return div()
      .size(size)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .child(pulse ? dot.loop("opacity", pulse) : dot);
  }
  if (row.status !== "working") return ball(row.status, t, size, row.archived, row.fresh);
  return div().size(size).flex_none().flex().items_center().justify_center().text_size(fs(11)).line_height(1).text_color(t.ansi3).frames(STAR, STAR_MS);
}

// The color of a row's age: red for needs you, cyan for an unseen finish, else `plain` (what the view uses).
export const ageColor = (look, t, plain) => (look.ageTone === "needs" ? t.ansi1 : look.ageTone === "unseen" ? t.ansi6 : plain);

// The right-hand words of a row; `bold` for needs you. An archived row's are its worktree, which can be long.
const AGE_MAX = 170;
const age = (text, color, bold = false) =>
  h_flex()
    .flex_none()
    .max_w(AGE_MAX)
    .items_center()
    .gap(4)
    .text_size(fs(12))
    .text_color(color)
    .when(bold, (el) => el.font_semibold())
    .child(div().min_w(0).truncate().child(text));

// The agent's icon; while the row works it bobs 2px up and down, on a wrapper so the line does not move.
const agentGlyph = (row, icon, t) => {
  const glyph = svg(icon).size(12).flex_none().text_color(t.muted);
  if (row.status !== "working" || row.archived) return glyph;
  return animate(div().relative().size(12).flex_none().child(glyph), (el) => el.loop("top", BOB));
};

// The agent's icon (12px, muted like the text) and its model and effort; null when there is nothing to say,
// and when the row is neither selected nor running something other than its project's usual agent and
// model (lib/rowmeta.js stampOdd): the common case stays quiet. The text shrinks and truncates, so a long
// value never pushes the age off.
export function metaLine(row, t, size = 12, selected = false) {
  if (row.kind === "shell" || (!selected && !row.metaOdd)) return null; // a terminal's title already names its program
  const { icon, text } = rowMeta(row);
  if (!icon && !text) return null;
  return h_flex()
    .min_w(0)
    .items_center()
    .gap(5)
    .text_size(fs(size))
    .text_color(t.muted)
    .when(Boolean(icon), (el) => el.child(agentGlyph(row, icon, t)))
    .when(Boolean(text), (el) => el.child(div().min_w(0).truncate().child(text)));
}

// A session's title, colored by its state (lib/rowstyle.js): bold when it needs you or finished unseen, white
// (regular) when live and seen, dim when stopped, asleep or archived, so a live row never reads like an asleep one. An archived one is italic with an archive icon before it.
// A row that needs you keeps a white title: red is only its dot, its left bar and "needs you" (all red read as harsh).
const TITLE_COLOR = { needs: "foreground", unseen: "foreground", seen: "foreground", plain: "foreground", dim: "dim", shell: "muted" };
export function title(row, t, look = rowLook(row)) {
  const text = div()
    .min_w(0)
    .truncate()
    .text_color(t[TITLE_COLOR[look.title]])
    .when(look.title === "needs" || look.title === "unseen", (el) => el.font_semibold())
    .when(row.archived, (el) => el.italic())
    .child(row.title);
  return row.archived
    ? h_flex().min_w(0).items_center().gap(5).child(svg("mods/nebula/icons/archive.svg").size(12).flex_none().text_color(t.dim)).child(text)
    : text;
}

// The ports a session listens on as links (":3000 :5173"), for the plain views (Cards, Columns), or null.
// A click opens localhost:<port> and stops there, so the row under it does not open the agent too.
export function portLinks(row, t, open, size = 11) {
  const ports = (row.ports ?? []).slice(0, PORTS_SHOWN);
  if (!ports.length) return null;
  return h_flex()
    .flex_none()
    .gap(6)
    .text_size(fs(size))
    .children(
      ports.map((p) =>
        div()
          .id(`port-${row.id}-${p}`)
          .text_color(t.accent)
          .cursor_pointer()
          .hover((s) => s.underline())
          .tooltip(`Open ${portUrl(p)}`)
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => {
            cx.stop_propagation();
            open(p, cx);
          })
          .child(`:${p}`),
      ),
    );
}

// A session's ports at the right end of its row in Tree, in fixed-width cells: that list
// take no handler inside a row, so the board finds the port a click hit by its distance from the
// list's right edge (lib/ports.js portAt, with PORT_HIT). Cards and Columns use portLinks.
const LIST_PAD = 8, // virtualList's px
  ROW_PAD = 10, // sessionLine's pr
  CELL = 42,
  CELL_GAP = 4;
// A worktree header's star is its last cell (bandLine): a click this near the list's right edge is on it.
const STAR_CELL = 14;
export const STAR_HIT = LIST_PAD + ROW_PAD + STAR_CELL + 4;
export const PORT_HIT = () => ({ inset: LIST_PAD + ROW_PAD, width: rh(CELL), gap: CELL_GAP, shown: PORTS_SHOWN });

function portCells(row, t) {
  const ports = (row.ports ?? []).slice(0, PORTS_SHOWN);
  if (!ports.length) return null;
  return h_flex()
    .flex_none()
    .gap(CELL_GAP)
    .text_size(fs(11))
    .children(
      ports.map((p) =>
        div()
          .w(rh(CELL))
          .flex()
          .justify_end()
          .text_color(t.accent)
          .cursor_pointer()
          .hover((s) => s.underline())
          .tooltip(`Open ${portUrl(p)}`)
          .child(`:${p}`),
      ),
    );
}

// A row that just began needing you wiggles sideways for its first moments (lib/attention.js nudging).
export const nudged = (el, row, now = Date.now()) => (nudging(row, now) ? animate(el.relative(), (e) => e.loop("left", NUDGE)) : el);

// A row that appeared for the first time: drawn invisible and 6 px down while `phase` is "from", at rest once it is
// "to", and the transitions carry it across (lib/motion.js trackEntering). `id` is the id the row has anyway.
export function entering(el, phase, id) {
  if (!phase || reduced()) return el;
  const from = phase === "from";
  return el
    .id(id)
    .relative()
    .top(from ? ENTER_RISE : 0)
    .opacity(from ? 0 : 1)
    .transition("top", ENTER)
    .transition("opacity", ENTER);
}

// The coffee cup beside the title of an agent kept awake (Herdr's pin): the sleep timer leaves it alone. Also beside the
// name of its project, and of its worktree when folded (keepsAwake).
export const awakeIcon = (t) => svg("mods/nebula/icons/coffee.svg").size(11).flex_none().text_color(t.accent);
// The star of a worktree the user marked: filled in the accent, like the cup (yellow is the working star's); an outline when not.
export const starIcon = (on, t) =>
  svg(`mods/nebula/icons/star${on ? "-filled" : ""}.svg`)
    .size(12)
    .flex_none()
    .text_color(on ? t.accent : t.muted);
export const badge = (text, t) => div().flex_none().px(4).rounded(3).border(1).border_color(t.border).text_size(fs(11)).text_color(t.muted).child(text);

// A 3px bar down the left edge of a row, inset 6px top and bottom: red for needs you, the accent for the
// selected row. `height` is the row's own (the lists state it), so the bar needs no stretch from its parent.
const CONTENT_W = 560; // the widest a session row's content gets (Tree)

// The bar of a row that needs you breathes (`breathe`: while nobody is looking at it).
export const breathing = (bar, breathe) => (breathe ? animate(bar, (el) => el.loop("opacity", BREATHE)) : bar);

const edgeBar = (color, height, breathe = false) =>
  breathing(
    div()
      .absolute()
      .left(0)
      .top(6)
      .h(Math.max(4, height - 12))
      .w(3)
      .rounded(2)
      .bg(color),
    breathe,
  );

export function sessionLine(row, t, { selected, indent = 14, click = null, pinned = false, promptLine = true, viewing = new Set(), enter = null }) {
  const meta = metaLine(row, t, 12, selected),
    ports = portCells(row, t),
    look = rowLook(row);
  const text = rowText(row, promptLine);
  const height = rh(rowHeight(row, promptLine)),
    asleep = compact(row);
  // Needs you wins the left edge; a selected row then shows the fill and an accent outline instead of the accent bar.
  const outline = pinned || (selected && look.bar === "needs");
  return entering(h_flex(), enter, `session-${row.id}`)
    .relative()
    .h(height)
    .flex_none()
    .items_center()
    .gap(10)
    .pl(indent)
    .pr(10)
    .rounded(6)
    .text_size(fs(asleep ? 12 : 13))
    .when(selected, (el) => el.bg(t.selected))
    .when(!selected, (el) => el.hover((s) => s.bg(t.hover)))
    .when(outline, (el) => el.border_1().border_color(t.accent))
    .when(Boolean(row.prompt), (el) => el.tooltip(row.prompt))
    .when(Boolean(click), (el) =>
      el
        .id(`session-${row.id}`)
        .cursor_pointer()
        .on_click((_e, cx) => click(row.id, cx)),
    )
    .when(look.bar === "needs", (el) => el.child(edgeBar(t.ansi1, height, !viewing.has(row.id))))
    .when(selected && look.bar !== "needs", (el) => el.child(edgeBar(t.accent, height)))
    .child(
      // The content stops at CONTENT_W so the age sits near the title on a wide board; the row's fill still spans.
      // The ports stay at the row's right edge (the lists find a clicked port by its distance from there).
      nudged(h_flex(), row)
        .w_full()
        .min_w(0)
        .max_w(rh(CONTENT_W))
        .items_center()
        .gap(10)
        .child(rowDot(row, t))
        .child(
          v_flex()
            .flex_1()
            .min_w(0)
            .child(
              h_flex()
                .min_w(0)
                .items_center()
                .gap(10)
                .child(title({ ...row, title: text.title }, t, look))
                .when(Boolean(row.badge), (el) => el.child(badge(row.badge, t)))
                .when(Boolean(row.awake), (el) => el.child(awakeIcon(t)))
                .when(Boolean(meta), (el) => el.child(meta)),
            )
            .when(Boolean(text.sub), (el) => el.child(div().min_w(0).truncate().text_size(fs(12)).text_color(t.muted).child(text.sub))),
        )
        .child(
          pinned && look.ageTone !== "needs"
            ? age("pinned", t.muted)
            : row.exited && !row.archived
              ? age(selected ? look.ageText : look.ageText.split(" · ")[0], t.dim) // "asleep"; "· Enter resumes" once selected
              : age(look.ageText, ageColor(look, t, t.muted), look.ageTone === "needs"),
        ),
    )
    .when(Boolean(ports), (el) => el.child(div().ml_auto().child(ports)));
}

// The line under a band with no session: it can hold the cursor, `p` and `d` act on it.
export function vacantLine(item, t, { selected, indent = 14, click = null }) {
  return h_flex()
    .relative()
    .h(rh(HEIGHT.vacant))
    .flex_none()
    .items_center()
    .pl(indent)
    .pr(10)
    .rounded(6)
    .text_size(fs(12))
    .text_color(t.muted)
    .when(selected, (el) => el.bg(t.selected))
    .when(!selected, (el) => el.hover((s) => s.bg(t.hover)))
    .when(Boolean(click), (el) =>
      el
        .id(`vacant-${item.band.path}`)
        .cursor_pointer()
        .on_click((_e, cx) => click(item.key, cx)),
    )
    .child(div().min_w(0).truncate().child(vacantHint(item.band)));
}

// A line under a session for the sub-agents it runs (lib/subagents.js subLines): their header ("8 agents", folds on a
// click), one of them, or "+N more". A thin rail from the header's arrow ties the rows to it and turns in at the last;
// a dot shows only on one that needs you. The ages line up with the session rows' (their indent is 16 less).
const SUB_ARROW = 10;
export function subLine(item, t, { indent = 30 }) {
  const { part, sub, last } = item,
    height = rh(HEIGHT.sub),
    head = part === "head",
    needs = head ? item.folded && item.needs : sub?.status === "needs",
    ageText = head ? item.age : sub?.age;
  const rail = div()
    .absolute()
    .left(indent + SUB_ARROW / 2 - 1)
    .top(0)
    .h(last ? Math.round(height / 2) : height)
    .w(last ? 7 : 1)
    .border_l(1)
    .when(Boolean(last), (el) => el.border_b(1).rounded_bl(3))
    .border_color(t.border);
  const text = div()
    .min_w(0)
    .truncate()
    .text_color(head || (sub && sub.status !== "seen") ? t.muted : t.dim)
    .child(head || !sub ? item.text : sub.text);
  return h_flex()
    .relative()
    .h(height)
    .flex_none()
    .items_center()
    .pl(indent)
    .pr(10)
    .rounded(6)
    .text_size(fs(12))
    .when(part !== "row", (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)))
    .when(Boolean(sub), (el) => el.tooltip(sub.tip))
    .when(!head, (el) => el.child(rail))
    .child(
      h_flex()
        .w_full()
        .min_w(0)
        .max_w(rh(CONTENT_W) - 16)
        .items_center()
        .gap(6)
        .child(
          div()
            .w(SUB_ARROW)
            .flex_none()
            .text_size(fs(11))
            .text_color(t.dim)
            .when(head, (el) => el.child(item.folded ? "\u25b8" : "\u25be")),
        )
        // A terminal's own sub-agents sit one step in from it.
        .pl(Math.max(0, (sub?.lines.length ?? 0) - 1) * 10)
        .when(needs, (el) => el.child(ball("needs", t, 6)))
        .child(text)
        .when(Boolean(sub?.badge), (el) => el.child(badge(sub.badge, t)))
        .child(div().flex_1())
        .when(Boolean(ageText), (el) => el.child(age(ageText, t.muted).text_size(fs(11)))),
    );
}

// The faint strip behind a header's text, from 10 px before its arrow to the row's end; the room above it parts the groups
// (less of it under a folded header: `tight`, lib/viewmodel.js).
const STRIP_TOP = 10,
  TIGHT_TOP = 4,
  STRIP_END = 2;
const strip = (t, indent, top, selected = false) =>
  div()
    .absolute()
    .left(indent - 10)
    .right(0)
    .top(top)
    .bottom(STRIP_END)
    .rounded(6)
    .bg(selected ? t.selected : t.raised)
    .opacity(selected ? 1 : 0.35); // well under the selected row's fill

// A worktree's header, in the same shape as the Archived line under it (shelfLine): a chevron, its branch name, then
// (folded) its sessions' status counts, then its ahead and diff counts in small colored text. One
// header style (the 2026-11-22 session-rows pick, B), but it is a label, not a title: small and grey on a faint strip
// with room above it, and its sessions, white, sit one step in, so the two never read alike (2026-12-22; they sat
// flush before). At its right end the star the user marks it with: faint until it is on or under the pointer.
export function bandLine(item, t, { indent = 10, selected = false, click = null, menu = null, drop = null, star = null }) {
  const { band, folded } = item,
    top = item.tight ? TIGHT_TOP : STRIP_TOP,
    parts = bandStats(band),
    counts = folded ? bandSummary(band) : [];
  return (
    h_flex()
      .h(itemHeight(item))
      .tooltip(band.label) // the header leaves out feat/ and the like, and a long name is cut
      .relative()
      .flex_none()
      .pt(top)
      .pb(STRIP_END)
      .items_center()
      .gap(8)
      .pr(10)
      .text_size(fs(11))
      .text_color(selected ? t.foreground : t.muted)
      .child(strip(t, indent, top, selected))
      .when(Boolean(click), (el) =>
        el
          .id(`band-${band.path}`)
          .cursor_pointer()
          .on_click((_e, cx) => click(`band:${band.path}`, cx)),
      )
      .when(Boolean(menu), (el) => el.id(`band-${band.path}`).on_mouse_down("right", (e, cx) => menu(`band:${band.path}`, e, cx)))
      .when(Boolean(drop), (el) => el.id(`band-${band.path}`).on_mouse_up("left", (_e, cx) => drop(`band:${band.path}`, cx)))
      // The arrow is the part of the header that folds it (board.js onArrow): it lights up under the pointer, from the row's edge.
      .child(
        div()
          .w(indent + 10)
          .pl(indent)
          .flex_none()
          .cursor_pointer()
          .text_color(t.muted)
          .hover((s) => s.text_color(t.foreground))
          .child(folded ? "\u25b8" : "\u25be"),
      )
      .child(
        h_flex()
          .flex_1()
          .min_w(0)
          .gap(6)
          .items_center()
          .child(div().min_w(0).truncate().font_medium().child(item.name))
          .when(folded && keepsAwake(band), (el) => el.child(awakeIcon(t))),
      )
      .when(counts.length > 0, (el) =>
        el.child(
          h_flex()
            .gap(8)
            .items_center()
            .flex_none()
            .children(counts.map((p) => chip(p, t))),
        ),
      )
      .when(parts.length > 0, (el) =>
        el.child(
          h_flex()
            .flex_none()
            .gap(6)
            .text_size(fs(9)) // the one text under 11 px: the user likes the git numbers and wants them small (2026-12-22)
            .opacity(0.8)
            .children(parts.map((p) => div().flex_none().text_color(t[BAND_COLOR[p.kind]]).child(p.text))),
        ),
      )
      .child(
        div()
          .w(STAR_CELL)
          .flex_none()
          .flex()
          .justify_end()
          .cursor_pointer()
          .opacity(band.starred ? 1 : 0.35)
          .hover((s) => s.opacity(1))
          .tooltip(band.starred ? "Unstar · *" : "Star · *")
          .when(Boolean(star), (el) =>
            el
              .id(`star-${band.path}`)
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .on_click((_e, cx) => {
                cx.stop_propagation(); // the header under it folds on a click
                star(band.path, cx);
              }),
          )
          .child(starIcon(band.starred, t)),
      )
  );
}

export const chip = (p, t) =>
  h_flex()
    .gap(4)
    .items_center()
    .text_size(fs(11))
    .text_color(tone(p.status, t))
    .child(ball(p.status, t))
    .child(div().child(String(p.n)));

const chips = (repo, t) =>
  h_flex()
    .gap(8)
    .items_center()
    .flex_none()
    .children(summaryParts(repo).map((p) => chip(p, t)));

export function repoLine(repo, t, { folded, selected, click = null }) {
  return h_flex()
    .h(rh(HEIGHT.repo))
    .flex_none()
    .items_center()
    .gap(8)
    .px(10)
    .rounded(6)
    .text_size(fs(13))
    .when(selected, (el) => el.bg(t.selected))
    .when(!selected, (el) => el.hover((s) => s.bg(t.hover)))
    .when(Boolean(click), (el) =>
      el
        .id(`repo-${repo.root}`)
        .cursor_pointer()
        .on_click((_e, cx) => click(`repo:${repo.root}`, cx)),
    )
    .child(
      div()
        .w(10)
        .flex_none()
        .text_size(fs(11))
        .text_color(t.dim)
        .child(folded ? "▸" : "▾"),
    )
    .child(div().min_w(0).truncate().font_semibold().text_color(t.foreground).child(repo.name))
    .when(keepsAwake(repo), (el) => el.child(awakeIcon(t)))
    .child(div().flex_1())
    .child(chips(repo, t));
}

// The "Archived · N" header at a project's end: a worktree header (bandLine) greyed out, folded (▸) or open (▾) above
// the archived rows. A click shows or hides them; lists without per-row handlers send it through on_item_click with
// the item's key.
export const shelfLine = (item, t, click = null, indent = 10, top = item.tight ? TIGHT_TOP : STRIP_TOP) =>
  h_flex()
    .h(itemHeight(item))
    .relative()
    .flex_none()
    .pt(top)
    .pb(STRIP_END)
    .items_center()
    .gap(8)
    .pl(indent)
    .pr(10)
    .text_size(fs(11))
    .text_color(t.muted)
    .child(strip(t, indent, top))
    .cursor_pointer()
    .hover((s) => s.text_color(t.foreground))
    .when(Boolean(click), (el) => el.id(`shelf-${item.key}`).on_click((_e, cx) => click(item.key, cx)))
    .child(
      div()
        .flex_none()
        .w(10)
        .child(item.open ? "\u25be" : "\u25b8"),
    )
    .child(div().flex_none().font_medium().child(item.text));

export const emptyLine = (text, t) => h_flex().h(rh(HEIGHT.empty)).flex_none().items_center().px(14).text_size(fs(12)).text_color(t.muted).child(text);

// Where a session's dot starts: under its worktree's name (the header's indent, its arrow and the gap after it).
const STEP = 18;

export function drawItem(
  item,
  t,
  { cursor, deep = false, click = null, menu = null, drop = null, star = null, pinned = null, promptLine = true, viewing, enters },
) {
  const selected = cursor === item.key,
    band = deep ? 24 : 10; // the header's indent; Archived's arrow sits under it
  switch (item.type) {
    case "repo":
      return repoLine(item.repo, t, { folded: item.folded, selected, click });
    case "band":
      return bandLine(item, t, { indent: band, selected, click, menu, drop, star });
    case "session":
      return sessionLine(item.row, t, {
        selected,
        indent: band + STEP,
        click,
        pinned: item.row.id === pinned,
        promptLine,
        viewing,
        enter: enters?.get(item.row.id),
      });
    case "vacant":
      return vacantLine(item, t, {
        selected,
        indent: band + STEP,
        click,
      });
    case "sub":
      return subLine(item, t, { indent: band + STEP + 16 });
    case "shelf":
      return shelfLine(item, t, click, band);
    default:
      return emptyLine(item.text ?? "", t);
  }
}
