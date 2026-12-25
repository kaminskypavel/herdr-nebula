<div align="center">

<img src="assets/logo.svg" width="96" height="96" alt="herdr-nebula logo">

# herdr-nebula

**[nebula](https://github.com/AgentSystemLabs/nebula)'s mission control, inside [Herdr](https://herdr.dev).**

Every coding agent you run, on one board: open projects as tabs, their worktrees and sessions beside them,
and Herdr's own terminal next to it all.

```sh
curl -fsSL https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/main/install.sh | sh
```

<img src="assets/board.png" alt="herdr-nebula in Herdr: the icon bar with a red needs-you count and cyan checks for fresh finishes, the Tree view with worktrees and what each agent did, the Up next card under it, and the agent's terminal beside it" width="100%">

</div>

## Why

I'm a huge fan of [nebula](https://github.com/AgentSystemLabs/nebula). Its model (project, then worktree, then session), the one-key task box and the four status colors are how I run six to fifteen agents a day.

I like [Herdr](https://herdr.dev) too: a native window, real panes, and terminals that keep running after you close it.

So herdr-nebula brings that workflow into Herdr, as a layout and its mods. It is inspired by nebula, not a companion to it: it never reads nebula after a one-time import.

## What you get

- **Every agent on one board.** Projects, their git worktrees and the sessions in them, as a Tree, Cards or Columns, beside Herdr's own terminal.
- **You see who needs you.** 🔴 needs you, 🟡 working, 🔵 done and not seen yet, 🟢 done and seen. **Up next** names the agent to answer first and what it asked; <kbd>⌘]</kbd> takes you there.
- **Busy projects rise to the top.** The icon bar puts working projects first, then those that need you, then the ones that just finished. Pin the ones you care about; <kbd>⌘1</kbd> to <kbd>⌘9</kbd> stay put.
- **One key starts an agent.** <kbd>⌘K</kbd>, type the task, <kbd>⌘↩</kbd>. Pick the project, a branch or a fresh worktree, Claude Code, Codex or Antigravity, and a preset.
- **Agents move into worktrees by themselves.** A Claude session that wants its own checkout gets one, and the same conversation carries on inside it.
- **Idle agents sleep.** They free their memory and keep their place; <kbd>↩</kbd> wakes one with its conversation, also after a crash or a reboot. **Keep awake** marks the important ones with a coffee cup.
- **It calls you back.** An alert says which agent, and what it said. A click opens it, from macOS too.
- **Nothing ends by accident.** Closing a tab, deleting a session or removing a worktree asks first, and a worktree's uncommitted and unpushed work is listed before it goes.

Every feature in detail: **[GUIDE.md](GUIDE.md)**.

<table>
<tr>
<td width="33%"><img src="assets/cards.png" alt="Cards view: each session as a card with its state and what the agent last said"></td>
<td width="33%"><img src="assets/status.png" alt="Columns view by status: needs you, working, unseen, seen"></td>
<td width="33%"><img src="assets/columns.png" alt="Columns view by project: Projects, Worktrees, Sessions"></td>
</tr>
<tr>
<td align="center">Cards</td>
<td align="center">Columns by status</td>
<td align="center">Columns by project</td>
</tr>
</table>

<div align="center">
<img src="assets/new-session.png" alt="The New session box: a big task field, then the project, checkout, agent and preset, and Launch Claude" width="560">
</div>

## Install

You need the [Herdr app](https://herdr.dev) and Node 22 or newer. [`wt`](https://github.com/max-sixty/worktrunk) is optional, for new worktrees.

```sh
curl -fsSL https://raw.githubusercontent.com/kaminskypavel/herdr-nebula/main/install.sh | sh
```

That clones herdr-nebula into `~/.local/share/herdr-nebula`, installs the mods and the `nebula` layout into `~/.config/herdr-app`, adds the layout's keys, links the `herdr-nebula` command into `~/.local/bin`, adds the auto-title hook to Claude Code and Codex and the prompt hook to Antigravity's `~/.gemini/config/hooks.json` (with backups), and switches Herdr to the layout. In Codex, approve the hook once with `/hooks`.

Updates come by themselves: the icon bar offers a new version in a popup (or run `herdr-nebula update`). What changed in each version is in [CHANGELOG.md](CHANGELOG.md) and on the [releases page](https://github.com/kaminskypavel/herdr-nebula/releases).

## Coming from nebula?

<img src="assets/import-banner.png" alt="The empty board offers Import from nebula and Add a project" width="560">

- **Bring your projects.** Click **Import from nebula** on the empty board, or Settings, Data, Import. It copies, once, from nebula's own files: your projects, per-agent defaults and past sessions (listed on the board to resume). Nothing in nebula changes, and herdr-nebula does not read nebula after that.
- **Your presets come along.** The first run copies nebula's `agent_presets.json` into herdr-nebula's own `presets.json`; from then on the two are separate.
- **Same keys, same colors.** <kbd>p</kbd> opens the new-session box (<kbd>^P</kbd> <kbd>^T</kbd> <kbd>Tab</kbd> <kbd>^O</kbd> as in nebula), worktrees land in `<repo>-worktrees/<branch>` via `wt`, and the status colors mean the same. Running sessions stay in nebula; start new ones here.

## Keys

| Key                                            | Does                                          |
| ---------------------------------------------- | --------------------------------------------- |
| <kbd>⌃`</kbd>                                  | The board takes the keys; again folds it      |
| <kbd>⌘K</kbd>                                  | New session                                   |
| <kbd>⌘]</kbd> <kbd>⌘[</kbd>                    | Next, previous agent that needs you           |
| <kbd>⌘J</kbd>                                  | Jump to any agent in any project              |
| <kbd>⌘0</kbd>, <kbd>⌘1</kbd> to <kbd>⌘9</kbd> | All projects, or the nth project              |
| <kbd>j</kbd> <kbd>k</kbd>, <kbd>↩</kbd>        | On the board: move the highlight, step in     |
| <kbd>z</kbd> <kbd>a</kbd> <kbd>d</kbd>         | On the board: sleep, archive, delete          |
| <kbd>?</kbd>                                   | Every shortcut, live                          |

The full list is in the [guide](GUIDE.md#keys).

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
