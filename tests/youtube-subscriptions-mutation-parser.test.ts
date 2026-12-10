import { describe, expect, it } from 'vitest';
import {
    buildUnsubscribeRequestBody,
    isUnsubscribeConfirmed,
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

    describe('parseUnsubscribeResponse & isUnsubscribeConfirmed', () => {
        it('confirms realistic InnerTube updateSubscribeButtonAction with matching channelId and subscribed: false', () => {
            expect(parseUnsubscribeResponse(unsubscribeResponseFixture, 'UC_ALPHA_001')).toEqual({
                confirmed: true,
                loggedOut: false
            });
            expect(isUnsubscribeConfirmed(unsubscribeResponseFixture, 'UC_ALPHA_001')).toBe(true);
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

            expect(isUnsubscribeConfirmed(nestedPayload, 'UC_WIZ_99')).toBe(true);
        });

        it('rejects mismatched channelId, subscribed: true, loggedOut responses, and error payloads', () => {
            expect(isUnsubscribeConfirmed(unsubscribeResponseFixture, 'UC_OTHER_CHANNEL')).toBe(
                false
            );

            expect(
                isUnsubscribeConfirmed(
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
                )
            ).toBe(false);

            expect(
                isUnsubscribeConfirmed(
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
                )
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
                isUnsubscribeConfirmed(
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
                )
            ).toBe(false);

            expect(isUnsubscribeConfirmed({}, 'UC_ALPHA_001')).toBe(false);
            expect(isUnsubscribeConfirmed(null, 'UC_ALPHA_001')).toBe(false);
            expect(isUnsubscribeConfirmed(unsubscribeResponseFixture, '   ')).toBe(false);
        });
    });
});
