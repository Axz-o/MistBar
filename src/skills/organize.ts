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

export async function buildPlan(account: Account, folder: string, prompt: string, signal: AbortSignal): Promise<OrganizePlan> {
  const listing = await invoke<Listing>("list_folder", { folder });
  if (!listing.files.length) return { folder, root: listing.root, moves: [] };
  const files = listing.files
    .map((f) => `${f.name}\t${new Date(f.modified * 1000).toISOString().slice(0, 10)}`)
    .join("\n");
  const instruction =
    `User request: ${prompt}\n\nFiles in the folder (name<TAB>modified date):\n${files}\n\n` +
    `Return ONLY JSON: {"moves":[{"from":"file name","to":"Subfolder/file name"}]}. ` +
    `Paths are relative to the folder. Only move files listed above, never rename extensions, never delete.`;
  let text = "";
  await streamChat(account, instruction, (t) => (text += t), signal);
  const data = extractJson(text) as { moves?: FileMove[] };
  const names = new Set(listing.files.map((f) => f.name));
  const moves = (data.moves ?? []).filter(
    (m) => typeof m.from === "string" && typeof m.to === "string" && names.has(m.from) && m.from !== m.to && !m.to.includes(".."),
  );
  return { folder, root: listing.root, moves };
}

export function applyPlan(folder: string, moves: FileMove[]): Promise<FileMove[]> {
  return invoke<FileMove[]>("apply_moves", { folder, moves });
}

export function undoPlan(folder: string, moves: FileMove[]): Promise<FileMove[]> {
  return invoke<FileMove[]>("undo_moves", { folder, moves });
}
