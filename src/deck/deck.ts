import {
    formatMessage,
    getDeckMessages,
    resolveLocale,
    type SupportedLocale
} from '../shared/i18n';
import { createEmptyDeckState } from '../shared/storage-schema';
import {
    isContextInvalidatedError,
    loadDeckState,
    mutateDeckState,
    subscribeDeckState
} from '../shared/storage';
import type {
    DeckColumnConfig,
    DeckState,
    DeckVideoItem,
    FetchSubscriptionsResult,
    ChannelMarkers,
    SubscriptionChannel
} from '../shared/types';
import {
    clearChannelVideosCache,
    fetchChannelVideosInitial,
    fetchChannelVideosMore
} from '../youtube/channel-videos-service';
import { readGuideChannelActivity } from '../youtube/guide';
import { isYtSignedOut, observeYtSignedOut } from '../youtube/session';
import { getYtLanguage } from '../youtube/spa';
import {
    clearSubscriptionsCache,
    fetchSubscriptions,
    subscribeSubscriptions,
    unsubscribeFromChannel
} from '../youtube/subscriptions-service';
import { initChannelPageGroups } from './channel-page-groups';
import { createDeckHostBridge, type DeckHostBridge } from './deck-host-bridge';
import { createSubscriptionGroupsSidebar } from './subscription-groups-sidebar';
import deckShadowStyles from './deck-shadow.css';
import {
    addChannelColumn,
    createChannelGroup,
    deleteChannelGroup,
    getCanonicalChannelId,
    hasChannelColumn,
    moveChannelColumn,
    removeChannelColumn,
    removeChannelFromDeck,
    renameChannelGroup,
    resolveMarkedChannelIds,
    resolveSubscriptionChannelId,
    setChannelGroupMembership,
    shiftChannelColumn,
    validateChannelGroupName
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
import { createGroupsPanel } from './ui/groups-panel';
import type { SaveGroupOutcome } from './ui/group-form';
import { iconMarkup } from './ui/icons';
import { isolateKeyEvents } from './ui/modal-focus';

const DECK_TAB_ORDER = ['feeds', 'channels', 'groups'] as const;
type DeckTabId = (typeof DECK_TAB_ORDER)[number];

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
let closeDeckOverlays: (() => void) | undefined;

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
): (markers?: ChannelMarkers) => void {
    const msg = getDeckMessages(locale);
    const styleEl = document.createElement('style');
    styleEl.textContent = deckShadowStyles;

    const wrapper = document.createElement('div');
    wrapper.className = 'deck-root';
    isolateKeyEvents(wrapper);
    wrapper.innerHTML = `
        <header class="deck-topbar">
            <div class="deck-tabs" role="tablist" aria-label="${msg.tabsAriaLabel}">
                ${DECK_TAB_ORDER.map((id, i) => `
                    <button type="button" class="deck-tab" id="tab-${id}" role="tab" aria-selected="${i === 0}" aria-controls="panel-${id}" tabindex="${i === 0 ? 0 : -1}">
                        ${iconMarkup(id === 'groups' ? 'folder' : id)}
                        <span>${[msg.tabLabel, msg.tabChannelsLabel, msg.tabGroupsLabel][i]}</span>
                    </button>
                `).join('')}
            </div>
            <div class="deck-actions">
                <button type="button" class="icon-btn" id="btn-refresh-all" title="${msg.refreshAllAria}" aria-label="${msg.refreshAllAria}" hidden>↻</button>
                <button type="button" class="deck-control btn-add" id="btn-add-top">${msg.addFeed}</button>
                <button type="button" class="icon-btn" id="btn-close-page" title="${msg.close}" aria-label="${msg.close}">✕</button>
            </div>
        </header>

        <div class="deck-body" id="deck-body">
            <section class="deck-panel" id="panel-feeds" role="tabpanel" aria-labelledby="tab-feeds">
                <div class="empty-state" id="deck-empty-state">
                    <button type="button" class="deck-control btn-add btn-add-hero" id="btn-add-center">${msg.addFeed}</button>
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
    const tabGroups = queryShadowElement<HTMLButtonElement>(wrapper, 'tab-groups');
    const btnRefreshAll = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-refresh-all');
    const btnAddTop = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-add-top');
    const btnAddCenter = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-add-center');
    const btnClosePage = queryShadowElement<HTMLButtonElement>(wrapper, 'btn-close-page');

    const toast = createDeckToast();
    const dialog: ConfirmationDialog = createConfirmationDialog();
    let subscriptionsModal: SubscriptionsModal;

    const runtimeFeeds = new Map<string, ColumnRuntimeFeed>();
    let currentState = createEmptyDeckState();
    let receivedDeckUpdate = false;
    let signedOut = isYtSignedOut();
    let activeTab: DeckTabId = signedOut ? 'channels' : 'feeds';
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

        try {
            const updated = await mutateDeckState((state) => {
                let next = state;
                for (const id of targetIds) {
                    next = removeChannelFromDeck(next, id);
                }
                return next;
            });
            receivedDeckUpdate = true;
            applyDeckState(updated);
        } catch (err) {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4200, 'error');
            } else {
                toast.show(msg.deckCleanupSaveError, 4200, 'error');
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
        },
        onSetChannelGroup: (channel, groupId, member) => handleSetMembership(groupId, channel, member),
        onCreateChannelGroup: (channel, name) => handleSaveGroup(name, undefined, getCanonicalChannelId(channel))
    });

    const groupsPanel = createGroupsPanel({
        locale,
        onSaveGroup: handleSaveGroup,
        onOpenGroup: (groupId) => {
            const group = currentState.groups.find(({ id }) => id === groupId);
            if (group && bridge.ensurePageHost()) subscriptionsModal.open({ mode: 'groupMembers', group });
        },
        onDeleteGroup: (id) => { void handleDeleteGroup(id); }
    });

    const tabs = {
        feeds: { button: tabFeeds, panel: feedsPanel },
        channels: { button: tabChannels, panel: channelsPanel.element },
        groups: { button: tabGroups, panel: groupsPanel.element }
    };

    async function handleSaveGroup(name: string, editingGroupId?: string, channelId?: string): Promise<SaveGroupOutcome> {
        const id = editingGroupId ?? crypto.randomUUID();
        let rejected: Extract<SaveGroupOutcome, { ok: false }> | undefined;
        const updated = await updateDeck((state) => {
            const validation = validateChannelGroupName(state.groups, name, editingGroupId);
            if (!validation.ok) {
                rejected = validation;
                return state;
            }
            if (editingGroupId) return renameChannelGroup(state, id, validation.name);
            const created = createChannelGroup(state, id, validation.name);
            return channelId ? setChannelGroupMembership(created, id, channelId, true) : created;
        });
        if (rejected) return rejected;
        return updated?.groups.some((group) => group.id === id)
            ? { ok: true, groupId: id } : { ok: false, reason: 'saveFailed' };
    }

    async function handleDeleteGroup(id: string): Promise<void> {
        const group = currentState.groups.find((item) => item.id === id);
        if (!group) return;
        if (!await dialog.confirm({
            title: msg.groupDeleteConfirmTitle,
            message: formatMessage(msg.groupDeleteConfirmMessage, { name: group.name }),
            confirmLabel: msg.groupDeleteConfirmAction,
            cancelLabel: msg.cancel,
            tone: 'danger'
        })) return;
        await updateDeck((state) => deleteChannelGroup(state, id), msg.groupSaveError);
    }

    async function handleSetMembership(groupId: string, channel: SubscriptionChannel, member: boolean): Promise<boolean> {
        const id = getCanonicalChannelId(channel);
        if (!id) return false;
        return Boolean(await updateDeck((state) => setChannelGroupMembership(state, groupId, id, member), msg.groupSaveError));
    }

    function applySubscriptionsResult(result: FetchSubscriptionsResult): void {
        if (result.loggedOut || isYtSignedOut()) {
            hasLoadedChannelsPanel = false;
            channelsPanel.setState({ status: 'loggedOut' });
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
        if (signedOut) return;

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
        const hasColumns = currentState.columns.length > 0;
        for (const id of DECK_TAB_ORDER) {
            const { button, panel } = tabs[id];
            const selected = id === activeTab;
            button.hidden = signedOut && id !== 'channels';
            button.setAttribute('aria-selected', String(selected));
            button.tabIndex = selected ? 0 : -1;
            panel.hidden = !selected;
        }

        btnRefreshAll.hidden = !isFeeds || !hasColumns;
        btnAddTop.hidden = !isFeeds;
    }

    function selectTab(nextTab: DeckTabId, moveFocus = false): void {
        if (signedOut) return;
        if (activeTab !== nextTab) {
            closeDeckOverlays?.();
            activeTab = nextTab;
            syncTabs();
        }

        if (moveFocus) {
            tabs[nextTab].button.focus();
        }

        if (nextTab === 'channels' && !hasLoadedChannelsPanel) {
            void loadChannelsSubscriptions();
        }
    }

    function applyDeckState(nextState: DeckState): void {
        currentState = nextState;
        const { columns, groups } = signedOut ? createEmptyDeckState() : nextState;
        emptyState.hidden = columns.length > 0;
        board.syncColumns(columns);
        syncDeckNewContent();
        groupsPanel.setGroups(groups);
        channelsPanel.setGroups(groups);
        if (subscriptionsModal.syncGroups(groups) && activeTab === 'groups') {
            groupsPanel.focusGroup();
        }
        syncTabs();
    }

    async function updateDeck(
        mutator: (state: DeckState) => DeckState, saveError?: string
    ): Promise<DeckState | null> {
        try {
            const updated = await mutateDeckState(mutator);
            receivedDeckUpdate = true;
            applyDeckState(updated);
            return updated;
        } catch (err) {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4000, 'error');
            } else if (saveError) {
                toast.show(saveError, 4000, 'error');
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

    function syncDeckNewContent(markers?: ChannelMarkers): void {
        const { columns } = currentState;
        if (signedOut || !columns.length) return;

        const newContent = markers ?? readGuideChannelActivity().newContent;
        board.setUpdatedChannels(resolveMarkedChannelIds(newContent, columns));
    }

    feedsPanel.appendChild(board.element);
    deckBody.append(channelsPanel.element, groupsPanel.element);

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
        },
        onToggleGroupChannel: async (groupId, channel, selected) => {
            await handleSetMembership(groupId, channel, selected);
        }
    });

    closeDeckOverlays = () => {
        subscriptionsModal.close();
        dialog.close();
        channelsPanel.closePopovers();
        groupsPanel.closeForm();
    };

    wrapper.append(subscriptionsModal.element, dialog.element, toast.element);
    shadowRoot.append(styleEl, wrapper);

    for (const [index, id] of DECK_TAB_ORDER.entries()) {
        const { button } = tabs[id];
        button.addEventListener('click', () => selectTab(id));
        button.addEventListener('keydown', (event) => {
            if (signedOut) return;
            const count = DECK_TAB_ORDER.length;
            const destinations: Record<string, number> = {
                ArrowRight: (index + 1) % count,
                ArrowLeft: (index + count - 1) % count,
                Home: 0,
                End: count - 1
            };
            const next = destinations[event.key];
            if (typeof next !== 'number') return;
            event.preventDefault();
            event.stopPropagation();
            selectTab(DECK_TAB_ORDER[next], true);
        });
    }

    const openModal = (): void => {
        if (!bridge.ensurePageHost()) {
            return;
        }
        subscriptionsModal.open({
            mode: 'addColumn',
            addedChannelIds: new Set(currentState.columns.map(({ channelId }) => channelId))
        });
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
        receivedDeckUpdate = true;
        applyDeckState(persistedState);
    });

    if (signedOut) channelsPanel.setState({ status: 'loggedOut' });
    observeYtSignedOut((next) => {
        signedOut = next;
        channelsLoadToken++;
        hasLoadedChannelsPanel = false;
        if (signedOut) {
            closeDeckOverlays?.();
            activeTab = 'channels';
            channelsPanel.setState({ status: 'loggedOut' });
        }
        applyDeckState(currentState);
        if (!signedOut && activeTab === 'channels' && bridge.isPageOpen()) {
            void loadChannelsSubscriptions();
        }
    });

    syncTabs();

    void loadDeckState()
        .then((initialState) => {
            if (!receivedDeckUpdate) applyDeckState(initialState);
        })
        .catch((err) => {
            if (isContextInvalidatedError(err)) {
                toast.show(msg.contextInvalidated, 4000, 'error');
            }
        });

    return syncDeckNewContent;
}

function startDeck(): void {
    if (!hostBridge) {
        initChannelPageGroups();
        observeYtSignedOut((signedOut) => {
            if (signedOut) {
                clearSubscriptionsCache();
                clearChannelVideosCache();
            }
        });
        const locale = resolveLocale(getYtLanguage());
        const syncSubscriptionGroups = createSubscriptionGroupsSidebar(locale);
        let syncDeckNewContent: ((markers?: ChannelMarkers) => void) | undefined;
        const bridge = createDeckHostBridge({
            navLabel: getDeckMessages(locale).navLabel,
            onMountShadowRoot: (shadowRoot) => {
                syncDeckNewContent = mountDeckShadowUi(shadowRoot, bridge, locale);
            },
            onBeforeClose: () => {
                closeDeckOverlays?.();
            },
            onSidebarSynced: () => {
                const newContent = syncSubscriptionGroups();
                syncDeckNewContent?.(newContent);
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
