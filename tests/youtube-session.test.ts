import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
});

function setupSessionDom(options: { signedOutAttr?: boolean; scripts?: string[] } = {}) {
    let hasAttr = Boolean(options.signedOutAttr);
    const scripts = (options.scripts ?? []).map((text) => ({ text }));
    let observerCallback: MutationCallback | undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();

    vi.stubGlobal('MutationObserver', class {
        constructor(callback: MutationCallback) {
            observerCallback = callback;
        }
        observe = observe;
        disconnect = disconnect;
    });
    vi.stubGlobal('document', {
        documentElement: {
            hasAttribute: (name: string) => name === 'yt-signed-out' && hasAttr
        },
        scripts
    });

    return {
        setSignedOutAttr(next: boolean) {
            hasAttr = next;
            observerCallback?.([], {} as MutationObserver);
        },
        addScript(text: string) {
            scripts.push({ text });
        },
        observe,
        disconnect
    };
}

describe('youtube session detection', () => {
    it('does not latch false before ytcfg scripts are present', async () => {
        const dom = setupSessionDom();
        const { isYtSignedOut } = await import('../src/youtube/session');

        expect(isYtSignedOut()).toBe(false);
        dom.addScript('ytcfg.set({"LOGGED_IN":false});');
        expect(isYtSignedOut()).toBe(true);
    });

    it('clears initial signed-out state when yt-signed-out attribute is removed and shares one observer', async () => {
        const dom = setupSessionDom({
            signedOutAttr: true,
            scripts: ['ytcfg.set({"LOGGED_IN":false});']
        });
        const { isYtSignedOut, observeYtSignedOut } = await import('../src/youtube/session');

        expect(isYtSignedOut()).toBe(true);

        const throwingListener = vi.fn(() => {
            throw new Error('listener boom');
        });
        const healthyListener = vi.fn();
        const stopA = observeYtSignedOut(throwingListener);
        const stopB = observeYtSignedOut(healthyListener);

        expect(dom.observe).toHaveBeenCalledTimes(1);

        dom.setSignedOutAttr(false);
        expect(isYtSignedOut()).toBe(false);
        expect(throwingListener).toHaveBeenCalledWith(false);
        expect(healthyListener).toHaveBeenCalledWith(false);

        stopA();
        expect(dom.disconnect).not.toHaveBeenCalled();
        stopB();
        expect(dom.disconnect).toHaveBeenCalledTimes(1);
    });
});
