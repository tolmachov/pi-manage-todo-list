/** Todo tool with a compact preview and a full-history overlay. */
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getMaxVisibleTasks, registerSettings } from "./settings.js";
import { TodoStateManager } from "./state-manager.js";
import { createManageTodoListTool } from "./tool.js";
import { TodoOverlay } from "./ui/todo-overlay.js";
import { clearWidget, updateWidget } from "./ui/todo-widget.js";

interface TodoSession {
  state: TodoStateManager;
  widgetVisible: boolean;
  overlayOpen: boolean;
  closeOverlay?: () => void;
}

export default function (pi: ExtensionAPI) {
  // SDK hosts can share one loaded extension across concurrent sessions.
  const sessions = new Map<string, TodoSession>();
  const sessionFor = (ctx: ExtensionContext): TodoSession => {
    const id = ctx.sessionManager.getSessionId();
    let session = sessions.get(id);
    if (!session) {
      session = { state: new TodoStateManager(), widgetVisible: true, overlayOpen: false };
      sessions.set(id, session);
    }
    return session;
  };

  registerSettings(pi);

  const openTodos = async (ctx: ExtensionContext) => {
    const session = sessionFor(ctx);
    if (session.overlayOpen) return;
    if (session.state.read().length === 0) {
      ctx.ui.notify("No todos. The LLM will create them when working on complex tasks.", "info");
      return;
    }
    if (ctx.mode !== "tui") {
      ctx.ui.notify("The full todo list requires interactive terminal mode.", "info");
      return;
    }
    session.overlayOpen = true;
    try {
      await ctx.ui.custom<void>((tui, theme, keybindings, done) => {
        session.closeOverlay = () => done();
        return new TodoOverlay(
          session.state, theme, keybindings, () => tui.terminal.rows,
          () => tui.requestRender(), session.closeOverlay,
        );
      }, {
        overlay: true,
        overlayOptions: { anchor: "center", width: "85%", maxHeight: "80%" },
      });
    } catch (error) {
      ctx.ui.notify(`Could not open todo list: ${error instanceof Error ? error.message : String(error)}`, "error");
    } finally {
      session.overlayOpen = false;
      session.closeOverlay = undefined;
    }
  };

  const refresh = (ctx: ExtensionContext) => {
    const session = sessionFor(ctx);
    if (!session.widgetVisible) {
      clearWidget(ctx);
      return;
    }
    updateWidget(session.state, ctx, () => { void openTodos(ctx); }, getMaxVisibleTasks);
  };

  const reconstructState = (ctx: ExtensionContext) => {
    sessionFor(ctx).state.loadFromSession(ctx);
    refresh(ctx);
  };

  pi.on("session_start", async (_event, ctx) => reconstructState(ctx));
  pi.on("session_tree", async (_event, ctx) => reconstructState(ctx));
  pi.on("turn_end", async (_event, ctx) => refresh(ctx));
  pi.on("session_shutdown", async (_event, ctx) => {
    const id = ctx.sessionManager.getSessionId();
    const session = sessions.get(id);
    sessions.delete(id);
    session?.closeOverlay?.();
    clearWidget(ctx);
  });

  pi.registerTool(createManageTodoListTool((ctx) => sessionFor(ctx).state, refresh));

  pi.registerCommand("todos", {
    description: "Open full todos; /todos hide, show, or clear",
    handler: async (args, ctx) => {
      const command = args?.trim().toLowerCase() ?? "";
      const session = sessionFor(ctx);
      switch (command) {
        case "hide":
        case "show":
          session.widgetVisible = command === "show";
          refresh(ctx);
          ctx.ui.notify(command === "show" ? "Todo widget shown." : "Todo widget hidden. Use /todos show to restore it.", "info");
          return;
        case "clear":
          session.state.clear();
          clearWidget(ctx);
          ctx.ui.notify("Todo list cleared.", "info");
          return;
        case "":
          await openTodos(ctx);
          return;
        default:
          ctx.ui.notify("Usage: /todos [hide | show | clear]", "warning");
      }
    },
  });
}
