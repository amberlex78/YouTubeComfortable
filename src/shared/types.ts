import type { SupportedLocale } from './i18n';

export type { SupportedLocale };

export const SELECT_OPTIONS = Object.freeze({
    commentFontSize: Object.freeze(['default', '16px', '18px', '20px', '22px'] as const),
    sidebarWidth: Object.freeze(['default', '260px', '280px', '300px'] as const),
    columnMinWidth: Object.freeze(['auto', '300px', '320px', '340px', '360px', '380px'] as const)
});

export type SelectSettingKey = keyof typeof SELECT_OPTIONS;

export type ExtensionSettings = {
    [K in SelectSettingKey]: (typeof SELECT_OPTIONS)[K][number];
} & {
    hideShorts: boolean;
    hideSubscriptionFeed: boolean;
    hideNativeSubscriptions: boolean;
    hideSubscriptionGroups: boolean;
    hideMore: boolean;
    hideFooterInfo: boolean;
    hidePageHeaderBanner: boolean;
    hideChannelFeaturedVideo: boolean;
    hideChannelMembers: boolean;
};

export type SettingKey = keyof ExtensionSettings;
export type ToggleSettingKey = Exclude<SettingKey, SelectSettingKey>;

export interface SettingsState {
    settings: ExtensionSettings;
    locale: SupportedLocale;
}

export interface ChannelMarkers {
    readonly channelIds: ReadonlySet<string>;
    readonly handles: ReadonlySet<string>;
}

export interface SubscriptionChannel {
    id: string;
    channelId: string;
    title: string;
    handle: string;
    subscribers: string;
    avatar: string;
    url: string;
}

export interface FetchSubscriptionsResult {
    channels: SubscriptionChannel[];
    loggedOut: boolean;
    truncated: boolean;
    unrecognizedFormat: boolean;
}

export interface FetchSubscriptionsOptions {
    forceRefresh?: boolean;
    onProgress?: (channels: SubscriptionChannel[]) => void;
}

export type ChannelSortDirection = 'asc' | 'desc';

export type UnsubscribeFailureReason =
    | 'invalidChannel'
    | 'missingContext'
    | 'loggedOut'
    | 'unconfirmed'
    | 'networkError';

export type UnsubscribeChannelResult =
    | {
          ok: true;
          channelId: string;
      }
    | {
          ok: false;
          channelId: string;
          reason: UnsubscribeFailureReason;
      };

export interface DeckVideoItem {
    videoId: string;
    title: string;
    url: string;
    thumbnail: string;
    durationText: string;
    viewCountText: string;
    publishedTimeText: string;
}

export interface DeckColumnConfig {
    channelId: string;
    title: string;
    handle: string;
    avatar: string;
    url: string;
}

export interface DeckChannelGroup {
    id: string;
    name: string;
    channelIds: string[];
    sidebarExpanded?: true;
}

export type ChannelGroupNameError = 'empty' | 'duplicate' | 'tooLong';

export type ChannelGroupFilter =
    | { kind: 'all' }
    | { kind: 'ungrouped' }
    | { kind: 'grouped' }
    | { kind: 'group'; groupId: string };

export interface DeckState {
    columns: DeckColumnConfig[];
    groups: DeckChannelGroup[];
    ungroupedExpanded?: true;
    hideSidebarGroupCounts?: true;
    sidebarGroupsUpdatesFirst?: true;
    sidebarGroupsSortDescending?: true;
}
