<div align="center">

<br />

<img src="./assets/logo.svg" width="92" height="92" alt="Mistbar Logo" />

# Mistbar

**One shortcut. Glass overlay. Real AI on your desktop.**

<p>
  <a href="https://github.com/Axz-o/MistBar/releases">
    <img src="https://img.shields.io/badge/release-v0.1.0-white?style=flat-square&labelColor=0A0A0B&color=27272A" alt="Release v0.1.0" />
  </a>
  <a href="https://github.com/Axz-o/MistBar/stargazers">
    <img src="https://img.shields.io/github/stars/Axz-o/MistBar?style=flat-square&labelColor=0A0A0B&color=27272A" alt="GitHub Stars" />
  </a>
  <img src="https://img.shields.io/badge/license-MIT-white?style=flat-square&labelColor=0A0A0B&color=27272A" alt="MIT License" />
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS-white?style=flat-square&labelColor=0A0A0B&color=27272A" alt="Platform" />
  <img src="https://img.shields.io/badge/built%20with-Tauri%20%2B%20React-white?style=flat-square&labelColor=0A0A0B&color=27272A" alt="Built with Tauri and React" />
</p>

<p>
  <a href="https://github.com/Axz-o/MistBar/releases/latest"><strong>Download Latest</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#features">Features</a>
  &nbsp;&middot;&nbsp;
  <a href="#quick-start">Quick Start</a>
  &nbsp;&middot;&nbsp;
  <a href="#roadmap">Roadmap</a>
</p>

</div>

---

## Why Mistbar?

Most AI tools are trapped inside a browser tab. Mistbar puts a clean, blurred command bar over any window with one shortcut, and connects it to the model you choose: a cloud provider through OpenRouter or your own API key, or a fully local model through LM Studio or Ollama.

## Features (v0.1.0)

| Capability | Description |
| :--- | :--- |
| **Glass Overlay** | `Alt + Space` opens a panel over a blurred screen. `Esc` or a click outside closes it. |
| **Your Subscriptions** | Use ChatGPT and Claude through the official Codex and Claude Code CLI. Mistbar downloads them and signs you in through the browser. |
| **API Keys and Local AI** | OpenRouter (OAuth or key), Gemini, OpenAI, xAI, plus LM Studio and Ollama. Keys live in the system keychain. |
| **Model Picker** | Provider logos, model search, full model lists and thinking effort (Low, Medium, High). |
| **Permissions** | Chat only, Read files or Full access. Full access is off by default. |
| **Organize Folders** | Sort Downloads, Desktop or Documents by type and month. Review the plan, Apply, Undo. |
| **Rich Answers** | Markdown, code blocks with Copy and clickable file links. |

### Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + Space` | Show / hide Mistbar |
| `Enter` | Run the prompt (opens Settings if no AI is connected) |
| `Ctrl + N` | New prompt |
| `Ctrl + ,` | Settings |
| `Esc` | Close |

Settings and keys are stored locally on your machine.

---

## Tech Stack

<p>
  <img src="https://img.shields.io/badge/Tauri_v2-0A0A0B?style=for-the-badge&logo=tauri&logoColor=white" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Rust-0A0A0B?style=for-the-badge&logo=rust&logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/React-0A0A0B?style=for-the-badge&logo=react&logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-0A0A0B?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-0A0A0B?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
</p>

---

## Quick Start

### 1. Download Binary

Grab the latest installer for Windows (`.exe` / `.msi`) or macOS (`.dmg`) from the **[Releases](https://github.com/Axz-o/MistBar/releases)** page.

### 2. Run from Source

Requirements: Node.js 20+, Rust (stable) and the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/Axz-o/MistBar.git
cd MistBar
npm install
npm run tauri dev
```

### 3. Connect a Model

Press `Alt + Space`, then `Ctrl + ,`, click **Add account**, pick a provider and use **Browser Sign-in**, **API Key** or **Detect local models**. Claude and ChatGPT can also use the official Claude Code or Codex CLI signed in with your own account.

---

## Roadmap

| Version | Milestone |
| :--- | :--- |
| `v0.1.0` | Glass overlay, tray, multi-account (OpenRouter, Gemini, Claude, OpenAI, Grok, Local AI), streaming responses |
| `v0.2.0` - `v0.9.0` | Prompt-to-plan engine with Human-in-the-Loop approval cards |
| `v0.10.0` - `v0.29.0` | File skills: organize folders, batch rename, PDF and invoice extraction to CSV |
| `v0.30.0` - `v0.49.0` | Browser skills: research, price comparison, page summaries |
| `v0.50.0` - `v0.69.0` | Document skills: summaries, notes, exports, local knowledge context |
| `v0.70.0` - `v0.84.0` | Custom skills, history and undo |
| `v0.85.0` - `v0.89.0` | Hardening, performance, accessibility, pre-1.0 polish |

## Safety

Every action that changes files or touches the network is shown as a plan first and runs only after your approval.

## License

MIT
