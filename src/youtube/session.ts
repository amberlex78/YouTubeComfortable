import { extractYtCfg } from './json-utils';

export const SIGNED_OUT_ATTRIBUTE = 'yt-signed-out';

let initiallySignedOut: boolean | undefined;
const subscribers = new Set<(signedOut: boolean) => void>();
let sharedObserver: MutationObserver | null = null;
let lastKnownSignedOut: boolean | undefined;

function readInitialSignedOut(): boolean | undefined {
    const scripts = document.scripts;
    if (!scripts) return undefined;
    for (const script of Array.from(scripts).reverse()) {
        const source = script.text;
        if (!source.includes('"LOGGED_IN"')) continue;

        const { LOGGED_IN } = extractYtCfg(source);
        if (typeof LOGGED_IN === 'boolean') return !LOGGED_IN;
    }
    return undefined;
}

export function isYtSignedOut(): boolean {
    if (document.documentElement.hasAttribute(SIGNED_OUT_ATTRIBUTE)) {
        return true;
    }
    if (initiallySignedOut === undefined) {
        initiallySignedOut = readInitialSignedOut();
    }
    return initiallySignedOut === true;
}

export function observeYtSignedOut(onChange: (signedOut: boolean) => void): () => void {
    subscribers.add(onChange);
    if (!sharedObserver) {
        lastKnownSignedOut = isYtSignedOut();
        sharedObserver = new MutationObserver(() => {
            if (!document.documentElement.hasAttribute(SIGNED_OUT_ATTRIBUTE)) {
                initiallySignedOut = false;
            }
            const signedOut = isYtSignedOut();
            if (signedOut === lastKnownSignedOut) return;
            lastKnownSignedOut = signedOut;
            for (const listener of Array.from(subscribers)) {
                try {
                    listener(signedOut);
                } catch {
                    // Isolate listener errors so other subscribers still receive updates.
                }
            }
        });
        sharedObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: [SIGNED_OUT_ATTRIBUTE]
        });
    }

    return () => {
        subscribers.delete(onChange);
        if (subscribers.size === 0 && sharedObserver) {
            sharedObserver.disconnect();
            sharedObserver = null;
            lastKnownSignedOut = undefined;
        }
    };
}
