import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { visibleWidth, type TuiMouseEvent } from "@earendil-works/pi-tui";
import { describe, expect, it, vi } from "vitest";
import { TodoStateManager } from "../src/state-manager.js";
import { updateWidget } from "../src/ui/todo-widget.js";
import { createMockContext, createTheme, todos } from "./harness.js";

function setup(statuses: Parameters<typeof todos>[0]) {
  const state = new TodoStateManager();
  state.write(todos(statuses));
  const { ctx, widgets } = createMockContext();
  const open = vi.fn();
  updateWidget(state, ctx as ExtensionContext, open);
  const widget = widgets.get("todo-list")?.({}, createTheme());
  return { state, widget: widget!, open };
}

const click = (y: number, x = 3): TuiMouseEvent => ({
  type: "click", button: "left", x, y, screenX: x, screenY: y,
  width: 100, height: 20, shift: false, alt: false, ctrl: false,
});

describe("compact todo widget", () => {
  it("keeps the first ten unfinished tasks in original order without discarding history", () => {
    const { widget, state } = setup(["completed", ...Array(12).fill("not-started"), "completed"]);
    const lines = widget.render(100);
    const text = lines.join("\n");
    expect(lines.filter((l) => /Task \d+/.test(l))).toHaveLength(10);
    expect(text).toContain("Task 2");
    expect(text).toContain("Task 11");
    expect(text).not.toMatch(/Task 1\b|Task 12\b|Task 13\b|Task 14\b/);
    expect(text.indexOf("Task 2")).toBeLessThan(text.indexOf("Task 11"));
    expect(text).toContain("2 more unfinished");
    expect(text).toContain("2/14 completed");
    expect(state.read()).toHaveLength(14);
  });

  it("shows only summary and full-list button when everything is completed", () => {
    const { widget } = setup(Array(34).fill("completed"));
    const lines = widget.render(100);
    expect(lines).toHaveLength(2);
    expect(lines.join("\n")).toContain("34/34 completed");
    expect(lines.join("\n")).toContain("Open full list");
    expect(lines.join("\n")).not.toContain("Task");
  });

  it("opens only when the full-list button is clicked", () => {
    const { widget, open } = setup(["not-started"]);
    widget.render(100);
    widget.handleMouse?.(click(1));
    expect(open).not.toHaveBeenCalled();
    widget.handleMouse?.(click(2, 90));
    expect(open).not.toHaveBeenCalled();
    widget.handleMouse?.(click(2));
    expect(open).toHaveBeenCalledOnce();
  });

  it("keeps multiline and wide titles inside one width-bounded task row", () => {
    const { widget, state } = setup(["in-progress"]);
    state.write([{ id: 1, title: "測試\nnext\tline " + "👋".repeat(30), description: "d", status: "in-progress" }]);
    // Reconstruct the widget from the updated state, as the extension does after a write.
    const { ctx, widgets } = createMockContext();
    updateWidget(state, ctx, () => {});
    const component = widgets.get("todo-list")!({}, createTheme());
    for (const width of [1, 12, 80]) {
      const lines = component.render(width);
      expect(lines).toHaveLength(3);
      expect(lines.every((l) => visibleWidth(l) <= width && !l.includes("\n"))).toBe(true);
    }
    expect(widget).toBeDefined();
  });
});
