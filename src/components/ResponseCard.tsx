import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";

function fixLinks(text: string): string {
  return text.replace(/\]\(([A-Za-z]:\\[^)\n]*|\/[^)\n]* [^)\n]*)\)/g, (_, p) => `](<${p}>)`);
}

const VIEW = ["html", "htm", "pdf", "png", "jpg", "jpeg", "gif", "webp", "svg", "mp4", "mp3", "txt", "docx", "xlsx"];
const CODE = ["js", "ts", "tsx", "jsx", "css", "json", "py", "rs", "md", "java", "c", "cpp", "go", "sh", "ps1", "bat", "yml", "yaml", "toml", "xml"];

async function openLocal(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (VIEW.includes(ext)) return invoke("open_file", { path, reveal: false });
  if (CODE.includes(ext) && (await invoke<boolean>("open_in_editor", { path }).catch(() => false))) return;
  return invoke("open_file", { path, reveal: true });
}

function openTarget(href: string) {
  if (/^[A-Za-z]:[\\/]/.test(href) || href.startsWith("file:")) openLocal(decodeURI(href.replace(/^file:\/+/, "")).replace(/\//g, "\\")).catch((e) => console.error(e));
  else openUrl(href).catch(() => {});
}
import { Check, Copy } from "lucide-react";

function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button type="button" onClick={copy} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-300">
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {label && <span>{copied ? "Copied" : label}</span>}
    </button>
  );
}

interface ResponseCardProps {
  text: string;
  streaming: boolean;
  error: string;
}

export default function ResponseCard({ text, streaming, error }: ResponseCardProps) {
  return (
    <div className="group select-text text-[15px] leading-[1.65] text-zinc-200">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(u) => u}
        components={{
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          strong: ({ children }) => <strong className="font-semibold text-zinc-50">{children}</strong>,
          em: ({ children }) => <em className="italic text-zinc-300">{children}</em>,
          h1: ({ children }) => <h1 className="mb-2 mt-4 text-[18px] font-semibold text-zinc-50 first:mt-0">{children}</h1>,
          h2: ({ children }) => <h2 className="mb-2 mt-4 text-[16px] font-semibold text-zinc-50 first:mt-0">{children}</h2>,
          h3: ({ children }) => <h3 className="mb-1.5 mt-3 text-[15px] font-semibold text-zinc-100 first:mt-0">{children}</h3>,
          ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5 marker:text-zinc-500">{children}</ul>,
          ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5 marker:text-zinc-500">{children}</ol>,
          blockquote: ({ children }) => <blockquote className="mb-3 border-l-2 border-white/15 pl-3 text-zinc-400">{children}</blockquote>,
          hr: () => <hr className="my-4 border-white/10" />,
          a: ({ href, children }) => (
            <a href={href} onClick={(e) => { e.preventDefault(); if (href) openTarget(href); }} className="text-zinc-100 underline decoration-white/30 underline-offset-2 hover:decoration-white/70">
              {children}
            </a>
          ),
          table: ({ children }) => <div className="mb-3 overflow-x-auto"><table className="w-full text-[13px]">{children}</table></div>,
          th: ({ children }) => <th className="border-b border-white/10 px-2 py-1.5 text-left font-medium text-zinc-300">{children}</th>,
          td: ({ children }) => <td className="border-b border-white/[0.05] px-2 py-1.5">{children}</td>,
          code: ({ className, children }) => {
            const lang = /language-(\w+)/.exec(className ?? "")?.[1];
            const content = String(children).replace(/\n$/, "");
            if (!lang && !content.includes("\n")) {
              return <code className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono text-[13px] text-zinc-100">{content}</code>;
            }
            return (
              <div className="mb-3 overflow-hidden rounded-xl bg-black/40">
                <div className="flex items-center justify-between px-3 py-1">
                  <span className="text-[10px] text-zinc-600">{lang || "code"}</span>
                  <CopyButton text={content} label="Copy" />
                </div>
                <pre className="overflow-x-auto px-3 pb-2.5 font-mono text-[13px] text-zinc-300"><code>{content}</code></pre>
              </div>
            );
          },
          pre: ({ children }) => <>{children}</>,
        }}
      >
        {fixLinks(text)}
      </ReactMarkdown>
      {streaming && !text && <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-zinc-400" />}
      {streaming && text && <span className="inline-block h-3.5 w-1 animate-pulse bg-zinc-400 align-middle" />}
      {error && <p className="text-[14px] text-zinc-400">{/workspace routing|Reconnecting/i.test(error) ? "Codex could not reach OpenAI right now. Try again in a moment or sign in again in Settings." : error}</p>}
      {text && !streaming && (
        <div className="mt-1 opacity-0 transition-opacity group-hover:opacity-100">
          <CopyButton text={text} label="Copy" />
        </div>
      )}
    </div>
  );
}
