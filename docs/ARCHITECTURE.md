# YouTube Comfortable architecture

Use this guide to trace a feature, add a filter, extend Video Deck, or diagnose a YouTube layout or response change. The [popup guide](ARCHITECTURE_POPUP.md) covers toolbar controls, state, and keyboard navigation.

**Before the first public release**, maintain one current domain model. Change types, validation, consumers, and tests together. Skip migrations and aliases for earlier development snapshots. Keep validation for missing or malformed data and support YouTube formats that coexist in production. Revisit compatibility when the first release ships.

## 1. Project map and dependency boundaries

[manifest.json](../manifest.json) declares a Manifest V3 toolbar popup, a full-tab options page (`options_ui` with `open_in_tab: true`), and a content script that starts at document start. [scripts/build.mjs](../scripts/build.mjs) bundles three entry points with esbuild, copies static assets, and regenerates `dist/`. The bundles are `content/content.js`, `popup/popup.js`, and `popup/options.js`. Runtime dependencies are limited to platform APIs.

| Layer | Responsibilities and allowed dependencies |
| --- | --- |
| [shared](../src/shared/) | Domain types, typed messages, locale dictionaries, settings, schema validation, and storage. Independent of feature layers and YouTube formats. |
| [popup](../src/popup/) | Toolbar configuration, view, context requests, and coordinator. External imports come from shared. |
| [youtube](../src/youtube/) | Adapters for YouTube DOM, navigation, session, cookies, and InnerTube. Uses its own utilities and shared domain types. |
| [content](../src/content/) | Applies settings, handles Shorts redirects, and loads filters. |
| [deck](../src/deck/) | Coordinates feeds, channels, groups, and host integration through shared and YouTube adapters. |
| [deck/ui](../src/deck/ui/) | Shadow DOM components receive data and callbacks. Coordinators handle storage and YouTube access. |

[content/index.ts](../src/content/index.ts) is the only composition point joining content and deck. Route host interactions through YouTube adapters. The popup gets the page theme through `GET_YOUTUBE_POPUP_CONTEXT` in `shared/messages.ts`.

### Build and test contracts

- `package.json` defines the scripts. Use `npm ci` with the committed lockfile. Register new copied assets in `STATIC_ASSETS`. The CSS text import declaration lives in `src/env.d.ts`. Extension icons live in `icons/`.
- `tsconfig.json` enables strict typing and unused local and parameter checks. Vitest runs `tests/**/*.test.ts` in Node. Store sanitized response samples in [tests/fixtures](../tests/fixtures/).
- Keep shared types, dictionaries, settings, storage schemas, backup schemas (`backup-schema.ts`), popup configuration, YouTube JSON utilities, SAPISID helpers, parsers, and `deck-store.ts` pure. These modules must run without browser globals, DOM constructors, observers, web storage, network calls, extension APIs, or imports that require them.
- [Architecture tests](../tests/architecture.test.ts) enforce dependency direction, pure modules, zero runtime packages, minimal permissions, storage access, and attribute naming. They also keep YouTube tags, SPA event names, initial page variables, and API paths out of content and deck TypeScript. Extend the pure module list when needed.

## 2. Adapting to YouTube changes

### DOM, navigation, and themes

The desktop baseline is the collapsible guide. YouTube owns the order and expansion of its native sections. The extension inserts its own entries and uses CSS to hide native content. Keep a single guide implementation. Add a selector alternative when a current DOM sample demonstrates a second structure. A change to the guide alone says nothing about which channel, watch page, or InnerTube formats are still in use.

[selectors.ts](../src/youtube/selectors.ts) groups fallback selectors under `YT_SELECTORS`. Use `queryFirst`, `queryAll`, and `closestAny`. Identify entries by structure and stable links such as `/feed/subscriptions` or `/shorts/`. Labels vary by locale.

Support Polymer (`ytd-*`, `*Renderer`) and Wiz (`yt-*-view-model`, `*ViewModel`, including `lockupViewModel`) together. YouTube can serve both in one session. For changes to guide containers, headings, or activity markers, inspect selectors, `guide.ts`, `filters.css`, and `deck-host.css`. Dedicated Shorts shelves hide outright; mixed shelves hide only their Short items while keeping regular videos, playlists, posts, and headers intact. Text-only filter chips and mobile thumbnail badges are marked with `data-ytc-shorts-*` via `shorts-filters.ts` on navigation and filter menu clicks (no full-document `MutationObserver`).

[spa.ts](../src/youtube/spa.ts) handles YouTube navigation events, history and hash changes, guide observation, language, and the `html[dark]` theme. Test direct loads and in-page transitions. Debounce observers and bound automatic actions. YouTube controls the expansion state of You, Subscriptions, and More. The guide observer batches mutations in the full and compact menus and detects replacement of either root. It skips mutations within the page manager before scanning added subtrees. The channel Shorts redirect sends `/@channel/shorts` directly to the channel root (`/@channel`) with a four-second session storage loop guard and an in-flight route check so a channel that bounces back to `/shorts` never enters a redirect loop. Watch history (`page-subtype="history"`, `FEhistory`, `/feed/history`), the `/feed/you` (`/feed/library`, `page-subtype="library"`, `FElibrary`) personal library overview, personal Watch Later / Liked Videos playlists (`/playlist?list=WL`, `/playlist?list=LL`), and direct `/shorts/<id>` players remain exempt, while ordinary playlists (`/playlist?list=PL...`) still filter Shorts.

[deck-host-bridge.ts](../src/deck/deck-host-bridge.ts) mounts full and mini-guide entries, routes `#ytc-deck`, pauses active video, and synchronizes the theme. It mounts `#yt-comfortable-page-host` under `#page-manager` with `#content` as a fallback. Host styles live in `deck-host.css`. Video Deck renders inside a shadow root with `deck-shadow.css`.

The deck overlays the page manager. Keep native pages in layout so YouTube can measure the destination during SPA navigation. The channel adapter skips covered controls because they retain their layout boxes. Manual close restores the previous scroll position.

| Event while Video Deck is open | Current behavior |
| --- | --- |
| Recognized unmodified shortcut click or masthead form submission | Schedule a close after 500 ms in case the current page is selected again. |
| YouTube navigation starts | Replace the pending exit, reset both event flags and start a 10 s timeout. |
| Page data and navigation finish arrive, in either order | Close after two animation frame callbacks if the same exit is still pending. If finish arrives alone, allow 500 ms for page data before scheduling the same two frames. If only page data arrives, use the same grace period once the path or query changes. A hash change alone does not qualify. The 10 s limit covers stalled transitions. |
| History changes | Reopening `#ytc-deck` cancels a pending exit. Leaving that hash closes immediately when no exit is pending. |

For a browser check, open a channel, open Video Deck, then select a different channel from the guide. Inspect the native page dimensions while covered and check that the previous channel never flashes. Repeat with the compact guide and check that the deck follows the page offset.

[sidebar-width.css](../src/youtube/sidebar-width.css) sets the expanded drawer width and persistent page offset together. YouTube controls when the guide overlays the page or collapses to the mini-guide. Check both the drawer and page offset after YouTube layout changes, including with Video Deck open.

### Requests and response formats

[innertube-client.ts](../src/youtube/innertube-client.ts) owns same-origin requests using the active YouTube session.

1. `fetchYouTubeInitialPage()` reads HTML for pages such as `/feed/channels` and channel video pages. `json-utils.ts` extracts `ytInitialData`, `ytcfg`, text, and URLs. Tree traversal with `collectFromTree` tolerates changed nesting.
2. `postInnerTubeBrowse()` loads continuations. `postInnerTubeUnsubscribe()` shares the private POST implementation. `buildInnerTubeHeaders()` centralizes session headers, including SAPISID hashes from `sapisid.ts`, auth user, visitor ID, and page ID for Brand Accounts.
3. Pure parsers extract domain objects, continuation tokens, and diagnostics. The subscription parser also extracts unsubscribe parameters. The channel video parser normalizes Videos URLs. The video service buffers results in tab memory (LRU-capped at 50 channels), deduplicates concurrent requests, paginates, and limits concurrent fetches to four.
4. Distinguish signed-out responses, request failures, known empty states, and unexpected formats. If a nonempty response yields no items, check for recognized empty markers such as `messageRenderer` or `feedNudgeRenderer`. Surface unknown formats through the subscription result’s `unrecognizedFormat` flag or the initial video page’s `unrecognizedFormat` status. Show a localized message and contain failures inside the extension.

## 3. State and UI contracts

- Prefix extension attributes on host elements with `data-ytc-*`. Examples include `data-ytc-hide-shorts`, `data-ytc-deck-page`, and `data-ytc-nav`.
- [storage.ts](../src/shared/storage.ts) owns all access to `chrome.storage.local`. [storage-schema.ts](../src/shared/storage-schema.ts) defines independent versions for `ytc_settings` (v1) and `ytc_deck` (v1). An unsupported version yields default settings and locale or an empty deck for that key. Within the current version, normalize fields independently so valid values survive.
- Use `updateSetting`, `updateLocale`, and `mutateDeckState` to queue changes. Each key has a local write queue and uses Web Locks (`navigator.locks`) when available to serialize `get → mutate → set` across tabs. Read with `loadSettingsState` and `loadDeckState`. The `subscribeSettings` and `subscribeDeckState` listeners consume `changes[key].newValue` directly. Keep temporary video lists in memory.
- [backup-schema.ts](../src/shared/backup-schema.ts) defines the versioned JSON backup envelope (`app: "youtube-comfortable"`, `formatVersion: 1`) wrapping canonical per-section storage envelopes (`data.settings`, `data.deck`). `exportStorageSnapshot` and `importStorageSnapshot` in [storage.ts](../src/shared/storage.ts) serialize and atomically replace selected sections under fixed-order locks (`ytc_settings_write` → `ytc_deck_write`) while preserving the target profile's `locale`; open YouTube tabs sync live via `chrome.storage.onChanged`.
- Every shadow input and textarea must stop propagation of `keydown`, `keyup`, and `keypress` to isolate YouTube shortcuts such as slash, F, K, M, and Space.
- Keep messages in both [Ukrainian](../src/shared/i18n/uk.ts) and [English](../src/shared/i18n/en.ts). The Ukrainian dictionary defines the message shape. The locale resolver handles selection, formatting, and plurals.

## 4. Change guides

### Add a filter

1. Extend `ExtensionSettings` in `shared/types.ts`, then update `DEFAULT_SETTINGS` and `SETTING_TO_DATASET` in [settings.ts](../src/shared/settings.ts). Test missing and invalid values in `tests/settings.test.ts`. Cover persistence changes in `tests/storage-schema.test.ts`.
2. Match [filters.css](../src/content/filters.css) to `applySettings()` in [content-controller.ts](../src/content/content-controller.ts). Defaults omit the attribute. Boolean overrides write `on` or `off`. Manual comment font sizes, sidebar widths and feed minimum widths write their CSS values. Shorts use `:not([data-ytc-hide-shorts="off"])`. The native subscription list uses `[data-ytc-hide-native-subscriptions="on"]`. Scope each guide filter to its collapsible block. More uses a toggle header without a feed link and a hash link in the mini-guide. Comment typography lives in [comments.css](../src/youtube/comments.css).
3. Place the key in `POPUP_TABS` and both dictionaries. Check both switch positions in an open tab, after navigation, and after reopening the guide.

#### Channel page filters

- **Featured video.** [filters.css](../src/content/filters.css) hides channel-specific renderers and players with a `CHANNEL_TRAILER` context for as long as they match. Keep visibility independent of the URL because YouTube can switch routes before replacing the previous tab's content. [channel-featured-video.ts](../src/youtube/channel-featured-video.ts) pauses matching videos when enabled and on playback events, including when YouTube repurposes an active player. Keep `YT_SELECTORS.channelFeaturedVideo` in sync with the CSS rule. Verify that a player reused for ordinary playback becomes visible and can play.
- **Our members.** [filters.css](../src/content/filters.css) matches the recognition shelf component within a channel page. The outer section is hidden only if the shelf is its sole visible content. If YouTube changes the wrapper, the direct component rule still hides the shelf. If YouTube replaces the component or removes the channel page marker, inspect the rendered DOM and add the new structural match.

For both filters, check one live channel showing the target block and one without it. Toggle the filter without reloading, navigate between tabs, and confirm that ordinary video shelves remain visible. Repeat for another interface language when investigating a new variant.

### Add a data source or repair a parser

Trace the initial HTML, POST response, continuation, and parser output separately. Extend the relevant YouTube service and pure parser. Add anonymized fixtures covering existing and new layouts, empty and unknown responses, continuation tokens, and cross-page duplicates. Keep cache and pagination in the service. Check session detection when results differ by sign-in state.

### Change tabs, columns, or groups

Coordinate actions in [deck.ts](../src/deck/deck.ts). Implement state transitions, sorting, and filtering in [deck-store.ts](../src/deck/deck-store.ts) and test them in `tests/deck-store.test.ts`. Test defaults for omitted optional fields. Reuse the shared search, sort, and group controls. Check focus, hotkeys, themes, cross-tab updates, and guest behavior.

### Repair host integration

For channel and video actions start with [channel-page.ts](../src/youtube/channel-page.ts). For the guide, check the actual DOM in both widths before changing [selectors.ts](../src/youtube/selectors.ts), [guide.ts](../src/youtube/guide.ts), or the host styles.

| Symptom | What to inspect |
| --- | --- |
| Missing or misplaced Video Deck | Check the first matching items container and its direct shortcuts. The mini-guide uses Home and Shorts as anchors. Verify one entry per available guide after replacement. A sidebar sync also reattaches a disconnected open deck without remounting its UI. |
| Missing groups and activity indicators | Both depend on the Subscriptions header link. Check `guideSubscriptions` together with both subscription filters in `filters.css`. Hiding a loaded block preserves its DOM. A missing block gives the adapter no mount point or activity data. |
| A shortcut leaves the deck open | Check `deckIgnoreClickTargets` and `deckExitClickTargets` against the clicked element. Record the event order for same-page clicks, a second navigation, and Back/Forward. Check that the host is still attached and scrolling returns on exit. |
| A native item stays highlighted while Video Deck is open | YouTube draws the active background on `ytd-guide-entry-renderer[active]::before` and its `#brand-rim`, including the `#header-entry` of You and Subscriptions. `deck-host.css` must clear the element, its descendants, and their `::before`/`::after` while preserving hover. |
| A filter hides unrelated items | Compare a native shortcut with a channel link bearing the same title. Check both renderer families and both switch positions. |

The Node tests for [guide placement](../tests/youtube-guide.test.ts) and [navigation](../tests/deck-host-bridge.test.ts) use simulated selectors or events. Verify selector matching and computed styles in a browser. Recheck direct loads, SPA transitions and account changes.

## 5. Video Deck and subscriptions

`syncTabs()` updates selected tabs, panels, and actions without remounting columns. `deck-feeds-controller.ts` owns per-column feed loading, five-item pagination, stale-request guards, and refresh-all actions. In `deck/ui/`, `columns-board.ts` handles the responsive grid and drag ordering. `channel-column.ts` renders headers, loading skeletons, video cards, status messages, and five-item pagination. `subscriptions-modal.ts` supports feed selection and group editing. `avatar.ts` provides an initial fallback, `icons.ts` provides controls, and `toast.ts` shows short notices.

`channels-panel.ts` manages the Subscriptions tab state, filters, and popovers, delegating row and group-chip rendering to `channel-table-row.ts`. Apply the group filter before name search. Clearing the group filter preserves the search. Keep the header and controls available above an empty result. `confirmation-dialog.ts` accepts localized text, makes siblings inert, and shares focus trapping, keyboard isolation, and focus restoration with the subscription modal via `modal-focus.ts`.

### Feed layout

[`deck-shadow.css`](../src/deck/deck-shadow.css) uses CSS Grid `auto-fill` to size columns from the board’s available width after padding and scrollbar space. The sidebar, window size and zoom all affect this width. Each row of N tracks needs at least `N × minimum + (N − 1) × 16px`. The tracks share spare space equally. On very narrow screens a single track can shrink to fit.

Auto uses `clamp(320px, 22%, 380px)`. This allows four columns at 1328 px of usable grid width and five at 1964 px. These thresholds refer to the grid content, excluding the sidebar and board padding. A manual [popup choice](ARCHITECTURE_POPUP.md#feed-width) sets `data-ytc-column-min-width` on the root. [`deck-host.css`](../src/deck/deck-host.css) maps it to `--ytc-column-min-width` on the shadow host. Returning to Auto removes the attribute.

When changing the presets, check each manual value against the host CSS. Resize the window with the guide expanded and collapsed. Check for horizontal overflow and verify that resizing keeps loaded columns and their order.

### Subscription cache

[subscriptions-service.ts](../src/youtube/subscriptions-service.ts) owns the subscription cache and publishes fresh results through `subscribeSubscriptions`. The sidebar and Subscriptions tab subscribe to updates. The group editor reads the same service when opened. Ordinary reads join an in-flight load before falling back to the cached result.

### Subscription changes on YouTube pages

1. [channel-page.ts](../src/youtube/channel-page.ts) observes the native subscription control on channel and video pages. [channel-page-groups.ts](../src/deck/channel-page-groups.ts) calls `confirmSubscriptionChange` when the subscription state changes for the same channel. It compares the `resolveChannelId` promise across observations so replacing the action row alone does not trigger a request. Opening a channel or editing its group memberships does not trigger this refresh.
2. The service joins a current subscription load or starts a fresh read of `/feed/channels`. YouTube can update its button before the list catches up. Start the first attempt immediately and, if needed, retry after pauses of 600 ms and 1,600 ms. Each pause starts after the preceding attempt finishes. Stop when the list confirms the change or a newer change for that channel supersedes it. A paginated list can require multiple requests per attempt.
3. The sidebar and Subscriptions tab update through the same subscription cache. To confirm an unsubscribe, the service requires the channel to be absent from a recognized, complete list. The coordinator then calls `removeChannelFromDeck` in one local storage mutation to remove its column and all group memberships.

### Unsubscribing from the Video Deck

1. The service serializes unsubscribe operations and combines duplicate requests for a channel. A revision counter rejects reads started before a mutation.
2. After confirmation, send one POST with the context from the subscription list. Keep endpoints and authorization out of the UI. The mutation parser checks `updateSubscribeButtonAction` for the matching channel ID and `subscribed: false`. This confirmation avoids polling.
3. On confirmation the service removes the channel from cache and notifies listeners. The coordinator calls `removeChannelFromDeck` in one `mutateDeckState` operation to remove its column and all group memberships. Other open decks receive the update. Report local save failures separately from the YouTube result.

## 6. Subscription groups

### Persistence

Store subscription groups alongside feed columns. Missing groups deserialize as an empty array. Normalize names and deduplicate canonical channel IDs within each group. The store builds the reverse membership index for the subscriptions table. Saved membership provides counts before subscriptions load.

`validateChannelGroupName` checks for a nonempty normalized name, uniqueness, and `MAX_GROUP_NAME_LENGTH`. Repeat validation against current state inside the mutation. Renaming excludes the group itself and preserves its ID, members, and active filter.

The deck and [channel-page-groups.ts](../src/deck/channel-page-groups.ts) coordinators use idempotent `setChannelGroupMembership` updates for one group and channel pair. Create a group and add its first subscription in one mutation. Restore confirmed membership on save failure.

### Shared controls

| Component in [deck/ui](../src/deck/ui/) | Behavior |
| --- | --- |
| `channel-group-picker.ts` | Search, creation, errors, Done, ID-keyed rows, and height fitting |
| `channel-groups-picker.ts` | subscriptions table adapter for adding memberships |
| `search-field.ts` | Search icon, clearing, and shortcut isolation. Escape clears input first, then invokes `onEscapeEmpty`. |
| `group-form.ts` | Creation and renaming in `groups-panel.ts`, validation, pending state, and shared `SaveGroupOutcome` |
| `anchored-popover.ts` | Anchor lookup after rerenders, side selection, positioning, dismissal, and focus restoration |
| `group-filter-menu.ts` and `sort-header.ts` | Group filtering and reusable sortable headings |

In default `toggle` mode the whole checkbox row toggles membership on channel and watch pages. The subscriptions table uses `add` mode, showing only missing groups and accounting for pending edits optimistically. Remove membership through the tag’s close button. The Groups panel preserves row elements by ID.

Both modes share a search/create field and Done button. A valid new name shows a full-width Create action directly below the field. Enter also creates the group. An exact normalized match suppresses creation. Membership changes save immediately. Done closes the popover and restores focus.

Both actions use `.deck-control`. Create uses `.btn-add`. Done uses `.confirm-btn-cancel` while Create is visible and `.btn-add` otherwise. Rows are 36 px tall with up to seven in add mode. The popover supplies available height through `onPositioned`. The picker’s `fitRows()` subtracts the measured `.channel-page-groups-footer` height and fits whole rows.

### Channel and watch pages

The channel adapter observes visible action rows and subscription state on channel and watch pages. Debounce DOM changes and refresh on navigation. Inspect `channelBrowse`, `channelActions`, `channelActionRow`, and `channelSubscribed` in the selector registry. Resolve channel IDs from direct URLs or the existing subscription cache. When neither provides an ID, read the channel metadata from same-origin HTML through the HTTP gateway.

Append the button after native actions regardless of their labels or order. A subscribed channel needs a resolved ID before membership changes or creation with initial membership. An unsubscribed channel shows a hint and allows empty group creation.

The button and popover use separate shadow hosts marked `data-ytc-channel-groups` and `data-ytc-channel-groups-popup`. Both share deck styles. Mount the popover on the document body to avoid transformed headers shifting fixed coordinates. The `followAnchor` option tracks scroll and resize. Clean up both hosts on exit.

On watch pages, use `watchOwner` and `watchOwnerChannelLink` to identify the visible author. Support `ytd-watch-flexy` and `ytd-watch-grid`, with `ytd-video-owner-renderer` or `yt-video-owner-view-model`. Refresh on link changes or owner replacement. Reuse the channel ID resolver and toggle picker.

The subscribe button can be a sibling of the owner renderer inside `#owner` while sponsorship is nested. Use `watchOwnerActions` to select their common container for placement and subscription checks. CSS order only applies within a flex container. Ignore hidden bell placeholders. Exercise [the owner fixture](../tests/fixtures/watch-owner.html) with an unsubscribed channel, a subscription, and a subscription plus sponsorship.

### Sidebar groups

- [The sidebar coordinator](../src/deck/subscription-groups-sidebar.ts) mounts a shadow host marked `data-ytc-subscription-groups`, joins saved memberships with shared subscriptions, and sorts by name through the store. Its UI component receives rows and callbacks.
- The full guide has one list of shortcuts and collapsible blocks. Place Video Deck after the top-level shortcuts in both guides. The mini-guide uses an icon with an accessible name. Identify Subscriptions by its header link (`/feed/subscriptions`). Insert the group host immediately before Subscriptions, outside its collapsible content. Hiding the native list hides the channel rows and their toggle while preserving the feed link.
- `hideSubscriptionFeed` hides the native section. `hideNativeSubscriptions` hides only the native list and its toggle. `hideSubscriptionGroups` independently hides the extension's sidebar groups. See the [switch combinations](ARCHITECTURE_POPUP.md#hide-switches-and-defaults). While groups are hidden, skip building sidebar rows. Video Deck still reads native activity markers and provides access to groups. Show Ungrouped last when subscriptions lack membership, including when no groups exist. Compute its members from subscriptions and persist only `ungroupedExpanded`.
- Missing `sidebarExpanded` means collapsed. Expand all when any group is collapsed, otherwise collapse all. Use `setChannelGroupsSidebarExpanded` inside one mutation to synchronize tabs.
- The sidebar header's options menu toggles subscription counts for all groups, including Ungrouped. Counts are visible when `hideSidebarGroupCounts` is absent. Use `setSidebarGroupCountsVisible` inside `mutateDeckState` to save the preference independently of expansion.
- The Sort Z–A option sets `sidebarGroupsSortDescending` in the deck state via `setSidebarGroupsSortDescending`. When the flag is absent, `sortChannelGroups` and `sortSubscriptionChannels` use ascending name order. The option applies to sidebar group names and to channels within expanded groups (including Ungrouped).
- Updated first is saved independently with `setSidebarGroupsUpdatesFirst`. After sorting by name, the coordinator uses `prioritizeSidebarGroupsWithUpdates` to put groups with live or new-content markers first, preserving the chosen name order within each set and keeping Ungrouped last. Inside expanded groups (including Ungrouped), `prioritizeSidebarChannelsWithUpdates` puts live channels first, then channels with new content, then the rest, preserving the chosen name order within each tier.
- `readGuideChannelActivity` reads loaded native rows even when hidden by CSS. Match IDs or handles through subscriptions. A `line-end-style` of `dot` means new content and `badge` means live. Live takes priority on a channel. Collapsed groups can show both indicators. Unloaded rows yield no indicator. This uses existing guide data without individual requests or watch tracking.
- Links use the channel's same-origin address from subscriptions, with `/channel/<ID>` as a fallback. `navigateFromGuide` uses that same path and YouTube's channel page metadata for ordinary SPA clicks and preserves modified clicks. Update `aria-current="page"` after navigation and history changes using IDs, handles, or known URLs. Highlight Video Deck while open.

### Browser checks

Verify that collapsing subscriptions preserves group markers.

With the subscription list already loaded, subscribe on a channel page and create a group from that page. Expand the group in the sidebar and open the Subscriptions tab and the group editor. Check that the new subscription appears without a manual refresh.

Check all three picker locations, row and marker clicks, tag removal, duplicate names, creation by click and Enter, Escape, Done, and restored focus. Test short windows, whole rows, footer access, button emphasis, and both themes. Navigate between videos by different authors. Check both sidebar sort directions with Updated first enabled and disabled. Reload to verify that sort preferences and group expansion persist. Check independent visibility switches, activity indicators, and active links after Back.

## 7. Sign-in state

[session.ts](../src/youtube/session.ts) recognizes `LOGGED_IN: false` in initial configuration or `yt-signed-out` on the root element and observes attribute changes. The content script waits for DOM readiness before answering early popup requests. See [popup context](ARCHITECTURE_POPUP.md#youtube-context) for theme detection.

Guests see the Subscriptions tab in the `loggedOut` state. Subscription actions, saved feeds, and groups are hidden. The sidebar and the group controls on channel and watch pages mount after sign-in. On sign-out, the subscription service skips loading, clears in-memory cache, request context, and the pending load reference, and rejects late responses by revision; the deck coordinator also clears the channel videos cache. A signed-out response also yields `loggedOut`. YouTube manages login and cookies. Local settings and deck data persist.

Check guest and signed-in tabs, then verify access returns after signing in. Run the [contributor checks](../CONTRIBUTING.md) after code changes. Node tests cover pure logic and boundaries. Browser checks cover geometry, shadow roots, storage events, and clicks.
