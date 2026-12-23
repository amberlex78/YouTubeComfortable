import { getDeckMessages, type SupportedLocale } from '../shared/i18n';
import {
    isContextInvalidatedError,
    loadSettings,
    subscribeSettings,
    loadDeckState,
    mutateDeckState,
    subscribeDeckState
} from '../shared/storage';
import { createEmptyDeckState } from '../shared/storage-schema';
import type { ChannelMarkers, DeckChannelGroup, ExtensionSettings, SubscriptionChannel } from '../shared/types';
import {
    getActiveGuideChannelId, getGuideChannelPath, mountBeforeGuideSubscriptions, navigateFromGuide, readGuideChannelActivity
} from '../youtube/guide';
import { isYtSignedOut, observeYtSignedOut } from '../youtube/session';
import { isYtDarkTheme, observeYtTheme } from '../youtube/spa';
import { fetchSubscriptions, getCachedSubscriptions, subscribeSubscriptions } from '../youtube/subscriptions-service';
import { DECK_HASH } from './deck-host-bridge';
import {
    getGroupActivity,
    getUngroupedSidebarGroup,
    prioritizeSidebarChannelsWithUpdates,
    prioritizeSidebarGroupsWithUpdates,
    UNGROUPED_SIDEBAR_ID,
    resolveMarkedChannelIds,
    setChannelGroupsSidebarExpanded,
    setSidebarGroupCountsVisible,
    setSidebarGroupsSortDescending,
    setSidebarGroupsUpdatesFirst,
    sortChannelGroups,
    sortSubscriptionChannels
} from './deck-store';
import styles from './subscription-groups-sidebar.css';
import { createSubscriptionGroupsSidebarView, type SidebarGroup } from './ui/subscription-groups-sidebar';

const sidebarOptionSetters = {
    counts: setSidebarGroupCountsVisible,
    updates: setSidebarGroupsUpdatesFirst,
    descending: setSidebarGroupsSortDescending
};
type SidebarOption = keyof typeof sidebarOptionSetters;

export function createSubscriptionGroupsSidebar(locale: SupportedLocale): () => ChannelMarkers | undefined {
    const messages = getDeckMessages(locale);
    let state = createEmptyDeckState();
    let showUngrouped = false;
    let visibleIds = new Set<string>();
    let storageRevision = 0;
    let subscriptions = getCachedSubscriptions();
    let loading = false;
    let loadFailed = false;
    let errorMessage = '';
    const pending = new Map<string, { expanded: boolean }>();
    const pendingOptions = new Map<SidebarOption, { enabled: boolean }>();

    const host = document.createElement('div');
    host.setAttribute('data-ytc-subscription-groups', '');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = styles;
    const view = createSubscriptionGroupsSidebarView({
        messages,
        onToggle: (id, expanded) => { void toggleGroups(new Set([id]), expanded); },
        onToggleAll: (expanded) => { void toggleGroups(visibleIds, expanded); },
        onToggleCounts: (visible) => { void toggleOption('counts', visible); },
        onToggleUpdatesFirst: (enabled) => { void toggleOption('updates', enabled); },
        onToggleSortDescending: (enabled) => { void toggleOption('descending', enabled); },
        onChannelClick: navigateFromGuide,
        onRetry: () => { void loadSubscriptions(); }
    });
    shadow.append(style, view.element);

    function syncTheme(dark: boolean): void {
        host.toggleAttribute('data-ytc-dark', dark);
    }

    function isExpanded(group: DeckChannelGroup): boolean {
        return pending.get(group.id)?.expanded ?? Boolean(group.sidebarExpanded);
    }

    function render(): ChannelMarkers | undefined {
        const showCounts = pendingOptions.get('counts')?.enabled ?? !state.hideSidebarGroupCounts;
        const updatesFirst = pendingOptions.get('updates')?.enabled ?? Boolean(state.sidebarGroupsUpdatesFirst);
        const sortDescending = pendingOptions.get('descending')?.enabled ?? Boolean(state.sidebarGroupsSortDescending);
        const menu = { showCounts, updatesFirst, sortDescending };
        if (isYtSignedOut() || (!state.groups.length && !showUngrouped)) {
            host.remove();
            view.render([], '', menu);
            return;
        }

        const sortDirection = sortDescending ? 'desc' : 'asc';
        const sidebarGroups = sortChannelGroups(state.groups, locale, sortDirection);
        if (showUngrouped) {
            const available = subscriptions && !subscriptions.loggedOut && !subscriptions.unrecognizedFormat;
            const group = getUngroupedSidebarGroup(state, available ? subscriptions?.channels : undefined,
                locale, messages.groupFilterUngrouped);
            if (group) sidebarGroups.push(group);
        }
        visibleIds = new Set(sidebarGroups.map(({ id }) => id));
        if (!sidebarGroups.length || !mountBeforeGuideSubscriptions(host)) {
            host.remove();
            view.render([], '', menu);
            return;
        }
        const { newContent, live } = readGuideChannelActivity();
        const channels = subscriptions?.channels ?? [];
        const activeChannelId = window.location.hash === DECK_HASH ? undefined : getActiveGuideChannelId(channels);
        const byId = new Map(channels.map((channel) => [channel.channelId, channel]));
        const updatedIds = resolveMarkedChannelIds(newContent, channels);
        const liveIds = resolveMarkedChannelIds(live, channels);

        const groups = sidebarGroups.map((group): SidebarGroup => {
            const expanded = isExpanded(group);
            const row: SidebarGroup = {
                id: group.id, name: group.name, expanded, active: !!activeChannelId && group.channelIds.includes(activeChannelId), channels: [], message: '', canRetry: false,
                channelCount: group.id === UNGROUPED_SIDEBAR_ID && !group.channelIds.length ? null : group.channelIds.length,
                ...getGroupActivity(group.channelIds, updatedIds, liveIds)
            };
            if (!expanded) return row;
            if (group.id !== UNGROUPED_SIDEBAR_ID && !group.channelIds.length) {
                row.message = messages.sidebarGroupEmpty;
            } else if (loadFailed) {
                row.message = messages.loadError;
                row.canRetry = true;
            } else if (!subscriptions) {
                row.message = messages.loadingSubs;
            } else if (subscriptions.loggedOut || subscriptions.unrecognizedFormat) {
                row.message = subscriptions.loggedOut ? messages.loggedOut : messages.unrecognizedFormat;
                row.canRetry = true;
            } else {
                const channels = group.channelIds.map((id) => byId.get(id))
                    .filter((channel): channel is SubscriptionChannel => channel !== undefined);
                const mappedChannels = sortSubscriptionChannels(channels, sortDirection, locale).map((channel) => ({
                    id: channel.channelId,
                    href: getGuideChannelPath(channel),
                    title: channel.title || channel.handle || channel.channelId,
                    avatar: channel.avatar,
                    active: channel.channelId === activeChannelId,
                    hasNewContent: updatedIds.has(channel.channelId),
                    isLive: liveIds.has(channel.channelId)
                }));
                row.channels = updatesFirst
                    ? prioritizeSidebarChannelsWithUpdates(mappedChannels)
                    : mappedChannels;
                if (!channels.length) row.message = messages.sidebarGroupNoSubscriptions;
            }
            return row;
        });
        view.render(updatesFirst ? prioritizeSidebarGroupsWithUpdates(groups) : groups, errorMessage, menu);
        if (!subscriptions && !loading && !loadFailed
            && (showUngrouped || newContent.handles.size > 0 || live.handles.size > 0
                || state.groups.some((group) => isExpanded(group) && group.channelIds.length > 0))) {
            void loadSubscriptions();
        }
        return newContent;
    }

    async function loadSubscriptions(): Promise<void> {
        if (loading) return;
        loading = true;
        if (loadFailed) {
            loadFailed = false;
            subscriptions = null;
            render();
        }
        try {
            subscriptions = await fetchSubscriptions();
        } catch {
            loadFailed = true;
        } finally {
            loading = false;
            render();
        }
    }

    async function toggleGroups(ids: ReadonlySet<string>, expanded: boolean): Promise<void> {
        const change = { expanded };
        const revision = storageRevision;
        for (const id of ids) pending.set(id, change);
        errorMessage = '';
        render();
        try {
            const next = await mutateDeckState((current) => setChannelGroupsSidebarExpanded(current, ids, expanded));
            if (revision === storageRevision) state = next;
        } catch (err) {
            const message = isContextInvalidatedError(err) ? messages.contextInvalidated : messages.groupSaveError;
            for (const id of ids) {
                if (pending.get(id) === change) errorMessage = message;
            }
        } finally {
            for (const id of ids) {
                if (pending.get(id) === change) pending.delete(id);
            }
            render();
        }
    }

    async function toggleOption(option: SidebarOption, enabled: boolean): Promise<void> {
        const change = { enabled };
        const revision = storageRevision;
        pendingOptions.set(option, change);
        errorMessage = '';
        render();
        try {
            const next = await mutateDeckState((current) => sidebarOptionSetters[option](current, enabled));
            if (revision === storageRevision) state = next;
        } catch (err) {
            if (pendingOptions.get(option) === change) {
                errorMessage = isContextInvalidatedError(err) ? messages.contextInvalidated : messages.groupSaveError;
            }
        } finally {
            if (pendingOptions.get(option) === change) pendingOptions.delete(option);
            render();
        }
    }

    function applySettings(settings: ExtensionSettings): void {
        showUngrouped = !settings.hideSubscriptionGroups;
        render();
    }
    let settingsChanged = false;
    subscribeSettings((settings) => {
        settingsChanged = true;
        applySettings(settings);
    });
    void loadSettings().then((settings) => {
        if (!settingsChanged) applySettings(settings);
    }).catch(() => undefined);

    subscribeDeckState((next) => {
        storageRevision++;
        errorMessage = '';
        state = next;
        render();
    });
    void loadDeckState().then((initial) => {
        if (storageRevision !== 0) return;
        state = initial;
        render();
    }).catch(() => undefined);

    subscribeSubscriptions((result) => {
        subscriptions = result;
        loadFailed = false;
        render();
    });
    syncTheme(isYtDarkTheme());
    observeYtTheme(syncTheme);
    observeYtSignedOut(() => {
        subscriptions = getCachedSubscriptions();
        render();
    });
    return render;
}
