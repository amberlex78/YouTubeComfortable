# <img src="icons/icon48.png" width="32" alt=""> YouTube Comfortable

**English** · [Українська](README.uk.md)

[Version v1.0.0](CHANGELOG.md)

[![CI](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-555)

**See the latest videos from your favorite channels side by side.** YouTube Comfortable adds **Video Deck** to the YouTube sidebar. Group subscriptions by topic, hide Shorts, and choose what stays on channel pages.

[Install from source](#install-from-source) · [Subscription groups](#subscription-groups) · [Customize YouTube](#customize-youtube) · [Backups](#backups)

![Video Deck in the YouTube sidebar with separate feeds for Fireship and ByteByteGo](docs/images/readme/deck.webp)

## Your first feed

Sign in to YouTube, open **Video Deck** in the sidebar, and select **+ Add feed**. Choose a channel you subscribe to. Repeat for each channel you want to follow side by side.

- Drag a column or use its arrows to move it. Video Deck remembers the order.
- Refresh one feed or all of them. **Load more** shows five older videos in that column.
- Remove a column with **×**. You’ll stay subscribed to the channel.

## Subscription groups

A feed shows videos from one channel. A group is a folder of channels you can open in the YouTube sidebar. A channel can belong to several groups, even if it has no feed in Video Deck.

### Organize channels in Video Deck

Open **Subscriptions** and search by channel name. Click the bookmark or pencil beside a channel to choose a group or create one. To find channels you haven’t sorted yet, open the filter in the **Groups** column and select **Ungrouped**.

| Add a channel to a group | Find ungrouped channels |
| --- | --- |
| ![Group picker beside a channel that already belongs to two groups](docs/images/readme/subscriptions.webp) | ![Ungrouped filter showing 10 of 20 subscriptions](docs/images/readme/filter.webp) |

Click **×** on a group tag to remove just that membership. **Unsubscribe** removes the subscription from your YouTube account after confirmation.

### Choose multiple channels for one group

In **Groups**, click a group name. Browse your subscriptions or search by channel name. Check channels to add them to the group and uncheck them to remove them. Click **Done** when you’re finished.

![Channel picker for the Laravel group with Laravel Daily and Laracasts selected](docs/images/readme/group-channels.webp)

<details>
<summary>Rename or delete a group</summary>

Open **Groups** and click the pencil to rename a group or **×** to delete it. Deleting a group keeps your subscriptions and feeds intact.

![Groups tab with a name editor, subscription counts and controls for each group](docs/images/readme/groups.webp)

</details>

### Add a channel while watching

Click the list icon next to the subscription controls on a channel or video page. Check as many groups as you like. Changes save immediately, and **Done** closes the menu.

| On a channel page | Below a video |
| --- | --- |
| ![Laracasts assigned to Laravel](docs/images/readme/channel.webp) | ![NetworkChuck assigned to both AI and News](docs/images/readme/watch.webp) |

## Customize YouTube

Open the extension from the browser toolbar. **Turning a hide switch on hides that item** in open YouTube tabs immediately. The interface supports English and Ukrainian and follows YouTube’s light or dark theme.

| Sidebar options | Extension menu |
| :---: | :---: |
| ![Subscription groups menu with counts, Updated first and Sort Z–A](docs/images/readme/sidebar.webp) | ![Sections tab with Shorts and the default Subscriptions section hidden and groups visible](docs/images/readme/sections.webp) |

- **Subscription groups → ⋮** lets you show counts, reverse alphabetical order, or put updated channels first. **Updated first** lists live channels ahead of new uploads when YouTube supplies those indicators.
- **Sections** lets you hide Shorts in the sidebar and supported feeds. Hide **Subscriptions** to keep only your groups, or hide **Subscribed channels** to keep the link to the subscriptions feed.

### Channel pages and comments

In **Page**, hide the banner, featured video or trailer, and **Our members** independently. On the same channel, the first row of videos now sits just below the tabs.

| Before | After |
| --- | --- |
| ![Kevin Powell’s channel with its banner, featured video and members section](docs/images/readme/before.webp) | ![The same channel with For You directly below the tabs](docs/images/readme/after.webp) |

Use **Page** to enlarge comments, widen the sidebar, or set the minimum feed width. A smaller minimum can fit more columns in a row. **Auto** lets Video Deck choose the layout.

![Comments at 18 px with the sidebar set to 280 px and feed width set to Auto](docs/images/readme/comments.webp)

## Backups

Open **Export / Import** in the extension menu. Select **Interface settings**, **Video Deck** (feeds and groups), or both. Click **Export JSON** to save a backup.

![Export and import page with both sections selected, two feeds, seven groups and a drop area for a JSON file](docs/images/readme/backup.webp)

To restore a backup in another browser profile or on another computer, drag the JSON file into **Import** or click **Choose file**. Review the contents before confirming.

**Import replaces the sections you select.** Unselected sections keep their current data.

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

After installation, reload any open YouTube tabs.

## Privacy

Settings, groups, and column order stay in your browser. The extension uses your current YouTube session to load subscriptions and videos and to carry out confirmed unsubscribe requests. It has no analytics or developer-operated backend. [Privacy details](PRIVACY.md)

## Why I built YouTube Comfortable

I used to use [PocketTube](https://pockettube.io). It had plenty of features I never touched, but the few I wanted required a paid subscription. I wanted to see feeds from several channels side by side, but at the time the free version only let me add one column. So I decided to build my own extension to group my subscriptions and browse new videos the way I like.

I’ve been a web developer for years, but this is my first browser extension. It’s a hobby project and my first experiment with letting AI write all the code. I haven’t written a single line myself. What I have so far works for me.

YouTube Comfortable will remain free and open source for everyone. No ads, paid subscriptions, or premium features. I plan to keep improving the extension over time, fixing bugs and adding new features as needed.

## Development

Run `npm run watch` to rebuild on changes. Run `npm run typecheck`, `npm test`, and `npm run build` before submitting a change.

[Contributing](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Popup architecture](docs/ARCHITECTURE_POPUP.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

## License

[Apache License 2.0](LICENSE)
