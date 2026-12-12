import { Asterisk, Cpu, Hexagon, Network, Slash, Sparkle } from "lucide-react";
import type { Account } from "../lib/accounts";

export default function ModelIcon({ account, size = 22 }: { account: Account | null; size?: number }) {
  const key = account?.authType === "cli" ? (account.cliKind === "claude" ? "anthropic" : "openai") : account?.provider;
  const Icon =
    key === "anthropic" ? Asterisk : key === "openai" ? Hexagon : key === "gemini" ? Sparkle : key === "xai" ? Slash : key === "openrouter" ? Network : Cpu;
  return (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06]">
      <Icon style={{ width: size * 0.55, height: size * 0.55 }} className="text-zinc-300" strokeWidth={1.75} />
    </span>
  );
}
