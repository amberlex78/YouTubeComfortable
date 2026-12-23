import { initDeck } from '../deck/deck';
import { GET_YOUTUBE_POPUP_CONTEXT, type YouTubePopupContext } from '../shared/messages';
import { readYouGuideItems } from '../youtube/guide';
import { isYtSignedOut } from '../youtube/session';
import { isYtDarkTheme } from '../youtube/spa';
import { initContentController, resetYouMiniPopupSize } from './content-controller';

chrome.runtime.onMessage.addListener((message: unknown, _sender, respond) => {
    if (message !== GET_YOUTUBE_POPUP_CONTEXT) return;

    const sendContext = (): void => {
        const signedOut = isYtSignedOut();
        const context: YouTubePopupContext = {
            signedOut,
            darkTheme: isYtDarkTheme(),
            youItems: signedOut ? null : readYouGuideItems()
        };
        respond(context);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', sendContext, { once: true });
        return true;
    }
    sendContext();
});

initContentController();
initDeck({ onSidebarSynced: resetYouMiniPopupSize });
