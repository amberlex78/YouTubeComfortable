import type { CommentFontSize, ExtensionSettings, SettingKey } from './types';

export const COMMENT_FONT_SIZES: readonly CommentFontSize[] = Object.freeze([
    'default', '16px', '18px', '20px', '22px'
]);

export const DEFAULT_SETTINGS: Readonly<ExtensionSettings> = Object.freeze({
    commentFontSize: 'default',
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
    showYouCourses: true,
    showYouPodcasts: true
});

export const SETTING_TO_DATASET: Readonly<Record<SettingKey, string>> = Object.freeze({
    commentFontSize: 'ytcCommentFontSize',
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
    showYouCourses: 'ytcYouCourses',
    showYouPodcasts: 'ytcYouPodcasts'
});

export const SETTING_KEYS: readonly SettingKey[] = Object.freeze(
    Object.keys(DEFAULT_SETTINGS) as SettingKey[]
);

export function isSettingKey(key: string): key is SettingKey {
    return Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key);
}

export function isToggleSettingKey(key: string): key is Exclude<SettingKey, 'commentFontSize'> {
    return isSettingKey(key) && typeof DEFAULT_SETTINGS[key] === 'boolean';
}

// The popup always means "hide", while showYou settings store visibility.
// The same conversion applies when reading and writing.
export function convertHideToggle(key: Exclude<SettingKey, 'commentFontSize'>, value: boolean): boolean {
    return key.startsWith('showYou') ? !value : value;
}

export function isCommentFontSize(value: unknown): value is CommentFontSize {
    return COMMENT_FONT_SIZES.some((size) => size === value);
}

export function resolveSettings(raw: unknown = {}): ExtensionSettings {
    const source: Record<string, unknown> =
        raw !== null && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : {};

    const resolved = { ...DEFAULT_SETTINGS };

    for (const key of SETTING_KEYS) {
        const value = source[key];
        if (key === 'commentFontSize') {
            if (isCommentFontSize(value)) resolved[key] = value;
        } else if (typeof value === 'boolean') {
            resolved[key] = value;
        }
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
