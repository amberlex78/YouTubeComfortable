export const uk = Object.freeze({
    popup: Object.freeze({
        tabsAriaLabel: 'Розділи розширення',
        tabFilters: 'Фільтри',
        tabYou: 'Ви',
        sectionHideBlocks: 'Приховувати блоки',
        hidePageHeaderBanner: 'Банер каналу',
        hideShorts: 'YouTube Shorts',
        hideExplore: 'Що нового',
        hideMoreFromYt: 'Більше з YouTube',
        hideReportHistory: 'Історія скарг',
        hideFooterInfo: 'Інформація',
        sectionShowInMenu: 'Показувати в меню',
        showYouChannel: 'Ваш канал',
        showYouPlaylists: 'Списки відтворення',
        showYouWatchLater: 'Переглянути пізніше',
        showYouVideos: 'Ваші відео',
        showYouDownloads: 'Завантаження',
        showYouCourses: 'Курси'
    }),
    deck: Object.freeze({
        navLabel: 'Відеодека',
        tabLabel: 'Стрічки каналів',
        addChannel: '+ Додати канал',
        close: 'Закрити',
        emptyHint: 'Оберіть канал, щоб бачити стрічку нових відео.',
        modalTitle: 'Ваші підписки',
        refreshSubsAria: 'Оновити список підписок',
        searchPlaceholder: 'Пошук за назвою каналу...',
        clearSearchAria: 'Очистити пошук',
        loadingSubs: 'Завантаження підписок...',
        loadingSubsProgress: 'Завантаження підписок... ({count})',
        retry: 'Спробувати ще раз',
        countFiltered: '{shown} з {total}',
        noSearchResults: 'За запитом «{query}» каналів не знайдено.',
        noSubscriptions: 'Не знайдено підписок. Переконайтеся, що ви увійшли в акаунт YouTube.',
        loggedOut: 'Ви не увійшли в акаунт YouTube. Увійдіть, щоб переглянути свої підписки.',
        unrecognizedFormat:
            'Не вдалося розпізнати формат списку підписок YouTube. Спробуйте оновити сторінку або перевірте оновлення розширення.',
        loadError:
            'Не вдалося завантажити список підписок. Перевірте підключення або спробуйте ще раз.'
    })
});

export type PopupMessages = { readonly [K in keyof typeof uk.popup]: string };
export type PopupMessageKey = keyof PopupMessages;

export type DeckMessages = { readonly [K in keyof typeof uk.deck]: string };
export type DeckMessageKey = keyof DeckMessages;

export interface LocaleMessages {
    readonly popup: PopupMessages;
    readonly deck: DeckMessages;
}
