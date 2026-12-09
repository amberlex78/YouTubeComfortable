import { initDeck } from '../deck/deck';
import { initContentController, syncGuideSections } from './content-controller';

initContentController();
initDeck({ onSidebarSynced: syncGuideSections });
