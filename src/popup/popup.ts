import { getPopupMessages, isPopupMessageKey } from '../shared/i18n';
import { GET_YOUTUBE_SIGNED_OUT } from '../shared/messages';
import { COMMENT_FONT_SIZES, isCommentFontSize, isToggleSettingKey } from '../shared/settings';
import { loadSettingsState, subscribeSettings, updateSetting } from '../shared/storage';
import type { ExtensionSettings, SupportedLocale } from '../shared/types';

const checkboxes = document.querySelectorAll<HTMLInputElement>(
    '.setting-checkbox[data-setting]'
);
const commentFontSize = document.querySelector<HTMLSelectElement>('#comment-font-size');
const tabs = document.querySelectorAll<HTMLButtonElement>('.tab[data-tab]');
const panels = document.querySelectorAll<HTMLElement>('.tab-panel[data-panel]');
const i18nElements = document.querySelectorAll<HTMLElement>('[data-i18n]');
const i18nAriaElements = document.querySelectorAll<HTMLElement>('[data-i18n-aria]');

async function syncYouTab(): Promise<void> {
    const tab = document.querySelector<HTMLButtonElement>('#tab-you');
    if (!tab) return;

    try {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const signedOut = activeTab?.id === undefined
            ? undefined
            : await chrome.tabs.sendMessage(activeTab.id, GET_YOUTUBE_SIGNED_OUT, { frameId: 0 });
        tab.hidden = signedOut === true;
    } catch {
        // On pages without the YouTube content script, keep the settings available.
        tab.hidden = false;
    }
}

void syncYouTab();

function renderLocale(locale: SupportedLocale): void {
    document.documentElement.lang = locale;
    const messages = getPopupMessages(locale);

    i18nElements.forEach((element) => {
        const key = element.dataset.i18n;
        if (key && isPopupMessageKey(key)) {
            element.textContent = messages[key];
        }
    });

    i18nAriaElements.forEach((element) => {
        const key = element.dataset.i18nAria;
        if (key && isPopupMessageKey(key)) {
            element.setAttribute('aria-label', messages[key]);
        }
    });

    commentFontSize?.replaceChildren(...COMMENT_FONT_SIZES.map((size) =>
        new Option(size === 'default' ? messages.commentFontSizeDefault : size, size)
    ));
}

function renderSettings(settings: ExtensionSettings): void {
    checkboxes.forEach((checkbox) => {
        const key = checkbox.dataset.setting;
        if (key && isToggleSettingKey(key)) {
            checkbox.checked = settings[key];
        }
    });
    if (commentFontSize) {
        commentFontSize.value = settings.commentFontSize;
    }
}

void loadSettingsState().then(({ settings, locale }) => {
    renderLocale(locale);
    renderSettings(settings);
    if (commentFontSize) commentFontSize.disabled = false;
});

subscribeSettings(renderSettings);

checkboxes.forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
        const key = checkbox.dataset.setting;
        if (!key || !isToggleSettingKey(key)) {
            return;
        }
        void updateSetting(key, checkbox.checked);
    });
});

commentFontSize?.addEventListener('change', () => {
    const size = commentFontSize.value;
    if (isCommentFontSize(size)) void updateSetting('commentFontSize', size);
});

tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        tabs.forEach((t) => {
            const isActive = t === tab;
            t.classList.toggle('active', isActive);
            t.setAttribute('aria-selected', String(isActive));
        });
        panels.forEach((panel) => {
            panel.hidden = panel.dataset.panel !== target;
        });
    });
});
