import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getSetting, type SettingDefinition } from "@juanibiapina/pi-extension-settings";

const EXTENSION_NAME = "pi-manage-todo-list";

export function registerSettings(pi: ExtensionAPI): void {
  pi.events.emit("pi-extension-settings:register", {
    name: EXTENSION_NAME,
    settings: [{
      id: "maxVisibleTasks",
      label: "Maximum task rows",
      description: "Unfinished tasks shown above the editor (1–1000). Completed tasks are only shown in the full-list overlay. Global setting; default: 10.",
      defaultValue: "10",
    }] satisfies SettingDefinition[],
  });
}

export function getMaxVisibleTasks(): number {
  const raw = getSetting(EXTENSION_NAME, "maxVisibleTasks", "10", { scope: "global" });
  const value = typeof raw === "string" ? Number(raw) : NaN;
  return Number.isInteger(value) && value >= 1 && value <= 1000 ? value : 10;
}
