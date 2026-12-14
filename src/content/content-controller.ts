import { resolveLocale } from '../shared/i18n';
import {
    DEFAULT_SETTINGS,
    SETTING_KEYS,
    SETTING_TO_DATASET
} from '../shared/settings';
import { loadSettings, subscribeSettings, updateLocale } from '../shared/storage';
import type { ExtensionSettings } from '../shared/types';
import { initChannelFeaturedVideoFilter } from '../youtube/channel-featured-video';
import { markSubscriptionsGuideSection } from '../youtube/guide';
import { closestAny, queryAll, queryFirst, YT_SELECTORS } from '../youtube/selectors';
import { getYtLanguage, onYtNavigation } from '../youtube/spa';

const CHANNEL_SHORTS_PATH_RE = /^(\/(?:@[^/]+|(?:channel|c|user)\/[^/]+))\/shorts\/?$/i;
const REDIRECT_GUARD_KEY = 'ytc_channel_shorts_redirect';

interface RedirectGuard {
    base: string;
    ts: number;
    stage: number;
}

let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let settingsLoaded = false;

function isRedirectGuard(value: unknown): value is RedirectGuard {
    if (!value || typeof value !== 'object') {
        return false;
    }
    const candidate = value as Record<string, unknown>;
    return (
        typeof candidate.base === 'string' &&
        typeof candidate.ts === 'number' &&
        typeof candidate.stage === 'number'
    );
}

export function redirectChannelShortsIfNeeded(): boolean {
    if (!settingsLoaded || !currentSettings.hideShorts) {
        return false;
    }

    const match = window.location.pathname.match(CHANNEL_SHORTS_PATH_RE);
    if (!match) {
        return false;
    }

    const channelBase = match[1];
    const now = Date.now();
    let targetPath = `${channelBase}/videos`;

    try {
        const rawGuard = window.sessionStorage.getItem(REDIRECT_GUARD_KEY);
        if (rawGuard) {
            const guard: unknown = JSON.parse(rawGuard);
            if (isRedirectGuard(guard) && guard.base === channelBase && now - guard.ts < 4000) {
                if (guard.stage === 1) {
                    targetPath = channelBase;
                    window.sessionStorage.setItem(
                        REDIRECT_GUARD_KEY,
                        JSON.stringify({ base: channelBase, ts: now, stage: 2 })
                    );
                    window.location.replace(targetPath);
                    return true;
                }
                return false;
            }
        }

        window.sessionStorage.setItem(
            REDIRECT_GUARD_KEY,
            JSON.stringify({ base: channelBase, ts: now, stage: 1 })
        );
    } catch {
        // Ігноруємо помилки доступу до sessionStorage
    }

    window.location.replace(targetPath);
    return true;
}

export function expandYouSection(): void {
    const seen = new Set<HTMLElement>();
    const youContainers = queryAll(document, YT_SELECTORS.youGuideSection);

    for (const container of youContainers) {
        const collapsibles = queryAll(container, YT_SELECTORS.youCollapsibleEntry);
        for (const collapsible of collapsibles) {
            if (seen.has(collapsible) || collapsible.hasAttribute('expanded')) {
                continue;
            }
            seen.add(collapsible);

            const now = Date.now();
            const lastAttempt = Number(collapsible.dataset.ytcExpandTs || '0');
            const attempts = Number(collapsible.dataset.ytcExpandCount || '0');
            if (attempts >= 5 || now - lastAttempt < 250) {
                continue;
            }

            const trigger = queryFirst(collapsible, YT_SELECTORS.youExpanderTrigger);
            if (trigger instanceof HTMLElement) {
                collapsible.dataset.ytcExpandTs = String(now);
                collapsible.dataset.ytcExpandCount = String(attempts + 1);
                trigger.click();
            }
        }
    }
}

export function resetYouMiniPopupSize(): void {
    const sheets = queryAll(document, YT_SELECTORS.youMiniPopupSheet);
    for (const sheet of sheets) {
        sheet.style.removeProperty('max-height');
        sheet.style.removeProperty('height');

        const dropdown = closestAny(sheet, YT_SELECTORS.ironDropdown);
        if (dropdown) {
            dropdown.style.removeProperty('max-height');
            dropdown.style.removeProperty('height');
            if (window.getComputedStyle(dropdown).display !== 'none') {
                dropdown.dispatchEvent(new CustomEvent('iron-resize', { bubbles: false }));
            }
        }
    }
}

export function syncGuideSections(): void {
    markSubscriptionsGuideSection();
    expandYouSection();
    resetYouMiniPopupSize();

    const sectionsContainer = queryFirst(document, YT_SELECTORS.guideSectionsContainer);
    if (!sectionsContainer) {
        return;
    }

    const sections = queryAll(sectionsContainer, YT_SELECTORS.directGuideSections);

    for (const sec of sections) {
        delete sec.dataset.ytcAllHidden;
        delete sec.dataset.ytcLastVisible;
    }

    for (const sec of sections) {
        if (window.getComputedStyle(sec).display === 'none') {
            continue;
        }
        const items = queryFirst(sec, YT_SELECTORS.sectionItemsContainer);
        if (!items || items.children.length === 0) {
            continue;
        }
        const hasVisibleItem = Array.from(items.children).some(
            (child) => window.getComputedStyle(child).display !== 'none'
        );
        if (!hasVisibleItem) {
            sec.dataset.ytcAllHidden = 'true';
        }
    }

    for (let i = sections.length - 1; i >= 0; i--) {
        if (window.getComputedStyle(sections[i]).display !== 'none') {
            sections[i].dataset.ytcLastVisible = 'true';
            break;
        }
    }
}

function applySettings(settings: ExtensionSettings): void {
    currentSettings = settings;
    settingsLoaded = true;

    const root = document.documentElement;
    if (!root) {
        document.addEventListener('DOMContentLoaded', () => applySettings(settings), { once: true });
        return;
    }

    for (const settingKey of SETTING_KEYS) {
        const datasetKey = SETTING_TO_DATASET[settingKey];
        const value = settings[settingKey];
        if (value === DEFAULT_SETTINGS[settingKey]) {
            delete root.dataset[datasetKey];
        } else {
            root.dataset[datasetKey] = typeof value === 'boolean' ? (value ? 'on' : 'off') : value;
        }
    }

    if (redirectChannelShortsIfNeeded()) {
        return;
    }

    requestAnimationFrame(syncGuideSections);
}

export function initContentController(): void {
    const setChannelFeaturedVideoHidden = initChannelFeaturedVideoFilter();
    const syncSettings = (settings: ExtensionSettings): void => {
        applySettings(settings);
        setChannelFeaturedVideoHidden(settings.hideChannelFeaturedVideo);
    };
    const syncStoredLocale = (): void => {
        const rawLang = getYtLanguage();
        if (rawLang) {
            void updateLocale(resolveLocale(rawLang));
        }
    };

    if (document.documentElement) {
        syncStoredLocale();
    } else {
        document.addEventListener('DOMContentLoaded', syncStoredLocale, { once: true });
    }

    onYtNavigation({
        onNavigateStart: () => {
            if (!redirectChannelShortsIfNeeded()) {
                requestAnimationFrame(redirectChannelShortsIfNeeded);
            }
        },
        onPageDataUpdated: () => {
            redirectChannelShortsIfNeeded();
        },
        onNavigateFinish: () => {
            redirectChannelShortsIfNeeded();
        },
        onHistoryStateChange: () => {
            redirectChannelShortsIfNeeded();
        }
    });

    void loadSettings().then(syncSettings);
    subscribeSettings(syncSettings);
}
