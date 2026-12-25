# Toolbar popup architecture

The toolbar popup edits extension settings and asks the active YouTube tab for its theme. See the [architecture guide](ARCHITECTURE.md) for layer boundaries and YouTube integration.

## Entry points

The [manifest](../manifest.json) sets `action.default_popup` to `popup/popup.html` and `options_ui` (`open_in_tab: true`) to `popup/options.html`. The [build script](../scripts/build.mjs) copies the HTML and CSS files and bundles `popup.ts` as `dist/popup/popup.js` and `options.ts` as `dist/popup/options.js`. Edit the sources in `src/popup/`.

| Tab | Controls |
| --- | --- |
| Sections | Hide Shorts, Subscriptions, Subscribed channels, Subscription groups, More, and Footer info. |
| Page | Hide channel banners, trailers and featured videos, and the “Our members” section. Choose the comment font size, sidebar width, and minimum Video Deck column width. |

## Files and configuration

| Source | Responsibility |
| --- | --- |
| [popup.html](../src/popup/popup.html) | Shell, alert region, and tab icon templates |
| [popup-config.ts](../src/popup/popup-config.ts) | Typed tab, group, and setting order |
| [popup-view.ts](../src/popup/popup-view.ts) | DOM construction, state rendering, clicks, and focus management using coordinator callbacks |
| [popup.ts](../src/popup/popup.ts) | Initialization, persistence, context synchronization, and error handling |
| [popup-context.ts](../src/popup/popup-context.ts) | Active tab requests through `chrome.tabs` |
| [popup.css](../src/popup/popup.css) | Tabs, groups, switches, select controls, footer action, and messages |
| [options.html](../src/popup/options.html) | Full-tab export/import page shell |
| [options.css](../src/popup/options.css) | Options page cards, dropzone, preview, and status banners |
| [options.ts](../src/popup/options.ts) | Export download, 2-step import preview/confirmation, and storage snapshot calls |

`POPUP_TABS` defines tab IDs, group headings, and ordered lists of `SettingKey` values. Each key selects its own control label. The [Ukrainian](../src/shared/i18n/uk.ts) and [English](../src/shared/i18n/en.ts) dictionaries also supply headings, the accessible tab list name, and errors. On opening, the coordinator selects the dictionary and sets `document.documentElement.lang`. [`SELECT_OPTIONS`](../src/shared/types.ts) defines the ordered values for each select. The keys and value types in `ExtensionSettings` derive from it. [settings.ts](../src/shared/settings.ts) defines `DEFAULT_SETTINGS` and validates values with `isSettingValue()`. The popup uses the same validator as storage.

## Rendering and persistence

1. The coordinator subscribes to changes and calls `loadSettingsState(browserLocale)`, where `browserLocale` is resolved from `chrome.i18n.getUILanguage() || navigator.language`. A failed read displays the load error in `browserLocale` inside the `role="alert"` region.
2. After a successful read, `createPopupView()` builds the controls once. Switches are styled checkboxes. Comment font size, sidebar width, and minimum column width use native selects. Updates patch values and visibility in place to preserve the active tab and focus.
3. A change calls `updateSetting()` in [storage.ts](../src/shared/storage.ts). While writes are pending, each key displays its latest selection. A failed write restores the confirmed value unless a newer edit exists for that key. The error uses the current popup language.
4. The content script receives committed settings through `subscribeSettings()` and updates open YouTube pages.

Use `setSettingDescription()` for both selects and switches. The feed width hint is always present on the Page tab. The subscription group hint appears when the deck has no saved groups. The popup watches `ytc_deck` for creation and deletion. Each hint is linked to its control with `aria-describedby` and aligned with its label. The shared row gap and description margin leave 8 px between the hover background and the hint.

### Feed width

`columnMinWidth` defaults to `auto`. A saved manual minimum stays selected until the user chooses Auto. Changing sidebar width never rewrites this preference. A smaller minimum only changes the layout when another column fits. See [feed layout](ARCHITECTURE.md#feed-layout) for grid sizing.

### Hide switches and defaults

A checked hide switch means `hide*: true`. Use the same key in the view and in `ExtensionSettings`. [resolveSettings()](../src/shared/settings.ts) fills missing or invalid fields from `DEFAULT_SETTINGS` and ignores unknown keys. See [state and UI contracts](ARCHITECTURE.md#3-state-and-ui-contracts) for storage versions and write queues.

[content-controller.ts](../src/content/content-controller.ts) omits attributes for default values. [filters.css](../src/content/filters.css) hides More by default. Turning that switch off writes `data-ytc-hide-more="off"`. The three subscription switches default to false and write `"on"` when checked.

| Subscriptions (`hideSubscriptionFeed`) | Subscribed channels (`hideNativeSubscriptions`) | Native guide |
| --- | --- | --- |
| Off | Off | YouTube controls the feed link and channel list. |
| Off | On | The feed link remains available. The list and its expand button are hidden. |
| On | Disabled, retains its value | The full section and mini-guide feed shortcut are hidden. |

Subscription groups (`hideSubscriptionGroups`) remains independent in all three cases. It controls the extension's sidebar block, including Ungrouped. Saved memberships and Video Deck remain available.

Shorts (`hideShorts`) is enabled by default. Turning the switch off writes `data-ytc-hide-shorts="off"`, which disables filtering. The switch controls the Shorts shortcut in both sidebar sizes, Shorts filtering on supported pages, and redirects from a channel's Shorts tab to its home page. The content script applies the setting and [shorts-filters.ts](../src/youtube/shorts-filters.ts) marks YouTube elements that require DOM detection. The [YouTube integration guide](ARCHITECTURE.md) documents where filtering applies and which pages are exempt.

## Export and import

The popup footer includes an **Export / Import** button that calls `chrome.runtime.openOptionsPage()` and closes the popup. Hosting `<input type="file">` in the full-tab options page avoids the browser quirk where opening a native file dialog blurs and destroys extension popups before `change` fires.

- **Export:** Selectable `settings` and `deck` sections (with live feed/group counts), downloaded via `Blob` + `<a download>` without extra permissions.
- **Import:** 2-step replace-only flow (file picker or drag-and-drop → parse, preview metadata/warnings, and choose sections → confirm with Cancel focused by default) that writes selected sections atomically through `importStorageSnapshot()` and updates open YouTube tabs immediately via `chrome.storage.onChanged`.

## YouTube context

On opening, the popup sends `GET_YOUTUBE_POPUP_CONTEXT` to the active tab’s main frame. [content/index.ts](../src/content/index.ts) returns the page theme. The popup follows the system color scheme until the active YouTube tab supplies its theme.

## Keyboard, focus, and layout

The view links `tablist`, `tab`, and `tabpanel` roles via `aria-controls` and `aria-labelledby`. The selected tab has `aria-selected="true"` and `tabIndex = 0`. Arrow keys select adjacent visible tabs and wrap at the ends. Home and End select the first and last visible tabs.

The sibling selector `.settings-group + .settings-group` separates groups. The select row uses `contain: inline-size` to limit its effect on popup width. Check both locales after changing labels.

## Common changes

- Reorder controls in `POPUP_TABS`. For a select, define its choices in `SELECT_OPTIONS`, set its default and dataset mapping, and add its styles, labels and tests. The view handles creation and updates for every select. Localize non-numeric choices in `optionLabel()`.
- For a filter switch, extend `ExtensionSettings`, defaults, attribute mapping, content behavior or CSS, tab configuration, and both dictionaries. Test normalization.
- For a new tab, add its configuration, translations, and an `icon-<id>` template in the HTML. Check keyboard navigation and width.
- For a context-dependent option, detect availability in `src/youtube/`, pass it through the shared message type, and render it in the view.

## Verification

[Localization tests](../tests/i18n.test.ts) check unique tabs, one placement per setting, translation coverage, and the Page tab. [Schema tests](../tests/storage-schema.test.ts) cover unsupported versions, field validation, and round trips. [Architecture tests](../tests/architecture.test.ts) enforce imports and configuration purity.

Run `npm run typecheck`, `npm test`, and `npm run build`. Load `dist/` and check both languages, pointer and keyboard navigation, focus, and width. Set the sidebar to 280 px and the feed minimum to 340 px. Reopen the popup, switch back to Auto, and verify the sidebar stays at 280 px. Check both hints while hovering their rows. Reopen to verify switches and font size. Confirm changes apply immediately to open YouTube tabs. Check theme selection on and outside YouTube.

Test the table with the channel list switch first off and then on. Hide Subscriptions, reopen the popup, and restore Subscriptions. Verify that the previous list preference returns each time and that the groups switch stays usable throughout. Repeat with the mini-guide visible.

Toggle Shorts off and on in an open YouTube tab. Check that the Shorts shortcut reappears and disappears in both sidebar sizes and that regular videos stay visible in mixed shelves.
