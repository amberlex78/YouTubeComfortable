import { isSettingKey, resolveSettings } from '../shared/settings';
import type { ExtensionSettings } from '../shared/types';

const checkboxes = document.querySelectorAll<HTMLInputElement>(
    '.setting-checkbox[data-setting]'
);
const tabs = document.querySelectorAll<HTMLButtonElement>('.tab[data-tab]');
const panels = document.querySelectorAll<HTMLElement>('.tab-panel[data-panel]');

function renderSettings(settings: ExtensionSettings): void {
    checkboxes.forEach((checkbox) => {
        const key = checkbox.dataset.setting;
        if (key && isSettingKey(key)) {
            checkbox.checked = Boolean(settings[key]);
        }
    });
}

chrome.storage.local.get(null, (raw) => {
    renderSettings(resolveSettings(raw));
});

checkboxes.forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
        const key = checkbox.dataset.setting;
        if (!key || !isSettingKey(key)) {
            return;
        }
        const payload: Record<string, boolean> = { [key]: checkbox.checked };
        if (key === 'hideShorts') {
            payload.enabled = checkbox.checked;
        }
        void chrome.storage.local.set(payload);
    });
});

chrome.storage.onChanged.addListener((_changes, areaName) => {
    if (areaName !== 'local') {
        return;
    }
    chrome.storage.local.get(null, (raw) => {
        renderSettings(resolveSettings(raw));
    });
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
