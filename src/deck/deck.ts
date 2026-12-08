import { createDeckHostBridge, type DeckHostBridge } from './deck-host-bridge';
import deckShadowStyles from './deck-shadow.css';
import {
    createSubscriptionsModal,
    type SubscriptionsModal
} from './ui/subscriptions-modal';

const TAB_LABEL = 'Стрічки каналів';

let hostBridge: DeckHostBridge | null = null;
let subscriptionsModal: SubscriptionsModal | null = null;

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
                    <span>${TAB_LABEL}</span>
                </button>
            </div>
            <div class="deck-actions">
                <button type="button" class="btn-add" id="btn-add-top">+ Додати канал</button>
                <button type="button" class="icon-btn" id="btn-close-page" title="Закрити" aria-label="Закрити">✕</button>
            </div>
        </header>

        <div class="deck-body">
            <div class="empty-state">
                <button type="button" class="btn-add btn-add-hero" id="btn-add-center">+ Додати канал</button>
                <p class="empty-hint">Оберіть канал, щоб бачити стрічку нових відео.</p>
            </div>
        </div>
    `;

    subscriptionsModal = createSubscriptionsModal();
    wrapper.appendChild(subscriptionsModal.element);
    shadowRoot.append(styleEl, wrapper);

    const btnAddTop = queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-add-top');
    const btnAddCenter = queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-add-center');
    const btnClosePage = queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-close-page');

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
        const bridge = createDeckHostBridge({
            onMountShadowRoot: (shadowRoot) => {
                mountDeckShadowUi(shadowRoot, bridge);
            },
            onBeforeClose: () => {
                subscriptionsModal?.close();
            }
        });
        hostBridge = bridge;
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
