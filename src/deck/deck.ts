import {
    DEFAULT_LOCALE,
    getDeckMessages,
    resolveLocale,
    type SupportedLocale
} from '../shared/i18n';
import { getYtLanguage, observeYtLanguage } from '../youtube/spa';
import { createDeckHostBridge, type DeckHostBridge } from './deck-host-bridge';
import deckShadowStyles from './deck-shadow.css';
import {
    createSubscriptionsModal,
    type SubscriptionsModal
} from './ui/subscriptions-modal';

let hostBridge: DeckHostBridge | null = null;
let subscriptionsModal: SubscriptionsModal | null = null;
let applyShadowLocale: ((locale: SupportedLocale) => void) | null = null;
let currentLocale: SupportedLocale = DEFAULT_LOCALE;

function queryShadowElement<T extends HTMLElement>(root: ShadowRoot, id: string): T {
    const el = root.getElementById(id);
    if (!el) {
        throw new Error(`Missing Shadow DOM element #${id}`);
    }
    return el as T;
}

function mountDeckShadowUi(shadowRoot: ShadowRoot, bridge: DeckHostBridge): void {
    const styleEl = document.createElement('style');
    styleEl.textContent = deckShadowStyles;

    const wrapper = document.createElement('div');
    wrapper.className = 'deck-root';
    wrapper.innerHTML = `
        <header class="deck-topbar">
            <div class="deck-tabs" role="tablist">
                <button type="button" class="deck-tab" role="tab" aria-selected="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
                        <rect x="3.5" y="4" width="7.2" height="7" rx="1.5"></rect>
                        <rect x="13.3" y="4" width="7.2" height="7" rx="1.5"></rect>
                        <rect x="3.5" y="13.5" width="7.2" height="6.5" rx="1.5"></rect>
                        <rect x="13.3" y="13.5" width="7.2" height="6.5" rx="1.5"></rect>
                    </svg>
                    <span id="deck-tab-label"></span>
                </button>
            </div>
            <div class="deck-actions">
                <button type="button" class="btn-add" id="btn-add-top"></button>
                <button type="button" class="icon-btn" id="btn-close-page">✕</button>
            </div>
        </header>

        <div class="deck-body">
            <div class="empty-state">
                <button type="button" class="btn-add btn-add-hero" id="btn-add-center"></button>
                <p class="empty-hint" id="deck-empty-hint"></p>
            </div>
        </div>
    `;

    subscriptionsModal = createSubscriptionsModal({ locale: currentLocale });
    wrapper.appendChild(subscriptionsModal.element);
    shadowRoot.append(styleEl, wrapper);

    const tabLabelEl = queryShadowElement<HTMLElement>(shadowRoot, 'deck-tab-label');
    const btnAddTop = queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-add-top');
    const btnAddCenter = queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-add-center');
    const btnClosePage = queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-close-page');
    const emptyHintEl = queryShadowElement<HTMLElement>(shadowRoot, 'deck-empty-hint');

    applyShadowLocale = (locale: SupportedLocale): void => {
        const msg = getDeckMessages(locale);
        tabLabelEl.textContent = msg.tabLabel;
        btnAddTop.textContent = msg.addChannel;
        btnAddCenter.textContent = msg.addChannel;
        btnClosePage.title = msg.close;
        btnClosePage.setAttribute('aria-label', msg.close);
        emptyHintEl.textContent = msg.emptyHint;
        subscriptionsModal?.setLocale(locale);
    };

    applyShadowLocale(currentLocale);

    const openModal = (): void => {
        if (!bridge.ensurePageHost()) {
            return;
        }
        subscriptionsModal?.open();
    };

    btnAddTop.addEventListener('click', openModal);
    btnAddCenter.addEventListener('click', openModal);
    btnClosePage.addEventListener('click', () => {
        bridge.closeDeckPage({ restoreScroll: true });
    });
}

function startDeck(): void {
    if (!hostBridge) {
        currentLocale = resolveLocale(getYtLanguage());

        const bridge = createDeckHostBridge({
            navLabel: getDeckMessages(currentLocale).navLabel,
            onMountShadowRoot: (shadowRoot) => {
                mountDeckShadowUi(shadowRoot, bridge);
            },
            onBeforeClose: () => {
                subscriptionsModal?.close();
            }
        });
        hostBridge = bridge;

        observeYtLanguage((rawLang) => {
            const nextLocale = resolveLocale(rawLang);
            if (nextLocale === currentLocale) {
                return;
            }
            currentLocale = nextLocale;
            bridge.setNavLabel(getDeckMessages(nextLocale).navLabel);
            applyShadowLocale?.(nextLocale);
        });
    }

    hostBridge.start();
}

export function initDeck(): void {
    if (window.top !== window.self) {
        return;
    }

    const hostName = window.location.hostname;
    if (hostName !== 'www.youtube.com' && hostName !== 'youtube.com') {
        return;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startDeck, { once: true });
    } else {
        startDeck();
    }
}
