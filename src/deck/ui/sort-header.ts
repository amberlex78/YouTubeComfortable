import type { ChannelSortDirection } from '../../shared/types';
import { toggleChannelSortDirection } from '../deck-store';

export function createSortHeader(label: string, onChange: () => void) {
    const element = document.createElement('th');
    element.scope = 'col';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'deck-header-button';

    const title = document.createElement('span');
    title.textContent = label;
    const arrow = document.createElement('span');
    arrow.className = 'deck-sort-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    button.append(title, arrow);
    element.append(button);

    let direction: ChannelSortDirection = 'asc';
    function sync(): void {
        element.setAttribute('aria-sort', direction === 'asc' ? 'ascending' : 'descending');
        arrow.textContent = direction === 'asc' ? '↑' : '↓';
    }
    button.addEventListener('click', () => {
        direction = toggleChannelSortDirection(direction);
        sync();
        onChange();
    });
    sync();

    return { element, get direction() { return direction; } };
}
