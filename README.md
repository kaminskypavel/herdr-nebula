<div align="center">

<img src="assets/logo.svg" width="96" height="96" alt="herdr-nebula logo">

# herdr-nebula

**[nebula](https://github.com/AgentSystemLabs/nebula)'s mission control, inside [Herdr](https://herdr.dev).**

Every coding agent you run, on one board: open projects as tabs, their worktrees and sessions beside them,
and Herdr's own terminal next to it all.

```sh
curl -fsSL https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/main/install.sh | sh
```

<img src="assets/board.png" alt="herdr-nebula in Herdr: the icon bar with a red needs-you count and cyan checks for fresh finishes, the Up next card on top of the Tree view, rows that say what each agent did, and the agent's terminal beside it" width="100%">

</div>

## Why

I'm a huge fan of [nebula](https://github.com/AgentSystemLabs/nebula). Its model (project, then worktree, then session), the one-key task box and the four status colors are how I run six to fifteen agents a day.

I like [Herdr](https://herdr.dev) too: a native window, real panes, and terminals that keep running after you close it.

So herdr-nebula brings that workflow into Herdr, as a layout and two mods. It is inspired by nebula, not a companion to it: it never reads nebula after a one-time import.

## What you get

- **Project tabs.** Git repos or plain folders. The projects you have open live in the icon bar, like a vertical workspace switcher: the nebula logo (it opens About: version, updates, the repo), an **All** tile (<kbd>⌘0</kbd>), then one icon per open project (its favicon or logo, else colored initials), in your own order, which picking a project never changes; drag an icon to reorder (dropping it among the pins pins it, below them unpins it). Picking one shows its agent in the main area; when its sessions are all asleep it shows one of those, still asleep, and the board takes the keys (<kbd>↩</kbd> wakes it), so a paste never lands in the project you left. The selected one has an accent bar on the left; hover for the name. When more projects are open than fit, the list scrolls and the bottom buttons stay put. Right-click a project for **Open terminal** (a shell in its folder, as a tab in its workspace; a worktree header's right-click menu has it too), **Pin to top**, **Close** (hides its icon; + reopens it) or **Remove** (drops it from the list, after asking). Pinned projects come first, each with a small pin on its corner and a line under the group, and take <kbd>⌘1</kbd> onward. The projects with an agent at work are drawn on top, then those that need you, then the ones that finished in the last ten minutes, the newest first in each group, then the rest (Settings › Look › **Busy projects on top**; **Slide busy projects** animates the move and is off by default). Each one up there wears its mark (the star, the red count, or the check, dim once you have seen the finish), and every icon keeps its <kbd>⌘</kbd> number. <kbd>+</kbd> opens the projects picker (search, session counts, a check on the open ones, and "Add a project"). A closed project whose agent needs you opens as a tab by itself, and <kbd>+</kbd> carries a red dot until it does.
- **One rule for every view.** The selected tab scopes Tree, Cards and Columns alike: a project tab shows that project alone, All shows every open project grouped by project, with sessions outside any project at the end. The filter and the sort work inside the tab. When you open an agent in the main panel (or jump with <kbd>⌘]</kbd>), the board selects that agent's project tab and highlights it; on All it stays on All.
- **An icon bar.** A thin bar on the left: Board (show or fold it), the project tabs (All, your open projects, <kbd>+</kbd>), and at the bottom New window, Shortcuts and Settings. The board's top row is one slim line: the four view icons, the filter, the sort (Urgent, A–Z or Manual) and New session (<kbd>⌘K</kbd> opens it anywhere). Presets are on <kbd>t</kbd> and inside the New session box.
- **General (experimental).** Settings › General turns on a General tab under All for questions and research that belong to no project. Its sessions share one folder: a hidden one herdr-nebula makes (`~/.config/herdr-nebula/general`), or one you choose there. No branch, no worktree.
- **A board in three views.** Tree, Cards and Columns. Columns groups by status, or nebula-style as Projects, Worktrees, Sessions (the switch above it reads By status and By project).
- **Status at a glance.** 🔴 needs you, 🟡 working, 🔵 done and not seen yet, 🟢 done and seen.
- **Needs you is loud.** A project's icon carries a red count of the agents waiting on you. A row says its state in words too: a session that needs you has a red bold title, a red bar on its left edge and "needs you" on the right; one that finished unseen has a bold title and a cyan age; one you have seen is muted. A status dot pulses only for five seconds after its state changed (a session started needing you, started working, or finished unseen: red hard, yellow gently, cyan) and then holds still; nothing pulses forever. The shortcuts sheet (<kbd>?</kbd>) has a color legend. Tree rows show the last prompt under the title (Settings: Prompt line on rows); a session not yet titled shows its prompt as the title.
- **Up next.** One card on top of the board names the agent that most deserves you, across every open project: its project icon, the session, `payments-api · asks you · 2m`, and what it last said (its question, or the first line of its last reply). A click anywhere on the card goes to that agent and clears the card; its **×** (<kbd>e</kbd>) clears it without going. The rest wait under it as a stack of card edges; **N more** or a click on the edges opens the stack (every card works the same), **Show less** folds it, and the open stack's **×** turns Up next off (Settings, Up next stack, turns it back on). Needs you comes first, then finished, newest first. Opening an agent clears it; <kbd>e</kbd> clears it without going and <kbd>⇧E</kbd> clears everything waiting; a cleared agent comes back when it changes state. Nothing waiting, no card. The status line counts the same queue.
- **A calm icon bar.** Project icons carry no dots: a red count only when an agent there needs you, and a cyan check on its corner for ten minutes after one finishes, fading out. The icon hops once when one of its agents starts waiting (Settings, Look, Reduce motion turns it off).
- **One state for every window.** Open and closed projects, pins, project order, settings, cleared Up next items and archived sessions live in `~/.config/herdr-nebula/state.json` and stay in step across Herdr windows, live: close a project or archive a session in one window and the others follow, and a relaunch opens where you left off whichever window Herdr opens.
- **Coming back.** When you return to Herdr after a minute or more away (another app, or a locked screen; switching between two Herdr windows does not count), the Up next stack opens under "While you were away · 2 h 54 min" with what finished or asked meanwhile; nothing pops up over your work. While you are away, a macOS notification says who and what, and a click opens that agent (needs `terminal-notifier` from Homebrew, allowed in System Settings, Notifications). Settings, When you're away: macOS notification and the stack, the stack only, or neither. Settings, Sound picks the alert sound Herdr plays: Herdr's own, Chirp, Ping, Drop, or off. Herdr's own popup is unaffected.
- **Rows say what it did.** A session that needs you or finished shows the agent's line instead of your prompt, and a session named like its project shows its task as the title. Cards are all one size: title and age, the agent and model, two lines of what it said, and one line for its subagents. In Tree they fold under the session: how many, their model, effort and time once ("4 agents · opus 5.6 · xhigh"), then what each one is doing; when they differ, each row carries its own.
- **Quiet rows.** A row shows its agent icon and model only when it is the highlighted one, or when it runs something other than its project's usual agent and model; the common case stays plain. On a wide board a Tree or List row's content stops at about 560 px, so the age sits next to the title (ports stay at the right edge).
- **Every worktree has a band.** One with nothing running reads "nothing running · ⌘K new session · d delete worktree": <kbd>⌘K</kbd> (or <kbd>p</kbd>) starts a session there, <kbd>d</kbd> removes the worktree after the same uncommitted/unpushed check (never the repo's own checkout or the default branch). Settings: Show empty worktrees.
- **Star the worktrees you are on.** Click the star at the right end of a worktree's header, press <kbd>*</kbd> on any of its rows, or right-click it. Starred worktrees sit on top of their project in every sort, and stay starred across restarts and windows.
- **A new-session box** (<kbd>⌘K</kbd> anywhere; <kbd>p</kbd> also works on the board). With the board holding the keys it opens at the highlighted project and worktree, from an agent at that agent's project. The task is the big field up top; under it the project, checkout, agent (only the installed ones) and preset are pills (each shows its key: <kbd>⌃P</kbd> <kbd>⌃T</kbd> <kbd>Tab</kbd> <kbd>⌃O</kbd>), and New worktree, the last choice in the checkout list (or <kbd>⌃N</kbd>), starts it in a fresh [`wt`](https://github.com/max-sixty/worktrunk) worktree, with the branch name in a field beside it. The Launch button names the agent. Paste an image (<kbd>⌘V</kbd> with an image on the clipboard, or <kbd>⌘⇧V</kbd>) and it shows as a thumbnail; on launch the agent's task ends with `Images: /path/a.png ...` so it reads them. Pastes live in `nebula-pastes/` under the Herdr app folder, and ones older than 7 days are deleted when the box opens. <kbd>Esc</kbd> keeps what you typed for the next open, <kbd>⌘↩</kbd> launches (a plain <kbd>↩</kbd> is a new line), and a <kbd>⌘↩</kbd> pressed while the box is still loading launches as soon as it is ready.
- **Agent presets.** Named agent, model, effort and text around the task, in `~/.config/herdr-nebula/presets.json` (nebula's copied in once).
- **One-time import from nebula.** Your projects, per-agent defaults, presets and past sessions, copied once from nebula's own files.
- **Sessions that name themselves.** Claude Code and Codex title their tab after the first prompt. A name you give always wins.
- **Row actions.** Rename, archive, relaunch with the same setup, open the folder, or delete. Delete offers to remove the worktree and shows uncommitted files and unpushed commits first.
- **Continue in another worktree.** Right-click a session for **Move to ›** (its project's other worktrees, a submenu; → opens it, ← or Esc goes back), or in Cards and Columns drag it onto another worktree. You are asked first: a new session starts there, told what this one was doing, where it got to and that its changes are in the old worktree; this one is archived (asleep, <kbd>u</kbd> brings it back) or kept, your pick. Its conversation stays with its own folder, so it is a handoff, not a move.
- **Agents move into their worktrees.** Claude sessions are told (an appended system prompt line) to run `herdr-nebula worktree <branch>` when they want their own checkout, instead of `git worktree add` or Claude's EnterWorktree. It creates the worktree beside the repo (`<repo>-worktrees/<branch>`, plain git, no `wt` needed) or reuses the one that has the branch; when the turn ends the board stops the agent and resumes the same conversation inside the worktree, with a prompt to carry on, as a new tab in that worktree's Herdr space (the old tab closes), so the board and Herdr's phone app both list it under that worktree. A session found working in another checkout than its space's (its transcript says where) is moved the same way once it is done and out of view, without the prompt; a sleeping one moves still asleep.
- **Sleep and archive.** Sleep (<kbd>z</kbd>, or by itself after a while idle) stops an idle agent and keeps it on the board, asleep. Archive (<kbd>a</kbd>) is for sessions you are done with for now: it puts the agent to sleep and hides it. Each project ends with a greyed **▸ Archived · N** section, there even with every worktree folded; a click (or <kbd>A</kbd>) opens it, each session with its worktree's name; Unarchive (<kbd>u</kbd>) brings one back and resumes its conversation. A click on a stopped (asleep, exited or closed) session only selects it; <kbd>↩</kbd>, a double click or the menu's Resume starts it again, under its own name. A session whose pane or tab closed stays listed as closed, to resume. Ending one always asks first, asleep or stopped ones too: <kbd>d</kbd>, <kbd>⌘W</kbd> or the × on its tab (a plain terminal's too), and removing a closed one from the board.
- **Resume after an exit, a crash or a reboot.** The prompt hook saves each Claude Code, Codex and Antigravity (`agy`) conversation id on its terminal (the `nebula.session` label). When the agent has left the shell, its row reads "exited · Enter resumes", and <kbd>↩</kbd> or <kbd>⇧R</kbd> types `claude --resume <id>` (or `codex resume <id>`, or `agy --conversation <id>`, with the row's model and effort) into the same terminal. After a reboot or a core restart Herdr gives each lost terminal a shell in its last folder, so the same row picks the conversation back up.
- **Updates.** The icon bar checks GitHub on start and once a day; a new version comes as a popup beside it ("herdr-nebula v0.2.0 is ready" with Update and What changed) and a dot on the Settings gear; What changed shows the release notes. A click, Settings' Update, or `herdr-nebula update` pulls it and reinstalls into every Herdr window; `herdr-nebula update --check` only reports. A copy with its own commits or edits is never updated for you.
- **Text size.** The panels' text follows the terminal's size in Herdr's settings; Settings, Look, Text size scales it further (90% to 140%).
- **Open in your editor.** Settings, Board, Open folder with picks the editor from the ones installed on the Mac (Zed, Cursor, VS Code, Windsurf, Sublime Text, WebStorm, Xcode, or Finder), each shown with its app icon. A session's right-click menu then offers **Open in <that editor>** (<kbd>⇧↩</kbd>) and **Reveal in Finder**; every menu item has an icon. An old custom command in Settings still works.
- **Copy a link's path.** Right-click an agent's pane: each link on its screen has a **Copy path** item (a file's full path) or **Copy link** (a web address), above Herdr's own pane items. The addresses come from the Claude or Codex transcript, because Herdr does not hand them to mods.
- **Ports.** A session shows the TCP ports its programs listen on (`:3000 :5173`), a dev server its agent started included, like cmux's sidebar. Click one (at the right end of the row, or on the card) to open `localhost:<port>` in the browser; the row's right-click menu has **Open localhost:3000** too. The board looks every 5 seconds while it is shown (`lsof`, matched to the terminal by the `HC_TERMINAL_ID` each program inherits).
- **Motion that means something.** A working row shows Claude Code's star spinner (`✢ ✳ ✶ ✻ ✽`) in place of its dot, and its agent icon bobs. A session that starts needing you nudges once, then its red bar breathes until you look at it; a dot that turns done pops once; a new session row fades in and rises. The icon bar's accent marker and the view switcher's pill spring to the pick, the attention strip slides open and shut, and the toast and the ⌘1 to ⌘9 flash fade in. Everything runs natively (no timers), settles in a fraction of a second and stops when nothing changes, except the spinner and the needs-you breathing. **Reduce motion** in Settings (Look) turns all of it off.
- **Idle agents sleep.** An agent that is done and seen, has a conversation to resume, and has been out of view (not in the shown tab, not pinned) for 15 minutes gets its CLI stopped to free memory. Its pane keeps the last exchange, faded, with "Asleep. Enter wakes it" under it: <kbd>↩</kbd> there wakes it in place (<kbd>ctrl+c</kbd> leaves a plain shell), and the row reads "asleep · Enter resumes". A pane that lost that screen (Herdr restarted its shell) gets it back within a minute. Settings, Agents: Sleep idle agents after (Off, 5, 15, 30 or 60 minutes). <kbd>z</kbd> (or the right-click menu) sleeps the highlighted agent now, after asking; one that is working, needs you or has no conversation id yet is left alone, with a note saying why. Right-click **Keep awake** keeps an important agent from ever sleeping: it sets Herdr's own pin (so the agent also sits at the top of Herdr's agent lists, on every client, and stays pinned when it moves to a worktree); **Let it sleep** undoes it.
- **A second window.** The New window button on the icon bar opens another Herdr window on the same agents, for two boards side by side.
- **Keys stay on the board.** <kbd>j</kbd> <kbd>k</kbd> and <kbd>Tab</kbd> <kbd>⇧Tab</kbd> only move the highlight. A click shows the agent in the main area and the keys stay on the board; <kbd>↩</kbd> or a double click steps in (the keys go to its terminal). Settings, Preview while moving, shows the agent as you move instead (Herdr then hands the keys to it).
- **You can see who has the keys.** A keycap at the left end of the status line reads **KEYS** (accent) while the board has the keyboard and a dim **TERMINAL** when the terminal does (**FILTER** while you type in the filter). <kbd>Esc</kbd> hands the keys back to the terminal and keeps the board shown; <kbd>⌃`</kbd> still folds it.
- **A status line that follows you.** While the terminal has the keys it says what waits: `2 need you · ⌘] go · ⌘J jump`, `1 done · ⌘J jump`, or `All quiet · ⌘K new session` (your live key bindings; counts are across the open projects). While the board has the keys it lists at most four keys for where you are (a row, an empty worktree, the filter, Columns) and `? more`. After an action it says what happened for three seconds: "Archived 'Fix login' · u undo", "Started in api / feat-x", "Renamed", "Asleep: ...", "Resuming ...", "Nothing waiting". <kbd>u</kbd> with no archived row under the cursor takes back the last archive. <kbd>?</kbd> opens the shortcuts list.
- **Jump to any agent.** <kbd>/</kbd> on the board, or <kbd>⌘J</kbd> anywhere, opens a palette over every project, open or closed. It lists `project / title` with a status dot and age, needs-you first, then working, unseen and the most recent; typing fuzzy-filters (nebula's matcher, so `api fix` finds `api / fix login`). <kbd>↩</kbd> selects the project's tab (opening it if closed) and steps into the agent. <kbd>Esc</kbd> clears the query first, then closes. The filter in the top row stays: click it or press <kbd>f</kbd>.
- **Keyboard first.** <kbd>⌃`</kbd> hands the keys to the board and folds it. <kbd>⌘]</kbd> jumps to the next agent that needs you, from anywhere, and a toast says when nobody does.

<table>
<tr>
<td width="33%"><img src="assets/status.png" alt="Columns view grouped by status: needs you, working, unseen, seen"></td>
<td width="33%"><img src="assets/columns.png" alt="Columns view in nebula's Projects, Worktrees, Sessions layout"></td>
<td width="33%"><img src="assets/settings.png" alt="Settings in tabs (Board, Look, Agents, Alerts, Data, Updates): the board view, new worktree, auto-title and more"></td>
</tr>
<tr>
<td align="center">Columns by status</td>
<td align="center">Columns, nebula-style</td>
<td align="center">Settings</td>
</tr>
</table>

## Install

You need the [Herdr app](https://herdr.dev) and Node 22 or newer. [`wt`](https://github.com/max-sixty/worktrunk) is optional, for new worktrees.

```sh
curl -fsSL https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/main/install.sh | sh
```

That clones herdr-nebula into `~/.local/share/herdr-nebula`, installs the two mods and the `nebula` layout into `~/.config/herdr-app`, adds the layout's keys, links the `herdr-nebula` command into `~/.local/bin`, adds the auto-title hook to Claude Code and Codex and the prompt hook to Antigravity's `~/.gemini/config/hooks.json` (with backups), and switches Herdr to the layout. In Codex, approve the hook once with `/hooks`.

Updates come by themselves: the icon bar offers a new version in a popup (or run `herdr-nebula update`). What changed in each version is in [CHANGELOG.md](CHANGELOG.md) and on the [releases page](https://github.com/kaminskypavel/herdr-nebula/releases).

## Coming from nebula?

<img src="assets/import-banner.png" alt="The empty board offers Import from nebula and Add a project" width="560">

- **Bring your projects.** Click **Import from nebula** on the empty board, or Settings, Data, Import. It copies, once, from nebula's own files: your projects, per-agent defaults and past sessions (listed on the board to resume). Nothing in nebula changes, and herdr-nebula does not read nebula after that.
- **Your presets come along.** The first run copies nebula's `agent_presets.json` into herdr-nebula's own `presets.json`; from then on the two are separate.
- **Same keys, same colors.** <kbd>p</kbd> opens the new-session box (<kbd>^P</kbd> <kbd>^T</kbd> <kbd>Tab</kbd> <kbd>^O</kbd> as in nebula), worktrees land in `<repo>-worktrees/<branch>` via `wt`, and the status colors mean the same. Running sessions stay in nebula; start new ones here.

## Keys

| Where    | Key                                                 | Does                                                 |
| -------- | --------------------------------------------------- | ---------------------------------------------------- |
| Anywhere | <kbd>⌃`</kbd>                                       | Board takes the keys; again folds it                 |
| Anywhere | <kbd>⌘]</kbd> <kbd>⌘[</kbd>                         | Next, previous session that needs you                |
| Anywhere | <kbd>⌘K</kbd>                                       | New session                                          |
| Anywhere | <kbd>⌘J</kbd>                                       | Jump to any agent in any project                     |
| Anywhere | <kbd>⌘0</kbd>, <kbd>⌘1</kbd> to <kbd>⌘9</kbd>      | All projects, or the nth project (in this layout ⌘0 is no longer Herdr's zoom reset) |
| Anywhere | <kbd>⌘1</kbd> to <kbd>⌘9</kbd>                      | Select a project in the icon bar                     |
| Board    | <kbd>j</kbd> <kbd>k</kbd>, <kbd>Tab</kbd> <kbd>⇧Tab</kbd> | Move the highlight; <kbd>↩</kbd> opens the agent |
| Board    | a click                                              | Show the agent; the keys stay on the board           |
| Board    | <kbd>↩</kbd>, or a double click                     | Step into the agent (the keys go to its terminal)    |
| Board    | <kbd>Esc</kbd>                                      | Give the keys back to the terminal, board stays      |
| Board    | <kbd>/</kbd> <kbd>f</kbd> <kbd>?</kbd>              | Jump to any agent, filter, shortcuts                 |
| Board    | <kbd>.</kbd> <kbd>,</kbd>, <kbd>;</kbd>             | Next, previous needs-you; next done and not seen yet |
| Board    | <kbd>p</kbd> <kbd>e</kbd> <kbd>v</kbd>              | New session, presets, next view                      |
| Board    | <kbd>o</kbd> <kbd>m</kbd>                           | Sort (Urgent, A–Z, Manual), Columns by status or project   |
| Board    | <kbd>⌥↑</kbd> <kbd>⌥↓</kbd>                         | Move a session up or down (turns the sort Manual)    |
| Board    | <kbd>⌃T</kbd> or <kbd>⌘⇧T</kbd>                     | Open a terminal in the selected worktree (asks first); from a terminal, ⌘⇧T opens one in its folder |
| Board    | <kbd>-</kbd> <kbd>=</kbd>                           | Fold all, expand all (project headers on All, worktree bands on a project tab) |
| Board    | <kbd>←</kbd> <kbd>→</kbd>                           | Fold the highlighted row's worktree or project, open it again |
| Board    | <kbd>*</kbd>                                        | Star the highlighted row's worktree (it goes on top), again to unstar |
| Board    | <kbd>r</kbd> <kbd>a</kbd> <kbd>u</kbd> <kbd>d</kbd> | Rename, archive, unarchive (or undo), delete         |
| Board    | <kbd>⇧R</kbd>, or <kbd>↩</kbd> on an exited row     | Resume an exited or asleep agent's conversation      |
| Board    | <kbd>z</kbd>                                        | Sleep the agent now, after asking (stops its CLI; <kbd>↩</kbd> resumes) |
| Board    | <kbd>s</kbd>, or shift-click                        | Pin the agent beside the active one (again to unpin) |
| Board    | <kbd>0</kbd>, <kbd>1</kbd> to <kbd>9</kbd>          | Select the All tab, or an open project tab           |

The <kbd>?</kbd> button on the icon bar lists them all, live.

## Roll back

Switch back with <kbd>⌘⇧L</kbd>. The hooks (prompt, and for Claude Code the sub-agent start and stop) are the groups tagged `_herdrNebulaManaged` in `~/.claude/settings.json` and `~/.codex/hooks.json`, and the hook named `herdr-nebula` in `~/.gemini/config/hooks.json` (Antigravity), with backups beside each file.

## Develop

Plain JavaScript (Herdr mods run JS); `tsc` only type-checks it. [Bun](https://bun.sh) is the package manager: `bun install` once, then `bun run check` runs lint (Biome), the format check, the type check (`tsc`, against loose stand-ins for the Herdr modules in `types/`) and the tests (`bun test`). `bun run test:node` runs them under Node 22, which the CLI and hooks ship for. `bun run format` fixes formatting. CI runs `bun run check` and `bun run test:node` on every push to main and every pull request.

`herdr-app check mods/nebula` checks the board mod. After `scripts/install.sh`, `herdr-app check mods/nebula-box` checks the box mod too, and `mods/nebula-menu` the terminal right-click menu.

Releasing: `bun run release:draft` writes the next CHANGELOG section from the commits since the last tag (features and fixes by area, a minor step with features, else a patch step) and sets the version; edit it, then `bun run release:publish` commits, tags and pushes, and the Release workflow publishes the GitHub release with that section. Installed copies then offer it as "herdr-nebula vX is ready" with Update and What changed. A push to main is not a release: installed copies offer it as "herdr-nebula update is ready", so release when a batch of changes deserves notes, not on every push. Screenshots for the notes come from a demo window with made-up projects, never a real one, and go in `assets/releases/vX/`.

---

<div align="center">

Developed by [Pavel "PK" Kaminsky](https://pavel-kaminsky.com) · Built on [Herdr](https://herdr.dev) · Inspired by [nebula](https://github.com/AgentSystemLabs/nebula)

MIT licensed. Icons from [Lucide](https://lucide.dev) (ISC).

</div>
