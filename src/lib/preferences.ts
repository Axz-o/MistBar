import { invoke } from "@tauri-apps/api/core";

export interface Preferences {
  screenBlur: boolean;
  draggable: boolean;
  animations: boolean;
  userName: string;
  access: "chat" | "read" | "full";
  effort: "low" | "medium" | "high";
}

const STORAGE_KEY = "mistbar.preferences";

export const defaultPreferences: Preferences = {
  screenBlur: true,
  draggable: false,
  animations: true,
  userName: "",
  access: "chat",
  effort: "medium",
};

export function loadPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...defaultPreferences, ...JSON.parse(raw) } : defaultPreferences;
  } catch {
    return defaultPreferences;
  }
}

export function savePreferences(prefs: Preferences): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

export function applyBackdrop(enabled: boolean): Promise<void> {
  return invoke("set_backdrop", { enabled });
}
