/** Full history in a bounded overlay. Overlay roots use render(), not layout-tree sizing. */
import type { Theme } from "@earendil-works/pi-coding-agent";
import {
  type Component, type KeybindingsManager, matchesKey, ScrollView, Text,
  type TuiMouseEvent, type TuiMouseEventResult, truncateToWidth,
} from "@earendil-works/pi-tui";
import type { TodoStateManager } from "../state-manager.js";
import { STATUS_ICONS } from "./todo-widget.js";

export class TodoOverlay implements Component {
  private readonly scroll: ScrollView;
  private bodyHeight = 1;
  private closeRow = -1;

  constructor(
    private readonly state: TodoStateManager,
    private readonly theme: Theme,
    private readonly keybindings: KeybindingsManager,
    private readonly terminalRows: () => number,
    private readonly requestRender: () => void,
    private readonly onClose: () => void,
  ) {
    this.scroll = new ScrollView({
      render: (width) => {
        const lines: string[] = [];
        for (const todo of this.state.read()) {
          const title = `${STATUS_ICONS[todo.status]} ${todo.id}. ${todo.title.replace(/\s+/g, " ")}`;
          const styled = todo.status === "completed"
            ? this.theme.fg("dim", this.theme.strikethrough(title))
            : this.theme.fg(todo.status === "in-progress" ? "warning" : "text", title);
          lines.push(...new Text(styled, 0, 0).render(width));
          lines.push(...new Text(this.theme.fg("muted", `  ${todo.description}`), 0, 0).render(width));
          lines.push("");
        }
        return lines.length ? lines : [this.theme.fg("muted", "No todos.")];
      },
      invalidate() {},
    });
  }

  render(width: number): string[] {
    const height = Math.max(1, Math.floor(this.terminalRows() * 0.8));
    const contentWidth = Math.max(1, width - 2);
    const content = this.scroll.render(contentWidth);
    this.bodyHeight = Math.max(1, height - 4);
    this.scroll.updateLayout(content.length, this.bodyHeight, this.requestRender);
    const stats = this.state.getStats();
    const frame = (text: string) => truncateToWidth(text, width);
    const lines = [
      frame(this.theme.fg("accent", ` Todo List — ${stats.completed}/${stats.total} completed`)),
      frame(this.theme.fg("border", "─".repeat(Math.max(0, width)))),
      ...content.slice(this.scroll.scrollTop, this.scroll.scrollTop + this.bodyHeight)
        .map((line) => frame(` ${line}`)),
    ];
    this.closeRow = lines.length;
    lines.push(frame(this.theme.fg("accent", " [ Close ] ") +
      this.theme.fg("dim", "↑/↓ · PgUp/PgDn · Home/End · wheel · Esc")));
    lines.push(frame(this.theme.fg("border", "─".repeat(Math.max(0, width)))));
    return lines.slice(0, height);
  }

  handleInput(data: string): void {
    if (this.keybindings.matches(data, "tui.select.cancel")) {
      this.onClose();
      return;
    }
    if (this.keybindings.matches(data, "tui.select.up")) this.scroll.scrollBy(-1);
    else if (this.keybindings.matches(data, "tui.select.down")) this.scroll.scrollBy(1);
    else if (matchesKey(data, "pageUp")) this.scroll.scrollBy(-this.bodyHeight);
    else if (matchesKey(data, "pageDown")) this.scroll.scrollBy(this.bodyHeight);
    else if (matchesKey(data, "home")) this.scroll.scrollToStart();
    else if (matchesKey(data, "end")) this.scroll.scrollToEnd();
  }

  handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
    if (event.type === "wheel") {
      this.scroll.scrollBy(event.wheelDelta ?? 0);
      return { handled: true };
    }
    if (event.type === "click" && event.button === "left" &&
        event.y === this.closeRow && event.x >= 1 && event.x < 10) {
      this.onClose();
      return { handled: true };
    }
    return undefined;
  }

  invalidate(): void {
    this.scroll.invalidate();
  }
}
