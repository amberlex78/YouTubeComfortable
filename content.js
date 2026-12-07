(() => {
    const SETTING_TO_DATASET = {
        hideShorts: 'shortsBlocker',
        hideExplore: 'hideExplore',
        hideMoreFromYt: 'hideMoreYt',
        hideReportHistory: 'hideReportHistory',
        hideFooterInfo: 'hideFooterInfo'
    };

    function resolveSettings(raw = {}) {
        return {
            hideShorts: typeof raw.hideShorts === 'boolean'
                ? raw.hideShorts
                : (typeof raw.enabled === 'boolean' ? raw.enabled : true),
            hideExplore: typeof raw.hideExplore === 'boolean' ? raw.hideExplore : true,
            hideMoreFromYt: typeof raw.hideMoreFromYt === 'boolean' ? raw.hideMoreFromYt : true,
            hideReportHistory: typeof raw.hideReportHistory === 'boolean' ? raw.hideReportHistory : true,
            hideFooterInfo: typeof raw.hideFooterInfo === 'boolean' ? raw.hideFooterInfo : true
        };
    }

    function syncGuideSections() {
        const sectionsContainer = document.querySelector('ytd-guide-renderer #sections');
        if (!sectionsContainer) {
            return;
        }

        const sections = Array.from(
            sectionsContainer.querySelectorAll(':scope > ytd-guide-section-renderer')
        );

        for (const sec of sections) {
            delete sec.dataset.ytcAllHidden;
            delete sec.dataset.ytcLastVisible;
        }

        for (const sec of sections) {
            if (window.getComputedStyle(sec).display === 'none') {
                continue;
            }
            const items = sec.querySelector('#items');
            if (!items || items.children.length === 0) {
                continue;
            }
            const hasVisibleItem = Array.from(items.children).some(
                (child) => window.getComputedStyle(child).display !== 'none'
            );
            if (!hasVisibleItem) {
                sec.dataset.ytcAllHidden = 'true';
            }
        }

        for (let i = sections.length - 1; i >= 0; i--) {
            if (window.getComputedStyle(sections[i]).display !== 'none') {
                sections[i].dataset.ytcLastVisible = 'true';
                break;
            }
        }
    }

    function applySettings(settings) {
        const root = document.documentElement;
        if (!root) {
            document.addEventListener('DOMContentLoaded', () => applySettings(settings), { once: true });
            return;
        }

        for (const [settingKey, datasetKey] of Object.entries(SETTING_TO_DATASET)) {
            if (settings[settingKey]) {
                delete root.dataset[datasetKey];
            } else {
                root.dataset[datasetKey] = 'off';
            }
        }

        requestAnimationFrame(syncGuideSections);
    }

    window.YTComfortableSyncGuideSections = syncGuideSections;

    chrome.storage.local.get(null, (raw) => {
        applySettings(resolveSettings(raw));
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') {
            return;
        }
        chrome.storage.local.get(null, (raw) => {
            applySettings(resolveSettings(raw));
        });
    });
})();
