import { describe, expect, it } from 'vitest';
import {
    buildUnsubscribeRequestBody,
    parseUnsubscribeResponse
} from '../src/youtube/subscriptions-mutation-parser';
import unsubscribeResponseFixture from './fixtures/unsubscribe-response.json';

describe('youtube/subscriptions-mutation-parser', () => {
    describe('buildUnsubscribeRequestBody', () => {
        it('builds clean InnerTube unsubscribe body with and without params', () => {
            expect(buildUnsubscribeRequestBody('  UC_ALPHA_001  ', '  CgIIAhgA  ')).toEqual({
                channelIds: ['UC_ALPHA_001'],
                params: 'CgIIAhgA'
            });

            expect(buildUnsubscribeRequestBody('UC_ALPHA_001', '   ')).toEqual({
                channelIds: ['UC_ALPHA_001']
            });

            expect(buildUnsubscribeRequestBody('UC_ALPHA_001')).toEqual({
                channelIds: ['UC_ALPHA_001']
            });

            expect(buildUnsubscribeRequestBody('   ', 'CgIIAhgA')).toBeNull();
        });
    });

    describe('parseUnsubscribeResponse', () => {
        it('confirms realistic InnerTube updateSubscribeButtonAction with matching channelId and subscribed: false', () => {
            expect(parseUnsubscribeResponse(unsubscribeResponseFixture, 'UC_ALPHA_001')).toEqual({
                confirmed: true,
                loggedOut: false
            });
        });

        it('confirms nested commandExecutorCommand updateSubscribeButtonAction nodes', () => {
            const nestedPayload = {
                onResponseReceivedActions: [
                    {
                        commandExecutorCommand: {
                            commands: [
                                {
                                    updateSubscribeButtonAction: {
                                        channelId: 'UC_WIZ_99',
                                        subscribed: false
                                    }
                                }
                            ]
                        }
                    }
                ]
            };

            expect(parseUnsubscribeResponse(nestedPayload, 'UC_WIZ_99')).toEqual({
                confirmed: true,
                loggedOut: false
            });
        });

        it('rejects mismatched channelId, subscribed: true, loggedOut responses, and error payloads', () => {
            expect(parseUnsubscribeResponse(unsubscribeResponseFixture, 'UC_OTHER_CHANNEL').confirmed).toBe(
                false
            );

            expect(
                parseUnsubscribeResponse(
                    {
                        actions: [
                            {
                                updateSubscribeButtonAction: {
                                    channelId: 'UC_ALPHA_001',
                                    subscribed: true
                                }
                            }
                        ]
                    },
                    'UC_ALPHA_001'
                ).confirmed
            ).toBe(false);

            expect(
                parseUnsubscribeResponse(
                    {
                        actions: [
                            {
                                updateSubscribeButtonAction: {
                                    channelId: 'UC_ALPHA_001',
                                    subscribed: false
                                }
                            },
                            {
                                updateSubscribeButtonAction: {
                                    channelId: 'UC_ALPHA_001',
                                    subscribed: true
                                }
                            }
                        ]
                    },
                    'UC_ALPHA_001'
                ).confirmed
            ).toBe(false);

            expect(
                parseUnsubscribeResponse(
                    {
                        responseContext: {
                            mainAppWebResponseContext: {
                                loggedOut: true
                            }
                        }
                    },
                    'UC_ALPHA_001'
                )
            ).toEqual({
                confirmed: false,
                loggedOut: true
            });

            expect(
                parseUnsubscribeResponse(
                    {
                        error: { code: 403, message: 'Forbidden' },
                        actions: [
                            {
                                updateSubscribeButtonAction: {
                                    channelId: 'UC_ALPHA_001',
                                    subscribed: false
                                }
                            }
                        ]
                    },
                    'UC_ALPHA_001'
                ).confirmed
            ).toBe(false);

            expect(parseUnsubscribeResponse({}, 'UC_ALPHA_001').confirmed).toBe(false);
            expect(parseUnsubscribeResponse(null, 'UC_ALPHA_001').confirmed).toBe(false);
            expect(parseUnsubscribeResponse(unsubscribeResponseFixture, '   ').confirmed).toBe(false);
        });
    });
});
