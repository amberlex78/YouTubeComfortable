/// <reference types="node" />
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildSapisidAuthorizationHeader } from '../src/youtube/sapisid';

async function nodeSha1Hex(input: string): Promise<string> {
    return createHash('sha1').update(input, 'utf8').digest('hex');
}

describe('youtube/sapisid', () => {
    const ORIGIN = 'https://www.youtube.com';
    const TS = 1765180000;

    it('returns empty string when no SAPISID cookies or no origin are present', async () => {
        expect(await buildSapisidAuthorizationHeader({}, ORIGIN, TS, nodeSha1Hex)).toBe('');
        expect(
            await buildSapisidAuthorizationHeader(
                { sapisid: '   ', sapisid1p: '', sapisid3p: '' },
                ORIGIN,
                TS,
                nodeSha1Hex
            )
        ).toBe('');
        expect(
            await buildSapisidAuthorizationHeader(
                { sapisid: 'TOKEN_MAIN' },
                '   ',
                TS,
                nodeSha1Hex
            )
        ).toBe('');
    });

    it('builds SAPISIDHASH alone when only SAPISID cookie is provided', async () => {
        const expectedHash = await nodeSha1Hex(`${TS} TOKEN_MAIN ${ORIGIN}`);
        const header = await buildSapisidAuthorizationHeader(
            { sapisid: 'TOKEN_MAIN' },
            ORIGIN,
            TS,
            nodeSha1Hex
        );

        expect(header).toBe(`SAPISIDHASH ${TS}_${expectedHash}`);
    });

    it('combines SAPISIDHASH, SAPISID1PHASH, and SAPISID3PHASH when all 3 cookies exist', async () => {
        const hMain = await nodeSha1Hex(`${TS} TOK_0 ${ORIGIN}`);
        const h1p = await nodeSha1Hex(`${TS} TOK_1P ${ORIGIN}`);
        const h3p = await nodeSha1Hex(`${TS} TOK_3P ${ORIGIN}`);

        const header = await buildSapisidAuthorizationHeader(
            {
                sapisid: 'TOK_0',
                sapisid1p: 'TOK_1P',
                sapisid3p: 'TOK_3P'
            },
            ORIGIN,
            TS,
            nodeSha1Hex
        );

        expect(header).toBe(
            `SAPISIDHASH ${TS}_${hMain} SAPISID1PHASH ${TS}_${h1p} SAPISID3PHASH ${TS}_${h3p}`
        );
    });

    it('falls back to 3P or 1P token for SAPISIDHASH when primary SAPISID cookie is absent', async () => {
        const h3p = await nodeSha1Hex(`${TS} ONLY_3P ${ORIGIN}`);
        const from3p = await buildSapisidAuthorizationHeader(
            { sapisid3p: 'ONLY_3P' },
            ORIGIN,
            TS,
            nodeSha1Hex
        );
        expect(from3p).toBe(`SAPISIDHASH ${TS}_${h3p} SAPISID3PHASH ${TS}_${h3p}`);

        const h1p = await nodeSha1Hex(`${TS} ONLY_1P ${ORIGIN}`);
        const from1p = await buildSapisidAuthorizationHeader(
            { sapisid1p: 'ONLY_1P' },
            ORIGIN,
            TS,
            nodeSha1Hex
        );
        expect(from1p).toBe(`SAPISIDHASH ${TS}_${h1p} SAPISID1PHASH ${TS}_${h1p}`);
    });
});
