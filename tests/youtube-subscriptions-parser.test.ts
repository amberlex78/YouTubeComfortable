/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { SubscriptionChannel } from '../src/shared/types';
import { extractYtInitialData } from '../src/youtube/json-utils';
import {
    collectFromTree,
    isUnrecognizedSubscriptionsPayload,
    parseChannelRenderer,
    parseChannelViewModel
} from '../src/youtube/subscriptions-parser';
import subscriptionsTree from './fixtures/subscriptions-tree.json';
import subscriptionsViewModel from './fixtures/subscriptions-viewmodel.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const feedChannelsHtml = readFileSync(
    path.join(__dirname, 'fixtures', 'feed-channels.html'),
    'utf8'
);

describe('youtube/subscriptions-parser', () => {
    describe('Polymer *ChannelRenderer support', () => {
        it('collects channels from HTML initialData and Polymer tree fixtures with deduplication', () => {
            const htmlData = extractYtInitialData(feedChannelsHtml)!;
            const htmlMap = new Map<string, SubscriptionChannel>();
            collectFromTree(htmlData, htmlMap, []);

            expect(htmlMap.get('UC_TEST_1')).toEqual({
                id: 'UC_TEST_1',
                channelId: 'UC_TEST_1',
                title: 'Перший Канал',
                handle: '@first_channel',
                subscribers: '120 тис. підписників',
                avatar: 'https://yt3.ggpht.com/ytc/first_176.jpg',
                url: 'https://www.youtube.com/@first_channel'
            });

            const treeMap = new Map<string, SubscriptionChannel>();
            const tokens: string[] = [];
            collectFromTree(subscriptionsTree, treeMap, tokens);

            expect(Array.from(treeMap.keys())).toEqual([
                'UC_ALPHA_001',
                'UC_BETA_002',
                'UC_GAMMA_003'
            ]);
            expect(treeMap.get('UC_ALPHA_001')).toEqual({
                id: 'UC_ALPHA_001',
                channelId: 'UC_ALPHA_001',
                title: 'Alpha Tech',
                handle: '@alphatech',
                subscribers: '250 тис. підписників',
                avatar: 'https://yt3.ggpht.com/alpha-88.png',
                url: 'https://www.youtube.com/@alphatech'
            });
            expect(treeMap.get('UC_BETA_002')?.handle).toBe('@бета');
            expect(treeMap.get('UC_GAMMA_003')?.handle).toBe('@gammalive');
            expect(tokens).toEqual(['CONT_TOKEN_PAGE_2', 'CONT_TOKEN_EXECUTOR_3']);
        });

        it('extracts legacy nextContinuationData tokens and ignores empty renderers', () => {
            const channelsMap = new Map<string, SubscriptionChannel>();
            const tokens: string[] = [];

            collectFromTree(
                {
                    continuations: [{ nextContinuationData: { continuation: 'LEGACY_TOKEN' } }],
                    channelRenderer: {}
                },
                channelsMap,
                tokens
            );

            expect(channelsMap.size).toBe(0);
            expect(tokens).toEqual(['LEGACY_TOKEN']);
            expect(parseChannelRenderer(null)).toBeNull();
        });
    });

    describe('Wiz *ViewModel support', () => {
        it('collects lockupViewModel (LOCKUP_CONTENT_TYPE_CHANNEL) and listItemViewModel while ignoring video lockups', () => {
            const channelsMap = new Map<string, SubscriptionChannel>();
            const tokens: string[] = [];

            collectFromTree(subscriptionsViewModel, channelsMap, tokens);

            expect(Array.from(channelsMap.keys())).toEqual([
                'UC_VM_LOCKUP_01',
                'UC_VM_LIST_02'
            ]);

            expect(channelsMap.get('UC_VM_LOCKUP_01')).toEqual({
                id: 'UC_VM_LOCKUP_01',
                channelId: 'UC_VM_LOCKUP_01',
                title: 'Wiz Tech Україна',
                handle: '@wiz_tech_ua',
                subscribers: '540 тис. підписників',
                avatar: 'https://yt3.ggpht.com/vm1-176.jpg',
                url: 'https://www.youtube.com/@wiz_tech_ua'
            });

            expect(channelsMap.get('UC_VM_LIST_02')).toEqual({
                id: 'UC_VM_LIST_02',
                channelId: 'UC_VM_LIST_02',
                title: 'Кодер UA',
                handle: '@кодер',
                subscribers: '88 тис. підписників',
                avatar: 'https://yt3.ggpht.com/koder-96.png',
                url: 'https://www.youtube.com/@%D0%BA%D0%BE%D0%B4%D0%B5%D1%80'
            });

            expect(channelsMap.has('UC_VIDEO_AUTHOR_IGNORE')).toBe(false);
            expect(tokens).toEqual(['VM_CONT_TOKEN_NEXT']);
        });

        it('rejects non-channel ViewModels and bare avatar nodes without title', () => {
            expect(parseChannelViewModel(null)).toBeNull();
            expect(
                parseChannelViewModel({
                    contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
                    contentId: 'UC_FAKE',
                    title: { content: 'Playlist' }
                })
            ).toBeNull();
            expect(
                parseChannelViewModel({
                    // Missing title on non-lockup object (e.g. standalone avatarViewModel)
                    rendererContext: {
                        commandContext: {
                            onTap: {
                                innertubeCommand: {
                                    browseEndpoint: { browseId: 'UC_BARE_AVATAR' }
                                }
                            }
                        }
                    }
                })
            ).toBeNull();
        });
    });

    describe('unsubscribeEndpoint params extraction', () => {
        it('extracts unsubscribe params from Polymer confirmDialogRenderer and Wiz ViewModel trees without leaking into SubscriptionChannel', () => {
            const payload = {
                contents: [
                    {
                        channelRenderer: {
                            channelId: 'UC_POLYMER_UNSUB',
                            title: { simpleText: 'Polymer Канал' },
                            subscribeButton: {
                                subscribeButtonRenderer: {
                                    onUnsubscribeEndpoints: [
                                        {
                                            signalServiceEndpoint: {
                                                actions: [
                                                    {
                                                        openPopupAction: {
                                                            popup: {
                                                                confirmDialogRenderer: {
                                                                    confirmButton: {
                                                                        buttonRenderer: {
                                                                            serviceEndpoint: {
                                                                                unsubscribeEndpoint: {
                                                                                    channelIds: [
                                                                                        'UC_POLYMER_UNSUB'
                                                                                    ],
                                                                                    params: 'CgIIAhgA_POLYMER'
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                ]
                                            }
                                        }
                                    ]
                                }
                            }
                        }
                    },
                    {
                        richItemRenderer: {
                            content: {
                                lockupViewModel: {
                                    contentId: 'UC_WIZ_UNSUB',
                                    contentType: 'LOCKUP_CONTENT_TYPE_CHANNEL',
                                    metadata: {
                                        lockupMetadataViewModel: {
                                            title: { content: 'Wiz Канал' },
                                            subscribeButton: {
                                                subscribeButtonViewModel: {
                                                    onUnsubscribeCommand: {
                                                        unsubscribeEndpoint: {
                                                            params: 'CgIIBxgA_WIZ'
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            },
                            siblingAction: {
                                unsubscribeEndpoint: {
                                    channelIds: ['UC_SIBLING_UNSUB'],
                                    params: 'CgII sibling '
                                }
                            }
                        }
                    }
                ]
            };

            const channelsMap = new Map<string, SubscriptionChannel>();
            const unsubscribeParams = new Map<string, string>();
            collectFromTree(payload, channelsMap, [], undefined, unsubscribeParams);

            expect(unsubscribeParams.get('UC_POLYMER_UNSUB')).toBe('CgIIAhgA_POLYMER');
            expect(unsubscribeParams.get('UC_WIZ_UNSUB')).toBe('CgIIBxgA_WIZ');
            expect(unsubscribeParams.get('UC_SIBLING_UNSUB')).toBe('CgII sibling');

            for (const ch of channelsMap.values()) {
                expect(Object.keys(ch).sort()).toEqual([
                    'avatar',
                    'channelId',
                    'handle',
                    'id',
                    'subscribers',
                    'title',
                    'url'
                ]);
            }
        });
    });

    describe('isUnrecognizedSubscriptionsPayload', () => {
        it('returns false when logged out, when channels exist, or when contents is empty', () => {
            const unknownTree = {
                contents: {
                    twoColumnBrowseResultsRenderer: {
                        tabs: [{ experimentalUnknownWidget: { foo: 'bar' } }]
                    }
                }
            };

            expect(isUnrecognizedSubscriptionsPayload(unknownTree, true, 0)).toBe(false);
            expect(isUnrecognizedSubscriptionsPayload(unknownTree, false, 3)).toBe(false);
            expect(isUnrecognizedSubscriptionsPayload({}, false, 0)).toBe(false);
            expect(isUnrecognizedSubscriptionsPayload({ contents: {} }, false, 0)).toBe(false);
        });

        it('returns false for legitimate empty-list payloads (messageRenderer / promoRenderer / feedNudgeRenderer)', () => {
            expect(
                isUnrecognizedSubscriptionsPayload(
                    {
                        contents: {
                            sectionListRenderer: {
                                contents: [{ messageRenderer: { text: { simpleText: 'Порожньо' } } }]
                            }
                        }
                    },
                    false,
                    0
                )
            ).toBe(false);

            expect(
                isUnrecognizedSubscriptionsPayload(
                    {
                        contents: {
                            richGridRenderer: {
                                contents: [{ feedNudgeRenderer: { title: 'Немає підписок' } }]
                            }
                        }
                    },
                    false,
                    0
                )
            ).toBe(false);

            expect(
                isUnrecognizedSubscriptionsPayload(
                    {
                        contents: {
                            promoRenderer: { promoId: 'empty_subs' }
                        }
                    },
                    false,
                    0
                )
            ).toBe(false);
        });

        it('returns true when logged in, 0 channels parsed, non-empty contents, and no empty-state markers', () => {
            expect(
                isUnrecognizedSubscriptionsPayload(
                    {
                        contents: {
                            twoColumnBrowseResultsRenderer: {
                                tabs: [
                                    {
                                        futureChannelCard2028: {
                                            unknownField: 'UC_NEW_SCHEMA'
                                        }
                                    }
                                ]
                            }
                        }
                    },
                    false,
                    0
                )
            ).toBe(true);
        });
    });
});
