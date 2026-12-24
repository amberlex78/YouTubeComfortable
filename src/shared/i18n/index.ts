import { en } from './en';
import {
    type BackupMessageKey,
    type BackupMessages,
    type DeckMessages,
    type LocaleMessages,
    type PopupMessageKey,
    type PopupMessages,
    uk
} from './uk';

export type {
    BackupMessageKey,
    BackupMessages,
    DeckMessages,
    LocaleMessages,
    PopupMessageKey,
    PopupMessages
};

export const LOCALES = Object.freeze({
    uk,
    en
});

export type SupportedLocale = keyof typeof LOCALES;

export const DEFAULT_LOCALE: SupportedLocale = 'uk';
export const FALLBACK_LOCALE: SupportedLocale = 'en';

export function isSupportedLocale(value: unknown): value is SupportedLocale {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOCALES, value);
}

export function isPopupMessageKey(key: string): key is PopupMessageKey {
    return Object.prototype.hasOwnProperty.call(uk.popup, key);
}

export function resolveLocale(rawLang: unknown): SupportedLocale {
    if (typeof rawLang !== 'string') {
        return DEFAULT_LOCALE;
    }

    const trimmed = rawLang.trim().toLowerCase();
    if (!trimmed) {
        return DEFAULT_LOCALE;
    }

    const primary = trimmed.split(/[-_]/)[0];
    return isSupportedLocale(primary) ? primary : FALLBACK_LOCALE;
}

export function getPopupMessages(locale: SupportedLocale): PopupMessages {
    return LOCALES[locale].popup;
}

export function getDeckMessages(locale: SupportedLocale): DeckMessages {
    return LOCALES[locale].deck;
}

export function getBackupMessages(locale: SupportedLocale): BackupMessages {
    return LOCALES[locale].backup;
}

export function formatMessage(
    template: string,
    params: Readonly<Record<string, string | number>>
): string {
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) =>
        Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match
    );
}

type PluralForms = Readonly<Record<'one' | 'few' | 'many' | 'other', string>>;

export function formatPluralMessage(
    locale: SupportedLocale,
    count: number,
    forms: PluralForms
): string {
    const category = new Intl.PluralRules(locale).select(count);
    const key = category === 'zero' || category === 'two' ? 'other' : category;
    return formatMessage(forms[key], { count });
}

export function formatGroupChannelCount(locale: SupportedLocale, count: number): string {
    const msg = getDeckMessages(locale);
    return formatPluralMessage(locale, count, {
        one: msg.groupChannelsCountOne,
        few: msg.groupChannelsCountFew,
        many: msg.groupChannelsCountMany,
        other: msg.groupChannelsCountOther
    });
}

export function formatBackupFeedCount(locale: SupportedLocale, count: number): string {
    const msg = getBackupMessages(locale);
    return formatPluralMessage(locale, count, {
        one: msg.feedsCountOne,
        few: msg.feedsCountFew,
        many: msg.feedsCountMany,
        other: msg.feedsCountOther
    });
}

export function formatBackupGroupCount(locale: SupportedLocale, count: number): string {
    const msg = getBackupMessages(locale);
    return formatPluralMessage(locale, count, {
        one: msg.groupsCountOne,
        few: msg.groupsCountFew,
        many: msg.groupsCountMany,
        other: msg.groupsCountOther
    });
}
