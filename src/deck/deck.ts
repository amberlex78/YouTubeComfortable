import { getDeckMessages, resolveLocale, type SupportedLocale } from '../shared/i18n';
import { loadDeckState, mutateDeckState, subscribeDeckState } from '../shared/storage';
import type {
    DeckColumnConfig,
    DeckState,
    DeckVideoItem,
    SubscriptionChannel
} from '../shared/types';
import { getYtLanguage } from '../youtube/spa';
import { createDeckHostBridge, type DeckHostBridge } from './deck-host-bridge';
import deckShadowStyles from './deck-shadow.css';
import {
    addChannelColumn,
    hasChannelColumn,
    moveChannelColumn,
    removeChannelColumn,
    shiftChannelColumn
} from './deck-store';
import { createColumnsBoard, type ColumnsBoard } from './ui/columns-board';
import {
    createSubscriptionsModal,
    type SubscriptionsModal
} from './ui/subscriptions-modal';
import { createDeckToast } from './ui/toast';

const INITIAL_VISIBLE_VIDEOS = 5;
const LOAD_MORE_STEP = 5;
const STAGE1_MOCK_TOTAL = 15;

interface ColumnRuntimeFeed {
    videos: DeckVideoItem[];
    visibleCount: number;
    requestToken: number;
}

let hostBridge: DeckHostBridge | null = null;
let subscriptionsModal: SubscriptionsModal | null = null;

function isContextInvalidatedError(err: unknown): boolean {
    if (!chrome?.runtime?.id) {
        return true;
    }
    return err instanceof Error && /Extension context invalidated/i.test(err.message);
}

function queryShadowElement<T extends HTMLElement>(root: ParentNode, id: string): T {
    const el = root.querySelector<T>(`#${id}`);
    if (!el) {
        throw new Error(`Missing Shadow DOM element #${id}`);
    }
    return el;
}

function createStage1MockThumbnail(channelTitle: string, index: number): string {
    const palette = ['#2563eb', '#0f766e', '#7c3aed', '#b45309', '#be123c'];
    const bg = palette[index % palette.length];
    const safeTitle = (channelTitle || 'Channel').replace(/[<>&"']/g, '').slice(0, 18);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="${bg}"/><text x="160" y="84" fill="#ffffff" font-family="sans-serif" font-size="16" font-weight="600" text-anchor="middle">${safeTitle}</text><text x="160" y="112" fill="rgba(255,255,255,0.82)" font-family="sans-serif" font-size="13" text-anchor="middle">Preview #${index + 1}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildStage1MockVideos(column: DeckColumnConfig, locale: SupportedLocale): DeckVideoItem[] {
    const channelUrl = column.url || `https://www.youtube.com/channel/${column.channelId}`;
    const isUk = locale === 'uk';
    const sampleTitles = isUk
        ? [
              `Огляд нових можливостей та детальний розбір інтерфейсу каналу ${column.title}`,
              `Як працює сучасний підхід до розробки без зайвої складності: практичний приклад №`,
              `Головні висновки тижня, тестування продуктивності та відповіді на ваші запитання`,
              `Короткий випуск про ключові оновлення та плани на наступний місяць`,
              `Великий покроковий гайд із налаштування та оптимізації робочого процесу`
          ]
        : [
              `Detailed overview of new features and workflow improvements from ${column.title}`,
              `Practical architecture breakdown without unnecessary complexity: example #`,
              `Weekly highlights, performance benchmarks, and community Q&A session`,
              `Quick update on key changes and roadmap for the upcoming month`,
              `Complete step-by-step guide to configuring and optimizing your setup`
          ];

    const sampleDurations = ['18:43', '31:44', '22:40', '20:22', '20:38'];

    return Array.from({ length: STAGE1_MOCK_TOTAL }, (_, idx) => {
        const views = isUk ? `${(idx + 1) * 7 + 24} тис.` : `${(idx + 1) * 7 + 24}K`;
        const published = isUk
            ? `${idx + 1} ${idx === 0 ? 'день' : idx < 4 ? 'дні' : 'днів'} тому`
            : `${idx + 1} ${idx === 0 ? 'day' : 'days'} ago`;
        const baseTitle = sampleTitles[idx % sampleTitles.length];
        const title = baseTitle.endsWith('#') || baseTitle.endsWith('№')
            ? `${baseTitle}${idx + 1}`
            : `${baseTitle} (${idx + 1})`;

        return {
            videoId: `preview-${column.channelId}-${idx + 1}`,
            title,
            url: `${channelUrl}/videos`,
            thumbnail: createStage1MockThumbnail(column.title, idx),
            durationText: sampleDurations[idx % sampleDurations.length],
            viewCountText: views,
            publishedTimeText: published
        };
    });
}

function mountDeckShadowUi(
    shadowRoot: ShadowRoot,
    bridge: DeckHostBridge,
    locale: SupportedLocale
): void {
    const msg = getDeckMessages(locale);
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
                    <span>${msg.tabLabel}</span>
                </button>
            </div>
            <div class="deck-actions">
                <button type="button" class="icon-btn" id="btn-refresh-all" title="${msg.refreshAllAria}" aria-label="${msg.refreshAllAria}" hidden>↻</button>
                <button type="button" class="btn-add" id="btn-add-top">${msg.addChannel}</button>
                <button type="button" class="icon-btn" id="btn-close-page" title="${msg.close}" aria-label="${msg.close}">✕</button>
            </div>
        </header>

        <div class="deck-body" id="deck-body">
            <div class="empty-state" id="deck-empty-state">
                <button type="button" class="btn-add btn-add-hero" id="btn-add-center">${msg.addChannel}</button>
                <p class="empty-hint">${msg.emptyHint}</p>
            </div>
        </div>
    `;

    const deckBody = queryShadowElement<HTMLDivElement>(wrapper, 'deck-body');
    const emptyState = queryShadowElement<HTMLDivElement>(wrapper, 'deck-empty-state');
    const btnRefreshAll = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-refresh-all');
    const btnAddTop = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-add-top');
    const btnAddCenter = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-add-center');
    const btnClosePage = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-close-page');

    const toast = createDeckToast();
    const runtimeFeeds = new Map<string, ColumnRuntimeFeed>();
    let currentState: DeckState = { columns: [] };
    let board: ColumnsBoard;

    function loadColumnFeed(column: DeckColumnConfig): void {
        const colId = column.channelId || column.id;
        const prev = runtimeFeeds.get(colId);
        const requestToken = (prev?.requestToken ?? 0) + 1;

        runtimeFeeds.set(colId, {
            videos: [],
            visibleCount: INITIAL_VISIBLE_VIDEOS,
            requestToken
        });
        board.setColumnState(colId, { status: 'loading' });

        // Етап 1: тимчасовий прев'ю-провайдер для перевірки скелетонів, карток, скролу і пагінації +5
        window.setTimeout(() => {
            const current = runtimeFeeds.get(colId);
            if (!current || current.requestToken !== requestToken) {
                return;
            }
            const videos = buildStage1MockVideos(column, locale);
            current.videos = videos;
            board.setColumnState(colId, {
                status: 'ready',
                videos: videos.slice(0, current.visibleCount),
                hasMore: current.visibleCount < videos.length
            });
        }, 260);
    }

    function loadMoreForColumn(columnId: string): void {
        const feed = runtimeFeeds.get(columnId);
        if (!feed || feed.videos.length === 0) {
            return;
        }
        feed.visibleCount = Math.min(feed.videos.length, feed.visibleCount + LOAD_MORE_STEP);
        board.setColumnState(columnId, {
            status: 'ready',
            videos: feed.videos.slice(0, feed.visibleCount),
            hasMore: feed.visibleCount < feed.videos.length
        });
    }

    function applyDeckState(nextState: DeckState): void {
        currentState = nextState;
        const hasColumns = nextState.columns.length > 0;
        emptyState.hidden = hasColumns;
        btnRefreshAll.hidden = !hasColumns;
        board.syncColumns(nextState.columns);
    }

    async function updateDeck(mutator: (state: DeckState) => DeckState): Promise<DeckState | null> {
        try {
            const updated = await mutateDeckState(mutator);
            applyDeckState(updated);
            return updated;
        } catch (err) {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4000);
            }
            return null;
        }
    }

    board = createColumnsBoard({
        locale,
        onMoveColumn: (fromId, toId) => {
            void updateDeck((state) => moveChannelColumn(state, fromId, toId));
        },
        onMoveStep: (columnId, direction) => {
            void updateDeck((state) => shiftChannelColumn(state, columnId, direction));
        },
        onRefreshColumn: (columnId) => {
            const col = currentState.columns.find(
                (item) => item.channelId === columnId || item.id === columnId
            );
            if (col) {
                loadColumnFeed(col);
            }
        },
        onRemoveColumn: (columnId) => {
            void updateDeck((state) => removeChannelColumn(state, columnId));
        },
        onLoadMoreColumn: (columnId) => {
            loadMoreForColumn(columnId);
        },
        onRetryColumn: (columnId) => {
            const col = currentState.columns.find(
                (item) => item.channelId === columnId || item.id === columnId
            );
            if (col) {
                loadColumnFeed(col);
            }
        },
        onColumnMounted: (column) => {
            loadColumnFeed(column);
        },
        onColumnUnmounted: (columnId) => {
            runtimeFeeds.delete(columnId);
        }
    });

    deckBody.appendChild(board.element);

    const handleSelectChannel = async (channel: SubscriptionChannel): Promise<void> => {
        subscriptionsModal?.close();

        const effectiveId = (channel.channelId || channel.id).trim();
        if (!effectiveId) {
            return;
        }

        if (hasChannelColumn(currentState, effectiveId)) {
            toast.show(msg.channelAlreadyAdded);
            board.focusColumn(effectiveId);
            return;
        }

        try {
            const latest = await loadDeckState();
            if (hasChannelColumn(latest, effectiveId)) {
                applyDeckState(latest);
                toast.show(msg.channelAlreadyAdded);
                board.focusColumn(effectiveId);
                return;
            }
        } catch (err) {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4000);
                return;
            }
        }

        const updated = await updateDeck((state) => addChannelColumn(state, channel));
        if (updated) {
            board.focusColumn(effectiveId);
        }
    };

    subscriptionsModal = createSubscriptionsModal({
        locale,
        onSelectChannel: (channel) => {
            void handleSelectChannel(channel);
        }
    });

    wrapper.append(subscriptionsModal.element, toast.element);
    shadowRoot.append(styleEl, wrapper);

    const openModal = (): void => {
        if (!bridge.ensurePageHost()) {
            return;
        }
        subscriptionsModal?.open();
    };

    btnAddTop.addEventListener('click', openModal);
    btnAddCenter.addEventListener('click', openModal);
    btnRefreshAll.addEventListener('click', () => {
        for (const col of currentState.columns) {
            loadColumnFeed(col);
        }
    });
    btnClosePage.addEventListener('click', () => {
        bridge.closeDeckPage({ restoreScroll: true });
    });

    subscribeDeckState((persistedState) => {
        applyDeckState(persistedState);
    });

    void loadDeckState()
        .then((initialState) => {
            applyDeckState(initialState);
        })
        .catch((err) => {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4000);
            }
        });
}

function startDeck(): void {
    if (!hostBridge) {
        const locale = resolveLocale(getYtLanguage());
        const bridge = createDeckHostBridge({
            navLabel: getDeckMessages(locale).navLabel,
            onMountShadowRoot: (shadowRoot) => {
                mountDeckShadowUi(shadowRoot, bridge, locale);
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
