# <img src="icons/icon48.png" width="32" alt=""> YouTube Comfortable

**English** · [Українська](README.uk.md)

[Version v1.0.0](CHANGELOG.md)

[![CI](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-555)

A Chrome and Firefox 121+ extension that adds **Video Deck** to YouTube for side-by-side channel feeds, groups subscriptions by topic, and lets you hide Shorts and unwanted page sections.

**TypeScript · Manifest V3 · esbuild · Vitest**. The extension has zero runtime dependencies and stores settings and groups locally in the browser.

[Build and run](#install-from-source) · [Development](#development) · [User guide](docs/USER_GUIDE.md)

<img src="docs/images/guide/deck.webp" width="520" alt="Video Deck in the YouTube sidebar with separate feeds for Fireship and ByteByteGo">

## Install from source

Requires Node.js 24 and npm.

```sh
git clone https://github.com/amberlex78/YouTubeComfortable.git
cd YouTubeComfortable
npm ci
npm run build
```

| Browser | Load the build |
| --- | --- |
| Chrome and Chromium-based browsers | Open `chrome://extensions/` in Chrome, enable **Developer mode**, choose **Load unpacked**, and select `dist/`. |
| Firefox 121+ | Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on…**, and select `dist/manifest.json`. Reload the temporary add-on after restarting Firefox. |

After installation, reload any open YouTube tabs.

## Development

Run `npm run watch` to rebuild on changes. Edit files in `src/`. The build generates `dist/`. After changing a content script, reload the extension in the browser and refresh the YouTube tab.

| Directory | Responsibilities |
| --- | --- |
| [src/youtube/](src/youtube/) | YouTube selectors, navigation, InnerTube requests and response parsers |
| [src/content/](src/content/) | Content script entry point and CSS filters |
| [src/deck/](src/deck/) | Video Deck state, feeds, groups and Shadow DOM components |
| [src/popup/](src/popup/) | Toolbar popup, export and import |
| [src/shared/](src/shared/) | Types, storage, settings and translations |
| [tests/](tests/) | Unit tests, architecture checks and YouTube fixtures |

Before opening a pull request, run the checks in the [contributing guide](CONTRIBUTING.md#before-opening-a-pull-request). Verify UI changes in the browser as well.

```sh
npm run typecheck
npm test
npm run build
```

[Contributing](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Popup architecture](docs/ARCHITECTURE_POPUP.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

## Privacy

Settings, groups, and column order stay in your browser. The extension uses your current YouTube session to load subscriptions and videos and to carry out confirmed unsubscribe requests. It has no analytics or developer-operated backend. [Privacy details](PRIVACY.md)

<details>
<summary>Why I built YouTube Comfortable</summary>

I used to use [PocketTube](https://pockettube.io). It had plenty of features I never touched, but the few I wanted required a paid subscription. I wanted to see feeds from several channels side by side, but at the time the free version only let me add one column. So I decided to build my own extension to group my subscriptions and browse new videos the way I like.

I’ve been a web developer for years, but this is my first browser extension. It’s a hobby project and my first experiment with letting AI write all the code. I haven’t written a single line myself. What I have so far works for me.

YouTube Comfortable will remain free and open source for everyone. No ads, paid subscriptions, or premium features. I plan to keep improving the extension over time, fixing bugs and adding new features as needed.

</details>

## License

[Apache License 2.0](LICENSE)
