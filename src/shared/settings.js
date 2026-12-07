(() => {
    const DEFAULT_SETTINGS = Object.freeze({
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
    });

    const SETTING_TO_DATASET = Object.freeze({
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
    });

    function resolveSettings(raw = {}) {
        const source = raw && typeof raw === 'object' ? raw : {};
        const resolved = {};

        for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS)) {
            if (key === 'hideShorts') {
                resolved[key] = typeof source.hideShorts === 'boolean'
                    ? source.hideShorts
                    : (typeof source.enabled === 'boolean' ? source.enabled : defaultValue);
            } else {
                resolved[key] = typeof source[key] === 'boolean' ? source[key] : defaultValue;
            }
        }

        return resolved;
    }

    window.YTComfortableSettings = Object.freeze({
        DEFAULT_SETTINGS,
        SETTING_TO_DATASET,
        resolveSettings
    });
})();
