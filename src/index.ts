/** Todo tool with a compact preview and a full-history overlay. */
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getMaxVisibleTasks, registerSettings } from "./settings.js";
import { TodoStateManager } from "./state-manager.js";
import { createManageTodoListTool } from "./tool.js";
import { TodoOverlay } from "./ui/todo-overlay.js";
import { clearWidget, updateWidget } from "./ui/todo-widget.js";

export default function (pi: ExtensionAPI) {
  const state = new TodoStateManager();
  let currentCtx: ExtensionContext | undefined;
  let overlayOpen = false;

  registerSettings(pi);

  const openTodos = async (ctx: ExtensionContext) => {
    if (overlayOpen) return;
    if (state.read().length === 0) {
      ctx.ui.notify("No todos. The LLM will create them when working on complex tasks.", "info");
      return;
    }
    if (ctx.mode !== "tui") {
      ctx.ui.notify("The full todo list requires interactive terminal mode.", "info");
      return;
    }
    overlayOpen = true;
    try {
      await ctx.ui.custom<void>((tui, theme, keybindings, done) => new TodoOverlay(
        state, theme, keybindings, () => tui.terminal.rows, () => tui.requestRender(), () => done(),
      ), {
        overlay: true,
        overlayOptions: { anchor: "center", width: "85%", maxHeight: "80%" },
      });
    } catch (error) {
      ctx.ui.notify(`Could not open todo list: ${error instanceof Error ? error.message : String(error)}`, "error");
    } finally {
      overlayOpen = false;
    }
  };

  const refresh = (ctx: ExtensionContext) => {
    currentCtx = ctx;
    updateWidget(state, ctx, () => { void openTodos(ctx); }, getMaxVisibleTasks);
  };

  const reconstructState = (ctx: ExtensionContext) => {
    state.loadFromSession(ctx);
    refresh(ctx);
  };

  pi.on("session_start", async (_event, ctx) => reconstructState(ctx));
  pi.on("session_tree", async (_event, ctx) => reconstructState(ctx));
  pi.on("turn_start", async (_event, ctx) => { currentCtx = ctx; });
  pi.on("turn_end", async (_event, ctx) => refresh(ctx));

  pi.registerTool(createManageTodoListTool(state, () => {
    if (currentCtx) refresh(currentCtx);
  }));

  pi.registerCommand("todos", {
    description: "Open the full todo list (/todos); clear tasks with /todos clear",
    handler: async (args, ctx) => {
      currentCtx = ctx;
      if (args?.trim().toLowerCase() === "clear") {
        state.clear();
        clearWidget(ctx);
        ctx.ui.notify("Todo list cleared.", "info");
        return;
      }
      await openTodos(ctx);
    },
  });
}
