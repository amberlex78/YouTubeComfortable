# Toolbar popup architecture

The toolbar popup edits extension settings and asks the active YouTube tab which controls apply. See the [architecture guide](ARCHITECTURE.md) for layer boundaries and YouTube integration.

## Entry points

The [manifest](../manifest.json) sets `action.default_popup` to `popup/popup.html`. The [build script](../scripts/build.mjs) copies the HTML and CSS and bundles `popup.ts` as `dist/popup/popup.js`. Edit the sources in `src/popup/`.

| Tab | Controls |
| --- | --- |
| Sections | Hide Shorts, the subscribed channel list, subscription groups, More, and footer info. |
| “You” section | Hide individual entries in You. |
| Page | Hide channel elements and choose the comment font size, sidebar width, and minimum Video Deck column width. |

## Files and configuration

| Source | Responsibility |
| --- | --- |
| [popup.html](../src/popup/popup.html) | Shell, alert region, and tab icon templates |
| [popup-config.ts](../src/popup/popup-config.ts) | Typed tab, group, and setting order |
| [popup-view.ts](../src/popup/popup-view.ts) | DOM construction, state rendering, clicks, and focus management using coordinator callbacks |
| [popup.ts](../src/popup/popup.ts) | Initialization, persistence, context synchronization, and error handling |
| [popup-context.ts](../src/popup/popup-context.ts) | Active tab requests through `chrome.tabs` |
| [popup.css](../src/popup/popup.css) | Tabs, groups, switches, select controls, and messages |

`POPUP_TABS` defines tab IDs, group headings, and ordered lists of `SettingKey` values. Each key selects its own control label. The [Ukrainian](../src/shared/i18n/uk.ts) and [English](../src/shared/i18n/en.ts) dictionaries also supply headings, the accessible tab list name, and errors. On opening, the coordinator selects the dictionary and sets `document.documentElement.lang`. [settings.ts](../src/shared/settings.ts) defines `DEFAULT_SETTINGS` and the supported `COMMENT_FONT_SIZES`, `SIDEBAR_WIDTHS`, and `COLUMN_MIN_WIDTHS`.

## Rendering and persistence

1. The coordinator subscribes to changes and calls `loadSettingsState()`. A failed read displays the default Ukrainian message in the `role="alert"` region.
2. After a successful read, `createPopupView()` builds the controls once. Switches are styled checkboxes. Comment font size, sidebar width, and minimum column width use native selects. Updates patch values and visibility in place to preserve the active tab and focus.
3. A change calls `updateSetting()` in [storage.ts](../src/shared/storage.ts). While writes are pending, each key displays its latest selection. A failed write restores the confirmed value unless a newer edit exists for that key. The error uses the current popup language.
4. The content script receives committed settings through `subscribeSettings()` and updates open YouTube pages.

The subscription group hint appears when the deck has no saved groups. The popup watches `ytc_deck` for creation and deletion. `setSettingDescription()` connects the hint to the control with `aria-describedby`.

### Hide switches and defaults

A checked hide switch means `hide*: true`. Use the same key in the view and in `ExtensionSettings`. [resolveSettings()](../src/shared/settings.ts) fills missing or invalid fields from `DEFAULT_SETTINGS` and ignores unknown keys. See [state and UI contracts](ARCHITECTURE.md#3-state-and-ui-contracts) for storage versions and write queues.

[content-controller.ts](../src/content/content-controller.ts) maps settings to page attributes. [filters.css](../src/content/filters.css) matches attributes such as `data-ytc-hide-you-channel="on"`.

## YouTube context

On opening and whenever the user activates the You tab, the popup sends `GET_YOUTUBE_POPUP_CONTEXT` to the active tab’s main frame. [content/index.ts](../src/content/index.ts) returns the session state, page theme, and guide adapter’s findings. The popup follows the system color scheme until the active YouTube tab supplies its theme.

- Confirmed sign-out hides the You tab. If selected, the popup switches to Sections.
- `OPTIONAL_YOU_ITEMS` maps Your channel, Courses, and Podcasts to their switches. A switch disappears only when the adapter confirms that the entry is absent. Rows hidden by extension filters still count.
- While the guide is loading or context is unavailable, the controls remain available.

## Keyboard, focus, and layout

The view links `tablist`, `tab`, and `tabpanel` roles via `aria-controls` and `aria-labelledby`. The selected tab has `aria-selected="true"` and `tabIndex = 0`. Arrow keys select adjacent visible tabs and wrap at the ends. Home and End select the first and last visible tabs. Hiding a focused row or tab moves focus to an available tab.

The sibling selector `.settings-group + .settings-group` separates groups. The select row uses `contain: inline-size` to limit its effect on popup width. Check both locales after changing labels.

## Common changes

- Reorder controls in `POPUP_TABS`. For a new control type, update the view and validate its values.
- For a filter switch, extend `ExtensionSettings`, defaults, attribute mapping, content behavior or CSS, tab configuration, and both dictionaries. Test normalization.
- For a new tab, add its configuration, translations, and an `icon-<id>` template in the HTML. Check keyboard navigation and width.
- For a context-dependent option, detect availability in `src/youtube/`, pass it through the shared message type, and render it in the view.

## Verification

[Localization tests](../tests/i18n.test.ts) check unique tabs, one placement per setting, translation coverage, and the Page tab. [Schema tests](../tests/storage-schema.test.ts) cover unsupported versions, field validation, and round trips. [Architecture tests](../tests/architecture.test.ts) enforce imports and configuration purity.

Run `npm run typecheck`, `npm test`, and `npm run build`. Load `dist/` and check both languages, pointer and keyboard navigation, focus, and width. Reopen the popup to verify switches, font size, and sidebar width. Confirm changes apply immediately to open YouTube tabs. Check the You tab when signed in, signed out, outside YouTube, and with optional entries missing.
