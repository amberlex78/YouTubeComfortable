import type { ExtensionSettings, SettingKey } from './types';

export const DEFAULT_SETTINGS: Readonly<ExtensionSettings> = Object.freeze({
    hideShorts: true,
    hideNativeSubscriptions: false,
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
    hideShorts: 'ytcHideShorts',
    hideNativeSubscriptions: 'ytcHideNativeSubscriptions',
    hideExplore: 'ytcHideExplore',
    hideMoreFromYt: 'ytcHideMoreYt',
    hideReportHistory: 'ytcHideReportHistory',
    hideFooterInfo: 'ytcHideFooterInfo',
    hidePageHeaderBanner: 'ytcHidePageHeaderBanner',
    showYouChannel: 'ytcYouChannel',
    showYouPlaylists: 'ytcYouPlaylists',
    showYouWatchLater: 'ytcYouWatchLater',
    showYouVideos: 'ytcYouVideos',
    showYouDownloads: 'ytcYouDownloads',
    showYouCourses: 'ytcYouCourses'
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
        resolved[key] = typeof source[key] === 'boolean'
            ? (source[key] as boolean)
            : DEFAULT_SETTINGS[key];
    }

    return resolved;
}

export function areSettingsEqual(a: ExtensionSettings, b: ExtensionSettings): boolean {
    for (const key of SETTING_KEYS) {
        if (a[key] !== b[key]) {
            return false;
        }
    }
    return true;
}
