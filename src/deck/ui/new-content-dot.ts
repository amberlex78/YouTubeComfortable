export function createNewContentDot(label: string): HTMLSpanElement {
    const dot = document.createElement('span');
    dot.className = 'new-content-dot';
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', label);
    dot.title = label;
    return dot;
}
