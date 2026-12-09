export const uk = Object.freeze({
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
});

export type PopupMessages = { readonly [K in keyof typeof uk]: string };
export type PopupMessageKey = keyof PopupMessages;
