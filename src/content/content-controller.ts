import {
    DEFAULT_SETTINGS,
    SETTING_KEYS,
    SETTING_TO_DATASET,
    resolveSettings
} from '../shared/settings';
import type { ExtensionSettings } from '../shared/types';

const YOU_SECTION_SELECTOR = [
    'ytd-guide-renderer ytd-guide-collapsible-section-entry-renderer:has(a[href="/feed/you"], a[href^="/feed/you?"], a[href="/feed/history"])',
    'ytd-guide-renderer ytd-guide-section-renderer:has(a[href="/feed/you"], a[href^="/feed/you?"], a[href="/feed/history"]):not(:has(a[href="/"], a[href="/feed/subscriptions"], a[href="/feed/channels"]))'
].join(', ');

const YOU_MINI_POPUP_SELECTOR = [
    'ytd-popup-container yt-sheet-view-model',
    ':has(a[href="/feed/history"], a[href^="/feed/history?"])',
    ':has(a[href="/feed/playlists"], a[href^="/feed/playlists?"], a[href="/playlist?list=WL"], a[href^="/playlist?list=WL&"], a[href="/playlist?list=LL"], a[href^="/playlist?list=LL&"], a[href="/feed/you"], a[href^="/feed/you?"])',
    ':not(:has(a[href="/"], a[href="/feed/subscriptions"], a[href="/feed/channels"]))'
].join('');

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
    const youContainers = document.querySelectorAll(YOU_SECTION_SELECTOR);

    for (const container of youContainers) {
        const collapsibles = container.querySelectorAll<HTMLElement>(
            'ytd-guide-collapsible-entry-renderer'
        );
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

            const trigger =
                collapsible.querySelector('#expander-item a#endpoint') ||
                collapsible.querySelector('#expander-item');
            if (trigger instanceof HTMLElement) {
                collapsible.dataset.ytcExpandTs = String(now);
                collapsible.dataset.ytcExpandCount = String(attempts + 1);
                trigger.click();
            }
        }
    }
}

export function resetYouMiniPopupSize(): void {
    const sheets = document.querySelectorAll<HTMLElement>(YOU_MINI_POPUP_SELECTOR);
    for (const sheet of sheets) {
        sheet.style.removeProperty('max-height');
        sheet.style.removeProperty('height');

        const dropdown = sheet.closest<HTMLElement>('tp-yt-iron-dropdown');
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
    expandYouSection();
    resetYouMiniPopupSize();

    const sectionsContainer = document.querySelector('ytd-guide-renderer #sections');
    if (!sectionsContainer) {
        return;
    }

    const sections = Array.from(
        sectionsContainer.querySelectorAll<HTMLElement>(':scope > ytd-guide-section-renderer')
    );

    for (const sec of sections) {
        delete sec.dataset.ytcAllHidden;
        delete sec.dataset.ytcLastVisible;
    }

    for (const sec of sections) {
        if (window.getComputedStyle(sec).display === 'none') {
            continue;
        }
        const items = sec.querySelector('#items');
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
        if (settings[settingKey]) {
            delete root.dataset[datasetKey];
        } else {
            root.dataset[datasetKey] = 'off';
        }
    }

    if (redirectChannelShortsIfNeeded()) {
        return;
    }

    requestAnimationFrame(syncGuideSections);
}

export function initContentController(): void {
    window.addEventListener('yt-navigate-start', () => {
        if (!redirectChannelShortsIfNeeded()) {
            requestAnimationFrame(redirectChannelShortsIfNeeded);
        }
    });
    window.addEventListener('yt-page-data-updated', () => {
        redirectChannelShortsIfNeeded();
    });
    window.addEventListener('yt-navigate-finish', () => {
        redirectChannelShortsIfNeeded();
    });
    window.addEventListener('popstate', () => {
        redirectChannelShortsIfNeeded();
    });

    chrome.storage.local.get(null, (raw) => {
        applySettings(resolveSettings(raw));
    });

    chrome.storage.onChanged.addListener((_changes, areaName) => {
        if (areaName !== 'local') {
            return;
        }
        chrome.storage.local.get(null, (raw) => {
            applySettings(resolveSettings(raw));
        });
    });
}
