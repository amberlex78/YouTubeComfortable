# Changelog

## Unreleased

## v1.0.0

### Features

- Browse recent videos in reorderable Video Deck columns with independent refresh and pagination.
- Search, sort, filter, and manage YouTube subscriptions.
- Organize subscriptions into multiple groups from the deck, channel pages, and videos.
- Show groups with subscription counts, ungrouped subscriptions, live streams, and new-content indicators in the sidebar.
- Put sidebar groups with new subscription content first using a saved menu option.
- Sort sidebar groups Z–A independently of the updated-first and subscription count options.
- Toggle subscription counts from the sidebar's subscription group options menu.
- Let Video Deck adapt to the space beside the sidebar by default, or choose a minimum column width from 300 to 380 px in 20 px steps.
- Choose 260, 280, or 300 px for the expanded sidebar or keep YouTube's default width.
- Hide the entire Subscriptions section or just its channel list in the sidebar.
- Hide Shorts, banners, and sidebar sections. Adjust comment font size.
- Hide channel trailers and featured videos from channel Home tabs.
- Hide the “Our members” section on channel pages.
- Use English or Ukrainian with light and dark YouTube themes.

### Fixes

- Redirect channel `/shorts` tabs straight to the channel root with a loop guard, keep regular videos visible in mixed shelves, hide Shorts in ordinary playlists and text-only filter chips, protect channels or topics containing “Shorts” in their name, and preserve Watch History, `/feed/you`, Watch Later / Liked Videos (`WL`/`LL`), and direct `/shorts/<id>` players.
- Return from Video Deck promptly when YouTube sends only one navigation event and the destination is ready.
- Skip rendering hidden sidebar groups while keeping Video Deck activity markers up to date.
- Restore subscription groups and activity indicators in YouTube’s collapsible sidebar. Keep the Subscriptions feed link available when hiding the channel list.
- Place Video Deck after the main shortcuts in both sidebar sizes and use one switch for More.
- Keep YouTube page layouts aligned with the configured sidebar width.
- Keep hidden featured videos from flashing when switching channel tabs.
- Hide subscriptions that already have a feed in Video Deck from the add-feed picker.
- Show ungrouped subscriptions even while the default subscriptions list is visible.
- Show new subscriptions in Ungrouped and in the Video Deck’s Subscriptions tab automatically. Unsubscribing on YouTube removes the subscription from all groups and Video Deck columns without a manual refresh.
- Open channels from sidebar groups with YouTube’s in-page navigation and display the correct subscription state.
- Match the browser language on first popup open before visiting YouTube, isolate YouTube keyboard shortcuts across Video Deck, and keep cross-tab deck edits synchronized.
