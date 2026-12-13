import { getDeckMessages, resolveLocale } from '../shared/i18n';
import { loadDeckState, mutateDeckState, subscribeDeckState } from '../shared/storage';
import { createEmptyDeckState } from '../shared/storage-schema';
import type { DeckState } from '../shared/types';
import { observeYouTubeChannelPage, type YouTubeChannelPage } from '../youtube/channel-page';
import { getYtLanguage, isYtDarkTheme, observeYtTheme } from '../youtube/spa';
import { confirmSubscriptionChange } from '../youtube/subscriptions-service';
import deckShadowStyles from './deck-shadow.css';
import { createChannelGroup, removeChannelFromGroups, setChannelGroupMembership, validateChannelGroupName } from './deck-store';
import { createAnchoredPopover } from './ui/anchored-popover';
import { createChannelGroupPicker } from './ui/channel-group-picker';
import type { SaveGroupOutcome } from './ui/group-form';
import { iconMarkup } from './ui/icons';

export function initChannelPageGroups(): void {
    const host = document.createElement('span');
    host.setAttribute('data-ytc-channel-groups', '');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = deckShadowStyles;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'channel-page-groups-button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-haspopup', 'dialog');
    shadow.append(style, button);

    // YouTube's channel header can establish a containing block for fixed-position descendants.
    const popupHost = document.createElement('div');
    popupHost.setAttribute('data-ytc-channel-groups-popup', '');
    const popupShadow = popupHost.attachShadow({ mode: 'open' });
    const scope = document.createElement('div');
    const popover = createAnchoredPopover(scope);
    scope.append(popover.element);
    popupShadow.append(style.cloneNode(true), scope);

    let page: YouTubeChannelPage | null = null;
    let state = createEmptyDeckState();
    let receivedStorageChange = false;
    let picker: ReturnType<typeof createChannelGroupPicker> | undefined;

    function syncTheme(dark: boolean): void {
        host.toggleAttribute('data-ytc-dark', dark);
        popupHost.toggleAttribute('data-ytc-dark', dark);
    }
    syncTheme(isYtDarkTheme());
    observeYtTheme(syncTheme);

    function render(): void {
        if (!page) return;
        const msg = getDeckMessages(resolveLocale(getYtLanguage()));
        const { channelId: id, subscribed } = page;
        const assigned = Boolean(id) && subscribed && state.groups.some((group) => group.channelIds.includes(id));
        const label = assigned ? msg.channelPageManageGroups : msg.channelGroupsPopoverTitle;
        if (button.title !== label) {
            button.title = label;
            button.setAttribute('aria-label', label);
        }
        if (!button.firstElementChild || button.classList.contains('is-assigned') !== assigned) {
            button.classList.toggle('is-assigned', assigned);
            button.innerHTML = iconMarkup(assigned ? 'groupAssigned' : 'groupAdd');
        }
        if (picker) {
            const channelId = page.subscribed ? page.channelId : '';
            const hint = !page.subscribed ? msg.channelPageSubscribeHint
                : page.loading ? msg.channelPageLoading
                : !channelId ? msg.channelPageIdentityError
                : state.groups.length === 0 ? msg.channelGroupsPopoverEmpty : '';
            picker.update(state.groups, channelId, hint);
            popover.refresh();
        }
    }

    function applyState(next: DeckState): void {
        state = next;
        render();
    }

    subscribeDeckState((next) => {
        receivedStorageChange = true;
        applyState(next);
    });
    void loadDeckState().then((next) => {
        if (!receivedStorageChange) applyState(next);
    }).catch(() => undefined);

    async function changeMembership(groupId: string, member: boolean): Promise<boolean> {
        if (!page?.subscribed || !page.channelId) return false;
        const id = page.channelId;
        try {
            applyState(await mutateDeckState((current) => setChannelGroupMembership(current, groupId, id, member)));
            return true;
        } catch {
            return false;
        }
    }

    async function saveGroup(name: string): Promise<SaveGroupOutcome> {
        const id = crypto.randomUUID();
        const source = page;
        const resolvedId = source?.subscribed ? await source.resolveChannelId : '';
        if (source?.subscribed && !resolvedId) return { ok: false, reason: 'saveFailed' };
        const unsubscribed = page && page.resolveChannelId === source?.resolveChannelId && !page.subscribed;
        const channelId = unsubscribed ? '' : resolvedId;
        let rejected: Extract<SaveGroupOutcome, { ok: false }> | undefined;
        try {
            const next = await mutateDeckState((current) => {
                const validation = validateChannelGroupName(current.groups, name);
                if (!validation.ok) {
                    rejected = { ok: false, reason: validation.reason };
                    return current;
                }
                const created = createChannelGroup(current, id, validation.name);
                return channelId ? setChannelGroupMembership(created, id, channelId, true) : created;
            });
            applyState(next);
            return rejected ?? { ok: true, groupId: id };
        } catch {
            return { ok: false, reason: 'saveFailed' };
        }
    }

    button.addEventListener('click', () => {
        if (picker) {
            popover.close('escape');
            return;
        }
        if (!page) return;
        picker = createChannelGroupPicker({
            locale: resolveLocale(getYtLanguage()),
            onMembership: changeMembership,
            onCreate: saveGroup,
            onClose: () => popover.close('escape'),
            onLayoutChange: () => { if (picker) popover.refresh(); }
        });
        document.body.append(popupHost);
        popover.open({
            getAnchor: () => button,
            getCompanion: () => page?.subscribed ? null : page?.actions,
            content: picker.element,
            focus: () => { render(); picker?.focus(); },
            followAnchor: true,
            onPositioned: (height) => picker?.fitRows(height),
            onClose: () => {
                picker = undefined;
                popupHost.remove();
            }
        });
    });

    // The same identity survives temporary header removal and async ID resolution.
    let observed: YouTubeChannelPage | undefined;
    const pending = new Map<string, YouTubeChannelPage>();

    async function syncChange(source: YouTubeChannelPage): Promise<void> {
        const id = await source.resolveChannelId;
        if (!id) return;
        pending.set(id, source);
        const isCurrent = () => pending.get(id) === source;
        try {
            const confirmed = await confirmSubscriptionChange(id, source.subscribed, isCurrent);
            if (confirmed && !source.subscribed) {
                await mutateDeckState((current) => isCurrent() ? removeChannelFromGroups(current, id) : current);
            }
        } finally {
            if (isCurrent()) pending.delete(id);
        }
    }

    observeYouTubeChannelPage((next) => {
        const previous = page;
        if (previous?.row !== next?.row) {
            previous?.row.removeAttribute('data-ytc-channel-actions');
            if (!next) {
                popover.close();
                host.remove();
            } else {
                next.row.setAttribute('data-ytc-channel-actions', '');
            }
        }
        page = next;
        if (!next) return;
        const moved = next.row.lastElementChild !== host;
        if (moved) next.row.append(host);
        const sameChannel = observed?.resolveChannelId === next.resolveChannelId;
        if (sameChannel && observed?.subscribed !== next.subscribed) {
            void syncChange(next).catch(() => undefined);
        }
        observed = next;
        if (moved || previous?.subscribed !== next.subscribed || previous?.channelId !== next.channelId
            || previous?.loading !== next.loading || button.lang !== getYtLanguage()) {
            button.lang = getYtLanguage();
            render();
        }
    });
}
