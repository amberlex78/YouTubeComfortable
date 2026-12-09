import type { SupportedLocale } from './i18n';

export type { SupportedLocale };

export interface ExtensionSettings {
    hideShorts: boolean;
    hideExplore: boolean;
    hideMoreFromYt: boolean;
    hideReportHistory: boolean;
    hideFooterInfo: boolean;
    hidePageHeaderBanner: boolean;
    showYouChannel: boolean;
    showYouPlaylists: boolean;
    showYouWatchLater: boolean;
    showYouVideos: boolean;
    showYouDownloads: boolean;
    showYouCourses: boolean;
}

export type SettingKey = keyof ExtensionSettings;

export interface SettingsState {
    settings: ExtensionSettings;
    locale: SupportedLocale;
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

/** Базові заготовки типів для наступних етапів розвитку «Відеодеки» */
export type DeckContentFilter = 'videos' | 'streams' | 'shorts';

export interface DeckVideoItem {
    videoId: string;
    channelId: string;
    title: string;
    url: string;
    thumbnail: string;
    durationText: string;
    viewCountText: string;
    publishedTimeText: string;
    isLive?: boolean;
    isUpcoming?: boolean;
    isShort?: boolean;
}

export interface DeckColumnConfig {
    id: string;
    channelId: string;
    title: string;
    handle: string;
    avatar: string;
    url: string;
    order: number;
    hideWatched?: boolean;
    enabledTypes?: DeckContentFilter[];
}

export interface DeckState {
    columns: DeckColumnConfig[];
    watchedVideoIds: string[];
}
