# YouTube Comfortable user guide

**English** · [Українська](USER_GUIDE.uk.md) · [Back to README](../README.md)

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/youtube-comfortable/mjpcbefcnjnbbdcjipfkooikfkphmein)**

[Build from source](../README.md#install-from-source) · [Subscription groups](#subscription-groups) · [Manage subscriptions](#manage-subscriptions) · [Customize YouTube](#customize-youtube) · [Channel feeds](#channel-feeds) · [Backups](#backups)

## Subscription groups

Groups are folders in the YouTube sidebar. For example, expand **Backend** to find ByteByteGo or **Laravel** to open Laracasts. The same channel can appear in several folders.

![YouTube Home with Backend and Laravel expanded in the sidebar](images/guide/home.webp)

### Create your first group

1. Sign in to YouTube and open **Video Deck → Groups** from the sidebar.
2. Click **+ Create your first group**, enter a name and click **Create**. Use **+ Add group** for subsequent groups.
3. Click the group name. Search by channel name or browse your subscriptions. Check the channels you want to include and click **Done**.

![ByteByteGo, Amigoscode and Hayk Simonyan selected in the Backend group](images/guide/group-channels.webp)

To remove a channel from the group, open it again and uncheck the channel. You’ll stay subscribed.

### Browse the sidebar

Click a folder to expand or collapse it. The double arrow beside **Subscription groups** expands or collapses all folders. If any subscriptions have no group, you’ll find them in **Ungrouped** at the bottom.

Open **⋮** to show subscription counts, reverse the sort order or choose **Updated first**. Groups with updates move to the top. Within each group, live channels come first, followed by channels with new uploads. These indicators depend on the activity information YouTube has loaded in the sidebar.

![Subscription counts and sort options in the sidebar](images/guide/sidebar.webp)

## Manage subscriptions

In **Video Deck**, use **Groups** to choose channels for one folder. Use **Subscriptions** to assign several folders to one channel.

![Subscription manager with group labels beside each channel](images/guide/manager.webp)

### Add a channel to several groups

Open **Subscriptions** and search by channel name. Click the bookmark or pencil beside a channel to choose a group or create one. To find channels you haven’t sorted yet, open the filter in the **Groups** column and select **Ungrouped**.

| Add a channel to a group | Find ungrouped channels |
| --- | --- |
| ![Group picker beside a channel that already belongs to two groups](images/guide/subscriptions.webp) | ![Filter by folder or show ungrouped channels](images/guide/filter.webp) |

Click **×** on a group tag to remove just that membership. **Unsubscribe** removes the subscription from your YouTube account after confirmation.

<details>
<summary>Rename or delete a group</summary>

Open **Groups** and click the pencil to rename a group or **×** to delete it. Deleting a group keeps your subscriptions and feeds intact.

![Groups tab with subscription counts and controls for each group](images/guide/groups.webp)

</details>

### Add a channel while watching

Click the list icon next to the subscription controls on a channel or video page. Check as many groups as you like. Changes save immediately, and **Done** closes the menu.

| On a channel page | Below a video |
| --- | --- |
| ![Laracasts assigned to Laravel](images/guide/channel.webp) | ![ByteByteGo assigned to both AI and Backend](images/guide/watch.webp) |

## Customize YouTube

Open the extension from the browser toolbar. **Turning a hide switch on hides that item** in open YouTube tabs immediately. The interface supports English and Ukrainian and follows YouTube’s light or dark theme.

![Visibility switches in the Sections tab](images/guide/sections.webp)

**Sections** lets you hide Shorts in the sidebar and supported feeds. Hide **Subscriptions** to keep only your groups, or hide **Subscribed channels** to keep the link to the subscriptions feed.

### Channel pages and comments

In **Page**, hide the banner, featured video or trailer, and **Our members** independently. On the same channel, the first row of videos now sits just below the tabs.

| Before | After |
| --- | --- |
| ![Kevin Powell’s channel with its banner, featured video and members section](images/guide/before.webp) | ![The same channel with For You directly below the tabs](images/guide/after.webp) |

Use **Page** to enlarge comments, widen the sidebar, or set the minimum feed width. A smaller minimum can fit more columns in a row. **Auto** lets Video Deck choose the layout.

![Comments at 18 px with the sidebar set to 280 px and feed width set to Auto](images/guide/comments.webp)

## Channel feeds

To compare recent uploads, open **Video Deck → Subscription feeds** and select **+ Add feed**. Choose a channel you subscribe to. Repeat for each channel you want to follow side by side.

![Separate feeds for ByteByteGo, Kevin Powell and Fireship](images/guide/deck.webp)

- Drag a column or use its arrows to move it. Video Deck remembers the order.
- Refresh one feed or all of them. **Load more** shows five older videos in that column.
- Remove a column with **×**. You’ll stay subscribed to the channel.

## Backups

Open **Export / Import** in the extension menu. Select **Interface settings**, **Video Deck** (feeds and groups), or both. Click **Export JSON** to save a backup.

![Export and import page with both sections selected, two feeds, seven groups and a drop area for a JSON file](images/guide/backup.webp)

To restore a backup in another browser profile or on another computer, drag the JSON file into **Import** or click **Choose file**. Review the contents before confirming.

**Import replaces the sections you select.** Unselected sections keep their current data.
