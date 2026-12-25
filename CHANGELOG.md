# Changelog

## v0.3.0 (2026-12-25)

Agents move into their own worktrees, idle ones sleep and wake where they left off, and the busiest projects rise to the top.

![The board: worktrees, what each agent did, and Up next](https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/v0.3.0/assets/releases/v0.3.0/board.png)

### New since the release candidate
- Icon bar: projects with an agent at work sit on top, then those that need you, then the ones that just finished, newest first. The ⌘ numbers stay. Settings › Look turns it off, or makes the icons slide.
- Icon bar: a thick line under the pinned projects.
- Worktrees: headers are thin strips with small git numbers. Star the ones you are on (click, or `*`) and they stay on top. ← and → fold and open them.
- Sub-agents fold under one header, each named by its task, with its exact model and effort.
- Archived sessions sit in one greyed section at a project's end.
- A coffee cup beside a project, or a folded worktree, that has a session kept awake.
- Alerts: an agent's alert stays 20 seconds, or until you open its session. A click on one, macOS's too, also moves the board's highlight there.
- ⌘W and a tab's × ask before closing any tab.
- The board's highlight follows the session shown after a project pick, a launch or a reload.

### Everything else since v0.2.0
- Antigravity (`agy`) as an agent, beside Claude Code and Codex.
- `herdr-nebula worktree <branch>`: an agent that wants its own checkout carries on inside it, in that worktree's Herdr space.
- A sleeping agent's pane keeps its last exchange; Enter wakes it. Keep awake stops an important one from sleeping.
- Plain terminals on the board, and Open terminal (⌃T, ⌘⇧T) in any project or worktree.
- Right-click an agent's pane to copy a link's path or address.
- Every delete asks first, and switching projects leaves the old session's pane.

The release candidate's full list is below.

## v0.3.0-rc.1 (2026-12-17)

Release candidate. Agents move into their own worktrees, sleep shows where they left off, Antigravity joins Claude Code and Codex, and plain terminals live on the board.

### Agents
- Antigravity (`agy`) as an agent, beside Claude Code and Codex, when it is installed.
- An agent that wants its own checkout runs `herdr-nebula worktree <branch>`; when its turn ends it resumes inside the worktree, as a tab in that worktree's Herdr space, so the board and Herdr's phone app list it there. A session working in another checkout than its space's moves there once it is done.
- A `/rename` inside Claude renames its tab and board row.
- Claude sessions from the board add the English meaning to quoted Hebrew.

### Sleep
- A sleeping agent's pane keeps its last exchange, faded, with "Asleep. Enter wakes it" under it; Enter wakes it in place.
- z asks before putting an agent to sleep.
- Keep awake, in a session's right-click menu, keeps an important agent from sleeping (Herdr's pin); a coffee cup marks it.

### Board
- Plain terminals are listed, as one quiet line. Open terminal on a project or worktree, or ⌃T / ⌘⇧T, opens a shell tab in its workspace.
- Pin and Unpin in a session's right-click menu.
- Right-click an agent's pane to copy a link's path or address.
- Manual sort: ⌥↑ and ⌥↓ move a session within its worktree.
- A collapse / expand all button in the header; one header style; no repeated project row.
- Live sessions read white; asleep and stopped ones are one smaller, dim line.
- A project's icon shows the working star while one of its agents works, and the selected project stands out.
- The List view is gone; Tree, Cards and Columns remain.
- General workspace (experimental, Settings › General): a tab for questions and research tied to no project.

### Safety
- Every delete asks first, asleep and stopped sessions too; Cancel leaves the session as it was.
- ⌘W asks before closing a tab whose agent is still running.
- Switching projects leaves the old session's pane, so a prompt never lands in the wrong agent.

### Fixes
- Herdr's Files and Changes buttons open their side panel.
- Closed sessions keep their names; deleting a session stays in its project.
- A new session starts in the selected worktree, else the default branch.
- Worktrees Claude Code made in `<repo>/.claude/worktrees` can be removed.
- Sessions name themselves again on Herdr 0.1.16; takes Herdr 0.1.18's window visibility, palette entries and Dock badge.
- Project logos refresh every 10 minutes; a root icon beats a nested one.

## v0.2.0 (2026-11-15)

Attention first: Up next shows who waits on you, alerts reach the window you are using, and every Herdr window shares one state.

### Attention
- Up next, docked at the bottom of the board: what waits on you, most urgent first, as a stack of cards ("N more", and × hides it; Settings › Alerts brings it back). Coming back after a while opens it.
- A fresh finish puts a cyan check on its project's icon until you visit the project; otherwise the icon bar stays calm.
- While you are away: macOS notifications, the Stack, or off (Settings › Alerts). Alerts show the project icon and what the agent said.
- A sound picker, Chirp included.
- An agent you already looked at shows seen, not a lingering blue dot.
- With two Herdr windows an alert shows once, in the window you are using.

### Board
- A header names the project you are in, with its ⌘ digit.
- Archived sessions fold inside each project ("Archived · N"); they sleep, and Enter resumes them.
- Right-click a worktree to open it or remove it.
- Continue a session in another worktree: Move to › in its menu, or drag it in Cards and Columns, then keep both or archive this one.
- Cards are all one size; menus, dialog buttons and the toolbar have icons.
- Ports show only pages that answer, never the agent's own.
- Prompt lines show pasted text, not `<pasted_content>` tags.

### New session
- New worktree is the last choice in the ⌃T branch list (or press ⌃N). Its branch is named from the task's meaningful words, links left out.
- main or master is always in the branch list.
- The task is saved as you type; Cancel drops it.

### Settings and state
- Settings in tabs: Board, Look, Agents, Alerts, Data, Updates.
- One state for every Herdr window: open projects, pins, settings, sounds, cleared items, archived sessions and board folds. It survives a restart.
- Open in uses the editor picked in Settings, with its app icon.
- The project menu says Close (hides the icon; + reopens it) and Remove.
- herdr-nebula no longer reads nebula's files: Settings › Data imports its sessions and presets once.

### Fixes
- A session never splits your tab or gets lost when its pane closes (⌘W).
- A click never resumes a stopped session, and a resumed one keeps its name.
- An archived session stays archived, and clearing an Up next item holds in every window.
- Remove worktree works by path; a worktree whose folder is gone just leaves the board.
- Turning Up next off no longer breaks the board.
- "Updated to" shows only for a new release, not for every reinstall.

## v0.1.0 (2026-11-10)

The first tagged release: nebula's mission control as a Herdr layout, the `nebula` and `nebula-box` mods, and the `herdr-nebula` command.

![The board in Tree view beside an agent's terminal](https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/v0.1.0/assets/releases/v0.1.0/board.png)

### Icon bar
- Open projects as icons (favicon or logo, else colored initials) with status dots and a red count when agents need you; the nebula logo on top opens About.
- An All tile (⌘0), ⌘1 to ⌘9 for the first nine, each with its digit on the icon's corner and a name flash.
- Pin a project from its right-click menu: pins stay on top with a pin badge. Drag an icon to reorder; dropping it among the pins pins it.
- Picking a project shows its last viewed (else most urgent) agent in the main area.

### Board
- Four views: Tree, Cards, List, Columns (by status, or by project with the worktree column left out for a one-worktree project).
- A row's state is in its text: needs you in red with a red bar, done and unseen in bold with a cyan age, seen muted. An attention strip lists who waits; worktrees with an agent that needs you sort first.
- A click shows an agent and keeps the keys on the board; Enter or a double click steps in.
- Ports an agent's programs listen on show as links (`:3000`); a click opens them.
- Quiet rows: the agent and model show only where they differ.
- A live status line (`2 need you · ⌘] go · ⌘J jump`) with a KEYS / TERMINAL keycap.
- Open a session's folder in any installed editor (Zed, Cursor, VS Code, Windsurf, Sublime Text, WebStorm, Xcode) or reveal it in Finder.
- Resume after an exit or a reboot, idle agents sleep, nebula's own sessions show and resume, and the ⌘J palette jumps to any agent.

![Cards](https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/v0.1.0/assets/releases/v0.1.0/cards.png) ![Columns by project](https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/v0.1.0/assets/releases/v0.1.0/columns.png)

### New session
- ⌘K anywhere (p on the board): the task first, the project, checkout, agent and preset as pills, a new `wt` worktree inline. ⌘↩ launches, ↩ is a new line.
- Paste an image (⌘V or ⌘⇧V): it shows as a thumbnail and the agent's task names the file.
- A new session's tab is named from its task until the agent titles itself.

![The New session box](https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/v0.1.0/assets/releases/v0.1.0/new-session.png)

### Motion
- Claude Code's star spinner on working agents, a bobbing agent icon, a nudge and a breathing bar for needs you, a dot that pops when done, sliding selection and view pills, an attention strip that springs open, rows that fade in. Settings, Look, Reduce motion turns it all off.

### Settings and updates
- Settings, Look: Text size (90% to 140% of the terminal's text size) and Reduce motion.
- Update checks on start and once a day: "herdr-nebula vX is ready" with Update and What changed, a dot on the Settings gear, and an Updates row; What changed shows the release notes. `herdr-nebula update` pulls and reinstalls into every Herdr window.

![What changed](https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/v0.1.0/assets/releases/v0.1.0/what-changed.png)

### Development
- Bun for the package manager and tests (`bun run check`), Node 22 still runs the CLI and hooks; CI runs both.
- Releases: `bun run release:draft` drafts the notes from the commits, `bun run release:publish` tags, and a workflow publishes the GitHub release.
