# <img src="icons/icon48.png" width="32" alt=""> YouTube Comfortable

[English](README.md) · **Українська**

[Версія v1.0.0](CHANGELOG.md)

[![CI](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/amberlex78/YouTubeComfortable/actions/workflows/ci.yml)
[![Ліцензія](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-555)

**Групуйте підписки за темами прямо в бічному меню YouTube.** Розгорніть папку, щоб побачити канали й нові публікації. Один канал може бути в кількох групах. Змінювати групи можна в менеджері підписок, на сторінці каналу або під відео.

Розширення для Chrome і Firefox 121+ також дозволяє приховати Shorts, налаштувати вигляд сторінок і переглядати стрічки вибраних каналів поруч.

**[Встановити з Chrome Web Store](https://chromewebstore.google.com/detail/youtube-comfortable/mjpcbefcnjnbbdcjipfkooikfkphmein)**

[Зібрати й запустити](#встановлення-з-вихідного-коду) · [Розробка](#розробка) · [Посібник користувача](docs/USER_GUIDE.uk.md)

<img src="docs/images/guide/home.webp" width="720" alt="Групи підписок у бічному меню YouTube з розгорнутими папками Backend і Laravel">

<details>
<summary>Менеджер підписок і груп</summary>

![Канали, їхні групи та фільтр у менеджері підписок](docs/images/guide/manager.webp)

</details>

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

Проєкт використовує Manifest V3, TypeScript, esbuild і Vitest. Розширення не має зовнішніх залежностей під час виконання.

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

Я хотів розкласти свої підписки за темами й відкривати потрібні канали прямо з бічного меню YouTube. Ще мені хотілося бачити поруч нові відео кількох каналів. Коли я користувався [PocketTube](https://pockettube.io), у безплатній версії можна було додати лише одну колонку. Так я вирішив створити власне розширення.

Я багато років займаюся веброзробкою. Коли взявся за своє перше розширення для браузера, вирішив спробувати інший підхід. Написання коду я доручив ШІ, а сам зосередився на архітектурі, функціональності, тестуванні та зручності інтерфейсу. Для мене було важливо, щоб код залишався простим і зрозумілим, а кодову базу було легко підтримувати та розширювати. Окрему увагу я приділив стійкості розширення до змін на самому YouTube, щоб оновлення сервісу якомога рідше порушували його роботу.

YouTube Comfortable залишатиметься безкоштовним і відкритим для всіх. Без реклами, платних підписок та преміальних функцій. Я планую поступово розвивати проєкт, виправляти помилки й додавати нові можливості в міру потреби.

</details>

## Ліцензія

[Apache License 2.0](LICENSE)
