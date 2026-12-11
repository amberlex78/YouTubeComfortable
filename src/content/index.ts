import { initDeck } from '../deck/deck';
import { GET_YOUTUBE_SIGNED_OUT } from '../shared/messages';
import { isYtSignedOut } from '../youtube/session';
import { initContentController, syncGuideSections } from './content-controller';

chrome.runtime.onMessage.addListener((message: unknown, _sender, respond) => {
    if (message !== GET_YOUTUBE_SIGNED_OUT) return;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => respond(isYtSignedOut()), { once: true });
        return true;
    }
    respond(isYtSignedOut());
});

initContentController();
initDeck({ onSidebarSynced: syncGuideSections });
