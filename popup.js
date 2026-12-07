const toggle = document.getElementById('toggle');
const tabs = document.querySelectorAll('.tab[data-tab]');
const panels = document.querySelectorAll('.tab-panel[data-panel]');

function updateUI(enabled) {
    toggle.checked = Boolean(enabled);
}

chrome.storage.local.get({ enabled: true }, (data) => {
    updateUI(data.enabled);
});

toggle.addEventListener('change', () => {
    const enabled = toggle.checked;
    chrome.storage.local.set({ enabled });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.enabled) {
        updateUI(changes.enabled.newValue);
    }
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
