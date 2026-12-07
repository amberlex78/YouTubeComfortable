# AGENTS.md — YouTube Comfortable

## Project Overview
`youtube-comfortable` is a Manifest V3 browser extension (Chrome and Firefox Gecko 121+) written in TypeScript with zero runtime dependencies.
It cleans up the YouTube UI (Shorts, extra sidebar sections, "You" section items) and adds an integrated **Video Deck** (**«Відеодека»** / *Channel Feeds*) view.

- Next planned features are tracked in `docs/PLAN.md` (Section **3. Дорожня карта після міграції**; the TypeScript migration itself is already complete).

## Development & Verification Commands
```bash
npm run typecheck   # TypeScript type check (strict: true, noEmit)
npm test            # Vitest unit tests (tests/**/*.test.ts, environment: node)
npm run build       # Clean production build into dist/ via esbuild
npm run watch       # Development watch mode rebuilding into dist/
```

Always run `npm run typecheck`, `npm test`, and `npm run build` after any code changes.

## Structure & Editing Rules
- **Never edit `dist/` directly** — it is wiped and regenerated on `npm run build`. Make all changes in `src/`, `manifest.json`, `icons/`, `scripts/`, or `tests/`.
- `src/shared/` — shared types (`types.ts`) and settings logic (`settings.ts`).
- `src/content/` — content script entry (`index.ts`), controller (`content-controller.ts`), and CSS filters (`filters.css`).
- `src/deck/` — Video Deck ("Відеодека") feature:
  - `subscriptions-parser.ts` — **pure** parsing functions with no DOM or network calls (must remain runnable in Node via Vitest).
  - `subscriptions-api.ts` — YouTube requests (`/feed/channels`, InnerTube pagination, `SAPISIDHASH`) and in-memory cache.
  - `deck.ts`, `deck-host.css`, `deck-shadow.css` — Video Deck UI and styles.
- `src/popup/` — extension popup UI (`popup.html`, `popup.css`, `popup.ts`).
- `scripts/build.mjs` — `esbuild` bundler (`format: 'iife'`, `target: 'es2022'`, `.css` imported as text for Shadow DOM) and `STATIC_ASSETS` copier into `dist/`. Register any new static extension asset in `STATIC_ASSETS`.

## Architecture & Quality Standards
1. **Security & Privacy:**
   - Keep `manifest.json` permissions minimal: only `storage` and `matches: ["*://*.youtube.com/*"]`.
   - No external servers, analytics, OAuth, or third-party API keys — use same-origin requests within the active YouTube session only.
   - Store all settings and deck data locally in `chrome.storage.local`.
2. **UI Isolation:**
   - Render the Video Deck UI inside **Shadow DOM** so YouTube styles do not break extension layout and vice versa.
3. **Resilience to YouTube Changes:**
   - Content script selectors and logic must not depend on a specific YouTube UI language.
   - Handle YouTube SPA navigation (`yt-navigate-finish` / dynamic DOM updates) and support both light and dark themes automatically.
4. **Code Quality & Tests:**
   - Strict TypeScript (`strict: true`); avoid `any` and external runtime libraries.
   - Put new parsing, normalization, and settings logic into pure functions covered by unit tests in `tests/`.
   - All user-facing extension UI strings must be in **Ukrainian**.
