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
        tabsAriaLabel: 'Розділи Відеодеки',
        tabLabel: 'Стрічки каналів',
        tabChannelsLabel: 'Канали',
        addChannel: '+ Додати канал',
        refreshAllAria: 'Оновити всі колонки',
        close: 'Закрити',
        cancel: 'Скасувати',
        emptyHint: 'Оберіть канал, щоб бачити стрічку нових відео.',
        channelAlreadyAdded: 'Канал уже додано',
        moveLeftAria: 'Перемістити колонку вліво',
        moveRightAria: 'Перемістити колонку вправо',
        refreshColumnAria: 'Оновити відео каналу',
        removeColumnAria: 'Видалити колонку',
        loadMore: 'Завантажити ще',
        loadingMore: 'Завантаження...',
        noVideos: 'На каналі ще немає відео.',
        columnLoadError: 'Не вдалося завантажити відео.',
        columnUnrecognizedFormat: 'Не вдалося розпізнати формат відео каналу.',
        contextInvalidated: 'Розширення оновлено. Оновіть сторінку (F5).',
        modalTitle: 'Ваші підписки',
        refreshSubsAria: 'Оновити список підписок',
        refreshSubsButton: 'Оновити',
        searchPlaceholder: 'Пошук за назвою каналу...',
        clearSearchAria: 'Очистити пошук',
        loadingSubs: 'Завантаження підписок...',
        loadingSubsProgress: 'Завантаження підписок... ({count})',
        retry: 'Спробувати ще раз',
        subscriptionsCountTotal: 'Підписок: {total}',
        subscriptionsCountFiltered: 'Показано {shown} з {total}',
        countFiltered: '{shown} з {total}',
        columnTitleHeader: 'Назва',
        columnActionsHeader: 'Дії',
        unsubscribeButton: 'Відписатися',
        unsubscribingButton: 'Відписка...',
        unsubscribeAria: 'Відписатися від каналу {title}',
        unsubscribeConfirmTitle: 'Відписатися від каналу?',
        unsubscribeConfirmMessage: 'Ви дійсно хочете відписатися від каналу «{title}»?',
        unsubscribeConfirmAction: 'Відписатися',
        unsubscribeError:
            'Не вдалося підтвердити відписку від каналу «{title}». Оновіть список або спробуйте ще раз.',
        columnRemoveSaveError:
            'Відписку виконано, але не вдалося оновити збережені стрічки каналів.',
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
