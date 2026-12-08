import { isSettingKey } from '../shared/settings';
import { loadSettings, subscribeSettings, updateSetting } from '../shared/storage';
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

void loadSettings().then((settings) => {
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
