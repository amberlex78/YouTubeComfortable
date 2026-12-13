import { describe, expect, it } from 'vitest';
import {
    areSettingsEqual,
    COMMENT_FONT_SIZES,
    convertHideToggle,
    DEFAULT_SETTINGS,
    isSettingKey,
    isToggleSettingKey,
    resolveSettings,
    SETTING_KEYS,
    SETTING_TO_DATASET
} from '../src/shared/settings';

it('maps hide switches to stored settings in both directions', () => {
    for (const value of [true, false]) {
        expect(convertHideToggle('showYouChannel', value)).toBe(!value);
        expect(convertHideToggle('showYouPlaylists', value)).toBe(!value);
        expect(convertHideToggle('hidePageHeaderBanner', value)).toBe(value);
        expect(convertHideToggle('hideShorts', value)).toBe(value);
    }
});

describe('settings normalization and dataset mapping', () => {
    it('returns all default values when storage input is empty or invalid', () => {
        expect(resolveSettings()).toEqual(DEFAULT_SETTINGS);
        expect(resolveSettings({})).toEqual(DEFAULT_SETTINGS);
        expect(resolveSettings(undefined)).toEqual(DEFAULT_SETTINGS);
        expect(resolveSettings(null)).toEqual(DEFAULT_SETTINGS);
        expect(resolveSettings([])).toEqual(DEFAULT_SETTINGS);
        expect(resolveSettings('invalid')).toEqual(DEFAULT_SETTINGS);
        expect(resolveSettings(42)).toEqual(DEFAULT_SETTINGS);
    });

    it('ignores non-boolean values and unknown storage keys (including removed legacy flags)', () => {
        const resolved = resolveSettings({
            enabled: false,
            hideShorts: 'false',
            hideExplore: 0,
            hideMoreFromYt: null,
            hideReportHistory: false,
            hidePageHeaderBanner: false,
            showYouPlaylists: false,
            showYouCourses: { nested: true },
            unknownExtraKey: true
        });

        expect(resolved).toEqual({
            ...DEFAULT_SETTINGS,
            hideReportHistory: false,
            hidePageHeaderBanner: false,
            showYouPlaylists: false
        });
        expect('enabled' in resolved).toBe(false);
        expect('unknownExtraKey' in resolved).toBe(false);
    });

    it('maps every key of DEFAULT_SETTINGS in SETTING_TO_DATASET uniquely under ytc* namespace', () => {
        const defaultKeys = Object.keys(DEFAULT_SETTINGS).sort();
        const datasetSettingKeys = Object.keys(SETTING_TO_DATASET).sort();

        expect(datasetSettingKeys).toEqual(defaultKeys);
        expect([...SETTING_KEYS].sort()).toEqual(defaultKeys);

        expect(SETTING_TO_DATASET).toEqual({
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

        const datasetValues = Object.values(SETTING_TO_DATASET);
        for (const val of datasetValues) {
            expect(val).toMatch(/^ytc[A-Z][A-Za-z]+$/);
        }
        expect(new Set(datasetValues).size).toBe(datasetValues.length);
    });

    it('validates setting keys via isSettingKey', () => {
        expect(isSettingKey('hideShorts')).toBe(true);
        expect(isSettingKey('hidePageHeaderBanner')).toBe(true);
        expect(isSettingKey('showYouCourses')).toBe(true);
        expect(isSettingKey('enabled')).toBe(false);
        expect(isSettingKey('__proto__')).toBe(false);
        expect(isSettingKey('commentFontSize')).toBe(true);
        expect(isToggleSettingKey('hideShorts')).toBe(true);
        expect(isToggleSettingKey('commentFontSize')).toBe(false);
    });

    it('keeps supported comment font sizes and defaults for missing or invalid values', () => {
        expect(resolveSettings({ hideShorts: false }).commentFontSize).toBe('default');
        for (const size of COMMENT_FONT_SIZES) {
            const settings = resolveSettings({ commentFontSize: size });
            expect(settings.commentFontSize).toBe(size);
            expect(areSettingsEqual(DEFAULT_SETTINGS, settings)).toBe(size === 'default');
        }
        for (const size of [18, '18', '24px', 'inherit', true, null]) {
            expect(resolveSettings({ commentFontSize: size }).commentFontSize).toBe('default');
        }
    });

    it('keeps native subscriptions visible by default and accepts an explicit hide setting', () => {
        expect(resolveSettings({}).hideNativeSubscriptions).toBe(false);
        expect(resolveSettings({ hideNativeSubscriptions: 'true' }).hideNativeSubscriptions).toBe(false);
        const updated = resolveSettings({ hideNativeSubscriptions: true });
        expect(updated.hideNativeSubscriptions).toBe(true);
        expect(areSettingsEqual(DEFAULT_SETTINGS, updated)).toBe(false);
    });

    it('keeps podcasts visible by default and accepts an explicit off value', () => {
        expect(resolveSettings({}).showYouPodcasts).toBe(true);
        expect(resolveSettings({ showYouPodcasts: 'false' }).showYouPodcasts).toBe(true);
        expect(resolveSettings({ showYouPodcasts: false }).showYouPodcasts).toBe(false);
    });

    it('compares ExtensionSettings objects via areSettingsEqual', () => {
        expect(areSettingsEqual(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS })).toBe(true);
        expect(
            areSettingsEqual(DEFAULT_SETTINGS, {
                ...DEFAULT_SETTINGS,
                hideShorts: false
            })
        ).toBe(false);
    });
});
