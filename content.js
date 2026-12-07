function applyState(enabled) {
    const root = document.documentElement;
    if (!root) {
        document.addEventListener('DOMContentLoaded', () => applyState(enabled), { once: true });
        return;
    }

    if (enabled) {
        delete root.dataset.shortsBlocker;
    } else {
        root.dataset.shortsBlocker = 'off';
    }
}

chrome.storage.local.get({ enabled: true }, (data) => {
    applyState(data.enabled);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.enabled) {
        applyState(changes.enabled.newValue);
    }
});
