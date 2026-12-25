# <img src="icons/icon48.png" width="32" alt=""> YouTube Comfortable

**English** · [Українська](README.uk.md)

[Version v1.0.0](CHANGELOG.md)

[![CI](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-555)

See new videos from your YouTube subscriptions side by side in **Video Deck**, organize subscriptions by topic, and hide Shorts and sidebar sections you rarely use.

<!-- TODO(screenshot): Add hero screenshot `docs/images/video-deck.png` (1280x800, English UI) showing Video Deck with 3–4 channel columns and expanded subscription groups in the YouTube sidebar (including live / new-video dots). -->

## Why I built YouTube Comfortable

I used to use [PocketTube](https://pockettube.io). It had plenty of features I never touched, but the few I wanted required a paid subscription. I wanted to see feeds from several channels side by side, but at the time the free version only let me add one column. So I decided to build my own extension to group my subscriptions and browse new videos the way I like.

I’ve been a web developer for years, but this is my first browser extension. It’s a hobby project and my first experiment with letting AI write all the code. I haven’t written a single line myself. What I have so far works for me.

YouTube Comfortable will remain free and open source for everyone. No ads, paid subscriptions, or premium features. I plan to keep improving the extension over time, fixing bugs and adding new features as needed.

## What you can do

- **Build a personal video dashboard.** Add a feed of recent videos from any subscription. Drag columns to reorder them and refresh each feed independently.
- **Group your subscriptions.** Add a subscription to several groups from Video Deck, a channel page, or a video page. Expand groups in the YouTube sidebar to see your subscriptions and any live or new-video indicators YouTube provides.
- **Manage subscriptions.** Open the **Subscriptions** tab to search, filter by group, find subscriptions without a group, and unsubscribe.
- **Customize YouTube.** Hide Shorts in the sidebar and supported feeds, channel banners, channel trailers and featured videos, and the “Our members” section. Choose which sidebar sections to show and adjust the sidebar width and comment font size. Video Deck automatically fits feeds into the available space. You can also choose a minimum feed width from 300 to 380 px. Changes apply immediately in open YouTube tabs.
- **Back up and transfer your setup.** Export your settings and Video Deck configuration (feeds and groups) to a JSON file, then import it in another browser profile or on another computer without a sync server.

The extension supports English and Ukrainian and follows YouTube’s light and dark themes.

<!-- TODO(screenshot): Add `docs/images/subscriptions-groups.png` (1280x800) showing the Subscriptions tab with group filter, group chips, and the add-to-group popover. -->
<!-- TODO(screenshot): Add `docs/images/popup-settings.png` showing the toolbar popup (Sections / Page tabs) over a YouTube page. -->

## Install from source

Use Node.js 24 and npm. From a terminal, run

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

## Get started

1. Open YouTube and click the extension icon in the browser toolbar. Turn on a hide switch to remove that item from view.
2. Sign in to YouTube for subscription features. Open **Video Deck** in the sidebar and choose **+ Add feed** to choose the subscription for your first feed.
3. Create a group in **Groups**, then add subscriptions to it from **Subscriptions**. You can hide the default subscriptions list and the group list independently.
4. To back up or move your setup to another profile or computer, open the toolbar popup and choose **Export / Import**.

## Privacy

Settings, groups, and column order stay in your browser. The extension uses your current YouTube session to load subscriptions and videos and to carry out confirmed unsubscribe requests. It has no analytics or developer-operated backend. [Privacy details](PRIVACY.md)

## Development

Run `npm run watch` to rebuild on changes. Run `npm run typecheck`, `npm test`, and `npm run build` before submitting a change.

[Contributing](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Popup architecture](docs/ARCHITECTURE_POPUP.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

## License

[Apache License 2.0](LICENSE)
