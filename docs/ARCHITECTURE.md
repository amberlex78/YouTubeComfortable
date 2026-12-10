# Архітектура та стійкість до змін YouTube — YouTube Comfortable

> **Призначення документа:** актуальний архітектурний довідник проєкту для розробника та AI-агентів у будь-яких наступних сесіях (нові фільтри, розвиток «Відеодеки», рефакторинг або адаптація до оновлень YouTube).

---

## 1. Модульні шари та напрямок залежностей

Проєкт побудований за принципом ізольованих шарів із односторонніми залежностями (нуль runtime-бібліотек, збірка через `esbuild` у два бандли: `content/content.js` та `popup/popup.js`):

```text
src/shared/          <── Базовий шар (типи, налаштування, версіоновані схеми та chrome.storage.local)
   ▲      ▲              НЕ знає нічого про DOM, CSS чи JSON-структури YouTube.
   │      │
   │   src/popup/    <── Спливаюче вікно налаштувань (працює виключно через src/shared/*).
   │
src/youtube/         <── Anti-Corruption Layer (УСЯ взаємодія з DOM, SPA, куками та InnerTube YouTube).
   ▲
   ├──────────────┐
src/content/   src/deck/  <── Продуктові фічі (фільтри сторінки та «Відеодека» у Shadow DOM).
                              НЕ містять захардкоджених тегів YouTube чи парсерів ytInitialData.
```

### Суворі межі між модулями
1. **`src/shared/`** не імпортує нічого з `youtube/`, `content/`, `deck/` чи `popup/`.
2. **`src/popup/`** працює виключно через `src/shared/*` (не імпортує `youtube/`, `content/` чи `deck/`).
3. **`src/youtube/`** імпортує лише доменні типи з `src/shared/types.ts` та внутрішні утиліти свого шару.
4. **`src/content/`** та **`src/deck/`** звертаються до елементів сторінки, теми, SPA-подій і даних YouTube **виключно** через `src/youtube/*` та не імпортують одне одного напряму (їх з'єднує лише точка входу `src/content/index.ts`).
5. **`src/deck/ui/*`** — чисті UI-компоненти Shadow DOM: отримують дані та колбеки через параметри й не імпортують `src/youtube/*` або `src/shared/storage.ts`.
6. **Чисті модулі для Node (`Vitest`, `environment: 'node'` без `jsdom`):**
   - `src/shared/types.ts`
   - `src/shared/i18n/*`
   - `src/shared/settings.ts`
   - `src/shared/storage-schema.ts`
   - `src/youtube/json-utils.ts`
   - `src/youtube/sapisid.ts`
   - `src/youtube/subscriptions-parser.ts`, `src/youtube/subscriptions-mutation-parser.ts`, `src/youtube/channel-videos-parser.ts` (та будь-які майбутні `src/youtube/*-parser.ts`)
   - `src/deck/deck-store.ts`
   У цих файлах **заборонено** імпортувати нечисті модулі та звертатися до `window`, `document`, `Element`, `HTMLElement`, `MutationObserver`, `localStorage`, `sessionStorage`, `fetch` або `chrome.*`.

### Автоматичний контроль архітектури (`tests/architecture.test.ts`)
Усі перелічені вище межі та інваріанти перевіряються **автоматично** під час кожного запуску `npm test`:
- відсутність runtime npm-залежностей у `package.json` і сторонніх імпортів у `src/`, а також мінімальні дозволи в `manifest.json` (`["storage"]` та `*://*.youtube.com/*`);
- односторонній напрямок імпортів між `shared/`, `popup/`, `youtube/`, `content/`, `deck/` і `deck/ui/`;
- відсутність браузерних/DOM/мережевих глобалів і нечистих імпортів у чистих Node-модулях;
- відсутність захардкоджених тегів і SPA-подій YouTube (`ytd-*`, `tp-yt-*`, `ytm-*`, `yt-*`), `ytInitialData`, `ytcfg` та `/youtubei/v1/` у `.ts`-файлах `src/content/` і `src/deck/`;
- інкапсуляція `chrome.storage` виключно всередині `src/shared/storage.ts` та заборона неключових викликів `storage.local.get(null)`;
- використання лише префікса `data-ytc-*` для `data-*` селекторів у `src/content/filters.css`.

Додатково `tsconfig.json` увімкнено з `strict: true`, `noUnusedLocals: true` та `noUnusedParameters: true`, щоб `npm run typecheck` одразу відловлював мертвий код і невикористані імпорти.

---

## 2. Карта стійкості до змін YouTube (де сильні місця і де ризики)

Оскільки YouTube не має публічного Extension API, розширення працює поверх живого DOM та внутрішніх відповідей YouTube. Архітектура спроєктована так, щоб мінімізувати поломки, а у разі змін YouTube — локалізувати виправлення в одному файлі.

### 🟢 Висока стійкість (низький ризик)
- **Внутрішній UI «Відеодеки» (`src/deck/ui/*`, `deck-shadow.css`):** повністю ізольований у **Shadow DOM** (`#yt-comfortable-page-host`). Глобальні стилі YouTube не впливають на верстку деки й навпаки. Від хост-сторінки потрібні лише контейнер `#page-manager` (fallback `#content`) і атрибут теми `html[dark]`.
- **Незалежність від мови інтерфейсу YouTube:** CSS-фільтри (`src/content/filters.css`) та селектори (`src/youtube/selectors.ts`) спираються на незмінні URL-маркери (`href="/feed/history"`, `href="/playlist?list=WL"`, `href="/reporthistory"`, `href^="/shorts/"`, `studio.youtube.com`), а не на локалізовані назви пунктів меню.
- **SPA-навігація та редірект Shorts (`src/youtube/spa.ts`, `content-controller.ts`):** події `yt-navigate-start` / `yt-navigate-finish` підстраховані стандартними `popstate` / `hashchange`. Редірект `/@channel/shorts` → `/videos` має двоступеневий guard у `sessionStorage` (`4000ms`), який перенаправляє в корінь каналу, якщо вкладки `/videos` на каналі не існує (захист від нескінченного циклу).
- **Гнучкий парсинг JSON (`collectFromTree`):** парсер не прив'язаний до крихкого шляху вкладеності (`tabs[0].tabRenderer.content...`), а рекурсивно обходить дерево й знаходить потрібні вузли на будь-якій глибині.

### 🟡 Зони підвищеної уваги (середній ризик — що може змінювати YouTube)
1. **Поступова міграція YouTube з Polymer на фреймворк Wiz:**
   - На живому YouTube одночасно співіснують старі Polymer-компоненти (`ytd-*` у DOM, `*Renderer` у JSON) та нові Wiz-компоненти (`yt-*-view-model` у DOM, `*ViewModel` / `lockupViewModel` у JSON), часто в межах A/B-тестів.
   - **Правило:** ніколи не видаляйте підтримку `*Renderer` / `ytd-*` заради `*ViewModel` (і навпаки) — підтримуйте обидва формати паралельно.
   - Коли YouTube переведе основне ліве меню з `ytd-guide-section-renderer` / `ytd-guide-entry-renderer` на Wiz-компоненти (як уже зробив для міні-попапу `yt-sheet-view-model`), достатньо додати нові селектори у `:is(...)` в `filters.css`, `deck-host.css` та масиви `YT_SELECTORS` у `src/youtube/selectors.ts`.
2. **Нові обгортки полиць Shorts у стрічках:**
   - Картки з посиланнями `href^="/shorts/"` ховаються автоматично, але якщо YouTube створить новий тег-контейнер полиці із заголовком поза посиланням, його слід додати до секції Shorts у `src/content/filters.css`.
3. **Авторизовані POST-запити InnerTube (`src/youtube/innertube-client.ts`):**
   - Перша сторінка `/feed/channels` завантажується простим same-origin `GET` HTML (дуже надійно). Пагінація `POST /youtubei/v1/browse` та відписка `POST /youtubei/v1/subscription/unsubscribe` використовують спільний POST-шлюз і вимагають `SAPISIDHASH` (`+ SAPISID1PHASH / SAPISID3PHASH`), `X-Goog-AuthUser`, `X-Goog-PageId` (критично для Brand-акаунтів) та `X-Goog-Visitor-Id`. Усі ці заголовки централізовані в `buildInnerTubeHeaders()`.
4. **Graceful Degradation (м'яка деградація):**
   - Жоден селектор чи мережевий запит не повинен кидати необроблених винятків, що ламають сторінку YouTube.
   - Будь-які автоматичні кліки в DOM (як-от розгортання секції «Ви») зобов'язані мати ліміт спроб і cooldown (`attempts < 5`, `>= 250ms`), а `MutationObserver` — дебаунс.
   - Якщо парсер даних отримує непорожню відповідь YouTube, з якої витягнуто `0` елементів без стандартних маркерів порожнього стану (`messageRenderer` / `feedNudgeRenderer`), сервіс має повертати прапорець `unrecognizedFormat: true` і показувати користувачу зрозуміле повідомлення українською.

---

## 3. Ключові інваріанти кодової бази

1. **Єдиний префікс `data-ytc-*` у DOM YouTube:**
   - Усі власні `data-*` атрибути, які розширення ставить на `<html>` або елементи YouTube (`data-ytc-hide-shorts`, `data-ytc-deck-page`, `data-ytc-nav`, `data-ytc-all-hidden` тощо), мають починатися з `data-ytc-`.
2. **Атомарне версіоноване сховище (`src/shared/storage-schema.ts`, `src/shared/storage.ts`):**
   - У `chrome.storage.local` зберігаються лише два кореневі ключі: `ytc_settings` та `ytc_deck` (кожен із `version: 1`).
   - Жодних викликів `chrome.storage.local.get(null)` або плоских розрізнених ключів.
   - Підписки `subscribeSettings` / `subscribeDeckState` читають нове значення напряму з `changes[key].newValue` за O(1).
   - Усі зміни стану записуються послідовно через атомарні черги мутацій (`updateSetting`, `updateLocale`, `mutateDeckState`), а тимчасові списки відео кешуються лише в пам'яті сесії й не роздувають `chrome.storage.local`.
3. **Ізоляція гарячих клавіш YouTube у власних полях вводу:**
   - Будь-який `<input>` або `<textarea>` всередині Shadow DOM розширення повинен викликати `event.stopPropagation()` на `keydown`, `keyup` і `keypress`, інакше під час набору тексту спрацьовуватимуть глобальні хоткеї плеєра YouTube (`/`, `f`, `k`, `m`, пробіл).

---

## 4. Практичні сценарії розширення (Playbooks)

### Сценарій А. Додати новий перемикач / CSS-фільтр інтерфейсу YouTube
1. Додати булеве поле в `ExtensionSettings` (`src/shared/types.ts`).
2. Задати значення за замовчуванням у `DEFAULT_SETTINGS` та camelCase-ключ з префіксом `ytc*` у `SETTING_TO_DATASET` (`src/shared/settings.ts`). Схема `storage-schema.ts` підхопить новий ключ автоматично.
3. Додати CSS-правило в `src/content/filters.css` на `html:not([data-ytc-...="off"])` або `html[data-ytc-...="off"]`, використовуючи URL/структурні селектори без прив'язки до мови інтерфейсу.
4. Додати `<input type="checkbox" class="setting-checkbox" data-setting="...">` із атрибутом `data-i18n="..."` у `src/popup/popup.html` та відповідні рядки в усіх словниках `src/shared/i18n/*.ts` (`popup.ts` та `tests/i18n.test.ts` підхоплять їх автоматично).
5. Оновити `tests/settings.test.ts`.

### Сценарій Б. Додати завантаження нових даних із YouTube (наприклад, відео / стрімів каналу)
1. Створити **чистий** парсер `src/youtube/<feature>-parser.ts` (без DOM і `fetch`, використовує лише чисті модулі `src/youtube/json-utils.ts` та `src/shared/types.ts` — `tests/architecture.test.ts` автоматично перевірить чистоту будь-якого `*-parser.ts`).
   - Закласти підтримку як класичних `*Renderer` (`videoRenderer`, `gridVideoRenderer`, `richItemRenderer`), так і нових Wiz `*ViewModel` (`lockupViewModel`, `shortsLockupViewModel`).
   - Додати функцію діагностики нерозпізнаного формату.
2. Покласти реальні зразки JSON/HTML YouTube у `tests/fixtures/` і покрити парсер unit-тестами в `tests/youtube-<feature>-parser.test.ts`.
3. Створити мережевий сервіс `src/youtube/<feature>-service.ts` поверх `postInnerTubeBrowse()` із `src/youtube/innertube-client.ts` (та same-origin `GET` за потреби) з кешуванням у межах сесії.

### Сценарій В. Розвивати «Відеодеку» (колонки, drag-and-drop, фільтри, вкладки)
1. Усю логіку трансформації стану `DeckState`, сортування та фільтрації реалізовувати як **чисті імутабельні функції** в `src/deck/deck-store.ts` і покривати тестами в `tests/deck-store.test.ts`.
2. Збереження й синхронізацію між вкладками підключати через `loadDeckState`, `mutateDeckState`, `subscribeDeckState` із `src/shared/storage.ts`.
3. Перед додаванням елементів перевірити наявні компоненти в `src/deck/ui/`. Вкладки «Канали» й «Групи» використовують `search-field.ts`, `sort-header.ts` і спільні класи `.deck-page-toolbar`, `.deck-table` та `.deck-control` у `deck-shadow.css`. Поле пошуку також використовує модальне вікно підписок. Логіку збереження координує `deck.ts`.

### Сценарій Г. Швидко полагодити розширення після оновлення YouTube
1. **Якщо зламався DOM-елемент або меню:** додати новий селектор першим або fallback-елементом у відповідний масив `YT_SELECTORS` (`src/youtube/selectors.ts`) та/або `:is(...)` у `filters.css` / `deck-host.css`, залишивши старий селектор для користувачів на старій гілці A/B-тесту YouTube.
2. **Якщо змінився JSON відповіді YouTube:** зберегти новий фрагмент відповіді у `tests/fixtures/`, розширити парсер у `src/youtube/*-parser.ts` і переконатися через `npm test`, що і старі, і нові фікстури проходять успішно.

---

## 5. Керування підписками у «Відеодеці»

`deck.ts` координує вкладки й передає дані та операції в `ui/channels-panel.ts`. Панель відповідає за таблицю з аватарками (спільний `ui/avatar.ts`), сортування й стани рядків. Чисте сортування знаходиться в `deck-store.ts`. Активність вкладок, видимість панелей і дій узгоджуються одним `syncTabs()`; перемикання не перемонтовує колонки.

`ui/confirmation-dialog.ts` — спільний діалог із переданими текстами й результатом підтвердження. Він ізолює фокус, робить сусідні елементи inert на час відкриття та повертає фокус після закриття.

`subscriptions-service.ts` володіє кешем і сповіщає споживачів через `subscribeSubscriptions`. Відписки виконуються послідовно, повторні операції одного каналу об'єднуються. Ревізія відкидає результати читання, розпочатого до мутації. Чистий `subscriptions-mutation-parser.ts` перевіряє `updateSubscribeButtonAction` із відповідним `channelId` та `subscribed: false`. Після підтвердження сервіс прибирає канал із кешу й повідомляє UI. Координатор `deck.ts` застосовує `removeChannelFromDeck` в одній операції `mutateDeckState`, яка прибирає колонку й членство каналу в усіх групах. Зміна синхронізується між відкритими Відеодеками. Помилка збереження стану Відеодеки повідомляється окремо від результату відписки. Відписка виконується одним POST із контекстом, отриманим під час завантаження списку; повторних читань і таймерів немає. HTTP POST для browse і відписки має спільну приватну реалізацію в `innertube-client.ts`. UI не має доступу до endpoint-ів або контексту авторизації.

## 6. Групи каналів

У `ytc_deck` групи зберігаються поряд із колонками. Для записів без поля `groups` схема повертає порожній масив. Назви нормалізуються, а членство зберігається як унікальні канонічні ідентифікатори каналів у кожній групі. Зворотний індекс для таблиці «Канали» будує чистий `deck-store.ts`.

`groups-panel.ts` використовує одну форму для створення й перейменування. Обидві операції перевіряють назву через `validateChannelGroupName` у `deck-store.ts`. Під час перейменування перевірка враховує лише назви інших груп. `renameChannelGroup` зберігає ID групи та її склад, тому вибраний за ID фільтр продовжує діяти після зміни назви.

`deck.ts` передає стан у панелі й модальне вікно. Обидва способи зміни складу групи застосовують ідемпотентну операцію `setChannelGroupMembership` до однієї пари «група, канал». Після помилки збереження UI відновлює фактичне членство. Лічильники груп використовують збережене членство, тому працюють до завантаження підписок.

Таблиця «Канали» застосовує фільтр групи перед пошуком за назвою. Скидання хрестиком змінює лише фільтр групи. Повідомлення про нуль збігів розташоване під шапкою таблиці, щоб фільтр лишався доступним.

`anchored-popover.ts` повторно знаходить кнопку після рендеру таблиці, передає координати прив'язки в CSS і при відкритті вибирає бік. Ширина, відступи й обмеження прокрутки попапа, а також розміри тегів задані в `deck-shadow.css`. Панель груп зберігає DOM рядків за ідентифікатором групи. Модальне вікно підписок і підтвердження використовують спільний `modal-focus.ts` для утримання й повернення фокуса та ізоляції клавіш.
