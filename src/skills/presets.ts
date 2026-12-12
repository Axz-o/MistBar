import type { LucideIcon } from "lucide-react";
import { FolderTree, FileSpreadsheet, Globe, NotebookPen } from "lucide-react";

export interface Preset {
  id: string;
  title: string;
  prompt: string;
  icon: LucideIcon;
}

export const presets: Preset[] = [
  {
    id: "organize-downloads",
    title: "Organize Downloads folder",
    prompt: "Organize my Downloads folder by file type and date",
    icon: FolderTree,
  },
  {
    id: "invoices-to-csv",
    title: "Extract invoice PDFs to CSV",
    prompt: "Extract data from invoice PDFs into a CSV file",
    icon: FileSpreadsheet,
  },
  {
    id: "research-prices",
    title: "Research & compare prices online",
    prompt: "Research and compare prices online for ",
    icon: Globe,
  },
  {
    id: "summarize-notes",
    title: "Summarize document & create notes",
    prompt: "Summarize this document and create structured notes",
    icon: NotebookPen,
  },
];
