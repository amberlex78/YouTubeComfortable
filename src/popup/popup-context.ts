import { GET_YOUTUBE_POPUP_CONTEXT, type YouTubePopupContext } from '../shared/messages';

export async function readPopupContext(): Promise<YouTubePopupContext | undefined> {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id !== undefined) {
            return await chrome.tabs.sendMessage(tab.id, GET_YOUTUBE_POPUP_CONTEXT, { frameId: 0 });
        }
    } catch {
        // The active tab may have no YouTube content script.
    }
    return undefined;
}
