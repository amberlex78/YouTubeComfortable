import { getDeckMessages, resolveLocale, type SupportedLocale } from '../shared/i18n';
import { loadDeckState, mutateDeckState, subscribeDeckState } from '../shared/storage';
import type {
    DeckColumnConfig,
    DeckState,
    DeckVideoItem,
    SubscriptionChannel
} from '../shared/types';
import {
    clearChannelVideosCache,
    fetchChannelVideosInitial,
    fetchChannelVideosMore
} from '../youtube/channel-videos-service';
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

interface ColumnRuntimeFeed {
    videos: DeckVideoItem[];
    visibleCount: number;
    hasMoreRemote: boolean;
    requestToken: number;
    isLoadingMore: boolean;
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

    function renderReadyFeed(colId: string, feed: ColumnRuntimeFeed): void {
        if (feed.videos.length === 0) {
            board.setColumnState(colId, { status: 'empty' });
            return;
        }
        board.setColumnState(colId, {
            status: 'ready',
            videos: feed.videos.slice(0, feed.visibleCount),
            hasMore: feed.visibleCount < feed.videos.length || feed.hasMoreRemote,
            isLoadingMore: feed.isLoadingMore
        });
    }

    function loadColumnFeed(column: DeckColumnConfig, forceRefresh = false): void {
        const colId = column.channelId || column.id;
        const prev = runtimeFeeds.get(colId);
        const requestToken = (prev?.requestToken ?? 0) + 1;

        const feed: ColumnRuntimeFeed = {
            videos: [],
            visibleCount: INITIAL_VISIBLE_VIDEOS,
            hasMoreRemote: false,
            requestToken,
            isLoadingMore: false
        };
        runtimeFeeds.set(colId, feed);
        board.setColumnState(colId, { status: 'loading' });

        void fetchChannelVideosInitial(column, { forceRefresh })
            .then((result) => {
                const current = runtimeFeeds.get(colId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }

                if (result.status === 'empty') {
                    board.setColumnState(colId, { status: 'empty' });
                    return;
                }
                if (result.status === 'loggedOut') {
                    board.setColumnState(colId, { status: 'error', message: msg.loggedOut });
                    return;
                }
                if (result.status === 'unrecognizedFormat') {
                    board.setColumnState(colId, {
                        status: 'error',
                        message: msg.columnUnrecognizedFormat
                    });
                    return;
                }
                if (result.status === 'error') {
                    board.setColumnState(colId, { status: 'error', message: msg.columnLoadError });
                    return;
                }

                current.videos = result.videos;
                current.hasMoreRemote = result.hasMore;
                renderReadyFeed(colId, current);
            })
            .catch(() => {
                const current = runtimeFeeds.get(colId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }
                board.setColumnState(colId, { status: 'error', message: msg.columnLoadError });
            });
    }

    function loadMoreForColumn(columnId: string): void {
        const feed = runtimeFeeds.get(columnId);
        if (!feed || feed.isLoadingMore) {
            return;
        }

        if (feed.visibleCount < feed.videos.length) {
            feed.visibleCount = Math.min(feed.videos.length, feed.visibleCount + LOAD_MORE_STEP);
            renderReadyFeed(columnId, feed);
            return;
        }

        if (!feed.hasMoreRemote) {
            return;
        }

        const requestToken = feed.requestToken;
        feed.isLoadingMore = true;
        renderReadyFeed(columnId, feed);

        void fetchChannelVideosMore(columnId)
            .then((result) => {
                const current = runtimeFeeds.get(columnId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }

                current.isLoadingMore = false;
                if (result.status === 'error') {
                    toast.show(msg.columnLoadError);
                    renderReadyFeed(columnId, current);
                    return;
                }

                current.videos = result.videos;
                current.hasMoreRemote = result.hasMore;
                current.visibleCount = Math.min(
                    current.videos.length,
                    current.visibleCount + LOAD_MORE_STEP
                );
                renderReadyFeed(columnId, current);
            })
            .catch(() => {
                const current = runtimeFeeds.get(columnId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }
                current.isLoadingMore = false;
                toast.show(msg.columnLoadError);
                renderReadyFeed(columnId, current);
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
                loadColumnFeed(col, true);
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
                loadColumnFeed(col, true);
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
        clearChannelVideosCache();
        for (const col of currentState.columns) {
            loadColumnFeed(col, true);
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
