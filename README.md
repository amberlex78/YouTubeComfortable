# <img src="icons/icon48.png" width="32" alt=""> YouTube Comfortable

**English** · [Українська](README.uk.md)

[Version v1.0.0](CHANGELOG.md)

[![CI](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-555)

See new videos from your YouTube subscriptions side by side in **Video Deck**, organize subscriptions by topic, and hide Shorts and sidebar sections you rarely use.

![Video Deck showing four subscription feeds side by side in YouTube’s dark theme](docs/images/video-deck.png)

## Why I built YouTube Comfortable

I used to use [PocketTube](https://pockettube.io). It had plenty of features I never touched, but the few I wanted required a paid subscription. I wanted to see feeds from several channels side by side, but at the time the free version only let me add one column. So I decided to build my own extension to group my subscriptions and browse new videos the way I like.

I’ve been a web developer for years, but this is my first browser extension. It’s a hobby project and my first experiment with letting AI write all the code. I haven’t written a single line myself. What I have so far works for me. I still plan to add backups so I can restore my subscription groups and other data after reinstalling my operating system.

YouTube Comfortable will remain free and open source for everyone. No ads, paid subscriptions, or premium features. I plan to keep improving the extension over time, fixing bugs and adding new features as needed.

## What you can do

- **Build a personal video dashboard.** Add a feed of recent videos from any subscription. Drag columns to reorder them and refresh each feed independently.
- **Group your subscriptions.** Add a subscription to several groups from Video Deck, a channel page, or a video page. Expand groups in the YouTube sidebar to see your subscriptions and any live or new-video indicators YouTube provides.
- **Manage subscriptions.** Open the **Subscriptions** tab to search, filter by group, find subscriptions without a group, and unsubscribe.
- **Customize YouTube.** Hide Shorts, channel banners, sidebar sections, or individual items under You. Adjust the comment font size. Changes apply immediately in open YouTube tabs.

The extension supports English and Ukrainian and follows YouTube’s light and dark themes.

<details>
<summary>Feeds and subscriptions</summary>

**Adding a feed by searching subscriptions**

![Adding a feed by searching subscriptions](docs/images/add-feed.png)

**Managing subscriptions and their groups**

![Managing subscriptions and their groups](docs/images/manage-subscriptions.png)

**Filtering subscriptions by group**

![Filtering subscriptions by group](docs/images/filter-subscriptions.png)

</details>

<details>
<summary>Subscription groups</summary>

**Managing groups**

![Managing groups](docs/images/manage-groups.png)

**Selecting subscriptions for a group**

![Selecting subscriptions for a group](docs/images/group-subscriptions.png)

**Groups on a channel page**

![Groups on a channel page](docs/images/channel-groups.png)

**Groups on a video page**

![Groups on a video page](docs/images/video-groups.png)

</details>

<details>
<summary>Settings: before and after</summary>

**Sidebar before hiding sections**

![Sidebar before hiding sections](docs/images/sidebar-before.png)

**Sidebar after hiding sections**

![Sidebar after hiding sections](docs/images/sidebar-after.png)

**You section before customization**

![You section before customization](docs/images/you-section-before.png)

**You section after customization**

![You section after customization](docs/images/you-section-after.png)

**Channel page before hiding elements**

![Channel page before hiding elements](docs/images/channel-page-before.png)

**Channel page after hiding elements**

![Channel page after hiding elements](docs/images/channel-page-after.png)

</details>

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

## Privacy

Settings, groups, and column order stay in your browser. The extension uses your current YouTube session to load subscriptions and videos and to carry out confirmed unsubscribe requests. It has no analytics or developer-operated backend. [Privacy details](PRIVACY.md)

## Development

Run `npm run watch` to rebuild on changes. Run `npm run typecheck`, `npm test`, and `npm run build` before submitting a change.

[Contributing](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Popup architecture](docs/ARCHITECTURE_POPUP.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

## License

[Apache License 2.0](LICENSE)
