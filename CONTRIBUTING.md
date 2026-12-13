# Contributing to YouTube Comfortable

Use [Issues](https://github.com/amberlex78/YouTubeComfortable/issues) for reproducible bugs and feature requests. For sensitive reports, follow the [security policy](SECURITY.md).

## Local development

Follow the [source installation guide](README.md#install-from-source) with Node.js 24. Create a branch from `main` for one change. Use `npm run watch` to rebuild during development. Reload the extension and refresh an existing YouTube tab to pick up a new content script.

## Code and documentation

- Follow the [architecture guide](docs/ARCHITECTURE.md) and [popup guide](docs/ARCHITECTURE_POPUP.md). Keep YouTube adapters in `src/youtube/`, storage access in `src/shared/storage.ts`, and browser-independent logic testable in Node.
- Use strict TypeScript, the existing platform APIs, and the current permission scope. Keep runtime dependencies at zero. Edit source files and let the build generate `dist/`.
- Add both Ukrainian and English strings for user-facing changes. Keep [English](README.md) and [Ukrainian](README.uk.md) README content in sync. Write technical documentation in English.
- Cover parser, normalization, and settings changes with unit tests. Use anonymized fixtures for both Polymer and Wiz formats where applicable. Remove credentials, personal identifiers, and session data from examples.

## Versioning

Record user-visible changes in the unreleased section of [the changelog](CHANGELOG.md). Choose the version once per release based on the largest change since the previous release.

| Change | Example starting from v1.0.0 |
| --- | --- |
| Bug fix | v1.0.1 |
| Backward-compatible feature | v1.1.0 |
| Breaking change | v2.0.0 |

When a maintainer asks to prepare a release or bump the version without specifying a number, the agent chooses the bump from all changes since the last public release. If several kinds of changes are included, use the highest applicable bump. Add changes intended for the first public release to the `v1.0.0` changelog section. After it ships, record upcoming changes under `Unreleased`. A version bump, tag, and publication each require explicit maintainer authorization. The maintainer handles GitHub pushes.

Run one of `npm run version:patch`, `npm run version:minor`, or `npm run version:major` for the next release. The command updates the package, lockfile, extension manifest, and both READMEs. It moves the Unreleased notes under the new version and leaves earlier entries intact. Review the diff, run `npm run version:check`, and commit the changes. The first version, v1.0.0, is already prepared.

## Publish a release

After merging into main, tag the verified release commit. For v1.0.0, run these commands from the updated main branch.

```sh
npm run version:check -- v1.0.0
git tag -a v1.0.0 -m "YouTube Comfortable v1.0.0"
git push origin v1.0.0
```

Pushing the tag triggers [CI](.github/workflows/ci.yml). It verifies the tag and version files, runs the checks, builds the extension, and packages the contents of `dist/` with the manifest at the ZIP root. The publish job uses GitHub's runner and token to attach the ZIP to a draft and publish it with the matching changelog entry. Rerunning a failed publish job can resume an existing draft. Published releases are skipped.

## Before opening a pull request

```sh
npm run typecheck
npm test
npm run build
```

For UI or content changes, load the build in Chrome or Firefox and exercise the affected flow. Check live settings updates, direct loads and in-page navigation, both themes, and keyboard focus. For subscription changes, check guest and signed-in states and synchronization across tabs.

Describe the problem, the change, and how you verified it. Include browser versions and sanitized screenshots for visible changes. Mention any checks you could not run.
