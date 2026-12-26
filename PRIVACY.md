# Privacy in YouTube Comfortable

The extension runs on YouTube pages matched by `*://*.youtube.com/*`. Its [manifest](manifest.json) requests the `storage` permission. It has no developer-operated backend, analytics, or advertising trackers.

## What stays in the browser

| Local storage key | Contents |
| --- | --- |
| `ytc_settings` | Filter preferences, comment font size, sidebar width, minimum Video Deck column width, and locale |
| `ytc_deck` | Ordered channel columns, including IDs, names, handles, avatar URLs and links, plus group names, membership, and sidebar expansion, display, and sort preferences |

The extension stores these values in the browser profile. Open YouTube tabs share changes. Signing out of YouTube hides saved feeds and groups but leaves the data on the device. Keep this in mind when sharing a browser profile or switching accounts. You can edit groups and remove columns in Video Deck. Removing the extension clears its extension-local storage.

The extension caches subscription and video results in tab memory. A short-lived redirect guard in session storage prevents repeated redirects from channel Shorts pages.

## Communication with YouTube

The extension reads page content and sign-in state to apply filters and integrate the sidebar. Subscription features can load automatically when the sidebar is displayed. They request channel information, subscriptions, and videos using your current YouTube session. The [request client](src/youtube/innertube-client.ts) uses session cookies and derives authorization headers for authenticated requests. YouTube delivers images through the URLs associated with channels and videos.

Editing a local group or removing a column does not change your YouTube subscriptions. Confirming an unsubscribe action sends a request to YouTube that changes your account. The extension does not send your group names or settings to the developer.

See the [security policy](SECURITY.md) for private reporting guidance.

## Chrome Web Store Limited Use

YouTube Comfortable’s use of user data, including information received from YouTube and Google APIs, complies with the Chrome Web Store User Data Policy, including its [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

The extension uses this data only to provide its user-facing features. It does not sell user data, use it for advertising, or transfer it to third parties for unrelated purposes.
