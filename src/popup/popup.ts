import { getPopupMessages, isPopupMessageKey, type SupportedLocale } from '../shared/i18n';
import { isSettingKey } from '../shared/settings';
import {
    loadSettingsAndLocale,
    subscribeLocale,
    subscribeSettings,
    updateSetting
} from '../shared/storage';
import type { ExtensionSettings } from '../shared/types';

const checkboxes = document.querySelectorAll<HTMLInputElement>(
    '.setting-checkbox[data-setting]'
);
const tabs = document.querySelectorAll<HTMLButtonElement>('.tab[data-tab]');
const panels = document.querySelectorAll<HTMLElement>('.tab-panel[data-panel]');
const i18nElements = document.querySelectorAll<HTMLElement>('[data-i18n]');
const i18nAriaElements = document.querySelectorAll<HTMLElement>('[data-i18n-aria]');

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
}

function renderSettings(settings: ExtensionSettings): void {
    checkboxes.forEach((checkbox) => {
        const key = checkbox.dataset.setting;
        if (key && isSettingKey(key)) {
            checkbox.checked = Boolean(settings[key]);
        }
    });
}

void loadSettingsAndLocale().then(({ settings, locale }) => {
    renderLocale(locale);
    renderSettings(settings);
});

checkboxes.forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
        const key = checkbox.dataset.setting;
        if (!key || !isSettingKey(key)) {
            return;
        }
        void updateSetting(key, checkbox.checked);
    });
});

subscribeSettings((settings) => {
    renderSettings(settings);
});

subscribeLocale((locale) => {
    renderLocale(locale);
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
