import { afterEach, describe, expect, it, vi } from 'vitest';
import { getFocusedElement, holdModalFocus, isolateKeyEvents } from '../src/deck/ui/modal-focus';
import { createSearchField } from '../src/deck/ui/search-field';

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

class FakeEvent {
    defaultPrevented = false;
    propagationStopped = false;
    constructor(
        public readonly type: string,
        public readonly key = '',
        public readonly shiftKey = false
    ) {}
    preventDefault(): void {
        this.defaultPrevented = true;
    }
    stopPropagation(): void {
        this.propagationStopped = true;
    }
}

class FakeShadowRoot {
    activeElement: FakeElement | null = null;
}

class FakeElement {
    id = '';
    className = '';
    placeholder = '';
    title = '';
    value = '';
    hidden = false;
    inert = false;
    tabIndex = 0;
    disabled = false;
    visible = true;
    isConnected = true;
    parentElement: FakeElement | null = null;
    children: FakeElement[] = [];
    attributes = new Map<string, string>();
    rootNode: FakeShadowRoot | FakeElement = this;
    private readonly listeners = new Map<string, Array<(event: FakeEvent) => void>>();
    readonly focus = vi.fn(() => {
        if (this.rootNode instanceof FakeShadowRoot) {
            this.rootNode.activeElement = this;
        }
    });

    constructor(public readonly tagName = 'DIV') {}

    get classList() {
        return {
            contains: (name: string) => this.className.split(/\s+/).includes(name)
        };
    }

    setAttribute(name: string, value: string): void {
        this.attributes.set(name, value);
    }

    addEventListener(type: string, listener: (event: FakeEvent) => void): void {
        const list = this.listeners.get(type) ?? [];
        list.push(listener);
        this.listeners.set(type, list);
    }

    removeEventListener(type: string, listener: (event: FakeEvent) => void): void {
        const list = this.listeners.get(type);
        if (!list) return;
        const idx = list.indexOf(listener);
        if (idx !== -1) list.splice(idx, 1);
    }

    dispatch(event: FakeEvent): FakeEvent {
        for (const listener of [...(this.listeners.get(event.type) ?? [])]) {
            listener(event);
        }
        if (!event.propagationStopped && this.parentElement) {
            this.parentElement.dispatch(event);
        }
        return event;
    }

    append(...nodes: FakeElement[]): void {
        for (const node of nodes) {
            node.parentElement = this;
            node.rootNode = this.rootNode;
            this.children.push(node);
        }
    }

    getRootNode(): FakeShadowRoot | FakeElement {
        return this.rootNode;
    }

    matches(selector: string): boolean {
        return selector === ':disabled' && this.disabled;
    }

    getClientRects(): unknown[] {
        return this.visible ? [{}] : [];
    }

    querySelector(selector: string): FakeElement | null {
        const tag = selector.toUpperCase();
        return this.children.find((child) => child.tagName === tag) ?? null;
    }

    querySelectorAll(_selector: string): FakeElement[] {
        return this.children;
    }
}

describe('modal-focus helpers', () => {
    it('isolates keydown, keyup, and keypress events from bubbling to host', () => {
        const host = new FakeElement('DIV');
        const inner = new FakeElement('DIV');
        const hostListener = vi.fn();
        host.addEventListener('keydown', hostListener);
        host.addEventListener('keyup', hostListener);
        host.addEventListener('keypress', hostListener);
        host.append(inner);

        isolateKeyEvents(inner as unknown as HTMLElement);

        for (const type of ['keydown', 'keyup', 'keypress']) {
            const event = inner.dispatch(new FakeEvent(type, 'k'));
            expect(event.propagationStopped).toBe(true);
        }
        expect(hostListener).not.toHaveBeenCalled();
    });

    it('reads activeElement from ShadowRoot or document', () => {
        vi.stubGlobal('ShadowRoot', FakeShadowRoot);
        const docActive = new FakeElement('BUTTON');
        vi.stubGlobal('document', { activeElement: docActive });

        const lightEl = new FakeElement('DIV');
        expect(getFocusedElement(lightEl as unknown as HTMLElement)).toBe(docActive);

        const shadow = new FakeShadowRoot();
        const shadowBtn = new FakeElement('BUTTON');
        shadow.activeElement = shadowBtn;
        const shadowEl = new FakeElement('DIV');
        shadowEl.rootNode = shadow;

        expect(getFocusedElement(shadowEl as unknown as HTMLElement)).toBe(shadowBtn);
    });

    it('marks non-toast siblings inert, traps Tab cycling, and restores state on release', () => {
        vi.stubGlobal('ShadowRoot', FakeShadowRoot);
        vi.stubGlobal('HTMLElement', FakeElement);

        const shadow = new FakeShadowRoot();
        const container = new FakeElement('DIV');
        container.rootNode = shadow;

        const mainSibling = new FakeElement('MAIN');
        const toastSibling = new FakeElement('DIV');
        toastSibling.className = 'deck-toast';
        const openerButton = new FakeElement('BUTTON');
        openerButton.rootNode = shadow;
        shadow.activeElement = openerButton;

        const backdrop = new FakeElement('DIV');
        const firstBtn = new FakeElement('BUTTON');
        const disabledBtn = new FakeElement('BUTTON');
        disabledBtn.disabled = true;
        const lastBtn = new FakeElement('BUTTON');

        container.append(mainSibling, toastSibling, backdrop);
        backdrop.append(firstBtn, disabledBtn, lastBtn);

        const release = holdModalFocus(backdrop as unknown as HTMLElement);

        expect(mainSibling.inert).toBe(true);
        expect(toastSibling.inert).toBe(false);

        // Tab from last focusable wraps to first
        shadow.activeElement = lastBtn;
        const tabForward = backdrop.dispatch(new FakeEvent('keydown', 'Tab', false));
        expect(tabForward.defaultPrevented).toBe(true);
        expect(firstBtn.focus).toHaveBeenCalledTimes(1);

        // Shift+Tab from first focusable wraps to last
        shadow.activeElement = firstBtn;
        const tabBackward = backdrop.dispatch(new FakeEvent('keydown', 'Tab', true));
        expect(tabBackward.defaultPrevented).toBe(true);
        expect(lastBtn.focus).toHaveBeenCalledTimes(1);

        release();
        expect(mainSibling.inert).toBe(false);
        expect(openerButton.focus).toHaveBeenCalledWith({ preventScroll: true });
    });
});

describe('createSearchField', () => {
    function setupSearchFieldDom() {
        const created: FakeElement[] = [];
        vi.stubGlobal('window', {
            setTimeout: globalThis.setTimeout.bind(globalThis),
            clearTimeout: globalThis.clearTimeout.bind(globalThis)
        });
        vi.stubGlobal('document', {
            createElement: (tag: string) => {
                const el = new FakeElement(tag.toUpperCase());
                const input = new FakeElement('INPUT');
                const button = new FakeElement('BUTTON');
                button.hidden = true;
                el.append(input, button);
                created.push(el);
                return el;
            }
        });
        return { created };
    }

    it('debounces input changes, clears immediately on Escape, and fires onEscapeEmpty when empty', () => {
        vi.useFakeTimers();
        setupSearchFieldDom();

        const onChange = vi.fn();
        const onEscapeEmpty = vi.fn();
        const field = createSearchField({
            id: 'test-search',
            placeholder: 'Search',
            clearLabel: 'Clear',
            onChange,
            onEscapeEmpty,
            debounceMs: 100
        });

        const input = field.input as unknown as FakeElement;
        const clearBtn = (field.element as unknown as FakeElement).querySelector('button')!;

        input.value = 'a';
        input.dispatch(new FakeEvent('input'));
        input.value = 'ab';
        input.dispatch(new FakeEvent('input'));
        expect(clearBtn.hidden).toBe(false);
        expect(onChange).not.toHaveBeenCalled();

        vi.advanceTimersByTime(100);
        expect(onChange).toHaveBeenCalledTimes(1);

        // Pending debounced input is cancelled by Escape clear
        input.value = 'abc';
        input.dispatch(new FakeEvent('input'));
        const escNonEmpty = input.dispatch(new FakeEvent('keydown', 'Escape'));
        expect(escNonEmpty.defaultPrevented).toBe(true);
        expect(input.value).toBe('');
        expect(clearBtn.hidden).toBe(true);
        expect(onChange).toHaveBeenCalledTimes(2);

        vi.advanceTimersByTime(200);
        expect(onChange).toHaveBeenCalledTimes(2);

        // Escape on empty input invokes onEscapeEmpty
        const escEmpty = input.dispatch(new FakeEvent('keydown', 'Escape'));
        expect(escEmpty.defaultPrevented).toBe(true);
        expect(onEscapeEmpty).toHaveBeenCalledTimes(1);

        // reset() cancels pending debounce without calling onChange
        input.value = 'xyz';
        input.dispatch(new FakeEvent('input'));
        field.reset();
        expect(input.value).toBe('');
        vi.advanceTimersByTime(200);
        expect(onChange).toHaveBeenCalledTimes(2);
    });
});
