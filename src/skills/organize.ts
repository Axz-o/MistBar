import { invoke } from "@tauri-apps/api/core";
import { streamChat } from "../lib/ai";
import type { Account } from "../lib/accounts";

export interface FileMove {
  from: string;
  to: string;
}

export interface OrganizePlan {
  folder: string;
  root: string;
  moves: FileMove[];
}

interface Listing {
  root: string;
  files: { name: string; size: number; modified: number }[];
}

export function detectFolder(prompt: string): string | null {
  const p = prompt.toLowerCase();
  if (!/(organi[sz]e|sort|clean|uporz|posortuj|porz)/.test(p)) return null;
  if (/download|pobran/.test(p)) return "downloads";
  if (/desktop|pulpit/.test(p)) return "desktop";
  if (/document|dokument/.test(p)) return "documents";
  return null;
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(raw);
}

const CATEGORIES: [string, string[]][] = [
  ["Images", ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "heic", "ico", "tif", "tiff"]],
  ["Videos", ["mp4", "mkv", "mov", "avi", "webm", "wmv", "flv", "m4v"]],
  ["Audio", ["mp3", "wav", "flac", "ogg", "m4a", "aac", "wma"]],
  ["Documents", ["pdf", "doc", "docx", "txt", "rtf", "odt", "xls", "xlsx", "csv", "ppt", "pptx", "md", "epub"]],
  ["Archives", ["zip", "rar", "7z", "tar", "gz", "bz2", "xz", "mcpack", "mcworld"]],
  ["Installers", ["exe", "msi", "dmg", "pkg", "apk", "appx", "msix", "jar"]],
  ["Code", ["js", "ts", "py", "json", "html", "css", "java", "c", "cpp", "rs", "go", "sh", "bat", "ps1"]],
];

function category(name: string): string {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  return CATEGORIES.find(([, exts]) => exts.includes(ext))?.[0] ?? "Other";
}

export async function buildPlan(account: Account, folder: string, prompt: string, signal: AbortSignal): Promise<OrganizePlan> {
  const listing = await invoke<Listing>("list_folder", { folder });
  if (!listing.files.length) return { folder, root: listing.root, moves: [] };
  void account;
  void prompt;
  void signal;
  const moves = listing.files.map((f) => {
    const date = new Date(f.modified * 1000);
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { from: f.name, to: `${category(f.name)}/${month}/${f.name}` };
  });
  return { folder, root: listing.root, moves };
}

export function applyPlan(folder: string, moves: FileMove[]): Promise<FileMove[]> {
  return invoke<FileMove[]>("apply_moves", { folder, moves });
}

export function undoPlan(folder: string, moves: FileMove[]): Promise<FileMove[]> {
  return invoke<FileMove[]>("undo_moves", { folder, moves });
}
