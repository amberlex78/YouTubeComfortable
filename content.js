(() => {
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

    const SETTING_TO_DATASET = {
        hideShorts: 'shortsBlocker',
        hideExplore: 'hideExplore',
        hideMoreFromYt: 'hideMoreYt',
        hideReportHistory: 'hideReportHistory',
        hideFooterInfo: 'hideFooterInfo',
        showYouChannel: 'youChannel',
        showYouPlaylists: 'youPlaylists',
        showYouWatchLater: 'youWatchLater',
        showYouVideos: 'youVideos',
        showYouDownloads: 'youDownloads',
        showYouCourses: 'youCourses'
    };

    const YOU_SECTION_SELECTOR = [
        'ytd-guide-renderer ytd-guide-collapsible-section-entry-renderer:has(a[href="/feed/you"], a[href^="/feed/you?"], a[href="/feed/history"])',
        'ytd-guide-renderer ytd-guide-section-renderer:has(a[href="/feed/you"], a[href^="/feed/you?"], a[href="/feed/history"]):not(:has(a[href="/"], a[href="/feed/subscriptions"], a[href="/feed/channels"]))'
    ].join(', ');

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

    function expandYouSection() {
        const seen = new Set();
        const youContainers = document.querySelectorAll(YOU_SECTION_SELECTOR);
        for (const container of youContainers) {
            const collapsibles = container.querySelectorAll('ytd-guide-collapsible-entry-renderer');
            for (const collapsible of collapsibles) {
                if (seen.has(collapsible) || collapsible.hasAttribute('expanded')) {
                    continue;
                }
                seen.add(collapsible);

                const now = Date.now();
                const lastAttempt = Number(collapsible.dataset.ytcExpandTs || '0');
                const attempts = Number(collapsible.dataset.ytcExpandCount || '0');
                if (attempts >= 5 || now - lastAttempt < 250) {
                    continue;
                }

                const trigger =
                    collapsible.querySelector('#expander-item a#endpoint') ||
                    collapsible.querySelector('#expander-item');
                if (trigger instanceof HTMLElement) {
                    collapsible.dataset.ytcExpandTs = String(now);
                    collapsible.dataset.ytcExpandCount = String(attempts + 1);
                    trigger.click();
                }
            }
        }
    }

    function syncGuideSections() {
        expandYouSection();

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
