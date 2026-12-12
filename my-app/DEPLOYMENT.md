# Дві платформи: Vercel і Cloudflare

Один проєкт, спільні Neon і R2. Збірка вибирає потрібні реалізації;
вихідні файли залишаються в репозиторії. Робочий сайт зараз на Vercel.

## Vercel

Звичайні команди залишилися без змін:

```bash
npm ci
npm run build:vercel
npm start
```

Vercel може й далі використовувати `npm run build`. Не встановлюйте там
`DEPLOY_TARGET=cloudflare`. За замовчуванням використовується sharp, pg і Gmail
SMTP; Vercel Web Analytics зберігається. Після змін у цій гілці Next.js має версію
16.5.1; потрібен Node.js 24. Нова гілка не змінює вже розгорнутий сайт.

## Cloudflare: локальна перевірка

```bash
npm ci
npm run setup:cloudflare
npm run build:cloudflare
npm run preview:cloudflare -- --port 3101
```

Відкрийте http://localhost:3101. Перша команда підготовки копіює лише потрібні
значення з локального `.env.local` у приватний, ігнорований Git файл `.dev.vars`.
Вона не перезаписує наявний `.dev.vars` і не виводить секрети. За потреби до
підготовки додайте build-time перевизначення в `.env.cloudflare.local`.
Приклад усіх runtime-параметрів є в `.dev.vars.example`.

`DEPLOY_TARGET` задається автоматично. Cloudflare-збірка використовує Images
замість sharp, Neon HTTP для звичайних запитів та окремі WebSocket-з'єднання
для транзакцій. База, таблиці, R2-шляхи, дві WebP-версії альбомного фото та
збережені галереї залишаються сумісними з Vercel. SDK R2 використовує fetch.

OpenNext за замовчуванням включає локальні `.env` у серверний артефакт.
Наш скрипт збірки очищає цей fallback-модуль: секрети надходять виключно з
runtime bindings. Не використовуйте напряму `opennextjs-cloudflare build`;
використовуйте `npm run build:cloudflare`. Команда автоматично перевіряє,
що native sharp і вбудованих environment values у пакеті немає.
Не публікуйте `.open-next`, `.next`, `.dev.vars` або `.env*` у Git чи як статичні файли.

## Пошта Cloudflare

Gmail працює на обох платформах. На Vercel використовується звичайний Nodemailer,
на Cloudflare — той самий Nodemailer із native `cloudflare:sockets` TLS-з'єднанням
до `smtp.gmail.com:465`. Це обходить проблему Node DNS/IPv6 у Workers. TLS
увімкнений завжди, перевірка сертифіката не вимикається. SMTP-протокол,
MIME-кодування та заголовки залишаються в Nodemailer.

Для Cloudflare runtime secrets потрібні:

```dotenv
CONTACT_EMAIL_PROVIDER=smtp
SMTP_USER=<поточна Gmail-адреса>
SMTP_APP_PASSWORD=<поточний Gmail App Password>
CONTACT_EMAIL_TO=<адреса отримувача>
```

Це ті самі облікові дані, що вже працюють на Vercel. Новий поштовий акаунт або
власний домен для цього не потрібні. Для авторизації використовується App Password,
а не звичайний пароль Google. Логи не містять паролів або тексту звернень.

Resend HTTPS залишається необов'язковою альтернативою на обох платформах:
`CONTACT_EMAIL_PROVIDER=resend`, `RESEND_API_KEY` та `CONTACT_EMAIL_FROM`
з підтвердженого домену. Без потрібної конфігурації форма зберігає введений текст
і повідомляє про неможливість відправлення. HTTP 200 повертається лише після
прийняття листа провайдером. Спроби відправки обмежені спільною БД.

## Аналітика Cloudflare

Додайте сайт у Cloudflare Web Analytics у режимі ручного JS snippet та задайте
`CLOUDFLARE_WEB_ANALYTICS_TOKEN` (site token, не account API token). Не вмикайте
одночасно автоматичну вставку beacon — це спричинить подвійний підрахунок.

Для поточної тестової адреси додайте hostname
`viktoria-mokina-photography.viktoria-mokina.workers.dev`. Скопіюйте тільки
32-символьне значення `token` з JavaScript snippet, а не весь snippet.
Додайте його в ігнорований `.dev.vars` для локального preview, а для Worker виконайте:

```bash
npx wrangler secret put CLOUDFLARE_WEB_ANALYTICS_TOKEN
```

Команда запитає токен інтерактивно. Він читається під час запиту сторінки;
для зміни самого токена повторна збірка не потрібна. Наявний OAuth-вхід Wrangler
може мати права на deploy/secret put, але не на створення Web Analytics site —
у такому разі створіть сайт через панель Cloudflare.

Beacon завантажується лише у production на публічному layout; початкове відкриття
адмінки його не завантажує. SPA-переходи публічними сторінками відстежуються.
Web Analytics Rules доступні лише для сайтів, proxied через Cloudflare;
для такого домену додатково виключіть `/admin*` і `/api/*`. Саме видалення
Script-компонента не зупиняє вже завантажений beacon: не додавайте SPA-посилання
з публічної частини в адмінку без окремого захисту або повного перезавантаження.

Після підключення перевірте одну вставку `cloudflare-web-analytics` на публічних
сторінках, її відсутність на `/admin/login` і запити до
`https://cloudflareinsights.com/cdn-cgi/rum` у браузері без блокувальника.
Поява snippet сама по собі не підтверджує збір даних: відкрийте звіти Cloudflare
й перевірте нові перегляди після відвідування сайту. Історичні візити не додаються.

Сторінка `/admin/analytics` показує звіти прямо в адмінці через Cloudflare GraphQL
Analytics API (`rumPageloadEventsAdaptiveGroups`). Доступ перевіряється перед
запитом; приватний API token і необроблені відповіді не передаються в браузер.
Для читання потрібен окремий API token з правом **Account → Account Analytics → Read**
лише для потрібного акаунта. Публічний token із beacon не дає права читання.
Збережіть приватний token у `.dev.vars` для preview та в Worker:

```bash
npx wrangler secret put CLOUDFLARE_ANALYTICS_API_TOKEN
```

`CLOUDFLARE_ACCOUNT_ID` задається публічною runtime-змінною в `wrangler.jsonc`.
`SITE_URL` визначає hostname, за яким фільтруються звіти. При зміні домену
статистика за попереднім hostname не змішується з новою.

Доступні періоди 7/14/30 днів, візити, перегляди, перегляди за візит, денний
графік, топ сторінок, джерела, країни, пристрої, браузери, ОС і CSV.
Візити не є унікальними відвідувачами. Виключені admin/API-шляхи та відомі боти;
Cloudflare може використовувати sampling. Один GraphQL-запит об'єднує звіти,
успішна відповідь кешується на 5 хвилин у пам'яті кожного Worker instance
(без додаткового R2 cache bucket). Дні рахуються в UTC, включно із сьогодні.
Порожні дані відображаються як відсутність візитів, помилки прав/лімітів/API —
окремо, без підміни нулями. При частковій помилці доступні звіти залишаються.
Графіки Core Web Vitals і часу завантаження в цю сторінку не включені.

На Vercel поточні графіки й CSV залишаються. Перенесення історії статистики
між провайдерами немає. Перевірки: `npm run test:analytics`.

## Перший тестовий деплой (окремий наступний крок)

1. Увійдіть у свій Cloudflare-акаунт через `npx wrangler login`.
2. Перевірте `name` і `WORKER_SELF_REFERENCE.service` у `wrangler.jsonc`:
   вони повинні збігатися. Увімкніть доступ до Images для акаунта.
3. Визначте майбутню адресу `https://<worker>.<account>.workers.dev`.
   Встановіть її як `SITE_URL` у `.env.cloudflare.local` для збірки та `.dev.vars`
   для runtime. R2 public URL залиште поточним.
4. Перевірте значення `.dev.vars`, заповніть поштові параметри. Перший деплой
   можна зробити без налаштованої пошти, але форма тоді повертатиме помилку.
5. Виконайте `npm run deploy:cloudflare`. Ця команда спочатку перебудує пакет.
6. Передайте runtime secrets через `npx wrangler secret bulk .dev.vars`.
   Також можна передати JSON-файл через `--secrets-file` під час deploy,
   щоб код і секрети публікувалися однією версією.
   `.dev.vars` залишається локальним; у Cloudflare значення зберігаються як секрети.
7. Перевірте головну, портфоліо, адмінку, фото, форму, robots.txt і sitemap.xml.
   Після цього можна підключати основний домен і змінювати `SITE_URL`.

На етапі локальної адаптації логін у Cloudflare, публічний деплой та DNS не змінювалися.

УВАГА: Neon і R2 спільні. Створення, редагування або видалення через тестову
адмінку відразу впливає на робочий сайт. Це не резервна копія бази й фотографій.
Під час розробки мутації перевіряються на моках, а live-підключення — читанням
і транзакціями READ ONLY з ROLLBACK.

## Перевірки та межі

```bash
npm test
npm run build:cloudflare
npm run check:cloudflare
npm run build:vercel
```

Інтеграційно перевірено локальний Images binding: портрети, пейзажі, EXIF,
WebP, видалення EXIF/XMP, маленькі фото й обкладинки; також читання Neon і
окремі read-only транзакції, R2 та захищені сторінки у Workers.
Поведінку реального Images API й бюджети CPU потрібно додатково перевірити
після тестового деплою. У Cloudflare Free ліміт CPU може бути замалим для SSR;
успішна локальна збірка не гарантує придатність безкоштовного тарифу.
Підтримка Node proxy в OpenNext експериментальна; доступ до API та адмінки
додатково перевіряється самими обробниками/сторінками.

Резерв до адаптації:
`backup/vercel-before-cloudflare-2026-12-11` та
`checkpoint-before-cloudflare-2026-12-11`. Перемикання домену між платформами
виконується після деплою потрібної версії; автоматичний failover не налаштований.

## Поточна тестова адреса

Додатково підключені custom domains `viktoriamokina.com` та
`www.viktoriamokina.com`, зафіксовані в `wrangler.jsonc` для наступних deploy.
`cloudflare-worker.mjs` обгортає згенерований OpenNext Worker: запити до точного
hostname `www.viktoriamokina.com` повертають 301 на HTTPS-адресу без `www`,
зберігаючи шлях і query string. Інші запити передаються OpenNext без змін.
Окреме правило в Cloudflare Rules для цього перенаправлення не потрібне.
Production `SITE_URL`, індексація та аналітика налаштовуються окремо від routing.

`https://viktoria-mokina-photography.viktoria-mokina.workers.dev`

Для тесту `.env.cloudflare.local` і runtime secrets містять `SITE_NOINDEX=true`:
відповіді отримують `X-Robots-Tag: noindex, nofollow`. Перед запуском на основному
домені встановіть правильний `SITE_URL`, приберіть цей прапорець і перебудуйте сайт.
Збірка виключає `.DS_Store` та локальні env-файли з публічних assets.

## Автоматичний деплой із GitHub (Workers Builds)

Підключайте існуючий Worker `viktoria-mokina-photography`, без створення нового.
У Settings → Build(s) → Connect виберіть:

| Поле | Значення |
| --- | --- |
| Repository | `alexzosiak/photographer-website` |
| Production branch | `feature/cloudflare` |
| Root directory | `my-app` |
| Build command | `npm run build:cloudflare` |
| Deploy command | `npm run deploy:cloudflare:ci` |
| Non-production / Preview builds | Вимкнені |
| Node.js | 24 (`.nvmrc`; за потреби `NODE_VERSION=24.13.0`) |

У Cloudflare слово Production тут означає гілку для цього Worker —
воно не змінює `main` чи налаштування Vercel.

Cloudflare встановлює залежності перед build. Не використовуйте звичайний
`npm run build` для Worker. Deploy-команда CI не повторює збірку; ручна команда
`npm run deploy:cloudflare` і далі виконує обидва кроки.

`cloudflare.build.json` містить лише публічні адреси сайту/R2 та прапорець
індексації. Завдяки цьому збірка з чистого Git checkout не потребує `.env.local`,
`.env.cloudflare.local` чи `.dev.vars`. Build variables у Cloudflare можуть
перевизначити ці значення. Neon, R2 keys, пароль адмінки та інші runtime-секрети
залишаються в уже налаштованому Worker; їх не потрібно копіювати в Git або
Build variables. Після зміни основного домену оновіть public build defaults
і runtime `SITE_URL` разом.

Для GitHub-підключення потрібен одноразовий дозвіл Cloudflare GitHub App
на цей репозиторій. Звичайний OAuth-вхід Wrangler не має дозволу
Workers Builds Configuration, тому первинне підключення може вимагати дії
користувача в панелі Cloudflare.
