<div align="center">

<br />

<img src="./assets/logo.svg" width="92" height="92" alt="Mistbar Logo" />

# Mistbar

**One shortcut. Glass overlay. Real actions on your desktop.**

<p>
  <a href="https://github.com/TWOJ-NICK/mistbar/releases">
    <img src="https://img.shields.io/badge/release-v0.1.0-white?style=flat-square&labelColor=0A0A0B&color=27272A" alt="Release v0.1.0" />
  </a>
  <a href="https://github.com/TWOJ-NICK/mistbar/stargazers">
    <img src="https://img.shields.io/github/stars/TWOJ-NICK/mistbar?style=flat-square&labelColor=0A0A0B&color=27272A" alt="GitHub Stars" />
  </a>
  <a href="https://github.com/TWOJ-NICK/mistbar/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-white?style=flat-square&labelColor=0A0A0B&color=27272A" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS-white?style=flat-square&labelColor=0A0A0B&color=27272A" alt="Platform" />
  <img src="https://img.shields.io/badge/built%20with-Tauri%20%2B%20React-white?style=flat-square&labelColor=0A0A0B&color=27272A" alt="Built with Tauri and React" />
</p>

<p>
  <a href="https://github.com/TWOJ-NICK/mistbar/releases/latest"><strong>Download Latest</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#features">Features</a>
  &nbsp;&middot;&nbsp;
  <a href="#architecture">Architecture</a>
  &nbsp;&middot;&nbsp;
  <a href="#roadmap">Roadmap</a>
  &nbsp;&middot;&nbsp;
  <a href="#contributing">Contributing</a>
</p>

<br />

<!-- Replace with a short screen recording / GIF of Mistbar in action -->
<!-- <img src="./assets/demo.gif" width="760" alt="Mistbar Preview" /> -->

</div>

---

## Why Mistbar?

Most AI tools are trapped inside a browser tab. You still end up downloading files manually, renaming dozens of PDFs, copying data into spreadsheets, and clicking through repetitive web forms yourself.

**Mistbar brings AI directly onto your screen as a lightweight desktop autopilot:**

- **Instant Glass Overlay (`Alt + Space`):** Summon a clean, blurred command bar over any active window without breaking your focus.
- **Real Desktop & Web Actions:** Reads PDFs/DOCX/CSV, organizes messy folders, builds spreadsheets, and automates browser workflows in an isolated window.
- **Background Status Pill:** Once you hit `Enter`, Mistbar collapses into a subtle corner pill while working quietly in the background.
- **Human-in-the-Loop Safety:** Preview a clear action card before Mistbar touches your files or submits anything online.
- **Bring Your Own Brain:** Connect OpenRouter, OpenAI, Anthropic, or run 100% locally and free via **Ollama** or **LM Studio**.

---

## Features

| Capability | Description |
| :--- | :--- |
| **Command Bar** | Keyboard-first interface with one-click workflow presets for common daily tasks. |
| **Local File Engine** | Batch rename files, sort folders by content, summarize documents, and export structured `.csv` / `.xlsx` tables. |
| **Browser Autopilot** | Spin up an isolated Playwright browser to research pages, compare prices, or fill repetitive forms. |
| **Approval Cards** | Every destructive or external action requires explicit confirmation before execution. |
| **Modular Skills** | Extend Mistbar with lightweight `JSON` / `JS` workflow definitions without touching core code. |

---

## Tech Stack

<p>
  <img src="https://img.shields.io/badge/Tauri_v2-0A0A0B?style=for-the-badge&logo=tauri&logoColor=white" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Rust-0A0A0B?style=for-the-badge&logo=rust&logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/React-0A0A0B?style=for-the-badge&logo=react&logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-0A0A0B?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-0A0A0B?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Playwright-0A0A0B?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright" />
</p>

---

## Quick Start

### 1. Download Binary
Grab the latest installer for Windows (`.exe` / `.msi`) or macOS (`.dmg`) from the **[Releases](https://github.com/TWOJ-NICK/mistbar/releases)** page.

### 2. Run from Source
```bash
git clone [https://github.com/TWOJ-NICK/mistbar.git](https://github.com/TWOJ-NICK/mistbar.git)
cd mistbar
npm install
npm run tauri dev
