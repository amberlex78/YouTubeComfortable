import { createSubscriptionGroupsSidebarView } from '../../src/deck/ui/subscription-groups-sidebar';
import { getDeckMessages } from '../../src/shared/i18n';
import { createDeckHostBridge, PAGE_HOST_ID } from '../../src/deck/deck-host-bridge';
import { mountBeforeGuideSubscriptions, readGuideChannelActivity } from '../../src/youtube/guide';
import { closestAny, YT_SELECTORS } from '../../src/youtube/selectors';

const element = (id: string) => document.getElementById(id)!;
const visible = (id: string) => element(id).getClientRects().length > 0;
const check = (name: string, passed: boolean) => {
    element('results').textContent += (passed ? 'PASS ' : 'FAIL ') + name + '\n';
};
const exits = (id: string) => !closestAny(element(id), YT_SELECTORS.deckIgnoreClickTargets)
    && !!closestAny(element(id), YT_SELECTORS.deckExitClickTargets);
const groups = document.createElement('div');
groups.id = 'groups';
groups.setAttribute('data-ytc-subscription-groups', '');
const noop = () => {};
const view = createSubscriptionGroupsSidebarView({
    messages: getDeckMessages('uk'), onToggle: noop, onToggleAll: noop, onToggleCounts: noop,
    onToggleUpdatesFirst: noop, onToggleSortDescending: noop, onChannelClick: noop, onRetry: noop
});
groups.attachShadow({ mode: 'open' }).append(view.element);
function renderGroup(expanded: boolean) {
    view.render([{
        id: 'news', name: 'News', expanded, active: false, channelCount: 0, channels: [],
        message: '', canRetry: false, hasNewContent: false, isLive: false
    }], '', { showCounts: true, updatesFirst: false, sortDescending: false });
    return view.element.querySelector('.folder svg');
}
const folder = renderGroup(false);
check('stable folder icon', !!folder && renderGroup(false) === folder);
const openFolder = renderGroup(true);
check('expanded folder icon', !!openFolder && openFolder !== folder && renderGroup(true) === openFolder);
const deck = createDeckHostBridge({
    navLabel: 'Deck',
    onMountShadowRoot: () => {},
    onSidebarSynced: () => mountBeforeGuideSubscriptions(groups)
});
deck.start();
deck.ensureSidebarEntries();
check('one entry per guide', document.querySelectorAll('[data-ytc-nav]').length === 2);
check('groups before feed', !!groups.nextElementSibling?.contains(element('feed')));
check('Shorts hidden, channel visible', !visible('shorts') && !visible('mini') && visible('channel'));
check('More hidden', !visible('endpoint'));
const settings = document.documentElement.dataset;
settings.ytcHideShorts = 'off';
check('both shortcuts restored', visible('shorts') && visible('mini'));
check('shortcut exits', ['shorts', 'mini', 'feed', 'channel'].every(exits));
check('section toggles stay', !exits('expander-collapser-button') && !exits('endpoint'));
settings.ytcHideNativeSubscriptions = 'on';
check('list hidden independently', visible('feed') && !visible('channel'));
settings.ytcHideSubscriptionFeed = 'on';
check('groups independent of feed', !visible('feed') && visible('groups'));
settings.ytcHideSubscriptionGroups = 'on';
check('hide groups', !visible('groups'));
delete settings.ytcHideSubscriptionGroups;
const activity = readGuideChannelActivity();
check('hidden activity markers', activity.newContent.handles.has('@creator') && activity.live.channelIds.has('UC123'));
deck.openDeckPage({ updateHistory: false });
const host = element(PAGE_HOST_ID);
const manager = element('page-manager');
manager.replaceWith(manager.cloneNode(false));
deck.ensureSidebarEntries();
check('same deck after replacement', host.isConnected && host === element(PAGE_HOST_ID));
element('results').textContent += 'Done';
