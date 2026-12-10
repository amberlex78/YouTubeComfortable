import {
    formatMessage,
    getDeckMessages,
    resolveLocale,
    type SupportedLocale
} from '../shared/i18n';
import { loadDeckState, mutateDeckState, subscribeDeckState } from '../shared/storage';
import type {
    DeckColumnConfig,
    DeckState,
    DeckVideoItem,
    FetchSubscriptionsResult,
    SubscriptionChannel
} from '../shared/types';
import {
    clearChannelVideosCache,
    fetchChannelVideosInitial,
    fetchChannelVideosMore
} from '../youtube/channel-videos-service';
import { getYtLanguage } from '../youtube/spa';
import {
    fetchSubscriptions,
    getCachedSubscriptions,
    subscribeSubscriptions,
    unsubscribeFromChannel
} from '../youtube/subscriptions-service';
import { createDeckHostBridge, type DeckHostBridge } from './deck-host-bridge';
import deckShadowStyles from './deck-shadow.css';
import {
    addChannelColumn,
    hasChannelColumn,
    moveChannelColumn,
    removeChannelColumn,
    resolveSubscriptionChannelId,
    shiftChannelColumn
} from './deck-store';
import { createChannelsPanel } from './ui/channels-panel';
import { createColumnsBoard, type ColumnsBoard } from './ui/columns-board';
import {
    createConfirmationDialog,
    type ConfirmationDialog
} from './ui/confirmation-dialog';
import {
    createSubscriptionsModal,
    type SubscriptionsModal
} from './ui/subscriptions-modal';
import { createDeckToast } from './ui/toast';

export interface InitDeckOptions {
    onSidebarSynced?: () => void;
}

type DeckTabId = 'feeds' | 'channels';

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
let confirmationDialog: ConfirmationDialog | null = null;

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
            <div class="deck-tabs" role="tablist" aria-label="${msg.tabsAriaLabel}">
                <button type="button" class="deck-tab" id="tab-feeds" role="tab" aria-selected="true" aria-controls="panel-feeds">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
                        <rect x="3.5" y="4" width="7.2" height="7" rx="1.5"></rect>
                        <rect x="13.3" y="4" width="7.2" height="7" rx="1.5"></rect>
                        <rect x="3.5" y="13.5" width="7.2" height="6.5" rx="1.5"></rect>
                        <rect x="13.3" y="13.5" width="7.2" height="6.5" rx="1.5"></rect>
                    </svg>
                    <span>${msg.tabLabel}</span>
                </button>
                <button type="button" class="deck-tab" id="tab-channels" role="tab" aria-selected="false" aria-controls="panel-channels" tabindex="-1">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="9" cy="8" r="3.2"></circle>
                        <path d="M3.5 18.5c0-2.8 2.5-4.8 5.5-4.8s5.5 2 5.5 4.8"></path>
                        <circle cx="17.2" cy="9.2" r="2.4"></circle>
                        <path d="M15.8 14.3c2.4.3 4.7 1.9 4.7 4.2"></path>
                    </svg>
                    <span>${msg.tabChannelsLabel}</span>
                </button>
            </div>
            <div class="deck-actions">
                <button type="button" class="icon-btn" id="btn-refresh-all" title="${msg.refreshAllAria}" aria-label="${msg.refreshAllAria}" hidden>↻</button>
                <button type="button" class="btn-add" id="btn-add-top">${msg.addChannel}</button>
                <button type="button" class="icon-btn" id="btn-close-page" title="${msg.close}" aria-label="${msg.close}">✕</button>
            </div>
        </header>

        <div class="deck-body" id="deck-body">
            <section class="feeds-panel" id="panel-feeds" role="tabpanel" aria-labelledby="tab-feeds">
                <div class="empty-state" id="deck-empty-state">
                    <button type="button" class="btn-add btn-add-hero" id="btn-add-center">${msg.addChannel}</button>
                    <p class="empty-hint">${msg.emptyHint}</p>
                </div>
            </section>
        </div>
    `;

    const deckBody = queryShadowElement<HTMLDivElement>(wrapper, 'deck-body');
    const feedsPanel = queryShadowElement<HTMLElement>(wrapper, 'panel-feeds');
    const emptyState = queryShadowElement<HTMLDivElement>(wrapper, 'deck-empty-state');
    const tabFeeds = queryShadowElement<HTMLButtonElement>(wrapper, 'tab-feeds');
    const tabChannels = queryShadowElement<HTMLButtonElement>(wrapper, 'tab-channels');
    const btnRefreshAll = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-refresh-all');
    const btnAddTop = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-add-top');
    const btnAddCenter = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-add-center');
    const btnClosePage = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-close-page');

    const toast = createDeckToast();
    const dialog = createConfirmationDialog();
    confirmationDialog = dialog;

    const runtimeFeeds = new Map<string, ColumnRuntimeFeed>();
    let currentState: DeckState = { columns: [] };
    let activeTab: DeckTabId = 'feeds';
    let channelsLoadToken = 0;
    let hasLoadedChannelsPanel = false;
    let board: ColumnsBoard;

    function findColumn(channelId: string): DeckColumnConfig | undefined {
        return currentState.columns.find((item) => item.channelId === channelId);
    }

    function renderReadyFeed(channelId: string, feed: ColumnRuntimeFeed): void {
        if (feed.videos.length === 0) {
            board.setColumnState(channelId, { status: 'empty' });
            return;
        }
        board.setColumnState(channelId, {
            status: 'ready',
            videos: feed.videos.slice(0, feed.visibleCount),
            hasMore: feed.visibleCount < feed.videos.length || feed.hasMoreRemote,
            isLoadingMore: feed.isLoadingMore
        });
    }

    function loadColumnFeed(column: DeckColumnConfig, forceRefresh = false): void {
        const { channelId } = column;
        const prev = runtimeFeeds.get(channelId);
        const requestToken = (prev?.requestToken ?? 0) + 1;

        const feed: ColumnRuntimeFeed = {
            videos: [],
            visibleCount: INITIAL_VISIBLE_VIDEOS,
            hasMoreRemote: false,
            requestToken,
            isLoadingMore: false
        };
        runtimeFeeds.set(channelId, feed);
        board.setColumnState(channelId, { status: 'loading' });

        void fetchChannelVideosInitial(column, { forceRefresh })
            .then((result) => {
                const current = runtimeFeeds.get(channelId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }

                if (result.status === 'empty') {
                    board.setColumnState(channelId, { status: 'empty' });
                    return;
                }
                if (result.status === 'loggedOut') {
                    board.setColumnState(channelId, { status: 'error', message: msg.loggedOut });
                    return;
                }
                if (result.status === 'unrecognizedFormat') {
                    board.setColumnState(channelId, {
                        status: 'error',
                        message: msg.columnUnrecognizedFormat
                    });
                    return;
                }
                if (result.status === 'error') {
                    board.setColumnState(channelId, {
                        status: 'error',
                        message: msg.columnLoadError
                    });
                    return;
                }

                current.videos = result.videos;
                current.hasMoreRemote = result.hasMore;
                renderReadyFeed(channelId, current);
            })
            .catch(() => {
                const current = runtimeFeeds.get(channelId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }
                board.setColumnState(channelId, { status: 'error', message: msg.columnLoadError });
            });
    }

    function loadMoreForColumn(channelId: string): void {
        const feed = runtimeFeeds.get(channelId);
        if (!feed || feed.isLoadingMore) {
            return;
        }

        if (feed.visibleCount < feed.videos.length) {
            feed.visibleCount = Math.min(feed.videos.length, feed.visibleCount + LOAD_MORE_STEP);
            renderReadyFeed(channelId, feed);
            return;
        }

        if (!feed.hasMoreRemote) {
            return;
        }

        const requestToken = feed.requestToken;
        feed.isLoadingMore = true;
        renderReadyFeed(channelId, feed);

        void fetchChannelVideosMore(channelId)
            .then((result) => {
                const current = runtimeFeeds.get(channelId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }

                current.isLoadingMore = false;
                if (result.status === 'error') {
                    toast.show(msg.columnLoadError);
                    renderReadyFeed(channelId, current);
                    return;
                }

                current.videos = result.videos;
                current.hasMoreRemote = result.hasMore;
                current.visibleCount = Math.min(
                    current.videos.length,
                    current.visibleCount + LOAD_MORE_STEP
                );
                renderReadyFeed(channelId, current);
            })
            .catch(() => {
                const current = runtimeFeeds.get(channelId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }
                current.isLoadingMore = false;
                toast.show(msg.columnLoadError);
                renderReadyFeed(channelId, current);
            });
    }

    const handleUnsubscribeChannel = async (channel: SubscriptionChannel): Promise<void> => {
        const rowId = resolveSubscriptionChannelId(channel);
        if (!rowId) {
            return;
        }

        const displayTitle = channel.title || channel.handle || rowId;
        const confirmed = await dialog.confirm({
            title: msg.unsubscribeConfirmTitle,
            message: formatMessage(msg.unsubscribeConfirmMessage, { title: displayTitle }),
            confirmLabel: msg.unsubscribeConfirmAction,
            cancelLabel: msg.cancel,
            tone: 'danger'
        });

        if (!confirmed) {
            return;
        }

        channelsPanel.setChannelPending(rowId, true);
        const result = await unsubscribeFromChannel(rowId);
        channelsPanel.setChannelPending(rowId, false);

        if (!result.ok) {
            const errorText =
                result.reason === 'loggedOut'
                    ? msg.loggedOut
                    : formatMessage(msg.unsubscribeError, { title: displayTitle });
            toast.show(errorText, 4200, 'error');
            return;
        }

        const targetIds = new Set([rowId, result.channelId].filter(Boolean));
        const hadColumn = currentState.columns.some((col) => targetIds.has(col.channelId));
        if (!hadColumn) {
            return;
        }

        try {
            const updated = await mutateDeckState((state) => {
                let next = state;
                for (const id of targetIds) {
                    next = removeChannelColumn(next, id);
                }
                return next;
            });
            applyDeckState(updated);
        } catch (err) {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4200, 'error');
            } else {
                toast.show(msg.columnRemoveSaveError, 4200, 'error');
            }
        }
    };

    const channelsPanel = createChannelsPanel({
        locale,
        onRefresh: () => {
            void loadChannelsSubscriptions({ forceRefresh: true });
        },
        onUnsubscribe: (channel) => {
            void handleUnsubscribeChannel(channel);
        }
    });

    function applySubscriptionsResult(result: FetchSubscriptionsResult): void {
        if (result.loggedOut) {
            hasLoadedChannelsPanel = false;
            channelsPanel.setState({
                status: 'error',
                message: msg.loggedOut
            });
            return;
        }

        if (result.unrecognizedFormat) {
            hasLoadedChannelsPanel = false;
            channelsPanel.setState({
                status: 'error',
                message: msg.unrecognizedFormat
            });
            return;
        }

        hasLoadedChannelsPanel = true;
        channelsPanel.setState({
            status: 'ready',
            channels: result.channels,
            truncated: result.truncated
        });
    }

    async function loadChannelsSubscriptions({
        forceRefresh = false
    }: { forceRefresh?: boolean } = {}): Promise<void> {
        if (!forceRefresh) {
            const cached = getCachedSubscriptions();
            if (cached) {
                applySubscriptionsResult(cached);
                return;
            }
        }

        const token = ++channelsLoadToken;
        channelsPanel.setState({ status: 'loading' });

        try {
            const result = await fetchSubscriptions({
                forceRefresh,
                onProgress: (partialChannels) => {
                    if (token === channelsLoadToken) {
                        channelsPanel.setState({
                            status: 'loading',
                            progressCount: partialChannels.length
                        });
                    }
                }
            });

            if (token === channelsLoadToken) {
                applySubscriptionsResult(result);
            }
        } catch {
            if (token === channelsLoadToken) {
                hasLoadedChannelsPanel = false;
                channelsPanel.setState({
                    status: 'error',
                    message: msg.loadError
                });
            }
        }
    }

    function syncTabs(): void {
        const isFeeds = activeTab === 'feeds';
        const isChannels = activeTab === 'channels';
        const hasColumns = currentState.columns.length > 0;

        tabFeeds.setAttribute('aria-selected', String(isFeeds));
        tabFeeds.tabIndex = isFeeds ? 0 : -1;

        tabChannels.setAttribute('aria-selected', String(isChannels));
        tabChannels.tabIndex = isChannels ? 0 : -1;

        feedsPanel.hidden = !isFeeds;
        channelsPanel.element.hidden = !isChannels;

        btnRefreshAll.hidden = !isFeeds || !hasColumns;
        btnAddTop.hidden = !isFeeds;
    }

    function selectTab(nextTab: DeckTabId, moveFocus = false): void {
        if (activeTab !== nextTab) {
            subscriptionsModal?.close();
            activeTab = nextTab;
            syncTabs();
        }

        if (moveFocus) {
            (nextTab === 'feeds' ? tabFeeds : tabChannels).focus();
        }

        if (nextTab === 'channels' && !hasLoadedChannelsPanel) {
            void loadChannelsSubscriptions({ forceRefresh: false });
        }
    }

    function applyDeckState(nextState: DeckState): void {
        currentState = nextState;
        const hasColumns = nextState.columns.length > 0;
        emptyState.hidden = hasColumns;
        board.syncColumns(nextState.columns);
        syncTabs();
    }

    async function updateDeck(mutator: (state: DeckState) => DeckState): Promise<DeckState | null> {
        try {
            const updated = await mutateDeckState(mutator);
            applyDeckState(updated);
            return updated;
        } catch (err) {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4000, 'error');
            }
            return null;
        }
    }

    board = createColumnsBoard({
        locale,
        onMoveColumn: (fromId, toId) => {
            void updateDeck((state) => moveChannelColumn(state, fromId, toId));
        },
        onMoveStep: (channelId, direction) => {
            void updateDeck((state) => shiftChannelColumn(state, channelId, direction));
        },
        onRefreshColumn: (channelId) => {
            const col = findColumn(channelId);
            if (col) {
                loadColumnFeed(col, true);
            }
        },
        onRemoveColumn: (channelId) => {
            void updateDeck((state) => removeChannelColumn(state, channelId));
        },
        onLoadMoreColumn: (channelId) => {
            loadMoreForColumn(channelId);
        },
        onRetryColumn: (channelId) => {
            const col = findColumn(channelId);
            if (col) {
                loadColumnFeed(col, true);
            }
        },
        onColumnMounted: (column) => {
            loadColumnFeed(column);
        },
        onColumnUnmounted: (channelId) => {
            runtimeFeeds.delete(channelId);
        }
    });

    feedsPanel.appendChild(board.element);
    deckBody.appendChild(channelsPanel.element);

    const handleSelectChannel = async (channel: SubscriptionChannel): Promise<void> => {
        subscriptionsModal?.close();

        const channelId = resolveSubscriptionChannelId(channel);
        if (!channelId) {
            return;
        }

        if (hasChannelColumn(currentState, channelId)) {
            toast.show(msg.channelAlreadyAdded);
            board.focusColumn(channelId);
            return;
        }

        let alreadyExisted = false;
        const updated = await updateDeck((state) => {
            if (hasChannelColumn(state, channelId)) {
                alreadyExisted = true;
                return state;
            }
            return addChannelColumn(state, channel);
        });

        if (!updated) {
            return;
        }
        if (alreadyExisted) {
            toast.show(msg.channelAlreadyAdded);
        }
        board.focusColumn(channelId);
    };

    subscriptionsModal = createSubscriptionsModal({
        locale,
        loadSubscriptions: fetchSubscriptions,
        onSelectChannel: (channel) => {
            void handleSelectChannel(channel);
        }
    });

    wrapper.append(subscriptionsModal.element, dialog.element, toast.element);
    shadowRoot.append(styleEl, wrapper);

    tabFeeds.addEventListener('click', () => {
        selectTab('feeds');
    });
    tabChannels.addEventListener('click', () => {
        selectTab('channels');
    });

    const handleTablistKeydown = (event: KeyboardEvent): void => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault();
            event.stopPropagation();
            selectTab(activeTab === 'feeds' ? 'channels' : 'feeds', true);
        } else if (event.key === 'Home') {
            event.preventDefault();
            event.stopPropagation();
            selectTab('feeds', true);
        } else if (event.key === 'End') {
            event.preventDefault();
            event.stopPropagation();
            selectTab('channels', true);
        }
    };
    tabFeeds.addEventListener('keydown', handleTablistKeydown);
    tabChannels.addEventListener('keydown', handleTablistKeydown);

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

    subscribeSubscriptions((result) => {
        channelsLoadToken++;
        applySubscriptionsResult(result);
    });

    subscribeDeckState((persistedState) => {
        applyDeckState(persistedState);
    });

    syncTabs();

    void loadDeckState()
        .then((initialState) => {
            applyDeckState(initialState);
        })
        .catch((err) => {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4000, 'error');
            }
        });
}

function startDeck(options: InitDeckOptions): void {
    if (!hostBridge) {
        const locale = resolveLocale(getYtLanguage());
        const bridge = createDeckHostBridge({
            navLabel: getDeckMessages(locale).navLabel,
            onMountShadowRoot: (shadowRoot) => {
                mountDeckShadowUi(shadowRoot, bridge, locale);
            },
            onBeforeClose: () => {
                subscriptionsModal?.close();
                confirmationDialog?.close();
            },
            onSidebarSynced: options.onSidebarSynced
        });
        hostBridge = bridge;
    }

    hostBridge.start();
}

export function initDeck(options: InitDeckOptions = {}): void {
    if (window.top !== window.self) {
        return;
    }

    const hostName = window.location.hostname;
    if (hostName !== 'www.youtube.com' && hostName !== 'youtube.com') {
        return;
    }

    const boot = (): void => {
        startDeck(options);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }
}
