import type { ColumnMinWidth, CommentFontSize, ExtensionSettings, SettingKey, SidebarWidth, ToggleSettingKey } from './types';

export const COMMENT_FONT_SIZES: readonly CommentFontSize[] = Object.freeze([
    'default', '16px', '18px', '20px', '22px'
]);

export const SIDEBAR_WIDTHS: readonly SidebarWidth[] = Object.freeze([
    'default', '260px', '280px', '300px'
]);

export const COLUMN_MIN_WIDTHS: readonly ColumnMinWidth[] = Object.freeze([
    '300px', '320px', '340px', '360px', '380px'
]);

export const DEFAULT_SETTINGS: Readonly<ExtensionSettings> = Object.freeze({
    commentFontSize: 'default',
    sidebarWidth: 'default',
    columnMinWidth: '340px',
    hideShorts: true,
    hideNativeSubscriptions: false,
    hideSubscriptionGroups: false,
    hideExplore: true,
    hideMoreFromYt: true,
    hideReportHistory: true,
    hideFooterInfo: true,
    hidePageHeaderBanner: true,
    hideChannelFeaturedVideo: false,
    hideChannelMembers: false,
    hideYouChannel: false,
    hideYouPlaylists: false,
    hideYouWatchLater: false,
    hideYouVideos: false,
    hideYouDownloads: false,
    hideYouCourses: false,
    hideYouPodcasts: false
});

export const SETTING_TO_DATASET: Readonly<Record<SettingKey, string>> = Object.freeze({
    commentFontSize: 'ytcCommentFontSize',
    sidebarWidth: 'ytcSidebarWidth',
    columnMinWidth: 'ytcColumnMinWidth',
    hideShorts: 'ytcHideShorts',
    hideNativeSubscriptions: 'ytcHideNativeSubscriptions',
    hideSubscriptionGroups: 'ytcHideSubscriptionGroups',
    hideExplore: 'ytcHideExplore',
    hideMoreFromYt: 'ytcHideMoreYt',
    hideReportHistory: 'ytcHideReportHistory',
    hideFooterInfo: 'ytcHideFooterInfo',
    hidePageHeaderBanner: 'ytcHidePageHeaderBanner',
    hideChannelFeaturedVideo: 'ytcHideChannelFeaturedVideo',
    hideChannelMembers: 'ytcHideChannelMembers',
    hideYouChannel: 'ytcHideYouChannel',
    hideYouPlaylists: 'ytcHideYouPlaylists',
    hideYouWatchLater: 'ytcHideYouWatchLater',
    hideYouVideos: 'ytcHideYouVideos',
    hideYouDownloads: 'ytcHideYouDownloads',
    hideYouCourses: 'ytcHideYouCourses',
    hideYouPodcasts: 'ytcHideYouPodcasts'
});

export const SETTING_KEYS: readonly SettingKey[] = Object.freeze(
    Object.keys(DEFAULT_SETTINGS) as SettingKey[]
);

export function isSettingKey(key: string): key is SettingKey {
    return Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key);
}

export function isToggleSettingKey(key: string): key is ToggleSettingKey {
    return isSettingKey(key) && typeof DEFAULT_SETTINGS[key] === 'boolean';
}

export function isCommentFontSize(value: unknown): value is CommentFontSize {
    return COMMENT_FONT_SIZES.some((size) => size === value);
}

export function isSidebarWidth(value: unknown): value is SidebarWidth {
    return SIDEBAR_WIDTHS.some((width) => width === value);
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
        } else if (key === 'sidebarWidth') {
            if (isSidebarWidth(value)) resolved[key] = value;
        } else if (key === 'columnMinWidth') {
            const width = COLUMN_MIN_WIDTHS.find((item) => item === value);
            if (width) resolved[key] = width;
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
