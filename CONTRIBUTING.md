# Contributing to YouTube Comfortable

Use [Issues](https://github.com/amberlex78/YouTubeComfortable/issues) for reproducible bugs and feature requests. For sensitive reports, follow the [security policy](SECURITY.md).

## Local development

Follow the [source installation guide](README.md#install-from-source) with Node.js 24. Create a branch from `main` for one change. Use `npm run watch` to rebuild during development. Reload the extension and refresh an existing YouTube tab to pick up a new content script.

## Code and documentation

- Follow the [architecture guide](docs/ARCHITECTURE.md) and [popup guide](docs/ARCHITECTURE_POPUP.md). Keep YouTube adapters in `src/youtube/`, storage access in `src/shared/storage.ts`, and browser-independent logic testable in Node.
- Use strict TypeScript, the existing platform APIs, and the current permission scope. Keep runtime dependencies at zero. Edit source files and let the build generate `dist/`.
- Add both Ukrainian and English strings for user-facing changes. Keep [English](README.md) and [Ukrainian](README.uk.md) README content in sync. Write technical documentation in English.
- Cover parser, normalization, and settings changes with unit tests. Use anonymized fixtures for both Polymer and Wiz formats where applicable. Remove credentials, personal identifiers, and session data from examples.

## Before opening a pull request

```sh
npm run typecheck
npm test
npm run build
```

For UI or content changes, load the build in Chrome or Firefox and exercise the affected flow. Check live settings updates, direct loads and in-page navigation, both themes, and keyboard focus. For subscription changes, check guest and signed-in states and synchronization across tabs.

Describe the problem, the change, and how you verified it. Include browser versions and sanitized screenshots for visible changes. Mention any checks you could not run.
