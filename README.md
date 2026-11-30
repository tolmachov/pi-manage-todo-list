# pi-manage-todo-list

A [Pi](https://pi.dev) extension providing the Copilot-compatible `manage_todo_list` tool, a compact task preview above the editor, and a scrollable full-list overlay.

This is [tolmachov's fork](https://github.com/tolmachov/pi-manage-todo-list) of [tintinweb/pi-manage-todo-list](https://github.com/tintinweb/pi-manage-todo-list). Original author: tintinweb. MIT licensed.

## What this fork changes

The original widget rendered every task, including completed history, without a height limit. This fork keeps history without letting it fill the editor area:

- Shows the **first 10 unfinished tasks**, in their original order, by default.
- The task-row limit is configurable in **`/extension-settings` → `pi-manage-todo-list` → `Maximum task rows`**.
- Completed tasks only appear in the full-list overlay; the compact header still counts them.
- If more unfinished tasks exist than fit, shows the remaining count.
- A clickable **Open full list** button opens a centered, height-bounded overlay with all tasks, statuses and descriptions.
- **`/todos`** opens the same overlay using the keyboard, even when the compact widget is hidden.
- **`/todos hide`** and **`/todos show`** hide/restore the compact widget without deleting tasks.
- Scroll with **↑/↓, PgUp/PgDn, Home/End**, or the mouse wheel. Close with **Esc** or the **Close** button.
- All-completed lists show only the summary and full-list button. Empty lists remove the widget.
- The tool name/schema and session persistence are unchanged: existing saved tasks still load.

```text
 Todo List — 30/34 completed
  ◉ 6. Speed up Helm tests
  ◉ 7. Verify the migration procedure
  ○ 8. Evaluate the operator
  ◉ 10. Prepare maintenance
 [ Open full list · 34 ]  /todos
```

## Install

Requires **Pi 1.7.0 or later in the 1.x series**. Clicks and mouse-wheel input require Pi's fullscreen mode (`tuiMode: "fullscreen"`). The `/todos` command and keyboard scrolling also work in regular terminal mode. RPC/print modes do not display the overlay.

Install the settings UI before the todo extension:

```bash
pi install npm:@juanibiapina/pi-extension-settings
pi install git:github.com/tolmachov/pi-manage-todo-list
```

If migrating from upstream, replace its package entry instead of loading both extensions. Run `/reload` in an existing Pi session after installation.

For local development:

```bash
pi -e ./src/index.ts
```

## Settings

`Maximum task rows` defaults to **10** and accepts integers from **1 to 1000**. It limits unfinished task rows, not the summary/button/overflow indicator. This is a **global** preference; local settings overrides are not read. Changes apply on the next widget redraw without needing `/reload`. Invalid values fall back to 10.

The settings UI stores the preference in `~/.pi/agent/settings-extensions.json` (or the agent directory configured by `PI_CODING_AGENT_DIR`):

```json
{
  "pi-manage-todo-list": {
    "maxVisibleTasks": "10"
  }
}
```

`@juanibiapina/pi-extension-settings` must load before this extension in Pi's `packages` list for the setting to appear in its UI. Without that UI loaded, the saved preference/default still works.

## Tool and commands

The agent uses `manage_todo_list` with `read` or `write`. Writes replace the complete list; each item has `id`, `title`, `description`, and `status` (`not-started`, `in-progress`, `completed`). Multiple in-progress tasks are supported.

| Command | Action |
|---------|--------|
| `/todos` | Open the full task list, including when the widget is hidden |
| `/todos hide` | Hide the compact widget without deleting tasks |
| `/todos show` | Show the compact widget with the latest tasks |
| `/todos clear` | Clear the current session's in-memory list |

Tasks, widget visibility and open-overlay guards are isolated by session ID, including SDK hosts sharing one loaded extension between concurrent sessions. State is released and that session's overlay is closed on session shutdown.

Hiding is session-local and remains in effect across task writes and tree navigation. `hide` and `show` are idempotent. Visibility resets to shown when the session runtime restarts (including `/reload`); hiding an empty list also hides future tasks until `show`. The full-list overlay remains available through `/todos`.

Task data is stored in tool-result details and reconstructed on startup/reload/resume/fork/tree navigation, just as upstream. `/todos clear` does not append a persisted tool result; use a tool write with an empty list to persist a cleared list across reloads.

## Development

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

Tests cover the real extension's tool/command/session surface, shared-instance session isolation, hide/show behavior, compact-widget filtering and clicks, settings storage, and the full-list overlay. A native fullscreen renderer test verifies keyboard/mouse dispatch, resize, and focus restoration.

See [CHANGELOG.md](CHANGELOG.md) for version history. Historical upstream media remains under `media/`.
