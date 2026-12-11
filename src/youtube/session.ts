import { extractYtCfg } from './json-utils';

export const SIGNED_OUT_ATTRIBUTE = 'yt-signed-out';
let initiallySignedOut: boolean | undefined;

function readInitialSignedOut(): boolean {
    for (const script of Array.from(document.scripts).reverse()) {
        const source = script.text;
        if (!source.includes('"LOGGED_IN"')) continue;

        const { LOGGED_IN } = extractYtCfg(source);
        if (typeof LOGGED_IN === 'boolean') return !LOGGED_IN;
    }
    return false;
}

export function isYtSignedOut(): boolean {
    initiallySignedOut ??= readInitialSignedOut();
    return initiallySignedOut || document.documentElement.hasAttribute(SIGNED_OUT_ATTRIBUTE);
}

export function observeYtSignedOut(onChange: (signedOut: boolean) => void): void {
    let previous = isYtSignedOut();
    const observer = new MutationObserver(() => {
        const signedOut = isYtSignedOut();
        if (signedOut === previous) return;
        previous = signedOut;
        onChange(signedOut);
    });
    observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: [SIGNED_OUT_ATTRIBUTE]
    });
}
