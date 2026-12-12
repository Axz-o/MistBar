import { useState } from "react";
import { Check, Copy } from "lucide-react";

function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-300"
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {label && <span>{copied ? "Copied" : label}</span>}
    </button>
  );
}

interface Segment {
  type: "text" | "code";
  content: string;
  lang?: string;
}

function parse(text: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```(\w*)\n?([\s\S]*?)(```|$)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) segments.push({ type: "text", content: text.slice(last, match.index) });
    segments.push({ type: "code", content: match[2].replace(/\n$/, ""), lang: match[1] });
    last = regex.lastIndex;
    if (match[0].length === 0) break;
  }
  if (last < text.length) segments.push({ type: "text", content: text.slice(last) });
  return segments;
}

interface ResponseCardProps {
  text: string;
  streaming: boolean;
  error: string;
}

export default function ResponseCard({ text, streaming, error }: ResponseCardProps) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          {streaming ? "Responding" : error ? "Error" : "Response"}
        </span>
        {text && !streaming && <CopyButton text={text} label="Copy" />}
      </div>
      <div className="space-y-3 px-4 py-3 text-[13px] leading-relaxed text-zinc-200">
        {parse(text).map((segment, index) =>
          segment.type === "code" ? (
            <div key={index} className="overflow-hidden rounded-lg border border-white/10 bg-black/40">
              <div className="flex items-center justify-between border-b border-white/5 px-3 py-1">
                <span className="text-[10px] uppercase tracking-wider text-zinc-600">{segment.lang || "code"}</span>
                <CopyButton text={segment.content} label="Copy" />
              </div>
              <pre className="overflow-x-auto px-3 py-2 font-mono text-[12px] text-zinc-300">
                <code>{segment.content}</code>
              </pre>
            </div>
          ) : (
            <p key={index} className="whitespace-pre-wrap select-text">
              {segment.content}
            </p>
          ),
        )}
        {streaming && <span className="inline-block h-3.5 w-1.5 animate-pulse bg-zinc-400 align-middle" />}
        {error && <p className="text-zinc-400">{error}</p>}
      </div>
    </div>
  );
}
