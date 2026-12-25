import { describe, expect, it } from 'vitest';
import {
    areSettingsEqual,
    DEFAULT_SETTINGS,
    isSettingKey,
    isSettingValue,
    isToggleSettingKey,
    resolveSettings,
    SETTING_KEYS,
    SETTING_TO_DATASET
} from '../src/shared/settings';
import { SELECT_OPTIONS } from '../src/shared/types';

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
            hideMore: null,
            hidePageHeaderBanner: false,
            unknownExtraKey: true
        });

        expect(resolved).toEqual({
            ...DEFAULT_SETTINGS,
            hidePageHeaderBanner: false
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

        const datasetValues = Object.values(SETTING_TO_DATASET);
        for (const val of datasetValues) {
            expect(val).toMatch(/^ytc[A-Z][A-Za-z]+$/);
        }
        expect(new Set(datasetValues).size).toBe(datasetValues.length);
    });

    it('validates setting keys via isSettingKey', () => {
        expect(isSettingKey('hideShorts')).toBe(true);
        expect(isSettingKey('hidePageHeaderBanner')).toBe(true);
        expect(isSettingKey('hideYouCourses')).toBe(false);
        expect(isSettingKey('enabled')).toBe(false);
        expect(isSettingKey('__proto__')).toBe(false);
        expect(isSettingKey('commentFontSize')).toBe(true);
        expect(isToggleSettingKey('hideShorts')).toBe(true);
        expect(isToggleSettingKey('commentFontSize')).toBe(false);
        expect(isToggleSettingKey('sidebarWidth')).toBe(false);
    });

    it('rejects values from other controls even when they are valid elsewhere', () => {
        expect(isSettingValue('columnMinWidth', 'default')).toBe(false);
        expect(isSettingValue('sidebarWidth', 'auto')).toBe(false);
        expect(isSettingValue('commentFontSize', '300px')).toBe(false);
        expect(isSettingValue('hideShorts', 'auto')).toBe(false);
        for (const key of SETTING_KEYS) {
            expect(isSettingValue(key, DEFAULT_SETTINGS[key])).toBe(true);
        }
    });

    it('keeps supported comment font sizes and defaults for missing or invalid values', () => {
        expect(resolveSettings({ hideShorts: false }).commentFontSize).toBe('default');
        for (const size of SELECT_OPTIONS.commentFontSize) {
            const settings = resolveSettings({ commentFontSize: size });
            expect(settings.commentFontSize).toBe(size);
            expect(areSettingsEqual(DEFAULT_SETTINGS, settings)).toBe(size === 'default');
        }
        for (const size of [18, '18', '24px', 'inherit', true, null]) {
            expect(resolveSettings({ commentFontSize: size }).commentFontSize).toBe('default');
        }
    });

    it('validates column minimum widths independently of sidebar width', () => {
        expect(SELECT_OPTIONS.columnMinWidth).toEqual(['auto', '300px', '320px', '340px', '360px', '380px']);
        expect(isToggleSettingKey('columnMinWidth')).toBe(false);
        for (const columnMinWidth of SELECT_OPTIONS.columnMinWidth) {
            expect(resolveSettings({ columnMinWidth, sidebarWidth: '280px' }))
                .toMatchObject({ columnMinWidth, sidebarWidth: '280px' });
        }
        for (const columnMinWidth of [undefined, 320, '280px', '330px', '400px', true, null]) {
            expect(resolveSettings({ columnMinWidth }).columnMinWidth).toBe('auto');
        }
    });

    it('accepts only the sidebar width presets and defaults to YouTube sizing', () => {
        expect(SELECT_OPTIONS.sidebarWidth).toEqual(['default', '260px', '280px', '300px']);
        expect(resolveSettings({}).sidebarWidth).toBe('default');
        for (const sidebarWidth of SELECT_OPTIONS.sidebarWidth) {
            const settings = resolveSettings({ sidebarWidth });
            expect(settings.sidebarWidth).toBe(sidebarWidth);
            expect(areSettingsEqual(DEFAULT_SETTINGS, settings)).toBe(sidebarWidth === 'default');
        }
        for (const sidebarWidth of [280, '240px', '270px', '320px', true, null]) {
            expect(resolveSettings({ sidebarWidth }).sidebarWidth).toBe('default');
        }
    });

    it('hides More by default and accepts an explicit override', () => {
        expect(resolveSettings().hideMore).toBe(true);
        expect(resolveSettings({ hideMore: 'off' }).hideMore).toBe(true);
        expect(resolveSettings({ hideMore: false }).hideMore).toBe(false);
    });

    it('resolves the feed link independently of the channel list', () => {
        expect(resolveSettings({ hideNativeSubscriptions: true }).hideSubscriptionFeed).toBe(false);
        expect(resolveSettings({ hideSubscriptionFeed: true })).toMatchObject({
            hideSubscriptionFeed: true,
            hideNativeSubscriptions: false
        });
    });

    it('keeps native subscriptions visible by default and accepts an explicit hide setting', () => {
        expect(resolveSettings({}).hideNativeSubscriptions).toBe(false);
        expect(resolveSettings({ hideNativeSubscriptions: 'true' }).hideNativeSubscriptions).toBe(false);
        const updated = resolveSettings({ hideNativeSubscriptions: true });
        expect(updated.hideNativeSubscriptions).toBe(true);
        expect(areSettingsEqual(DEFAULT_SETTINGS, updated)).toBe(false);
    });

    it('keeps featured channel videos visible until explicitly hidden', () => {
        expect(resolveSettings({}).hideChannelFeaturedVideo).toBe(false);
        expect(resolveSettings({ hideChannelFeaturedVideo: 'true' }).hideChannelFeaturedVideo).toBe(false);
        expect(resolveSettings({ hideChannelFeaturedVideo: true, hidePageHeaderBanner: false })).toMatchObject({
            hideChannelFeaturedVideo: true,
            hidePageHeaderBanner: false
        });
    });

    it('keeps the channel members shelf visible until explicitly hidden', () => {
        expect(resolveSettings({}).hideChannelMembers).toBe(false);
        expect(resolveSettings({ hideChannelMembers: 'true' }).hideChannelMembers).toBe(false);
        expect(resolveSettings({ hideChannelMembers: true })).toMatchObject({
            hideChannelMembers: true,
            hideChannelFeaturedVideo: false
        });
    });

    it('keeps subscription groups and native subscriptions independently visible by default', () => {
        expect(resolveSettings({}).hideSubscriptionGroups).toBe(false);
        expect(resolveSettings({ hideSubscriptionGroups: true })).toMatchObject({
            hideSubscriptionGroups: true,
            hideNativeSubscriptions: false
        });
        expect(resolveSettings({ hideNativeSubscriptions: true, hideSubscriptionGroups: 'true' })).toMatchObject({
            hideSubscriptionGroups: false,
            hideNativeSubscriptions: true
        });
    });

    it('ignores saved You filters', () => {
        expect(resolveSettings({ hideYouPodcasts: true, hideYouPlaylists: true })).toEqual(DEFAULT_SETTINGS);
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
