import type { SupportedLocale } from './i18n';

export type { SupportedLocale };

export type CommentFontSize = 'default' | '16px' | '18px' | '20px' | '22px';
export type ColumnMinWidth = '300px' | '320px' | '340px' | '360px' | '380px';
export type SidebarWidth = 'default' | '260px' | '280px' | '300px';

export interface ExtensionSettings {
    commentFontSize: CommentFontSize;
    sidebarWidth: SidebarWidth;
    columnMinWidth: ColumnMinWidth;
    hideShorts: boolean;
    hideNativeSubscriptions: boolean;
    hideSubscriptionGroups: boolean;
    hideExplore: boolean;
    hideMoreFromYt: boolean;
    hideReportHistory: boolean;
    hideFooterInfo: boolean;
    hidePageHeaderBanner: boolean;
    hideChannelFeaturedVideo: boolean;
    hideChannelMembers: boolean;
    hideYouChannel: boolean;
    hideYouPlaylists: boolean;
    hideYouWatchLater: boolean;
    hideYouVideos: boolean;
    hideYouDownloads: boolean;
    hideYouCourses: boolean;
    hideYouPodcasts: boolean;
}

export interface YouGuideItems {
    channel: boolean;
    courses: boolean;
    podcasts: boolean;
}

export type SettingKey = keyof ExtensionSettings;
export type ToggleSettingKey = Exclude<SettingKey, 'commentFontSize' | 'sidebarWidth' | 'columnMinWidth'>;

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
