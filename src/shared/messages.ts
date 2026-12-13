import type { YouGuideItems } from './types';

export const GET_YOUTUBE_POPUP_CONTEXT = 'ytc:get-youtube-popup-context';

export interface YouTubePopupContext {
    signedOut: boolean;
    darkTheme: boolean;
    youItems: YouGuideItems | null;
}
