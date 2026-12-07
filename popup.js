const toggle = document.getElementById('toggle');
const statusText = document.getElementById('status');

function updateUI(enabled) {
    toggle.checked = enabled;
    statusText.textContent = enabled ? 'Увімкнено' : 'Вимкнено';
    statusText.classList.toggle('off', !enabled);
}

chrome.storage.local.get({ enabled: true }, (data) => {
    updateUI(data.enabled);
});

toggle.addEventListener('change', () => {
    const enabled = toggle.checked;
    updateUI(enabled);
    chrome.storage.local.set({ enabled });
});
