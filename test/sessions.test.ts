import { describe, expect, it } from "vitest";
import createExtension from "../src/index.js";
import type { TodoItem } from "../src/types.js";
import { createMockContext, createMockPi, renderWidget, textOf, todoResultEntry } from "./harness.js";

function setup() {
  const runtime = createMockPi();
  createExtension(runtime.pi);
  const a = createMockContext([], "a");
  const b = createMockContext([], "b");
  const list = (name: string): TodoItem[] => [{ id: 1, title: `${name} task`, description: `${name} only`, status: "not-started" }];
  const write = (ctx: typeof a.ctx, items: TodoItem[]) => runtime.tool().execute("write", { operation: "write", todoList: items }, undefined, undefined, ctx);
  const read = (ctx: typeof a.ctx) => runtime.tool().execute("read", { operation: "read" }, undefined, undefined, ctx);
  const command = (args: string, ctx = a.ctx) => runtime.command("todos").handler(args, ctx);
  return { runtime, a, b, list, write, read, command };
}

describe("session-isolated todo state", () => {
  it("keeps each session's tasks and widget even when another session starts last", async () => {
    const { runtime, a, b, list, write, read } = setup();
    await runtime.fire("session_start", a.ctx);
    await runtime.fire("session_start", b.ctx);
    await runtime.fire("turn_start", b.ctx);
    await write(a.ctx, list("A"));
    expect(renderWidget(a.widgets)?.join("\n")).toContain("A task");
    expect(renderWidget(b.widgets)).toBeUndefined();
    await write(b.ctx, list("B"));
    expect((await read(a.ctx)).details.todos).toEqual(list("A"));
    expect((await read(b.ctx)).details.todos).toEqual(list("B"));
    expect(renderWidget(a.widgets)?.join("\n")).not.toContain("B task");
  });

  it("resolves fresh call contexts by session id rather than object identity", async () => {
    const { a, list, write, read } = setup();
    await write(a.ctx, list("A"));
    const nextContext = createMockContext([], "a");
    expect((await read(nextContext.ctx)).details.todos).toEqual(list("A"));
  });

  it("reconstructs and navigates a session without replacing another's state", async () => {
    const { runtime, a, list, write, read } = setup();
    await write(a.ctx, list("A"));
    const branch = [todoResultEntry(list("B"))];
    const b = createMockContext(branch, "b");
    await runtime.fire("session_start", b.ctx);
    expect((await read(a.ctx)).details.todos).toEqual(list("A"));
    expect((await read(b.ctx)).details.todos).toEqual(list("B"));
    branch.splice(0, branch.length, todoResultEntry(list("B navigated")));
    await runtime.fire("session_tree", b.ctx);
    expect((await read(a.ctx)).details.todos).toEqual(list("A"));
    expect((await read(b.ctx)).details.todos).toEqual(list("B navigated"));
  });

  it("clears only the calling session's tasks and widget", async () => {
    const { a, b, list, write, read, command } = setup();
    await write(a.ctx, list("A"));
    await write(b.ctx, list("B"));
    await command("clear", a.ctx);
    expect(textOf(await read(a.ctx))).toContain("No todos");
    expect(renderWidget(a.widgets)).toBeUndefined();
    expect((await read(b.ctx)).details.todos).toEqual(list("B"));
    expect(renderWidget(b.widgets)?.join("\n")).toContain("B task");
  });

  it("allows independent overlays and closes only the departing session's window", async () => {
    const { runtime, a, b, list, write, command } = setup();
    await write(a.ctx, list("A"));
    await write(b.ctx, list("B"));
    const openA = command("", a.ctx);
    const openB = command("", b.ctx);
    expect(a.overlays).toHaveLength(1);
    expect(b.overlays).toHaveLength(1);
    expect(a.overlays[0].component.render(80).join("\n")).toContain("A task");
    expect(b.overlays[0].component.render(80).join("\n")).toContain("B task");
    let bClosed = false;
    void openB.then(() => { bClosed = true; });
    await runtime.fire("session_shutdown", a.ctx);
    await openA;
    expect(bClosed).toBe(false);
    b.overlays[0].close();
    await openB;
  });
});

describe("/todos hide and show", () => {
  it("hides without dropping data and stays hidden across writes and turn_end", async () => {
    const { runtime, a, list, write, read, command } = setup();
    await write(a.ctx, list("A"));
    const hiding = command("hide");
    expect(a.overlays).toHaveLength(0);
    await hiding;
    expect(renderWidget(a.widgets)).toBeUndefined();
    expect((await read(a.ctx)).details.todos).toEqual(list("A"));
    await write(a.ctx, list("Updated"));
    await runtime.fire("turn_end", a.ctx);
    expect(renderWidget(a.widgets)).toBeUndefined();
    expect((await read(a.ctx)).details.todos).toEqual(list("Updated"));
    expect(a.overlays).toHaveLength(0);
  });

  it("shows the latest data, is idempotent, and does not change another session's visibility", async () => {
    const { a, b, list, write, command } = setup();
    await write(a.ctx, list("A"));
    await write(b.ctx, list("B"));
    await command("hide", a.ctx);
    await command("hide", a.ctx);
    expect(renderWidget(a.widgets)).toBeUndefined();
    expect(renderWidget(b.widgets)?.join("\n")).toContain("B task");
    await write(a.ctx, list("Latest A"));
    await command("show", a.ctx);
    await command("show", a.ctx);
    expect(renderWidget(a.widgets)?.join("\n")).toContain("Latest A task");
    expect(a.overlays).toHaveLength(0);
  });

  it("hides an empty session before the first write and shows an empty session without a widget", async () => {
    const { a, list, write, command } = setup();
    await command("hide");
    await write(a.ctx, list("A"));
    expect(renderWidget(a.widgets)).toBeUndefined();
    await command("clear");
    await command("show");
    expect(renderWidget(a.widgets)).toBeUndefined();
    await write(a.ctx, list("A"));
    expect(renderWidget(a.widgets)?.join("\n")).toContain("A task");
  });

  it("still opens full history with /todos while the widget is hidden", async () => {
    const { a, list, write, command } = setup();
    await write(a.ctx, list("A"));
    await command("hide");
    const pending = command("");
    expect(a.overlays).toHaveLength(1);
    expect(a.overlays[0].component.render(80).join("\n")).toContain("A task");
    a.overlays[0].close();
    await pending;
    expect(renderWidget(a.widgets)).toBeUndefined();
  });

  it("preserves hiding on tree navigation but releases UI state on session shutdown", async () => {
    const { runtime, a, list, write, command } = setup();
    await write(a.ctx, list("A"));
    await command("hide");
    await runtime.fire("session_tree", a.ctx);
    await write(a.ctx, list("After navigation"));
    expect(renderWidget(a.widgets)).toBeUndefined();
    await runtime.fire("session_shutdown", a.ctx);
    const resumed = createMockContext([todoResultEntry(list("Resumed"))], "a");
    await runtime.fire("session_start", resumed.ctx);
    expect(renderWidget(resumed.widgets)?.join("\n")).toContain("Resumed task");
  });

  it("reports unknown subcommands instead of opening an overlay", async () => {
    const { a, list, write, command } = setup();
    await write(a.ctx, list("A"));
    await command("shwo");
    expect(a.overlays).toHaveLength(0);
    expect(a.notifications.at(-1)?.message).toMatch(/hide.*show/);
  });
});
