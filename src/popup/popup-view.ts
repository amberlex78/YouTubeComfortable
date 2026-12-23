import type { PopupMessages } from '../shared/i18n';
import type { YouTubePopupContext } from '../shared/messages';
import { COLUMN_MIN_WIDTHS, COMMENT_FONT_SIZES, isToggleSettingKey, SIDEBAR_WIDTHS } from '../shared/settings';
import type { ExtensionSettings, SettingKey, ToggleSettingKey } from '../shared/types';
import { OPTIONAL_YOU_ITEMS, POPUP_TABS } from './popup-config';

type ChangeSetting = <K extends SettingKey>(key: K, value: ExtensionSettings[K]) => void;

function createElement<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

export function createPopupView(options: {
    tabList: HTMLElement;
    content: HTMLElement;
    messages: PopupMessages;
    onChange: ChangeSetting;
    onOpenYou: () => void;
}) {
    const { tabList, content, messages } = options;
    const rows = new Map<SettingKey, HTMLLabelElement>();
    const descriptions = new Map<SettingKey, HTMLParagraphElement>();
    const switches = new Map<ToggleSettingKey, HTMLInputElement>();

    function createSelect<T extends string>(values: readonly T[], onChange: (value: T) => void) {
        const select = createElement('select', 'setting-select');
        select.replaceChildren(...values.map((value) =>
            new Option(value === 'default' ? messages.youtubeDefault : value, value)
        ));
        select.addEventListener('change', () => {
            const value = values.find((item) => item === select.value);
            if (value !== undefined) onChange(value);
        });
        return select;
    }

    const selects = {
        commentFontSize: createSelect(COMMENT_FONT_SIZES, (value) => options.onChange('commentFontSize', value)),
        sidebarWidth: createSelect(SIDEBAR_WIDTHS, (value) => options.onChange('sidebarWidth', value)),
        columnMinWidth: createSelect(COLUMN_MIN_WIDTHS, (value) => options.onChange('columnMinWidth', value))
    };

    function createSetting(key: SettingKey): HTMLLabelElement {
        const row = createElement('label', 'setting-row');
        const label = createElement('span', 'setting-label', messages[key]);
        if (!isToggleSettingKey(key)) {
            row.append(label, selects[key]);
        } else {
            const input = createElement('input', 'setting-checkbox');
            input.type = 'checkbox';
            input.addEventListener('change', () => options.onChange(key, input.checked));
            switches.set(key, input);

            const indicator = createElement('span', 'switch');
            indicator.setAttribute('aria-hidden', 'true');
            row.append(input, indicator, label);
        }
        rows.set(key, row);
        return row;
    }

    const tabs = POPUP_TABS.map(({ id, title, groups }) => {
        const button = createElement('button', 'tab');
        button.type = 'button';
        button.id = `tab-${id}`;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-controls', `panel-${id}`);
        button.hidden = id === 'you';

        const icon = document.querySelector<HTMLTemplateElement>(`#icon-${id}`);
        if (icon) button.append(icon.content.cloneNode(true));
        button.append(messages[title]);
        tabList.append(button);

        const panel = createElement('section', 'tab-panel');
        panel.id = `panel-${id}`;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', button.id);

        for (const group of groups) {
            const section = createElement('div', 'settings-group');
            if ('caption' in group) {
                section.append(createElement('div', 'section-caption', messages[group.caption]));
            }
            const list = createElement('div', 'settings-list');
            list.append(...group.settings.map(createSetting));
            section.append(list);
            panel.append(section);
        }
        content.append(panel);
        return { id, button, panel };
    });

    type Tab = typeof tabs[number];
    const firstTab = tabs[0];
    const youTab = tabs.find(({ id }) => id === 'you')!;
    let activeTab = firstTab;

    function activate(tab: Tab, focus = false): void {
        activeTab = tab;
        for (const item of tabs) {
            const selected = item === tab;
            item.button.setAttribute('aria-selected', String(selected));
            item.button.tabIndex = selected ? 0 : -1;
            item.panel.hidden = !selected;
        }
        if (focus) tab.button.focus();
    }

    function openTab(tab: Tab, focus = false): void {
        activate(tab, focus);
        if (tab === youTab) options.onOpenYou();
    }

    tabList.setAttribute('aria-label', messages.tabsAriaLabel);
    for (const tab of tabs) {
        tab.button.addEventListener('click', () => openTab(tab));
        tab.button.addEventListener('keydown', (event) => {
            const visible = tabs.filter(({ button }) => !button.hidden);
            const index = visible.indexOf(tab);
            let target: Tab;
            switch (event.key) {
                case 'Home': target = visible[0]; break;
                case 'End': target = visible[visible.length - 1]; break;
                case 'ArrowLeft': target = visible[(index + visible.length - 1) % visible.length]; break;
                case 'ArrowRight': target = visible[(index + 1) % visible.length]; break;
                default: return;
            }
            event.preventDefault();
            openTab(target, true);
        });
    }
    activate(firstTab);

    return {
        renderSettings(settings: ExtensionSettings): void {
            for (const [key, input] of switches) input.checked = settings[key];
            switches.get('hideNativeSubscriptions')!.disabled = settings.hideSubscriptionFeed;
            selects.commentFontSize.value = settings.commentFontSize;
            selects.sidebarWidth.value = settings.sidebarWidth;
            selects.columnMinWidth.value = settings.columnMinWidth;
        },
        setSettingDescription(key: SettingKey, text: string | undefined): void {
            const row = rows.get(key);
            const control = isToggleSettingKey(key) ? switches.get(key) : selects[key];
            if (!row || !control) return;

            let description = descriptions.get(key);
            if (text === undefined) {
                description?.remove();
                descriptions.delete(key);
                control.removeAttribute('aria-describedby');
                return;
            }

            if (!description) {
                description = createElement('p', 'setting-description');
                description.id = `description-${key}`;
                descriptions.set(key, description);
                row.after(description);
                control.setAttribute('aria-describedby', description.id);
            }
            description.textContent = text;
        },
        renderContext(context: YouTubePopupContext | undefined): void {
            if (context?.signedOut && activeTab === youTab) {
                const focus = document.activeElement === youTab.button ||
                    youTab.panel.contains(document.activeElement);
                activate(firstTab, focus);
            }
            youTab.button.hidden = context?.signedOut === true;
            for (const key of ['channel', 'courses', 'podcasts'] as const) {
                const row = rows.get(OPTIONAL_YOU_ITEMS[key]);
                if (!row) continue;
                const hidden = context?.youItems?.[key] === false;
                if (hidden && row.contains(document.activeElement)) youTab.button.focus();
                row.hidden = hidden;
            }
        }
    };
}
