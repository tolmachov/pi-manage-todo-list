# Compact todos and full-list overlay

Decision author: user (2026-11-30). Approved in conversation.

## Intent
Keep todo history without letting it displace the conversation. Fork tintinweb/pi-manage-todo-list into tolmachov/pi-manage-todo-list and replace the installed upstream package.

## Design
- The persistent widget shows completion stats and the first 10 unfinished tasks in original order, never completed tasks. Show an additional remaining count when needed.
- A clickable “Open full list” button opens a centered, bounded overlay. `/todos` opens the same overlay without requiring a mouse.
- The overlay shows all tasks, statuses and descriptions, with mouse-wheel and keyboard scrolling; Escape closes it and returns to the editor. Preserve original order and existing session persistence/tool schema.
- An all-completed list renders only its summary and button. An empty list removes the widget.
- Support narrow terminals, terminal resize and theme changes. No task editing in the overlay, external UI server or replacement of the editor.

## Approaches
Configuration-only was preferred but is not supported upstream. A separately scrollable widget would still compete with the editor and require extra focus controls. User selected the compact unfinished-only widget plus full-list overlay and a GitHub fork.

## Implementation choices
Use Pi's native TUI mouse and overlay APIs and ScrollView's scroll-position/boundary handling. Overlay roots bypass the layout-tree sizing API, so the overlay explicitly bounds/slices its rendered lines instead of using VStack for height allocation. Require Pi 1.7.x, which is installed locally. Keep host-provided peer dependencies external. Use the installed shared extension-settings package for the user-requested global maxVisibleTasks setting (default 10); add no other runtime dependencies. Keep upstream MIT attribution.
