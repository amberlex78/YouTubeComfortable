import { initDeck } from '../deck/deck';
import { GET_YOUTUBE_POPUP_CONTEXT, type YouTubePopupContext } from '../shared/messages';
import { isYtDarkTheme } from '../youtube/spa';
import { initContentController } from './content-controller';

chrome.runtime.onMessage.addListener((message: unknown, _sender, respond) => {
    if (message !== GET_YOUTUBE_POPUP_CONTEXT) return;

    const sendContext = (): void => {
        const context: YouTubePopupContext = { darkTheme: isYtDarkTheme() };
        respond(context);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', sendContext, { once: true });
        return true;
    }
    sendContext();
});

initContentController();
initDeck();
