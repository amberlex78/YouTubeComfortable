# YouTube Comfortable user guide

**English** · [Українська](USER_GUIDE.uk.md) · [Back to README](../README.md)

[Install from source](../README.md#install-from-source) · [Your first feed](#your-first-feed) · [Subscription groups](#subscription-groups) · [Customize YouTube](#customize-youtube) · [Backups](#backups)

## Your first feed

Sign in to YouTube, open **Video Deck** in the sidebar, and select **+ Add feed**. Choose a channel you subscribe to. Repeat for each channel you want to follow side by side.

![Video Deck in the YouTube sidebar with separate feeds for Fireship and ByteByteGo](images/guide/deck.webp)

- Drag a column or use its arrows to move it. Video Deck remembers the order.
- Refresh one feed or all of them. **Load more** shows five older videos in that column.
- Remove a column with **×**. You’ll stay subscribed to the channel.

## Subscription groups

A feed shows videos from one channel. A group is a folder of channels you can open in the YouTube sidebar. A channel can belong to several groups, even if it has no feed in Video Deck.

### Organize channels in Video Deck

Open **Subscriptions** and search by channel name. Click the bookmark or pencil beside a channel to choose a group or create one. To find channels you haven’t sorted yet, open the filter in the **Groups** column and select **Ungrouped**.

| Add a channel to a group | Find ungrouped channels |
| --- | --- |
| ![Group picker beside a channel that already belongs to two groups](images/guide/subscriptions.webp) | ![Ungrouped filter showing 10 of 20 subscriptions](images/guide/filter.webp) |

Click **×** on a group tag to remove just that membership. **Unsubscribe** removes the subscription from your YouTube account after confirmation.

### Choose multiple channels for one group

In **Groups**, click a group name. Browse your subscriptions or search by channel name. Check channels to add them to the group and uncheck them to remove them. Click **Done** when you’re finished.

![Channel picker for the Laravel group with Laravel Daily and Laracasts selected](images/guide/group-channels.webp)

<details>
<summary>Rename or delete a group</summary>

Open **Groups** and click the pencil to rename a group or **×** to delete it. Deleting a group keeps your subscriptions and feeds intact.

![Groups tab with a name editor, subscription counts and controls for each group](images/guide/groups.webp)

</details>

### Add a channel while watching

Click the list icon next to the subscription controls on a channel or video page. Check as many groups as you like. Changes save immediately, and **Done** closes the menu.

| On a channel page | Below a video |
| --- | --- |
| ![Laracasts assigned to Laravel](images/guide/channel.webp) | ![NetworkChuck assigned to both AI and News](images/guide/watch.webp) |

## Customize YouTube

Open the extension from the browser toolbar. **Turning a hide switch on hides that item** in open YouTube tabs immediately. The interface supports English and Ukrainian and follows YouTube’s light or dark theme.

| Sidebar options | Extension menu |
| :---: | :---: |
| ![Subscription groups menu with counts, Updated first and Sort Z–A](images/guide/sidebar.webp) | ![Sections tab with Shorts and the default Subscriptions section hidden and groups visible](images/guide/sections.webp) |

- **Subscription groups → ⋮** lets you show counts, reverse alphabetical order, or put updated channels first. **Updated first** lists live channels ahead of new uploads when YouTube supplies those indicators.
- **Sections** lets you hide Shorts in the sidebar and supported feeds. Hide **Subscriptions** to keep only your groups, or hide **Subscribed channels** to keep the link to the subscriptions feed.

### Channel pages and comments

In **Page**, hide the banner, featured video or trailer, and **Our members** independently. On the same channel, the first row of videos now sits just below the tabs.

| Before | After |
| --- | --- |
| ![Kevin Powell’s channel with its banner, featured video and members section](images/guide/before.webp) | ![The same channel with For You directly below the tabs](images/guide/after.webp) |

Use **Page** to enlarge comments, widen the sidebar, or set the minimum feed width. A smaller minimum can fit more columns in a row. **Auto** lets Video Deck choose the layout.

![Comments at 18 px with the sidebar set to 280 px and feed width set to Auto](images/guide/comments.webp)

## Backups

Open **Export / Import** in the extension menu. Select **Interface settings**, **Video Deck** (feeds and groups), or both. Click **Export JSON** to save a backup.

![Export and import page with both sections selected, two feeds, seven groups and a drop area for a JSON file](images/guide/backup.webp)

To restore a backup in another browser profile or on another computer, drag the JSON file into **Import** or click **Choose file**. Review the contents before confirming.

**Import replaces the sections you select.** Unselected sections keep their current data.
