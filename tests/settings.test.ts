import { describe, expect, it } from 'vitest';
import {
    DEFAULT_SETTINGS,
    isSettingKey,
    resolveSettings,
    SETTING_KEYS,
    SETTING_TO_DATASET
} from '../src/shared/settings';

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

    it('supports legacy "enabled" flag as fallback for hideShorts', () => {
        const disabledLegacy = resolveSettings({ enabled: false });
        expect(disabledLegacy.hideShorts).toBe(false);
        expect(disabledLegacy.hideExplore).toBe(true);

        const enabledLegacy = resolveSettings({ enabled: true });
        expect(enabledLegacy.hideShorts).toBe(true);

        // Explicit hideShorts takes precedence over legacy enabled
        const explicitOverridesLegacy = resolveSettings({
            hideShorts: true,
            enabled: false
        });
        expect(explicitOverridesLegacy.hideShorts).toBe(true);
    });

    it('ignores non-boolean values and unknown storage keys', () => {
        const resolved = resolveSettings({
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
        expect('unknownExtraKey' in resolved).toBe(false);
    });

    it('maps every key of DEFAULT_SETTINGS in SETTING_TO_DATASET uniquely', () => {
        const defaultKeys = Object.keys(DEFAULT_SETTINGS).sort();
        const datasetSettingKeys = Object.keys(SETTING_TO_DATASET).sort();

        expect(datasetSettingKeys).toEqual(defaultKeys);
        expect([...SETTING_KEYS].sort()).toEqual(defaultKeys);

        const datasetValues = Object.values(SETTING_TO_DATASET);
        for (const val of datasetValues) {
            expect(typeof val).toBe('string');
            expect(val.length).toBeGreaterThan(0);
        }
        expect(new Set(datasetValues).size).toBe(datasetValues.length);
    });

    it('validates setting keys via isSettingKey', () => {
        expect(isSettingKey('hideShorts')).toBe(true);
        expect(isSettingKey('hidePageHeaderBanner')).toBe(true);
        expect(isSettingKey('showYouCourses')).toBe(true);
        expect(isSettingKey('enabled')).toBe(false);
        expect(isSettingKey('__proto__')).toBe(false);
    });
});
