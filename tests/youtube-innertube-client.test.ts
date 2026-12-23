import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchYouTubeInitialPage, postInnerTubeBrowse } from '../src/youtube/innertube-client';

const origin = 'https://www.youtube.com';

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

describe('innertube-client resilience', () => {
    it('returns an error result instead of throwing when response.text() rejects', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: () => Promise.reject(new Error('stream aborted'))
        }));

        const result = await fetchYouTubeInitialPage(`${origin}/feed/channels`);
        expect(result).toEqual({ ok: false, errorMessage: 'stream aborted' });
    });

    it('aborts stalled fetchYouTubeInitialPage requests on timeout', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        })));

        const pending = fetchYouTubeInitialPage(`${origin}/feed/channels`);
        await vi.advanceTimersByTimeAsync(15_000);
        await expect(pending).resolves.toEqual({ ok: false, errorMessage: 'Aborted' });
    });

    it('returns null instead of throwing when SAPISID header signing fails', async () => {
        vi.stubGlobal('document', { cookie: 'SAPISID=test-cookie' });
        vi.stubGlobal('window', {
            location: { origin },
            crypto: {
                subtle: {
                    digest: vi.fn().mockRejectedValue(new Error('crypto unavailable'))
                }
            }
        });
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const result = await postInnerTubeBrowse(
            { continuation: 'tok' },
            {
                INNERTUBE_API_KEY: 'key',
                INNERTUBE_CONTEXT: { client: { clientVersion: '2.20250101.00.00' } }
            }
        );

        expect(result).toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
