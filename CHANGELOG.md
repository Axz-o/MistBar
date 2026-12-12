# Changelog

All notable changes to Mistbar are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Planned

- `v0.2.0`: prompt-to-plan engine with Human-in-the-Loop approval cards
- `v0.3.0` to `v0.89.0`: see the roadmap in `README.md`

## [0.1.0] - 2026-12-12

### Added

- Tauri v2 + React + TypeScript + Tailwind CSS project scaffold
- Transparent, frameless, always-on-top overlay window (680x440), hidden on startup
- Global `Alt + Space` shortcut that toggles, centers and focuses the overlay
- System tray icon with `Show Mistbar` and `Quit`
- Glass command input with automatic focus on every open
- `Escape` hides the overlay instantly
- Four quick action presets that fill the input
- Status bar with shortcut hints, active model and connection indicator
- Accounts screen (`Ctrl + ,`) with up to 20 accounts, active account switching, per-account model selection and removal
- Generic OAuth PKCE backend (free local port, `state` verification) with browser sign-in for OpenRouter and Google Gemini, including token refresh
- API key accounts for OpenRouter, Gemini, Anthropic Claude (native SSE streaming), OpenAI and xAI Grok, with optional Base URL
- Account switcher in the status bar
- System acrylic / vibrancy window glass, conversation thread with cleared input after sending, model picker per account, simpler macOS-style layout
- Full-screen blurred backdrop (click outside to close), Appearance settings: screen blur, movable panel, animations
- Claude Code and Codex CLI accounts: Mistbar runs the official CLI (no tools, read-only sandbox) and streams its output, so you sign in with your own Claude or ChatGPT account inside the official tool
- Mistbar downloads the Claude Code and Codex CLI into its own folder, gives each account a separate config directory (multiple accounts per provider), opens the official sign-in and shows the signed-in email
- Local AI detection for LM Studio (`:1234`) and Ollama (`:11434`) with one-click model selection
- Live streaming responses (`stream: true`) in a monochrome response card
- `Copy` for whole responses and individual code blocks
- `New prompt` (`Ctrl + N`) and automatic window height adjustment
- Higher overlay opacity (`bg-[#0A0A0B]/92`) for better contrast
- Opening Settings automatically when `Enter` is pressed without a connected model
- Project rules (`CLAUDE.md`), logo, README and release workflow
