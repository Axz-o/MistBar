import openai from "../assets/logos/openai.svg?raw";
import claude from "../assets/logos/claude.svg?raw";
import gemini from "../assets/logos/gemini.svg?raw";
import grok from "../assets/logos/grok.svg?raw";
import openrouter from "../assets/logos/openrouter.svg?raw";
import ollama from "../assets/logos/ollama.svg?raw";
import type { Account } from "../lib/accounts";

const logos: Record<string, string> = { openai, anthropic: claude, gemini, xai: grok, openrouter, local: ollama };

function mono(svg: string, size: number): string {
  return svg
    .replace(/<title>.*?<\/title>/g, "")
    .replace(/fill="(?!none)[^"]*"/g, 'fill="currentColor"')
    .replace(/<svg([^>]*?)\swidth="[^"]*"/, "<svg$1")
    .replace(/<svg([^>]*?)\sheight="[^"]*"/, "<svg$1")
    .replace("<svg", `<svg width="${size}" height="${size}" style="display:block"`);
}

export function providerKey(account: Account | null): string {
  if (!account) return "local";
  if (account.authType === "cli") return account.cliKind === "claude" ? "anthropic" : "openai";
  return account.provider;
}

export function ProviderLogo({ account, size = 14, className = "" }: { account: Account | null; size?: number; className?: string }) {
  const svg = logos[providerKey(account)] ?? ollama;
  return <span aria-hidden className={`flex shrink-0 items-center justify-center leading-none ${className}`} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: mono(svg, size) }} />;
}

export default function ModelIcon({ account, size = 26 }: { account: Account | null; size?: number }) {
  return (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-100">
      <ProviderLogo account={account} size={Math.round(size * 0.58)} />
    </span>
  );
}
