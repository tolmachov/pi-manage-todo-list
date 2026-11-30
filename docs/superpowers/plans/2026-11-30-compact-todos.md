# Compact Todos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bound the persistent todo list and reveal complete history in a scrollable overlay.

**Architecture:** Keep tool/state persistence intact. Update the widget, add a dedicated overlay component, and wire both the mouse button and `/todos` to one guarded opener.

**Tech Stack:** TypeScript, Pi 1.7.0 TUI, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-compact-todos-design.md`

## Global Constraints
- At most 10 unfinished tasks, original order, no completed tasks in widget.
- Full history remains intact in the same tool schema and session details.
- Native bounded overlay with keyboard/mouse scrolling and Escape close.
- Only the shared extension-settings package as a runtime dependency (user-requested configurable limit); Pi host peers require 1.7.x.

## Review Focus
- Completed-only and empty lists must stay compact and preserve history.
- Many active tasks must show a correct remaining count.
- Narrow/short windows and theme changes must not corrupt display.
- Repeated opens and non-TUI commands must not create broken dialogs.
- Mouse hit targets must not steal clicks from task rows/editor.

### Task 1: Compact widget
**Files:** `src/ui/todo-widget.ts`, `test/e2e.test.ts`, `test/harness.ts`.
- [x] Add failing tests for filtering, first-10 order, overflow count, completed-only and button click hit target; update old completed-widget assertions.
- [x] Run `npm test` and observe expected failures.
- [x] Extend `updateWidget(state, ctx, onOpen)` with compact selection, width-safe rendering and native button mouse handling.
- [x] Verify tests pass; session restoration and tool read must still return all tasks.

### Task 2: Full-list overlay and wiring
**Files:** new `src/ui/todo-overlay.ts`, new `test/overlay.test.ts`, `src/index.ts`, `test/harness.ts`, `test/e2e.test.ts`, `package.json`, `package-lock.json`.
- [x] Add tests for all task statuses/descriptions, keyboard scrolling boundaries and close, overlay limits, single-open guard and `/todos` non-TUI behavior. The missing-overlay command failed first; settings tests failed before the module existed.
- [x] Implement `TodoOverlay` with native `ScrollView` boundary handling and explicit viewport slicing; use one `openTodos(ctx)` closure for button and command with error reporting and reentrancy guard. Ruling: VStack cannot allocate overlay height because overlay roots are rendered directly, outside layout-tree sizing.
- [x] Update Pi peer floors and lockfile to installed 1.7.0 APIs.
- [x] Run full tests (52), lint, typecheck and build; exercise actual TUI render/layout for resize and mouse scrolling. Runtime smoke: Pi loads one /todos command without a model request.

### Task 3: Publish and connect
**Files:** `README.md`, `CHANGELOG.md`, package repository metadata; local Pi settings.
- [x] Document fork behavior, keyboard controls and Pi version requirement; review raw diff.
- [x] Commit and push verified changes to user-requested fork (publication explicitly requested).
- [x] Replace only upstream package with fork source in Pi settings and install it. Verified original source is absent and installed fork loads one /todos command in real Pi.
- [x] Local validation: 52 tests, lint, typecheck, build, real Pi loader smoke; runtime npm audit has no findings. Active-session visual acceptance still requires user `/reload`.

## Final review
Self-review of source/diff and native fullscreen tests completed; no independent reviewer was dispatched. The existing CI workflow did not run the test suite; add `npm test` before build so the new behavioral coverage also runs on CI.
