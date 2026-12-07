const DEFAULT_SETTINGS = {
    hideShorts: true,
    hideExplore: true,
    hideMoreFromYt: true,
    hideReportHistory: true,
    hideFooterInfo: true,
    showYouChannel: true,
    showYouPlaylists: true,
    showYouWatchLater: true,
    showYouVideos: true,
    showYouDownloads: true,
    showYouCourses: true
};

const checkboxes = document.querySelectorAll('.setting-checkbox[data-setting]');
const tabs = document.querySelectorAll('.tab[data-tab]');
const panels = document.querySelectorAll('.tab-panel[data-panel]');

function resolveSettings(raw = {}) {
    const resolved = {};
    for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS)) {
        if (key === 'hideShorts') {
            resolved[key] = typeof raw.hideShorts === 'boolean'
                ? raw.hideShorts
                : (typeof raw.enabled === 'boolean' ? raw.enabled : defaultValue);
        } else {
            resolved[key] = typeof raw[key] === 'boolean' ? raw[key] : defaultValue;
        }
    }
    return resolved;
}

function renderSettings(settings) {
    checkboxes.forEach((checkbox) => {
        const key = checkbox.dataset.setting;
        if (key in settings) {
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
        const payload = { [key]: checkbox.checked };
        if (key === 'hideShorts') {
            payload.enabled = checkbox.checked;
        }
        chrome.storage.local.set(payload);
    });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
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
