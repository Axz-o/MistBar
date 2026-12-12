import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function createVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

async function createChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export async function connectOpenRouter(timeoutMs = 300000): Promise<string> {
  const verifier = createVerifier();
  const challenge = await createChallenge(verifier);

  const codePromise = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      unlisten.then((fn) => fn());
      reject(new Error("Login timed out"));
    }, timeoutMs);
    const unlisten = listen<string>("mistbar://oauth-code", (event) => {
      clearTimeout(timer);
      unlisten.then((fn) => fn());
      resolve(event.payload);
    });
  });

  const port = await invoke<number>("start_oauth_listener");
  const callbackUrl = `http://localhost:${port}/callback`;
  const authUrl =
    `https://openrouter.ai/auth?callback_url=${encodeURIComponent(callbackUrl)}` +
    `&code_challenge=${challenge}&code_challenge_method=S256`;

  await openUrl(authUrl);
  const code = await codePromise;

  const res = await fetch("https://openrouter.ai/api/v1/auth/keys", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: "S256" }),
  });
  if (!res.ok) throw new Error(`Key exchange failed (HTTP ${res.status})`);
  const data = await res.json();
  if (!data.key) throw new Error("No API key returned");
  return data.key as string;
}
