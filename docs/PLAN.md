# План розвитку та міграції проєкту — YouTube Comfortable

> **Призначення цього документа:** опорний технічний план для наступної робочої сесії. Фіксує поточний стан розширення **YouTube Comfortable** (v1.4.0), детальне завдання на переведення проєкту на **TypeScript + esbuild + Vitest**, а також дорожню карту подальшого розвитку розділу **«Відеодека»**.

---

## 1. Що вже реалізовано (поточний стан)

Проєкт — браузерне розширення **Manifest V3** для Chrome / Chromium та Firefox (`gecko`, версія 121+), написане на чистому JavaScript і CSS без системи збірки.

### Поточна структура файлів
```text
YouTube-Shorts-Blocker-master/
├── manifest.json                 # Конфігурація MV3 (Chrome + Firefox)
├── README.md                     # Документація українською мовою
├── LICENSE                       # Ліцензія
├── icons/                        # Іконки 16/32/48/128 + дизайн-варіанти (variant-*)
├── docs/
│   └── PLAN.md                   # Цей план
└── src/
    ├── shared/
    │   └── settings.js           # DEFAULT_SETTINGS, SETTING_TO_DATASET, resolveSettings()
    ├── content/
    │   ├── content.js            # Застосування data-* на <html>, редірект /@канал/shorts -> /videos, розгортання секції «Ви», syncGuideSections()
    │   └── filters.css           # CSS-правила приховування Shorts, блоків бічного меню та пунктів секції «Ви»
    ├── deck/
    │   ├── deck-host.css         # Стилі пункту «Відеодека» у меню YouTube, хоста #yt-comfortable-page-host та обмеження висоти #frosted-glass
    │   ├── deck-styles.js        # Рядок CSS-стилів для ізольованого Shadow DOM сторінки «Відеодека» та модального вікна
    │   ├── subscriptions.js      # Same-origin завантаження та парсинг підписок із /feed/channels + InnerTube пагінація (/youtubei/v1/browse) + SAPISIDHASH
    │   └── deck.js               # Логіка пункту «Відеодека», вбудованої сторінки «Стрічки каналів» (Shadow DOM) і модального вікна «Ваші підписки» з пошуком
    └── popup/
        ├── popup.html            # Розмітка попапа з вкладками «Налаштування» та «Ви»
        ├── popup.css             # Стилі попапа і перемикачів
        └── popup.js              # Збереження та синхронізація налаштувань із chrome.storage.local
```

### Поточні обмеження, які вирішує міграція
1. **Обмін між файлами через `window`:** модулі передають дані через глобальні властивості `window.YTComfortableSettings`, `window.YTComfortableDeckStyles`, `window.YTComfortableSubscriptions`, `window.YTComfortableSyncGuideSections` і залежать від суворого порядку підключення в `manifest.json` та `popup.html`.
2. **Відсутність статичної типізації:** немає контрактів для об'єктів `chrome.storage.local`, каналів підписок, відповідей YouTube InnerTube та майбутнього стану колонок «Відеодеки».
3. **Відсутність тестів:** складний парсер `ytInitialData` / `ytcfg` / `channelRenderer` у `subscriptions.js` та логіка нормалізації налаштувань у `settings.js` не покриті автоматичними перевірками.
4. **Відсутність `.gitignore` та відокремленої папки збірки `dist/`:** у корені лежать і вихідні файли, і робочі дизайн-варіанти іконок (`icons/variant-*`, `*.svg`).

---

## 2. Ціль наступної сесії: перехід на TypeScript + esbuild + Vitest

Перевести поточну кодову базу на **TypeScript + esbuild + Vitest** зі **збереженням 100% поточного функціоналу та верстки без регресій**, заклавши чисту модульну основу під розробку колонок «Відеодеки».

### 2.1. Ініціалізація інструментів та конфігурації
1. Створити **`.gitignore`**:
   - `node_modules/`
   - `dist/`
   - `coverage/`
   - `*.tsbuildinfo`
2. Створити **`package.json`** із мінімумом dev-залежностей (нуль runtime-залежностей):
   - `typescript`
   - `esbuild`
   - `vitest`
   - `@types/chrome`
   - `@types/node` (для скрипту збірки `scripts/build.mjs`)
3. Додати npm-скрипти в `package.json`:
   - `"build"` — повна чиста збірка проєкту в папку `dist/`
   - `"watch"` — режим розробки (`esbuild --watch` + автоматичне копіювання змінених статичних файлів у `dist/`)
   - `"typecheck"` — сувора перевірка типів `tsc --noEmit`
   - `"test"` — одноразовий запуск тестів `vitest run`
   - `"test:watch"` — інтерактивний запуск `vitest`
4. Налаштувати **`tsconfig.json`**:
   - `"strict": true`, `"target": "ES2022"`, `"module": "ESNext"`, `"moduleResolution": "Bundler"`, `"lib": ["ES2022", "DOM", "DOM.Iterable"]`, `"types": ["chrome"]`, `"noEmit": true`.
5. Налаштувати **`vitest.config.ts`** (середовище `node` за замовчуванням для чистих парсерів і логіки; без важких E2E-браузерів).

### 2.2. Цільова структура проєкту після міграції
```text
YouTube-Shorts-Blocker-master/
├── .gitignore
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── manifest.json                 # Шаблон маніфесту з шляхами для зібраного пакета (або генерація в dist/manifest.json)
├── scripts/
│   └── build.mjs                 # Легкий скрипт esbuild (build + watch + копіювання статики в dist/)
├── src/
│   ├── shared/
│   │   ├── types.ts              # Спільні інтерфейси: ExtensionSettings, SubscriptionChannel, FetchSubscriptionsResult (+ базові заготовки під майбутні колонки)
│   │   └── settings.ts           # DEFAULT_SETTINGS, SETTING_TO_DATASET, resolveSettings()
│   ├── content/
│   │   ├── index.ts              # Єдина точка входу content script (ініціалізує фільтри/меню та Відеодеку)
│   │   ├── guide-And-filters.ts  # Або content-controller.ts: застосування налаштувань, редірект Shorts-вкладок, expandYouSection(), syncGuideSections()
│   │   └── filters.css           # CSS-фільтри YouTube
│   ├── deck/
│   │   ├── deck-host.css         # Хост-стилі пункту «Відеодека» та сторінки
│   │   ├── deck-styles.ts        # Експорт рядка стилів Shadow DOM (DECK_SHADOW_STYLES)
│   │   ├── subscriptions-parser.ts # Чисті функції парсингу HTML/JSON YouTube (без fetch/window/DOM — ідеально для Vitest)
│   │   ├── subscriptions-api.ts  # Мережеві запити /feed/channels, InnerTube continuation, SAPISIDHASH, кешування
│   │   └── deck.ts               # UI та події «Відеодеки» («Стрічки каналів») і модалки підписок
│   └── popup/
│       ├── popup.html            # Підключає один зібраний скрипт popup.js і popup.css
│       ├── popup.css             # Стилі попапа
│       └── popup.ts              # Логіка попапа з імпортом resolveSettings із ../shared/settings
├── tests/
│   ├── fixtures/                 # Мінімізовані JSON/HTML-фікстури відповідей YouTube
│   ├── settings.test.ts          # Тести нормалізації та зворотної сумісності налаштувань
│   └── subscriptions-parser.test.ts # Тести парсингу підписок, токенів пагінації та допоміжних утиліт
└── dist/                         # Готове розширення для завантаження в Chrome / Firefox (створюється автоматично)
    ├── manifest.json
    ├── icons/                    # Тільки робочі icon16.png, icon32.png, icon48.png, icon128.png
    ├── content/
    │   ├── content.js
    │   ├── filters.css
    │   └── deck-host.css
    └── popup/
        ├── popup.html
        ├── popup.css
        └── popup.js
```

### 2.3. Деталі рефакторингу під час переходу на TypeScript
1. **Повністю прибрати глобальні змінні `window.YTComfortable*`:**
   - Замінити на стандартні ES-імпорти (`import { resolveSettings } from '../shared/settings'`, `import { DECK_SHADOW_STYLES } from './deck-styles'`, `import { syncGuideSections } from '../content/...'`).
   - Єдиний зібраний `dist/content/content.js` запускається на `document_start`, миттєво підхоплює налаштування з `chrome.storage.local` і підключає модуль «Відеодеки» без забруднення `window`.
2. **Відокремити чистий парсер від мережі в модулі підписок:**
   - Винести в `src/deck/subscriptions-parser.ts` чисті функції:
     - `extractBalancedJson()`
     - `extractYtInitialData()`
     - `extractYtCfg()`
     - `readText()`
     - `normalizeThumbnailUrl()`
     - `normalizeChannelUrl()`
     - `parseChannelRenderer()`
     - `collectFromTree()`
   - У `src/deck/subscriptions-api.ts` залишити роботу з `fetch`, `document.cookie` (`SAPISID`), `crypto.subtle` (`SAPISIDHASH`) та in-memory кешем.
3. **Суворо типізувати DOM та UI-посилання в `deck.ts` і `popup.ts`:**
   - Описати інтерфейс `DeckUiRefs` (`HTMLButtonElement`, `HTMLInputElement`, `HTMLUListElement`, `HTMLElement`), щоб позбутися неявних `any` та можливих `null`-помилок.
   - Типізувати ключі `SettingKey = keyof ExtensionSettings` для `dataset.setting` у попапі та `SETTING_TO_DATASET` у контент-скрипті.
4. **Налаштувати `scripts/build.mjs`:**
   - Очищення `dist/` перед повною збіркою.
   - Збірка `src/content/index.ts` → `dist/content/content.js` та `src/popup/popup.ts` → `dist/popup/popup.js` (`format: 'iife'`, `target: 'es2022'`, sourcemaps у dev/watch режимі).
   - Копіювання CSS, `popup.html`, робочих PNG-іконок (`16`, `32`, `48`, `128`) та `manifest.json` з коректними шляхами всередині `dist/`.

### 2.4. План базового покриття тестами (Vitest)
1. **`tests/settings.test.ts`:**
   - повернення дефолтних значень при порожньому/невалідному об'єкті з `storage`;
   - зворотна сумісність зі старим прапорцем `enabled` для `hideShorts`;
   - ігнорування небулевих або сторонніх значень у `storage`;
   - повнота мапінгу `SETTING_TO_DATASET` для всіх ключів `DEFAULT_SETTINGS`.
2. **`tests/subscriptions-parser.test.ts`:**
   - `extractBalancedJson()` — коректний парсинг вкладених об'єктів, фігурних дужок усередині рядків `"..."` та екранованих лапок `\"`;
   - `extractYtInitialData()` та `extractYtCfg()` — витягування даних із різних варіантів HTML-скриптів YouTube;
   - `normalizeThumbnailUrl()` та `normalizeChannelUrl()` — обробка протоколу `//yt3.ggpht.com/...`, відносних `/@handle` та `/channel/UC...`;
   - `collectFromTree()` — збір каналів із вкладеного дерева (`channelRenderer`, `gridChannelRenderer`), дедуплікація за ID та витягування `continuationCommand.token` для пагінації.

### 2.5. Критерії завершення етапу (Definition of Done)
- [ ] `npm run typecheck` проходить із `0` помилок при `"strict": true`.
- [ ] `npm test` успішно виконує всі unit-тести у Vitest.
- [ ] `npm run build` генерує самодостатню папку `dist/` без зайвих файлів.
- [ ] Розширення з папки `dist/` коректно працює в Chrome і Firefox: працюють перемикачі вкладок «Налаштування» та «Ви», редірект Shorts-вкладок каналу, відкриття «Відеодеки» («Стрічки каналів») на головній сторінці YouTube та пошук у модальному вікні «Ваші підписки».
- [ ] Оновлено `README.md` (команди розробки `npm install`, `npm run build`, `npm run watch`, `npm test` та вказівка завантажувати папку `dist/` у браузер).

---

## 3. Дорожня карта після міграції (наступні етапи «Відеодеки»)

Ці задачі **не входять** у сесію міграції на TypeScript, але архітектура типів і модулів готується під них:

1. **Збереження вибраних каналів і базові колонки (MVP Відеодеки):**
   - Додавання/видалення каналу в деку кліком у модальному вікні «Ваші підписки» (позначка вже доданих каналів).
   - Збереження конфігурації колонок у `chrome.storage.local`.
   - Завантаження та парсинг останніх відео вибраного каналу і рендер колонок із картками відео (прев'ю, тривалість, заголовок, перегляди, дата) та вертикальною прокруткою всередині колонки.
2. **Керування колонками та відображенням:**
   - Налаштування шапки колонки (перехід на канал, індивідуальне оновлення, видалення колонки).
   - Сортування колонок перетягуванням (**drag-and-drop**).
   - Налаштування висоти / розміру колонок.
3. **Фільтрація та відстеження перегляду:**
   - Фільтри за типом контенту (звичайні відео, стріми/трансляції, приховування Shorts).
   - Позначення відео як переглянутих (**Mark as watched**) та фільтр «Приховати переглянуті».
4. **Групи / вкладки деки (за потреби):**
   - Кілька тематичних вкладок у `.deck-tabs` зверху (наприклад, *Усі*, *Технології*, *Новини*).
