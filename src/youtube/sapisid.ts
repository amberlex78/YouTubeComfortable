export interface SapisidCookies {
    sapisid?: string;
    sapisid1p?: string;
    sapisid3p?: string;
}

export async function buildSapisidAuthorizationHeader(
    cookies: SapisidCookies,
    origin: string,
    timestampSec: number,
    sha1Hex: (input: string) => Promise<string>
): Promise<string> {
    const cleanOrigin = origin.trim();
    if (!cleanOrigin) {
        return '';
    }

    const sapisid = cookies.sapisid?.trim() || '';
    const sapisid1p = cookies.sapisid1p?.trim() || '';
    const sapisid3p = cookies.sapisid3p?.trim() || '';

    const primaryToken = sapisid || sapisid3p || sapisid1p;
    if (!primaryToken) {
        return '';
    }

    const digestCache = new Map<string, Promise<string>>();
    const computeTokenHash = (token: string): Promise<string> => {
        let cached = digestCache.get(token);
        if (!cached) {
            cached = sha1Hex(`${timestampSec} ${token} ${cleanOrigin}`);
            digestCache.set(token, cached);
        }
        return cached;
    };

    const parts: string[] = [
        `SAPISIDHASH ${timestampSec}_${await computeTokenHash(primaryToken)}`
    ];

    if (sapisid1p) {
        parts.push(`SAPISID1PHASH ${timestampSec}_${await computeTokenHash(sapisid1p)}`);
    }

    if (sapisid3p) {
        parts.push(`SAPISID3PHASH ${timestampSec}_${await computeTokenHash(sapisid3p)}`);
    }

    return parts.join(' ');
}
