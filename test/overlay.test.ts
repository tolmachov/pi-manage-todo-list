import { KeybindingsManager, TUI_KEYBINDINGS, TuiAltScreen, type Terminal, visibleWidth } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TodoStateManager } from "../src/state-manager.js";
import { TodoOverlay } from "../src/ui/todo-overlay.js";
import { createTheme, todos } from "./harness.js";

function setup(rows = 20) {
  const state = new TodoStateManager();
  state.write(todos([...Array(33).fill("completed"), "in-progress"]));
  const close = vi.fn();
  const render = vi.fn();
  let height = rows;
  const overlay = new TodoOverlay(state, createTheme() as unknown as Theme,
    new KeybindingsManager(TUI_KEYBINDINGS), () => height, render, close);
  return { overlay, close, state, resize: (h: number) => { height = h; } };
}

const mouse = (type: "wheel" | "click", y: number, wheelDelta = 0) => ({
  type, button: "left" as const, x: 3, y, screenX: 3, screenY: y,
  width: 80, height: 16, shift: false, alt: false, ctrl: false, wheelDelta,
});

describe("full todo overlay", () => {
  it("bounds history and reaches both ends with keyboard and wheel", () => {
    const { overlay } = setup();
    const top = overlay.render(80);
    expect(top.length).toBeLessThanOrEqual(16);
    expect(top.join("\n")).toContain("Task 1");
    expect(top.join("\n")).not.toContain("Task 34");
    overlay.handleInput("\u001b[F"); // End
    const bottom = overlay.render(80).join("\n");
    expect(bottom).toContain("Task 34");
    expect(bottom).toContain("Do the work for task 34");
    expect(bottom).not.toMatch(/Task 1\b/);
    overlay.handleMouse(mouse("wheel", 3, -10000));
    expect(overlay.render(80)).toEqual(top);
    overlay.handleInput("\u001b[B"); // Down
    expect(overlay.render(80)).not.toEqual(top);
    overlay.handleInput("\u001b[A"); // Up
    expect(overlay.render(80)).toEqual(top);
    overlay.handleInput("\u001b[6~"); // PageDown
    expect(overlay.render(80)).not.toEqual(top);
    overlay.handleInput("\u001b[5~"); // PageUp
    expect(overlay.render(80)).toEqual(top);
    overlay.handleMouse(mouse("wheel", 3, 10000));
    expect(overlay.render(80).join("\n")).toContain("Task 34");
    overlay.handleInput("\u001b[H"); // Home
    expect(overlay.render(80)).toEqual(top);
  });

  it("handles resize, wide text and live state changes without stale scroll positions", () => {
    const { overlay, resize, state } = setup();
    overlay.render(80);
    overlay.handleInput("\u001b[F");
    state.write([{ id: 90, title: "測試 👋".repeat(20), description: "long\n".repeat(20), status: "not-started" }]);
    for (const width of [1, 12, 100]) {
      resize(10);
      const lines = overlay.render(width);
      expect(lines.length).toBeLessThanOrEqual(8);
      expect(lines.every((l) => visibleWidth(l) <= width)).toBe(true);
    }
    state.clear();
    resize(20);
    expect(overlay.render(80).join("\n")).toContain("No todos");
    resize(3);
    expect(overlay.render(80)).toHaveLength(2);
  });

  it("rebuilds themed text after invalidation", () => {
    const { state } = setup();
    let marker = "light";
    const theme = { ...createTheme(), fg: (_: string, text: string) => `${marker}:${text}` };
    const overlay = new TodoOverlay(state, theme as unknown as Theme,
      new KeybindingsManager(TUI_KEYBINDINGS), () => 20, () => {}, () => {});
    expect(overlay.render(80).join("\n")).toContain("light:");
    marker = "dark";
    overlay.invalidate();
    const text = overlay.render(80).join("\n");
    expect(text).toContain("dark:");
    expect(text).not.toContain("light:");
  });

  it("closes by Escape or the close button, not a task click", () => {
    const { overlay, close } = setup();
    const lines = overlay.render(80);
    overlay.handleMouse(mouse("click", 3));
    expect(close).not.toHaveBeenCalled();
    overlay.handleMouse(mouse("click", lines.length - 2));
    expect(close).toHaveBeenCalledOnce();
    overlay.handleInput("\u001b");
    expect(close).toHaveBeenCalledTimes(2);
  });
});

// Exercise the real fullscreen renderer: direct render() tests alone cannot prove
// that overlay focus, mouse-wheel dispatch and editor restoration work together.
describe("native fullscreen integration", () => {
  let tui: TuiAltScreen | undefined;
  afterEach(() => tui?.stop());
  const frame = () => new Promise((resolve) => setTimeout(resolve, 35));

  it("routes wheel and keys to the overlay, then restores editor focus", async () => {
    let input: (data: string) => void = () => {};
    let resize: () => void = () => {};
    const terminal = {
      columns: 100, rows: 30, kittyProtocolActive: false,
      start(onInput, onResize) { input = onInput; resize = onResize; },
      stop() {}, async drainInput() {}, write() {}, moveBy() {}, hideCursor() {},
      showCursor() {}, clearLine() {}, clearFromCursor() {}, clearScreen() {},
      setTitle() {}, setProgress() {}, setProgramStatus() {},
    } satisfies Terminal;
    tui = new TuiAltScreen(terminal, false, undefined, { mouse: true });
    const editorInput = vi.fn();
    const editor = { render: () => ["EDITOR"], handleInput: editorInput, invalidate() {} };
    tui.addChild(editor);
    tui.setFocus(editor);
    tui.start();
    const { state } = setup();
    const overlay = new TodoOverlay(state, createTheme() as unknown as Theme,
      new KeybindingsManager(TUI_KEYBINDINGS), () => terminal.rows,
      () => tui!.requestRender(), () => handle.hide());
    const handle = tui.showOverlay(overlay, { width: "85%", maxHeight: "80%", anchor: "center" });
    await frame();
    const top = tui.getScreenLines().join("\n");
    expect(top).toContain("Task 1");
    input("\u001b[F");
    await frame();
    expect(tui.getScreenLines().join("\n")).toContain("Task 34");
    expect(editorInput).not.toHaveBeenCalled();
    const bounds = handle.getBounds()!;
    const beforeWheel = tui.getScreenLines().join("\n");
    input(`\u001b[<64;${bounds.col + 3};${bounds.row + 4}M`); // wheel up
    await frame();
    expect(tui.getScreenLines().join("\n")).not.toEqual(beforeWheel);
    expect(tui.getScreenLines().join("\n")).toContain("Task 34");
    terminal.rows = 12;
    terminal.columns = 40;
    resize();
    await frame();
    expect(handle.getBounds()!.height).toBeLessThanOrEqual(9);
    input("\u001b");
    await frame();
    input("x");
    expect(editorInput).toHaveBeenCalledWith("x");
    expect(tui.getScreenLines().join("\n")).not.toContain("Todo List");
  });
});
