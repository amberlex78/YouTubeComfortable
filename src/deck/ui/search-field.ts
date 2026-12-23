import { isolateKeyEvents } from './modal-focus';

interface SearchFieldOptions {
    id: string;
    placeholder: string;
    clearLabel: string;
    onChange: () => void;
    onEscapeEmpty?: () => void;
    debounceMs?: number;
}

export function createSearchField(options: SearchFieldOptions) {
    const element = document.createElement('div');
    element.className = 'search-input-wrap';
    element.innerHTML = `
        <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7"></circle>
            <line x1="20" y1="20" x2="16.2" y2="16.2"></line>
        </svg>
        <input class="search-input" type="text" autocomplete="off" spellcheck="false">
        <button class="search-clear" type="button" hidden>✕</button>
    `;
    const input = element.querySelector('input')!;
    const clearButton = element.querySelector('button')!;
    input.id = options.id;
    input.placeholder = options.placeholder;
    input.setAttribute('aria-label', options.placeholder);
    clearButton.title = options.clearLabel;
    clearButton.setAttribute('aria-label', options.clearLabel);

    let debounceTimer: number | undefined;

    function cancelDebounce(): void {
        if (debounceTimer !== undefined) {
            window.clearTimeout(debounceTimer);
            debounceTimer = undefined;
        }
    }

    function reset(): void {
        cancelDebounce();
        input.value = '';
        clearButton.hidden = true;
    }

    function clear(): void {
        reset();
        options.onChange();
        input.focus();
    }

    input.addEventListener('input', () => {
        clearButton.hidden = !input.value;
        cancelDebounce();
        if (options.debounceMs && options.debounceMs > 0) {
            debounceTimer = window.setTimeout(() => {
                debounceTimer = undefined;
                options.onChange();
            }, options.debounceMs);
        } else {
            options.onChange();
        }
    });
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && input.value) {
            event.preventDefault();
            clear();
        } else if (event.key === 'Escape' && options.onEscapeEmpty) {
            event.preventDefault();
            options.onEscapeEmpty();
        }
    });
    clearButton.addEventListener('click', clear);
    isolateKeyEvents(element);

    return { element, input, clear, reset };
}
