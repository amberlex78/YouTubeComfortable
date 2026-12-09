import type { LocaleMessages } from './uk';

export const en: LocaleMessages = Object.freeze({
    popup: Object.freeze({
        tabsAriaLabel: 'Extension sections',
        tabFilters: 'Filters',
        tabYou: 'You',
        sectionHideBlocks: 'Hide sections',
        hidePageHeaderBanner: 'Channel banner',
        hideShorts: 'YouTube Shorts',
        hideExplore: 'Explore',
        hideMoreFromYt: 'More from YouTube',
        hideReportHistory: 'Report history',
        hideFooterInfo: 'Footer info',
        sectionShowInMenu: 'Show in menu',
        showYouChannel: 'Your channel',
        showYouPlaylists: 'Playlists',
        showYouWatchLater: 'Watch later',
        showYouVideos: 'Your videos',
        showYouDownloads: 'Downloads',
        showYouCourses: 'Courses'
    }),
    deck: Object.freeze({
        navLabel: 'Video Deck',
        tabLabel: 'Channel feeds',
        addChannel: '+ Add channel',
        close: 'Close',
        emptyHint: 'Choose a channel to see a feed of new videos.',
        modalTitle: 'Your subscriptions',
        refreshSubsAria: 'Refresh subscriptions',
        searchPlaceholder: 'Search by channel name...',
        clearSearchAria: 'Clear search',
        loadingSubs: 'Loading subscriptions...',
        loadingSubsProgress: 'Loading subscriptions... ({count})',
        retry: 'Try again',
        countFiltered: '{shown} of {total}',
        noSearchResults: 'No channels found for "{query}".',
        noSubscriptions: 'No subscriptions found. Make sure you are signed in to YouTube.',
        loggedOut: 'You are not signed in to YouTube. Sign in to view your subscriptions.',
        unrecognizedFormat:
            'Could not recognize the YouTube subscriptions format. Try refreshing the page or check for extension updates.',
        loadError: 'Failed to load subscriptions. Check your connection or try again.'
    })
});
