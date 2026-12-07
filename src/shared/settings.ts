import type { ExtensionSettings, SettingKey } from './types';

export const DEFAULT_SETTINGS: Readonly<ExtensionSettings> = Object.freeze({
    hideShorts: true,
    hideExplore: true,
    hideMoreFromYt: true,
    hideReportHistory: true,
    hideFooterInfo: true,
    hidePageHeaderBanner: true,
    showYouChannel: true,
    showYouPlaylists: true,
    showYouWatchLater: true,
    showYouVideos: true,
    showYouDownloads: true,
    showYouCourses: true
});

export const SETTING_TO_DATASET: Readonly<Record<SettingKey, string>> = Object.freeze({
    hideShorts: 'shortsBlocker',
    hideExplore: 'hideExplore',
    hideMoreFromYt: 'hideMoreYt',
    hideReportHistory: 'hideReportHistory',
    hideFooterInfo: 'hideFooterInfo',
    hidePageHeaderBanner: 'hidePageHeaderBanner',
    showYouChannel: 'youChannel',
    showYouPlaylists: 'youPlaylists',
    showYouWatchLater: 'youWatchLater',
    showYouVideos: 'youVideos',
    showYouDownloads: 'youDownloads',
    showYouCourses: 'youCourses'
});

export const SETTING_KEYS: readonly SettingKey[] = Object.freeze(
    Object.keys(DEFAULT_SETTINGS) as SettingKey[]
);

export function isSettingKey(key: string): key is SettingKey {
    return Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key);
}

export function resolveSettings(raw: unknown = {}): ExtensionSettings {
    const source: Record<string, unknown> =
        raw !== null && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : {};

    const resolved = {} as ExtensionSettings;

    for (const key of SETTING_KEYS) {
        const defaultValue = DEFAULT_SETTINGS[key];
        if (key === 'hideShorts') {
            resolved[key] = typeof source.hideShorts === 'boolean'
                ? source.hideShorts
                : (typeof source.enabled === 'boolean' ? source.enabled : defaultValue);
        } else {
            resolved[key] = typeof source[key] === 'boolean'
                ? (source[key] as boolean)
                : defaultValue;
        }
    }

    return resolved;
}
