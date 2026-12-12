import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export function hideWindow(): Promise<void> {
  return invoke("hide_window");
}

export function resizeWindow(height: number): Promise<void> {
  return invoke("resize_window", { height });
}

export function onWindowShown(handler: () => void): Promise<UnlistenFn> {
  return listen("mistbar://shown", () => handler());
}

export function onBackdrop(handler: (shot: string | null) => void): Promise<UnlistenFn> {
  return listen<string | null>("mistbar://backdrop", (e) => handler(e.payload));
}
