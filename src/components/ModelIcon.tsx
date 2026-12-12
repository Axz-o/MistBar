import openai from "@lobehub/icons-static-svg/icons/openai.svg";
import claude from "@lobehub/icons-static-svg/icons/claude.svg";
import gemini from "@lobehub/icons-static-svg/icons/gemini.svg";
import grok from "@lobehub/icons-static-svg/icons/grok.svg";
import openrouter from "@lobehub/icons-static-svg/icons/openrouter.svg";
import ollama from "@lobehub/icons-static-svg/icons/ollama.svg";
import type { Account } from "../lib/accounts";

const logos: Record<string, string> = { openai, anthropic: claude, gemini, xai: grok, openrouter, local: ollama };

export function providerKey(account: Account | null): string {
  if (!account) return "local";
  if (account.authType === "cli") return account.cliKind === "claude" ? "anthropic" : "openai";
  return account.provider;
}

export function ProviderLogo({ account, size = 14, className = "" }: { account: Account | null; size?: number; className?: string }) {
  const src = logos[providerKey(account)] ?? ollama;
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{ width: size, height: size, WebkitMask: `url(${src}) center / contain no-repeat`, mask: `url(${src}) center / contain no-repeat` }}
    />
  );
}

export default function ModelIcon({ account, size = 26 }: { account: Account | null; size?: number }) {
  return (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-100">
      <ProviderLogo account={account} size={Math.round(size * 0.55)} />
    </span>
  );
}
