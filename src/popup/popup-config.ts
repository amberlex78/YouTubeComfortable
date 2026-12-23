import type { PopupMessageKey } from '../shared/i18n';
import type { SettingKey } from '../shared/types';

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
                'hideShorts', 'hideSubscriptionFeed', 'hideNativeSubscriptions', 'hideSubscriptionGroups',
                'hideMore', 'hideFooterInfo'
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
