import type { PopupMessageKey } from '../shared/i18n';
import type { SettingKey, YouGuideItems } from '../shared/types';

type SettingsGroup = {
    caption?: PopupMessageKey;
    settings: readonly SettingKey[];
};

type PopupTab = {
    id: string;
    title: PopupMessageKey;
    groups: readonly SettingsGroup[];
};

export const POPUP_TABS = [
    {
        id: 'sections',
        title: 'tabSections',
        groups: [{
            caption: 'sectionHideSections',
            settings: [
                'hideShorts', 'hideNativeSubscriptions', 'hideSubscriptionGroups', 'hideExplore',
                'hideMoreFromYt', 'hideReportHistory', 'hideFooterInfo'
            ]
        }]
    },
    {
        id: 'you',
        title: 'tabYou',
        groups: [{
            caption: 'sectionHideInYou',
            settings: [
                'hideYouChannel', 'hideYouPlaylists', 'hideYouWatchLater',
                'hideYouVideos', 'hideYouDownloads', 'hideYouCourses', 'hideYouPodcasts'
            ]
        }]
    },
    {
        id: 'page',
        title: 'tabPage',
        groups: [
            {
                caption: 'sectionHide',
                settings: ['hidePageHeaderBanner', 'hideChannelFeaturedVideo', 'hideChannelMembers']
            },
            { settings: ['commentFontSize', 'sidebarWidth', 'columnMinWidth'] }
        ]
    }
] as const satisfies readonly PopupTab[];

export const OPTIONAL_YOU_ITEMS = {
    channel: 'hideYouChannel',
    courses: 'hideYouCourses',
    podcasts: 'hideYouPodcasts'
} as const satisfies Record<keyof YouGuideItems, SettingKey>;
