# Quintary — AMOUREEE sub-system

Dark-red branded shell layered over Eigent: Love companion chat (Goldberg
curriculum tutor), memory vault, 3D curriculum/anatomy views, API key vault
with Fast/Deep/Obsessed mode routing, right-side drawer (browser ·
marketplace · theme · side chat), and a Wallpaper-Engine-style decorative
layer. Local-first, offline-capable, privacy-guarded (R4).

## Integration contract

| Seam              | File                    | Rule                                                                  |
| ----------------- | ----------------------- | --------------------------------------------------------------------- |
| Client mount      | `src/App.tsx`           | ONE lazy import + ONE portal block into `#quintary-root-mount`        |
| Server mount      | `server/main.py`        | ONE `from quintary.router import …` + ONE `include_router`            |
| Module registry   | `src/quintary/manifest.ts` | single lazy-load registry; no other file imports modules directly   |
| Public surface    | `src/quintary/index.ts` | Eigent may import only from here (root + manifest + palette + errors) |
| Code confinement  | `src/quintary/**`, `server/quintary/**` | nothing else in Eigent references Quintary internals      |

Deleting the two mount lines + these two directories detaches the
sub-system entirely.

## File manifest

### `src/quintary/` (client)

| File                       | Purpose                                                                  |
| -------------------------- | ------------------------------------------------------------------------ |
| `index.ts`                 | Public surface (named + default `QuintaryRoot` re-exports)               |
| `QuintaryRoot.tsx`         | Shell: sidebar nav → module panel → Love center stage → right drawer     |
| `manifest.ts`              | 9-module lazy registry with no-op fallbacks                              |
| `store.ts`                 | zustand `quintary.v1`: shell, love mode, key vault, mode routes, theme   |
| `styles/quintary.css`      | `.q-root`-scoped shell styles (frosted sidebar, chat, cards, drawer…)    |
| `branding/palette.css`     | Brand CSS variables (`--q-*`), WCAG-verified contrast                    |
| `branding/palette.ts`      | `QUINTARY_PALETTE` / `QUINTARY_COLORS` + `hexToRgba` for non-CSS use     |
| `utils/errors.ts`          | Exhaustive typed states: `missing_key · invalid_key · cors_blocked · rate_limited · timeout · model_unavailable` |
| `love/persona.ts`          | Love / AMOUREEE profiles, wolf line, mn-lit gates (TODO_TITLE corpus)    |
| `love/engine.ts`           | Pass 1: cloud → local → offline-cache → offline-persona, 1s/2s/4s backoff |
| `love/guardrails.ts`       | Pass 2: tone strip, seedLock block, `[mem:]` citations, wolf cooldown ≥20 |
| `love/jokes.ts`            | Rotating joke pool with anti-repeat refill                              |
| `love/LoveChat.tsx`        | Main thread: `/music`, `/joke`, per-request AbortController             |
| `goldberg/lessons.seed.json` | 12 lessons · 97 topic slots · `seedLock: true` · all `TODO_TITLE`      |
| `goldberg/curriculum.ts`   | Seed loader, FNV-1a versioned hash, line diff, confirmed-only writes     |
| `goldberg/LessonsPanel.tsx`| Curriculum view + seedLock diff-preview demo                             |
| `vault/vaultStore.ts`      | Local-first entries: search/pin/edit/tags, JSON+MD import-export, R4 redaction |
| `vault/VaultPanel.tsx`     | Vault UI                                                                  |
| `api/ApiVaultPanel.tsx`    | Key add/remove (masked `sk-…XXXX`), Fast/Deep/Obsessed routing + route tests |
| `arenavai/ArenaPane.tsx`   | Ban-safe arena surface (no scraping/botting/polling; external-browser fallback) |
| `drawer/RightDrawer.tsx`   | Docked 4-tab drawer behind ErrorBoundary + Suspense                      |
| `drawer/BrowserTab.tsx`    | Search/URL bar, history stack, sandboxed iframe, ↗ external              |
| `drawer/MarketplaceTab.tsx`| Permission review → sandboxed install → enable/disable → rollback, offline catalog |
| `drawer/ThemeTab.tsx`      | Create-Your-Theme live customizer (accent + wallpaper source)            |
| `drawer/SideChatTab.tsx`   | Independent thread — own AbortController, never blocks main streaming    |
| `theme/WallpaperLayer.tsx` | Decorative video → image → procedural shader layer (no audio, no polling)|
| `graph3d/Graph3D.tsx`      | 12 lesson nodes + 97 instanced slots, orbit + hover tooltips, 2D fallback|
| `anatomy/Anatomy3D.tsx`    | Primitive mannequin (no photos/faces), labeled joints, 4 poses, 2D fallback |
| `__tests__/*.test.ts(x)`   | 44 tests: engine chain, guardrails, curriculum seed, store hygiene, jokes, shell smoke |

### `server/quintary/` (server)

| File            | Purpose                                                                     |
| --------------- | --------------------------------------------------------------------------- |
| `__init__.py`   | Package surface — pure re-exports only (imports without FastAPI/httpx)      |
| `errors.py`     | Typed-code mirror + `mask_key` + status/transport classifiers (stdlib only) |
| `relay.py`      | httpx OpenAI-compatible relay; upstream key from env, never echoed          |
| `router.py`     | `GET /v1/quintary/health`, `GET /v1/quintary/marketplace/registry`, `POST /v1/quintary/chat/completions` |

### Integration files touched outside the two directories

- `src/App.tsx` — client mount seam (lazy import + portal to `#quintary-root-mount`)
- `index.html` — the `#quintary-root-mount` host element
- `server/main.py` — server mount seam (router include)
- `vite.config.web.ts` — `server.allowedHosts: true` (arena preview host, dev-only)

## Brand palette (contract)

`#050507` void · `#09090d` obsidian · `#450a0a`/`#7f1d1d` oxblood ·
`#f4f1f0` text (17:1) · `#b7b0af` muted (9:1) · `#8c8483` faint (5.7:1) ·
`#d9a0a0` ember accent. Raw hex lives only in `branding/` (TS lines carry
`// ds:allow-hardcoded-color quintary brand contract`); everything else
reads `--q-*` variables scoped under `.q-root`.

## Engine contract (Gate 1 "chat responds" without keys)

1. **cloud** — only when `modelId + keyId + baseUrl` are all user-configured (R3: model ids are never invented)
2. **local** — Ollama/vLLM-style endpoints, skipped unless a model id is configured
3. **offline-cache** — exact prompt match from the bounded (100) reply cache
4. **offline-persona** — honest typed fallback in Love's voice

Backoff: 3 attempts → 1s / 2s / 4s on 429. Abort = control flow (never a
typed failure). Every user-visible failure maps onto the 6-code taxonomy.

## Known deviations / TODO_TITLE

- **i18n**: Quintary ships fixed brand-English copy (Love persona voice +
  ASCII HUD). `check-i18n-source-usage.mjs` reports these by design; the
  check is not wired into CI.
- **Host dialog**: Wallpaper-Engine folder discovery needs
  `showOpenDialog` exposed via the host shell — file-import fallback ships
  today (`ThemeTab` TODO_TITLE).
- **ArenaVAI embedded window**: desktop webview route is marked UNCONFIRMED;
  external browser is the working path.
- **Browser e2e**: no chromium/Playwright in this environment — Gate 1 UI
  verification is jsdom render tests + `npm run dev:web` manual preview.

## Checks

```bash
npx prettier --write "src/quintary/**"     # format
npm run type-check                          # tsc (0 errors)
npx vitest run src/quintary                 # 44 tests
npx eslint "src/quintary/**/*.{ts,tsx}"     # 0 errors
npm run check:design-tokens                 # token/contrast/retired-axis gates
node scripts/check-icon-usage.mjs           # DsIcon only (quintary uses ASCII HUD)
node scripts/check-css-writing-standard.mjs # border axes / color aliases
node licenses/update_license.js <files>     # headers (ts/tsx/py)
cd server && python3 -c "import quintary"   # pure-core import (no FastAPI needed)
```
