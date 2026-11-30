import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMaxVisibleTasks } from "../src/settings.js";
import { TodoStateManager } from "../src/state-manager.js";
import { updateWidget } from "../src/ui/todo-widget.js";
import { createMockContext, createTheme, todos } from "./harness.js";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "todo-settings-"));
  vi.stubEnv("PI_CODING_AGENT_DIR", dir);
});
afterEach(() => { vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); });
const save = (value: unknown) => writeFileSync(join(dir, "settings-extensions.json"), JSON.stringify({
  "pi-manage-todo-list": { maxVisibleTasks: value },
}));

describe("maximum visible unfinished tasks setting", () => {
  it("defaults to 10 without creating a settings file", () => {
    expect(getMaxVisibleTasks()).toBe(10);
  });

  it("changes the rendered row budget without dropping tasks or requiring a new widget", () => {
    const state = new TodoStateManager();
    state.write(todos(Array(20).fill("not-started")));
    const { ctx, widgets } = createMockContext();
    updateWidget(state, ctx, () => {}, getMaxVisibleTasks);
    const widget = widgets.get("todo-list")!({}, createTheme());
    save("3");
    expect(widget.render(100).filter((l) => /Task \d+/.test(l))).toHaveLength(3);
    save("5");
    expect(widget.render(100).filter((l) => /Task \d+/.test(l))).toHaveLength(5);
    expect(state.read()).toHaveLength(20);
  });

  it.each(["0", "-1", "1.5", "NaN", "", "1001", null, {}, true])("uses the safe default for invalid value %j", (value) => {
    save(value);
    expect(getMaxVisibleTasks()).toBe(10);
  });
});
