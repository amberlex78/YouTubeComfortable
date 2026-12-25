import {
    SELECT_OPTIONS, type ExtensionSettings, type SelectSettingKey, type SettingKey, type ToggleSettingKey
} from './types';

export const DEFAULT_SETTINGS: Readonly<ExtensionSettings> = Object.freeze({
    commentFontSize: 'default',
    sidebarWidth: 'default',
    columnMinWidth: 'auto',
    hideShorts: true,
    hideSubscriptionFeed: false,
    hideNativeSubscriptions: false,
    hideSubscriptionGroups: false,
    hideMore: true,
    hideFooterInfo: true,
    hidePageHeaderBanner: true,
    hideChannelFeaturedVideo: false,
    hideChannelMembers: false
});

export const SETTING_TO_DATASET: Readonly<Record<SettingKey, string>> = Object.freeze({
    commentFontSize: 'ytcCommentFontSize',
    sidebarWidth: 'ytcSidebarWidth',
    columnMinWidth: 'ytcColumnMinWidth',
    hideShorts: 'ytcHideShorts',
    hideSubscriptionFeed: 'ytcHideSubscriptionFeed',
    hideNativeSubscriptions: 'ytcHideNativeSubscriptions',
    hideSubscriptionGroups: 'ytcHideSubscriptionGroups',
    hideMore: 'ytcHideMore',
    hideFooterInfo: 'ytcHideFooterInfo',
    hidePageHeaderBanner: 'ytcHidePageHeaderBanner',
    hideChannelFeaturedVideo: 'ytcHideChannelFeaturedVideo',
    hideChannelMembers: 'ytcHideChannelMembers'
});

export const SETTING_KEYS: readonly SettingKey[] = Object.freeze(
    Object.keys(DEFAULT_SETTINGS) as SettingKey[]
);

export function isSettingKey(key: string): key is SettingKey {
    return Object.hasOwn(DEFAULT_SETTINGS, key);
}

function isSelectSettingKey(key: SettingKey): key is SelectSettingKey {
    return Object.hasOwn(SELECT_OPTIONS, key);
}

export function isToggleSettingKey(key: string): key is ToggleSettingKey {
    return isSettingKey(key) && !isSelectSettingKey(key);
}

export function isSettingValue<K extends SettingKey>(key: K, value: unknown): value is ExtensionSettings[K] {
    if (isSelectSettingKey(key)) return SELECT_OPTIONS[key].some((option) => option === value);
    return typeof value === 'boolean';
}

export function resolveSettings(raw: unknown = {}): ExtensionSettings {
    const source: Record<string, unknown> =
        raw !== null && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : {};

    const resolved = { ...DEFAULT_SETTINGS };

    SETTING_KEYS.forEach(<K extends SettingKey>(key: K) => {
        const value = source[key];
        if (isSettingValue(key, value)) resolved[key] = value;
    });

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
