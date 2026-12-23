import { resolveLocale } from '../shared/i18n';
import {
    DEFAULT_SETTINGS,
    SETTING_KEYS,
    SETTING_TO_DATASET
} from '../shared/settings';
import { loadSettings, subscribeSettings, updateLocale } from '../shared/storage';
import type { ExtensionSettings } from '../shared/types';
import { setChannelFeaturedVideoHidden } from '../youtube/channel-featured-video';
import {
    type ChannelShortsRedirectGuard,
    getChannelShortsBasePath,
    getShortsExemptFeedPage,
    isChannelShortsRedirectGuard,
    resolveChannelShortsRedirect
} from '../youtube/channel-page-parser';
import { initShortsFilterTriggerSync, syncShortsDomMarkers } from '../youtube/shorts-filters';
import { getYtLanguage, onYtNavigation } from '../youtube/spa';

const REDIRECT_GUARD_KEY = 'ytc_channel_shorts_redirect';
const IN_FLIGHT_REDIRECT_TTL_MS = 1500;

let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let settingsLoaded = false;
let inFlightRedirect: { path: string; ts: number } | null = null;

function syncPageRouteDataset(): void {
    const root = document.documentElement;
    if (!root) return;

    const exemptPage = getShortsExemptFeedPage(window.location.pathname, window.location.search);
    if (exemptPage) {
        root.dataset.ytcPage = exemptPage;
    } else {
        delete root.dataset.ytcPage;
    }
}

function readRedirectGuard(): ChannelShortsRedirectGuard | null {
    try {
        const rawGuard = window.sessionStorage.getItem(REDIRECT_GUARD_KEY);
        if (!rawGuard) return null;
        const parsed: unknown = JSON.parse(rawGuard);
        return isChannelShortsRedirectGuard(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

function writeRedirectGuard(guard: ChannelShortsRedirectGuard): void {
    try {
        window.sessionStorage.setItem(REDIRECT_GUARD_KEY, JSON.stringify(guard));
    } catch {
        // Ігноруємо помилки доступу до sessionStorage
    }
}

export function redirectChannelShortsIfNeeded(): boolean {
    const pathname = window.location.pathname;
    if (!getChannelShortsBasePath(pathname)) {
        inFlightRedirect = null;
        return false;
    }

    if (!settingsLoaded || !currentSettings.hideShorts) {
        return false;
    }

    const now = Date.now();
    if (
        inFlightRedirect &&
        inFlightRedirect.path === pathname &&
        now - inFlightRedirect.ts < IN_FLIGHT_REDIRECT_TTL_MS
    ) {
        return false;
    }

    const { targetPath, nextGuard } = resolveChannelShortsRedirect(
        pathname,
        readRedirectGuard(),
        now
    );
    if (!targetPath) {
        return false;
    }

    if (nextGuard) {
        writeRedirectGuard(nextGuard);
    }
    inFlightRedirect = { path: pathname, ts: now };
    window.location.replace(targetPath);
    return true;
}

function applySettings(settings: ExtensionSettings): void {
    const root = document.documentElement;
    if (!root) {
        document.addEventListener('DOMContentLoaded', () => applySettings(settings), { once: true });
        return;
    }

    if (!settingsLoaded || currentSettings.hideChannelFeaturedVideo !== settings.hideChannelFeaturedVideo) {
        setChannelFeaturedVideoHidden(settings.hideChannelFeaturedVideo);
    }
    currentSettings = settings;
    settingsLoaded = true;

    for (const settingKey of SETTING_KEYS) {
        const datasetKey = SETTING_TO_DATASET[settingKey];
        const value = settings[settingKey];
        if (value === DEFAULT_SETTINGS[settingKey]) {
            delete root.dataset[datasetKey];
        } else {
            root.dataset[datasetKey] = typeof value === 'boolean' ? (value ? 'on' : 'off') : value;
        }
    }

    syncPageRouteDataset();
    if (settings.hideShorts) {
        syncShortsDomMarkers();
    }
    redirectChannelShortsIfNeeded();
}

export function initContentController(): void {
    const syncStoredLocale = (): void => {
        const rawLang = getYtLanguage();
        if (rawLang) {
            void updateLocale(resolveLocale(rawLang)).catch(() => undefined);
        }
    };

    if (document.documentElement) {
        syncStoredLocale();
        syncPageRouteDataset();
    } else {
        document.addEventListener(
            'DOMContentLoaded',
            () => {
                syncStoredLocale();
                syncPageRouteDataset();
            },
            { once: true }
        );
    }

    initShortsFilterTriggerSync();

    const handleNavigation = (): void => {
        syncPageRouteDataset();
        syncShortsDomMarkers();
        redirectChannelShortsIfNeeded();
    };

    onYtNavigation({
        onNavigateStart: () => {
            syncPageRouteDataset();
            if (!redirectChannelShortsIfNeeded()) {
                requestAnimationFrame(() => {
                    syncPageRouteDataset();
                    redirectChannelShortsIfNeeded();
                });
            }
        },
        onPageDataUpdated: handleNavigation,
        onNavigateFinish: handleNavigation,
        onHistoryStateChange: handleNavigation
    });

    void loadSettings().then(applySettings).catch(() => undefined);
    subscribeSettings(applySettings);
}
