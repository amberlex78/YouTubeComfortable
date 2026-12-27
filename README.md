# <img src="icons/icon48.png" width="32" alt=""> YouTube Comfortable

**English** · [Українська](README.uk.md)

[Version v1.0.0](CHANGELOG.md)

[![CI](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-555)

**Organize subscriptions into folders in the YouTube sidebar.** Expand a folder to find channels and see which ones have new uploads. A channel can belong to several groups. Edit memberships in the subscription manager, on a channel page, or below a video.

The extension for Chrome and Firefox 121+ also lets you hide Shorts, customize channel pages, and view selected feeds side by side.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/youtube-comfortable/mjpcbefcnjnbbdcjipfkooikfkphmein)**

[Build and run](#install-from-source) · [Development](#development) · [User guide](docs/USER_GUIDE.md)

<img src="docs/images/guide/home.webp" width="720" alt="Subscription groups in the YouTube sidebar with Backend and Laravel expanded">

<details>
<summary>Subscription manager and group assignments</summary>

![Channels, group labels and filter in the subscription manager](docs/images/guide/manager.webp)

</details>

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

The project uses Manifest V3, TypeScript, esbuild and Vitest. The extension has zero runtime dependencies.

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

I wanted to group my subscriptions by topic and open channels directly from the YouTube sidebar. I also wanted to see new videos from several channels side by side. When I used [PocketTube](https://pockettube.io), its free version allowed just one column. That’s when I decided to build my own extension.

I’ve worked in web development for many years. For my first browser extension, I decided to try a different approach. I had AI write the code while I focused on architecture, functionality, testing, and making the interface easy to use. I wanted to keep the code simple and readable so the project would be easy to maintain and extend. I paid particular attention to making the extension resilient to changes on YouTube so that updates to the site would be less likely to break it.

YouTube Comfortable will remain free and open source for everyone. No ads, paid subscriptions, or premium features. I plan to keep improving the extension over time, fixing bugs and adding new features as needed.

</details>

## License

[Apache License 2.0](LICENSE)
