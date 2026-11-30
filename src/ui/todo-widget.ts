/** Compact, unfinished-only todo preview above the editor. */
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { TodoStateManager } from "../state-manager.js";

const WIDGET_ID = "todo-list";

export const STATUS_ICONS: Record<string, string> = {
  completed: "✓",
  "in-progress": "◉",
  "not-started": "○",
};

export function updateWidget(
  state: TodoStateManager,
  ctx: ExtensionContext,
  onOpen: () => void,
  maxVisibleTasks: () => number = () => 10,
): void {
  if (state.read().length === 0) {
    clearWidget(ctx);
    return;
  }

  ctx.ui.setWidget(WIDGET_ID, (_tui, theme) => {
    let buttonRow = -1;
    let buttonWidth = 0;
    return {
      render(width: number): string[] {
        const stats = state.getStats();
        const unfinished = state.read().filter((todo) => todo.status !== "completed");
        const visible = unfinished.slice(0, maxVisibleTasks());
        const lines = [
          theme.fg("accent", " Todo List ") +
            theme.fg("muted", `— ${stats.completed}/${stats.total} completed`),
          ...visible.map((todo) => {
            const title = todo.title.replace(/\s+/g, " ");
            return `  ${STATUS_ICONS[todo.status]} ${theme.fg("accent", `${todo.id}.`)} ${
              todo.status === "in-progress" ? theme.fg("warning", title) : title
            }`;
          }),
        ];
        if (unfinished.length > visible.length) {
          lines.push(theme.fg("muted", `  ${unfinished.length - visible.length} more unfinished`));
        }
        const button = truncateToWidth(` [ Open full list · ${stats.total} ]`, width);
        buttonRow = lines.length;
        buttonWidth = visibleWidth(button);
        lines.push(theme.fg("accent", button) + theme.fg("dim", "  /todos"));
        return lines.map((line) => truncateToWidth(line, width));
      },
      handleMouse(event) {
        if (event.type === "click" && event.button === "left" &&
            event.y === buttonRow && event.x >= 1 && event.x < buttonWidth) {
          onOpen();
          return { handled: true };
        }
        return undefined;
      },
      invalidate() {},
    };
  });
}

export function clearWidget(ctx: ExtensionContext): void {
  ctx.ui.setWidget(WIDGET_ID, undefined);
}
