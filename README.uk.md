# <img src="icons/icon48.png" width="32" alt=""> YouTube Comfortable

[English](README.md) · **Українська**

[Версія v1.0.0](CHANGELOG.md)

[![CI](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml)
[![Ліцензія](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-555)

Розширення для Chrome і Firefox 121+, яке додає в YouTube **Відеодеку** з окремими стрічками каналів, групує підписки за темами й дозволяє приховати Shorts та зайві розділи сторінки.

**TypeScript · Manifest V3 · esbuild · Vitest**. Розширення працює без сторонніх бібліотек під час виконання. Налаштування й групи зберігаються локально в браузері.

[Зібрати й запустити](#встановлення-з-вихідного-коду) · [Розробка](#розробка) · [Посібник користувача](docs/USER_GUIDE.uk.md)

<img src="docs/images/guide/deck.webp" width="520" alt="Відеодека в бічному меню YouTube й окремі стрічки каналів Fireship та ByteByteGo">

## Встановлення з вихідного коду

Для збірки потрібні Node.js 24 і npm.

```sh
git clone https://github.com/amberlex78/YouTubeComfortable.git
cd YouTubeComfortable
npm ci
npm run build
```

| Браузер | Як завантажити збірку |
| --- | --- |
| Chrome та інші браузери на базі Chromium | У Chrome відкрийте `chrome://extensions/`, увімкніть **Режим розробника** (*Developer mode*), натисніть **Load unpacked** і виберіть папку `dist/`. |
| Firefox 121+ | Відкрийте `about:debugging#/runtime/this-firefox`, натисніть **Load Temporary Add-on…** і виберіть `dist/manifest.json`. Після перезапуску Firefox завантажте тимчасове розширення знову. |

Після встановлення перезавантажте відкриті вкладки YouTube.

## Розробка

Запустіть `npm run watch` для автоматичної збірки після змін. Редагуйте файли в `src/`. Папка `dist/` генерується під час збірки. Після змін у скрипті сторінки перезавантажте розширення в браузері й оновіть вкладку YouTube.

| Де шукати | Що там |
| --- | --- |
| [src/youtube/](src/youtube/) | Селектори, навігація YouTube, запити до InnerTube й обробка відповідей |
| [src/content/](src/content/) | Запуск розширення на сторінці й CSS-фільтри |
| [src/deck/](src/deck/) | Стан Відеодеки, стрічки, групи й інтерфейс у Shadow DOM |
| [src/popup/](src/popup/) | Меню розширення, експорт та імпорт |
| [src/shared/](src/shared/) | Типи, сховище, налаштування й переклади |
| [tests/](tests/) | Модульні й архітектурні тести, зразки відповідей YouTube |

Перед відкриттям pull request виконайте перевірки з [інструкції для учасників](CONTRIBUTING.md#before-opening-a-pull-request). Зміни інтерфейсу перевірте також у браузері.

```sh
npm run typecheck
npm test
npm run build
```

[Як долучитися](CONTRIBUTING.md) · [Архітектура](docs/ARCHITECTURE.md) · [Архітектура меню](docs/ARCHITECTURE_POPUP.md) · [Історія змін](CHANGELOG.md) · [Безпека](SECURITY.md)

## Приватність

Налаштування, групи й порядок колонок зберігаються локально в браузері. Розширення використовує поточну сесію YouTube, щоб завантажувати підписки й відео та виконувати підтверджені відписки. Воно не збирає аналітику й не використовує серверів розробника. [Докладніше про приватність](PRIVACY.md)

<details>
<summary>Чому я створив YouTube Comfortable</summary>

Раніше я користувався [PocketTube](https://pockettube.io). Багато його можливостей мені так і не знадобилися, а ті кілька функцій, які мені були потрібні, були доступні лише за платною підпискою. Я хотів бачити поруч стрічки кількох каналів, а в безплатній версії тоді можна було додати лише одну колонку. Тож я вирішив зробити власне розширення, у якому зможу групувати підписки й переглядати нові відео так, як мені зручно.

Я давно займаюся веброзробкою, але розширення для браузера роблю вперше. Це мій пет-проєкт і перший експеримент, у якому весь код написав ШІ. Сам я не написав жодного рядка. Поки що мені вистачає того, що вже є.

YouTube Comfortable залишатиметься безкоштовним і відкритим для всіх. Без реклами, платних підписок та преміальних функцій. Я планую поступово розвивати проєкт, виправляти помилки й додавати нові можливості в міру потреби.

</details>

## Ліцензія

[Apache License 2.0](LICENSE)
