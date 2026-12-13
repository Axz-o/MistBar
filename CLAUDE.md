# Mistbar — Project Rules

These rules apply to every release from `v0.1.0` through `v0.89.0`. They are not optional.

## Stack

Tauri v2 + Rust backend, React + TypeScript + Tailwind CSS v4 frontend, Vite bundler.

## UI

- Minimalist monochrome dark mode. Base color `#0A0A0B`.
- Surfaces use `backdrop-blur-xl` with translucent backgrounds (e.g. `bg-[#0A0A0B]/85`).
- Thin borders only: `border-white/10` (hover up to `border-white/20`).
- Typography in white and grays (`zinc-100` to `zinc-600`). No accent colors.
- Icons: vector icons from `lucide-react` exclusively. No emoji anywhere in the interface.
- Exception: AI provider logos come from `@lobehub/icons-static-svg`, rendered monochrome (white/gray masks).

## Architecture

- `src/components/` — React UI components.
- `src/skills/` — action definitions, presets and skill logic.
- `src/lib/` — shared helpers (Tauri bridges, API clients, utilities).
- `src-tauri/src/` — Rust backend (window, tray, shortcuts, commands, file system access).

## Security: Human-in-the-Loop

Every operation that modifies files or performs a network action must first present a plan to the user and execute only after explicit approval. No silent writes, moves, deletes or outbound requests on behalf of the user.

The only exception is the "Full access" permission level, which the user must switch on explicitly in the UI. It is off by default.

## Code

- Always deliver complete, clean files. No partial snippets.
- No unnecessary comments in code.
- Verify with `npm run build` and `cargo check` (in `src-tauri/`) before every release.

## Release

- Version must match in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.
- Update `CHANGELOG.md` with each version.
- Pushing a `v*` tag triggers `.github/workflows/release.yml`, which builds Windows and macOS bundles as a draft release.
