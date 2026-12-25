import { getPopupMessages, resolveLocale } from '../shared/i18n';
import {
    loadDeckState, loadSettingsState, subscribeDeckState, subscribeSettings, updateSetting
} from '../shared/storage';
import type { ExtensionSettings, SettingKey, SettingsState } from '../shared/types';
import { readPopupContext } from './popup-context';
import { createPopupView } from './popup-view';

async function initPopup(): Promise<void> {
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    let darkTheme: boolean | undefined;
    function applyTheme(): void {
        document.documentElement.classList.toggle('dark', darkTheme ?? systemTheme.matches);
    }
    applyTheme();
    systemTheme.addEventListener('change', applyTheme);
    window.addEventListener('pagehide', () => systemTheme.removeEventListener('change', applyTheme), { once: true });

    const tabList = document.querySelector<HTMLElement>('.tabs-bar');
    const content = document.querySelector<HTMLElement>('#popup-content');
    const alert = document.querySelector<HTMLElement>('.settings-error');
    if (!tabList || !content || !alert) return;
    const error = alert;

    let latestSettings: ExtensionSettings | undefined;
    let renderSettings = () => {};
    const unsubscribe = subscribeSettings((settings) => {
        latestSettings = settings;
        renderSettings();
    });
    window.addEventListener('pagehide', unsubscribe, { once: true });

    const browserLocale = resolveLocale(
        chrome.i18n?.getUILanguage?.() || navigator.language
    );
    const initialContext = readPopupContext();
    let initialState: SettingsState;
    try {
        initialState = await loadSettingsState(browserLocale);
    } catch {
        unsubscribe();
        document.documentElement.lang = browserLocale;
        error.textContent = getPopupMessages(browserLocale).loadError;
        return;
    }

    latestSettings ??= initialState.settings;
    const { locale } = initialState;
    document.documentElement.lang = locale;
    const messages = getPopupMessages(locale);
    const pending = new Map<SettingKey, { apply: (settings: ExtensionSettings) => void }>();

    const view = createPopupView({
        tabList,
        content,
        messages,
        onChange: (key, value) => { void saveSetting(key, value); }
    });

    const footer = document.querySelector<HTMLElement>('.popup-footer');
    const openBackupBtn = document.querySelector<HTMLButtonElement>('#open-backup-page');
    const openBackupLabel = openBackupBtn?.querySelector<HTMLElement>('.footer-action-label');
    if (footer && openBackupBtn && openBackupLabel) {
        openBackupLabel.textContent = messages.openBackupPage;
        footer.hidden = false;
        openBackupBtn.addEventListener('click', () => {
            void chrome.runtime.openOptionsPage();
            window.close();
        });
    }

    renderSettings = () => {
        const settings = { ...(latestSettings ?? initialState.settings) };
        for (const { apply } of pending.values()) apply(settings);
        view.renderSettings(settings);
    };
    renderSettings();
    void initialContext.then((context) => {
        darkTheme = context?.darkTheme;
        applyTheme();
    });

    view.setSettingDescription('columnMinWidth', messages.columnWidthHint);

    function renderGroupsHint(hasGroups: boolean): void {
        view.setSettingDescription('hideSubscriptionGroups', hasGroups ? undefined : messages.subscriptionGroupsHint);
    }

    let receivedDeckUpdate = false;
    const unsubscribeDeck = subscribeDeckState(({ groups }) => {
        receivedDeckUpdate = true;
        renderGroupsHint(groups.length > 0);
    });
    window.addEventListener('pagehide', unsubscribeDeck, { once: true });
    void loadDeckState().then(({ groups }) => {
        if (!receivedDeckUpdate) renderGroupsHint(groups.length > 0);
    }).catch(() => undefined);

    async function saveSetting<K extends SettingKey>(key: K, value: ExtensionSettings[K]): Promise<void> {
        const change = { apply: (settings: ExtensionSettings) => { settings[key] = value; } };
        const beforeSave = latestSettings;
        pending.set(key, change);
        renderSettings();
        error.textContent = '';

        try {
            const saved = await updateSetting(key, value);
            if (latestSettings === beforeSave) latestSettings = saved;
        } catch {
            if (pending.get(key) === change) error.textContent = messages.saveError;
        } finally {
            if (pending.get(key) === change) pending.delete(key);
            renderSettings();
        }
    }
}

void initPopup();
