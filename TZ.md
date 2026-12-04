# ТЗ: платформа недвижимости «Кирпичи»

**Мобильное приложение на React Native + backend на Django REST Framework**

| | |
|---|---|
| Версия документа | 1.0 |
| Дата | 04.12.2026 |
| Основание | Бизнес-карта «Кирпичи» v1.0, карта экранов v1.0 (125 экранов), DESIGN.md (визуальный стиль) |
| Первый рынок | Кыргызстан (сом, +996, RU / KG / EN) |

> **Как читать.** Разделы 1–14 описывают архитектуру, данные, API, дизайн-систему и правила. В **приложении А** собраны все экраны: поля, кнопки, переходы и состояния. ID экранов (C-10, R-21 и т.д.) совпадают с картой экранов. Значком **⚠** отмечены решения, которые бизнес-карта не утвердила. Их нельзя зашивать в код: такие значения должны приходить из конфигурации backend.

---

## Содержание

1. [Общие сведения](#1-общие-сведения)
2. [Состав системы и границы работ](#2-состав-системы-и-границы-работ)
3. [Технологический стек](#3-технологический-стек)
4. [Архитектура](#4-архитектура)
5. [Роли, кабинеты и права доступа](#5-роли-кабинеты-и-права-доступа)
6. [Дизайн-система (по DESIGN.md)](#6-дизайн-система-по-designmd)
7. [Навигация мобильного приложения](#7-навигация-мобильного-приложения)
8. [Модель данных](#8-модель-данных)
9. [REST API](#9-rest-api)
10. [Статусные модели](#10-статусные-модели)
11. [Ключевые бизнес-правила](#11-ключевые-бизнес-правила)
12. [Интеграции](#12-интеграции)
13. [Нефункциональные требования](#13-нефункциональные-требования)
14. [Этапы, приёмка и сдача](#14-этапы-приёмка-и-сдача)
15. [Открытые решения](#15-открытые-решения)
16. [Приложение А. Спецификация экранов](#приложение-а-спецификация-экранов)

---

## 1. Общие сведения

### 1.1 Назначение
«Кирпичи» — платформа недвижимости, в которой одна учётная запись объединяет несколько кабинетов:
- **B2C** — покупатель, арендатор, частный продавец: каталог, карта, Reels, избранное, связь с автором, подбор риелтора, платная аналитика объекта, бонусы «кирпичи»;
- **B2B** — риелтор, агентство, риелторская компания, застройщик: CRM объектов и клиентов, публикация в каталог, лиды, задачи, тарифы, продвижение, совместный доступ к базам;
- **Администрирование** — верификация ролей, модерация, жалобы, справочники, тарифы, бонусы, финансы, аудит.

### 1.2 Цели MVP
1. Клиент находит объект и связывается с автором. Обращение с согласием клиента становится лидом в CRM риелтора.
2. Частный продавец публикует объявление без подписки (с лимитом).
3. Риелтор ведёт объекты и лиды в приложении и публикует объекты в каталог через модерацию.
4. Платежи (подписка, аналитика, продвижение) подтверждаются только сервером.
5. Бонусы «кирпичи» начисляются за подтверждённые действия и учитываются в неизменяемом журнале.

### 1.3 Термины
| Термин | Определение |
|---|---|
| Account | Учётная запись человека, вход по номеру телефона. Один номер — один аккаунт |
| Роль (RoleProfile) | Профессиональная роль внутри аккаунта: риелтор, агентство, риелторская компания, застройщик. Подключается после проверки |
| Organization | Юрлицо или команда (агентство, компания, застройщик), которой принадлежат данные |
| Membership | Членство аккаунта в организации с ролью в команде |
| Пространство (Workspace) | Владелец данных: личное (риелтор) или организация |
| Property | Внутренний CRM-объект недвижимости. Никогда не публикуется напрямую |
| Listing | Публичная версия (снимок) объекта для каталога, проходит модерацию |
| Contact / Client | Клиент в CRM |
| Lead | Интерес конкретного клиента к объекту или услуге. Лид ≠ клиент, клик ≠ лид |
| Entitlement | Право доступа, выданное после оплаты (подписка, отчёт, продвижение) |
| Ledger | Неизменяемый журнал операций с «кирпичами» |
| «Кирпичи» | Внутренняя бонусная единица. Не деньги, не выводится |

---

## 2. Состав системы и границы работ

| Клиент | Технология | Пользователи | Входит в этот ТЗ |
|---|---|---|---|
| Мобильное приложение iOS/Android | React Native (Expo) | B2C, риелтор, сотрудник агентства | **Да, полностью** |
| Backend API | Django + DRF | все клиенты | **Да, полностью** |
| Админ-панель | Django Admin (тема Unfold) + отдельные view для очередей | сотрудники платформы | **Да** (экраны A-*) |
| Веб-CRM для агентств и застройщиков | React + TypeScript (Vite), общий API | риелторы, агентства, застройщики | API — да; фронтенд — отдельным этапом (экраны W-*, D-*) ⚠ |

**Вне MVP:** чат внутри приложения, онлайн-бронирование квартир у застройщика (шахматка), посуточная аренда, вывод бонусов в деньги, автоматическая загрузка переписок из мессенджеров.

---

## 3. Технологический стек

### 3.1 Мобильное приложение
| Область | Решение |
|---|---|
| Фреймворк | React Native ≥ 0.76 (New Architecture), **Expo SDK** (managed workflow + dev builds, EAS Build / EAS Submit / EAS Update) |
| Язык | TypeScript, `strict: true` |
| Навигация | Expo Router (файловая маршрутизация, typed routes, deep links) |
| Серверное состояние | TanStack Query v5 (кеш, пагинация `useInfiniteQuery`, оптимистичные обновления, офлайн-персист через `persistQueryClient` + MMKV) |
| Клиентское состояние | Zustand (сессия, активный кабинет, черновики) |
| Хранилище | `react-native-mmkv` — кеш и настройки; `expo-secure-store` — токены |
| Формы | react-hook-form + zod. Схемы динамических форм приходят с backend (см. 8.3) |
| HTTP | axios с интерсепторами (refresh-токен, `Accept-Language`, `Idempotency-Key`, `X-Device-Id`) |
| Типы API | Генерация из OpenAPI (drf-spectacular) через `openapi-typescript` + `orval` (хуки TanStack Query) |
| Списки | `@shopify/flash-list` |
| Анимации, жесты | react-native-reanimated, react-native-gesture-handler, `@gorhom/bottom-sheet` |
| Видео (Reels) | `expo-video` (HLS), предзагрузка 1–2 видео вперёд |
| Медиа | `expo-image` (кеш), `expo-image-picker`, `expo-image-manipulator` (сжатие до загрузки), `expo-camera` |
| Загрузка файлов | Presigned URL в S3, фоновая загрузка `expo-file-system` (uploadAsync), multipart для видео с возобновлением |
| Карты | `react-native-maps` + кластеризация (supercluster). Провайдер ⚠ (2GIS / Google / OSM) |
| Push | `expo-notifications` (FCM / APNs), токен отправляется на backend |
| Локализация | i18next + react-i18next, `expo-localization`; RU / KG / EN |
| OTP-автоподстановка | iOS `textContentType="oneTimeCode"`, Android SMS Retriever (`react-native-otp-verify`) |
| Оплата | WebView платёжной страницы провайдера (`react-native-webview`) или SDK провайдера ⚠ |
| PDF | Генерация на backend; просмотр и шаринг через `expo-sharing` |
| Мониторинг | Sentry (`@sentry/react-native`), продуктовая аналитика — собственные события на backend (13.6) |
| Качество | ESLint, Prettier, Jest + React Native Testing Library, Maestro (E2E) |

### 3.2 Backend
| Область | Решение |
|---|---|
| Язык / фреймворк | Python 3.12, Django 5.x, Django REST Framework 3.15+ |
| БД | PostgreSQL 16 + PostGIS (гео-поиск, полигоны районов, bbox и радиус) |
| Кеш / очереди | Redis 7; Celery 5 + celery-beat (фоновые задачи, рассылки, транскодинг, истечение подписок) |
| Аутентификация | OTP по SMS + `djangorestframework-simplejwt` (access 15 мин, refresh 30 дней с ротацией и blacklist) ⚠ сроки |
| Документация API | drf-spectacular (OpenAPI 3.1), Swagger UI на stage |
| Фильтры | django-filter, полнотекстовый поиск PostgreSQL (`SearchVector`, триграммы `pg_trgm` для подсказок) |
| Файлы | S3-совместимое хранилище (AWS S3 / MinIO), `django-storages`, presigned upload, CDN для отдачи |
| Видео | Celery-воркер с ffmpeg: транскодинг в HLS (360p/720p), обложка, проверка длительности |
| Изображения | Pillow / pyvips: превью 320/640/1280 px в WebP, удаление EXIF-геоданных |
| Права | Собственный слой permission-классов DRF + `django-rules` (объектные правила) |
| Админка | Django Admin + django-unfold, кастомные view очередей модерации |
| Аудит | Собственная модель `AuditEvent` (неизменяемая) + `django-simple-history` для ключевых моделей |
| Rate limiting | DRF throttling + Redis (OTP, поиск, создание контента) |
| Мониторинг | Sentry, структурированные логи (JSON), Prometheus-метрики (`django-prometheus`) |
| Тесты | pytest, pytest-django, factory_boy, покрытие ≥ 80 % для `billing`, `rewards`, `permissions` |
| Инфраструктура | Docker, docker-compose (dev), Nginx + Gunicorn/Uvicorn, CI — GitHub Actions; окружения dev / stage / prod |

---

## 4. Архитектура

### 4.1 Схема
```mermaid
flowchart LR
  RN["Мобильное приложение<br/>React Native (Expo)"] -->|HTTPS JSON /api/v1| API
  WEB["Веб-CRM<br/>React + TS"] -->|HTTPS| API
  ADM["Админ-панель<br/>Django Admin"] --> API
  API["Django + DRF<br/>(Gunicorn)"] --> PG[("PostgreSQL + PostGIS")]
  API --> R[("Redis")]
  API --> S3[("S3 / CDN<br/>фото, видео, PDF")]
  CEL["Celery workers<br/>транскодинг, push, SMS,<br/>истечения, отчёты"] --> PG
  CEL --> S3
  R --> CEL
  API --> SMS["SMS-шлюз ⚠"]
  API <-->|webhook| PAY["Платёжный провайдер ⚠"]
  CEL --> FCM["FCM / APNs"]
```

### 4.2 Принципы
1. **Backend — единственный источник правды по правам и деньгам.** Скрытая кнопка в приложении защитой не считается: каждое действие проверяется на сервере.
2. **Роль, тариф и полномочие проверяются раздельно.** Тариф не даёт прав, которых нет у роли.
3. **Объект (Property) ≠ публикация (Listing).** В каталог уходит только снимок публичных полей.
4. **Идемпотентность.** Оплата, начисление и списание бонусов, публикация и создание лида принимают заголовок `Idempotency-Key`. Повтор запроса возвращает прежний результат.
5. **Конфигурация вместо кода.** Цены, лимиты, справочники, задания, тексты онбординга, минимальная версия приложения хранятся в БД и редактируются в админке.
6. **Закрытость данных по умолчанию.** CRM-базы и контакты клиентов видны только владельцу и уполномоченным. Передача данных возможна только по явному приглашению или с согласия клиента.
7. **Аудит.** Модерация, деньги, бонусы, доступ к персональным данным, выгрузки и передачи прав пишутся в неизменяемый журнал.

### 4.3 Структура репозиториев
```
kirpichi/
├── apps/mobile/                 # React Native (Expo)
│   ├── app/                     # Expo Router: маршруты (раздел 7)
│   ├── src/
│   │   ├── api/                 # сгенерированный клиент (orval) + axios instance
│   │   ├── components/          # UI-kit (раздел 6.4)
│   │   ├── features/            # auth, catalog, listing, reels, favorites, seller,
│   │   │                        # rewards, profile, payments, roles, realtor, leads, clients, tasks
│   │   ├── theme/               # tokens.ts (раздел 6.2)
│   │   ├── i18n/                # ru.json, ky.json, en.json
│   │   ├── stores/              # zustand
│   │   └── lib/                 # analytics, upload, deeplinks, permissions
│   └── app.config.ts
├── apps/web-crm/                # React + Vite (отдельный этап)
├── packages/tokens/             # общие дизайн-токены (JSON → TS/CSS)
└── backend/
    ├── config/                  # settings (base/dev/stage/prod), urls, celery
    └── apps/
        accounts/ organizations/ roles/ geo/ dictionaries/ properties/ media/
        listings/ moderation/ complaints/ reels/ crm/ (contacts, leads, tasks)
        sharing/ developers/ billing/ subscriptions/ promotion/ rewards/
        analytics/ notifications/ audit/ config/ support/
```

---

## 5. Роли, кабинеты и права доступа

### 5.1 Роли
| Код | Роль | Где работает | Как получить |
|---|---|---|---|
| G | Гость | Приложение (просмотр) | Без входа |
| C | B2C-клиент | Приложение | Вход по OTP (выдаётся автоматически) |
| R | Риелтор (частный) | Приложение + веб-CRM | Заявка (ROLE-01…05) → проверка админом |
| A-emp | Сотрудник агентства | Приложение + веб-CRM | Приглашение организации (ROLE-06) |
| A | Агентство / риелторская компания (руководитель) | Веб-CRM + приложение | Заявка → проверка |
| D | Застройщик | Веб-CRM (кабинет застройщика) | Заявка → проверка |
| M | Сотрудник платформы | Админ-панель | Создаётся суперадмином, обязательна 2FA |

Роли сотрудников внутри организации: **Руководитель, Менеджер команды, Риелтор, Ассистент, Наблюдатель**. Роли админки: **Модератор, Старший модератор, Финансист, Контент-менеджер, Поддержка, Суперадмин**.

### 5.2 Порядок проверки доступа (backend)
```
1. Аутентификация (JWT валиден, аккаунт не заблокирован)
2. Активный кабинет/роль одобрена (RoleProfile.status == APPROVED)
3. Членство и роль в организации (Membership.status == ACTIVE, permission в матрице роли)
4. Владение данными: запись принадлежит workspace пользователя ИЛИ есть действующий AccessGrant
5. Тариф/лимит (Entitlement / PlanLimit) — только для действий, ограниченных тарифом
6. Объектные ограничения (статус записи, модерация, блокировки)
```
Ответ при отказе: `403` с машинным кодом причины (`role_required`, `role_pending`, `membership_required`, `permission_denied`, `plan_limit_reached`, `subscription_expired`, `not_owner`). Приложение по коду показывает нужный экран: «Подключить роль», «Повысить тариф» или «Запросить доступ».

### 5.3 Матрица разрешений организации (по умолчанию)
| Разрешение | Руководитель | Менеджер команды | Риелтор | Ассистент | Наблюдатель |
|---|:-:|:-:|:-:|:-:|:-:|
| Видеть все объекты организации | ✓ | своя команда | свои + назначенные | ✓ | ✓ |
| Создавать / редактировать объекты | ✓ | ✓ | свои | ✓ | — |
| Публиковать в каталог | ✓ | ✓ | свои | — | — |
| Видеть клиентов организации | ✓ | своя команда | свои | ✓ | — |
| Экспорт данных | ✓ | — | — | — | — |
| Управлять сотрудниками | ✓ | — | — | — | — |
| Подписка и оплата | ✓ | — | — | — | — |
| Выдавать доступ (sharing) | ✓ | ✓ | свои объекты | — | — |
| Журнал аудита | ✓ | — | — | — | — |

Матрица хранится в БД (`OrgRolePermission`) и может настраиваться для каждой организации ⚠.

---

## 6. Дизайн-система (по DESIGN.md)

Визуальный язык взят из прикреплённого DESIGN.md: белая «бетонная» основа и **один огненный акцент Ember `#ff5900`** для главного действия, Inter с отрицательным трекингом, плоские карточки с радиусом 12, тонкие границы вместо теней. Ниже стиль адаптирован под мобильное приложение «Кирпичи» (сайт-маркетинг → продуктовый интерфейс).

### 6.1 Исправления к DESIGN.md (обязательно учесть)
| В DESIGN.md | Проблема | Как делаем |
|---|---|---|
| Surfaces: `#15191` (Dark Chrome) | Опечатка, невалидный HEX | Использовать `#15191e` (Carbon) |
| Agent guide: «primary action: no distinct CTA color» | Противоречит остальному документу | Primary action = Ember `#ff5900` |
| Трекинг указан как `-0.01px`, `-0.02px`… | Должно быть em, иначе эффекта нет | В RN `letterSpacing` задаётся в pt: `size × em` (16 → −0.16, 24 → −0.24, 36 → −0.72, 48 → −1.2) |
| Шрифт Flecha | Проприетарный | Заголовки уровня display — Inter 600. Flecha подключается только при наличии лицензии ⚠ |
| Нет цветов ошибки/успеха | Формам и статусам нужны функциональные цвета | Добавлены **только функциональные** цвета состояний (6.2), их нельзя использовать как акцент или декор |
| Размеры для десктопа (72 px hero, секции 48–80 px) | Мобильный экран | Мобильная шкала 6.3; отступы экрана 16, между блоками 24–32 |

### 6.2 Токены (`packages/tokens` → `theme/tokens.ts`)
```ts
export const colors = {
  ember:    '#FF5900', // ЕДИНСТВЕННЫЙ акцент: primary-кнопка, активный таб, индикатор вкладки, ссылка-действие
  emberPressed: '#E04E00',
  emberTint: '#FFF1EA', // фон выбранного чипа/тега (≤ 1 на экран-область)
  abyss:    '#000710', // фон Reels, splash, тёмные полноэкранные медиа
  carbon:   '#15191E', // тосты, тёмные плашки (офлайн, техработы), шапка видеоплеера
  ink:      '#000000', // заголовки, основной текст
  paper:    '#FFFFFF', // фон экранов и карточек
  fog:      '#F3F3F7', // вторичная поверхность: поля ввода, фон секций, скелетоны
  mist:     '#B9BBC6', // границы 1px, разделители, disabled
  steel:    '#8B8D98', // иконки, плейсхолдеры, неактивные табы
  pewter:   '#6F737B', // подписи, helper-текст
  graphite: '#60646C', // вторичный текст, описания
  // функциональные (не акцент, только состояния)
  danger:   '#D92D20', dangerTint: '#FEF3F2',
  success:  '#12B76A', successTint: '#ECFDF3',
  warning:  '#B54708', warningTint: '#FFFAEB',
} as const;

export const radius = { tag: 6, card: 12, input: 12, button: 12, sheet: 16, avatar: 999 } as const;
export const space  = { 4: 4, 8: 8, 12: 12, 16: 16, 24: 24, 32: 32, 48: 48 } as const; // база 8
export const border = { hairline: 1 } as const; // всегда mist
```

### 6.3 Типографика (мобильная шкала)
| Роль | Размер / межстрочный | Вес | letterSpacing (pt) | Цвет | Где |
|---|---|---|---|---|---|
| display | 32 / 36 | 600 | −0.8 | ink | Цена в карточке объекта, баланс «кирпичей» |
| title | 24 / 32 | 600 | −0.24 | ink | Заголовок экрана |
| heading | 20 / 28 | 600 | −0.2 | ink | Заголовки блоков |
| subheading | 17 / 24 | 500 | −0.17 | ink | Название в карточке списка |
| body | 16 / 24 | 400 | −0.16 | ink / graphite | Основной текст, поля |
| body-sm | 14 / 20 | 400–500 | −0.14 | graphite | Описания, кнопки (500) |
| caption | 12 / 18 | 500 | −0.12 | pewter | Подписи, метки, табы |
| micro | 10 / 14 | 600 | 0 | steel | Бейджи-счётчики |

Шрифт — Inter (`expo-font`, начертания 400/500/600), `fontVariant: ['tabular-nums']` для цен и счётчиков. Поддержка Dynamic Type до 130 % без поломки вёрстки. Межстрочный — не меньше значений из таблицы.

### 6.4 Компоненты UI-kit
| Компонент | Спецификация |
|---|---|
| **Button / primary** | Фон ember, текст paper 16/600, высота 52, радиус 12, без тени. Pressed — emberPressed. Disabled — fill fog, текст steel. Loading — спиннер paper. **Одна primary-кнопка на экран** |
| **Button / secondary** | Фон paper, граница 1px mist, текст ink 16/500, высота 52, радиус 12 |
| **Button / ghost** | Без фона и границы, текст ink 14/500, слева иконка ember 16 px (как «See a demo» в DESIGN.md) |
| **Button / destructive** | Фон paper, граница 1px mist, текст danger. Только в подтверждениях |
| **Input** | Фон fog, граница 1px transparent → в фокусе 1px ink, радиус 12, высота 52, паддинг 16, плейсхолдер steel. Ошибка: граница danger + текст 12 danger под полем. Лейбл 14/500 ink над полем |
| **PhoneInput** | Input + префикс страны (чип +996) + маска |
| **OtpInput** | 4–6 ячеек 52×56, радиус 12, фон fog, активная — граница ink |
| **Chip / Tag** | Радиус 6, высота 32, фон fog, текст ink 14/500. Выбран: фон emberTint, текст ember. Мультивыбор — то же |
| **Badge-статус** | Радиус 6, 12/600: «На модерации» warningTint/warning; «Опубликовано» successTint/success; «Отклонено» dangerTint/danger; «Черновик» fog/graphite |
| **Card** | Фон paper, радиус 12, граница 1px mist **или** фон fog без границы (если карточки лежат на paper), паддинг 16, **без теней** |
| **ListingCard** | Фото 4:3 с радиусом 12 (карусель, точки-индикаторы), сердечко 40×40 в правом верхнем углу (белый круг 80 % непрозрачности). Под фото: цена (20/600 ink), цена за м² (12 pewter), параметры «2 комн · 64 м² · 5/9 эт» (14 graphite), адрес (14 graphite, 1 строка), метки автора (Tag), «Проверено» (иконка ember 14) |
| **TabBar** | Фон paper, верхняя граница 1px mist, 5 табов. Иконка 24 + подпись 10/600. Активный — ember, неактивный — steel. Бейджи-счётчики — ember-кружок с белыми цифрами |
| **Header** | Высота 56, фон paper, заголовок 17/600 по центру (iOS) / слева (Android), кнопки-иконки 40×40 ink |
| **BottomSheet** | Фон paper, верхние углы 16, ручка 36×4 mist, затемнение abyss 40 %. Единственный компонент с тенью (как модалки в DESIGN.md) |
| **Toast** | Фон carbon, текст paper 14/500, радиус 12, кнопка-действие ember (например, «Отменить») |
| **Banner (офлайн / техработы)** | Фон carbon, текст paper 12/500 — аналог announcement bar |
| **Skeleton** | Блоки fog с мерцанием, повторяют форму контента |
| **EmptyState** | Иконка steel 48, заголовок 20/600, текст 14 graphite, одна кнопка (primary или secondary) |
| **ProgressSteps** | Тонкая полоса 4 px: фон fog, заполнение ember (мастера SELL, ROLE, C-40) |
| **Segmented** | Фон fog, радиус 12, активный сегмент paper с границей 1px mist |
| **Switch / Checkbox / Radio** | Активное состояние ember |
| **Avatar** | Круг, фон fog, инициалы 600 graphite |
| **ReelsOverlay** | На фоне abyss: текст paper, кнопки-иконки paper, CTA «Подробнее об объекте» — ember primary высотой 44 |

### 6.5 Правила использования
- **Ember — один на область экрана.** Primary-кнопка, активный таб, индикатор активной вкладки. Не красить ember фоны, иллюстрации, графики целиком.
- Тени запрещены, кроме bottom sheet и модалок. Глубина создаётся через paper/fog и границу mist.
- Радиусы строго 12 (кнопки, поля, карточки, фото) и 6 (теги, бейджи). Промежуточные 8/10 не использовать.
- Текст абзацев выравнивается по левому краю. Вторичный текст — graphite, подписи — pewter, steel только для коротких меток.
- Тёмные поверхности (abyss, carbon) — только Reels, splash, полноэкранная галерея, тосты и баннеры состояния.
- Иконки — линейные 24 px, толщина 1.5 (Lucide / Phosphor Regular), цвет steel или ink. Ember — только для иконок активного действия.
- Фото объектов — основной визуальный материал, всегда с радиусом 12, без рамок и фильтров.
- Тёмная тема в MVP не делается, но все цвета берутся из токенов, чтобы её можно было добавить позже.
- Доступность: контраст текста ≥ 4.5:1 (graphite на paper — ок; steel — только для меток ≥ 12 px), зоны нажатия ≥ 44×44, `accessibilityLabel` на всех иконках-кнопках.

---

## 7. Навигация мобильного приложения

### 7.1 Дерево маршрутов (Expo Router)
```
app/
├── _layout.tsx                    # провайдеры, шрифты, Sentry, проверка версии (AUTH-01)
├── (onboarding)/
│   ├── welcome.tsx                # AUTH-02
│   └── city.tsx                   # AUTH-03
├── (auth)/                        # modal stack
│   ├── phone.tsx                  # AUTH-04
│   ├── otp.tsx                    # AUTH-05
│   ├── profile-setup.tsx          # AUTH-06
│   └── permissions.tsx            # AUTH-07
├── (b2c)/(tabs)/                  # таббар B2C
│   ├── index.tsx                  # C-01 Главная
│   ├── search/index.tsx           # C-02  (+ map.tsx C-04, filters.tsx C-03 modal)
│   ├── reels.tsx                  # C-20
│   ├── favorites.tsx              # C-31
│   └── profile.tsx                # P-01
├── (b2b)/(tabs)/                  # таббар B2B (риелтор)
│   ├── index.tsx                  # R-01 Дашборд
│   ├── properties/index.tsx       # R-02
│   ├── leads/index.tsx            # R-20
│   ├── tasks.tsx                  # R-24
│   └── profile.tsx                # P-01 (B2B-вариант)
├── listing/[id]/index.tsx         # C-10   (+ gallery.tsx C-11, report.tsx C-13, analytics.tsx C-15/C-16)
├── complex/[id].tsx               # C-14
├── pro/[id].tsx                   # C-41
├── realtor-request/…              # C-40, C-42, C-43
├── saved-searches.tsx             # C-32
├── history.tsx                    # C-33
├── notifications.tsx              # C-30
├── my-listings/…                  # SELL-01, SELL-05
├── sell/[draftId]/[step].tsx      # SELL-02…SELL-08 (шаги мастера)
├── rewards/…                      # BON-01…BON-07
├── settings/…                     # P-02, P-03, P-04
├── pay/[orderId]/…                # PAY-01…PAY-05
├── role/…                         # ROLE-01…ROLE-06
└── pro-cabinet/…                  # R-03…R-31 (вложенные экраны B2B)
```

### 7.2 Глобальные элементы
- **Переключатель кабинетов (AUTH-08)** — bottom sheet. Смена кабинета переключает группу `(b2c)` ↔ `(b2b)`. Активный кабинет хранится локально и на сервере (`Account.last_active_role`).
- **Гостевой барьер (AUTH-10)** — хук `useRequireAuth(action)`: показывает шторку входа, а после входа выполняет отложенное действие (pending action в zustand).
- **Deep links** (`kirpichi://` и `https://kirpichi.kg/…`, Universal Links / App Links):

| Ссылка | Экран |
|---|---|
| `/listing/{id}` | C-10 |
| `/reels/{id}` | C-20 (с этого видео) |
| `/pro/{id}` | C-41 |
| `/complex/{id}` | C-14 |
| `/ref/{code}` | регистрация с реферальным кодом (AUTH-06) |
| `/invite/{code}` | ROLE-06 |
| `/pay/{orderId}/return` | PAY-03 |

- **Push** открывает тот же маршрут, что и уведомление в C-30. Если нужна другая роль, сначала переключается кабинет.

---

## 8. Модель данных

Все таблицы: `id` UUID (v7), `created_at`, `updated_at`. Мягкое удаление (`deleted_at`) — там, где указано. Деньги хранятся в `numeric(12,2)` + `currency` (KGS / USD). «Кирпичи» — целые числа.

### 8.1 Аккаунты и организации
| Модель | Ключевые поля |
|---|---|
| **Account** | phone (unique, E.164), name, avatar, email, email_verified, language, city_id, display_currency, last_active_role, is_blocked, blocked_reason, referral_code (unique), referred_by_id, created_at |
| **Device** | account_id, device_id, platform, push_token, app_version, last_seen_at |
| **OtpRequest** | phone, code_hash, expires_at, attempts, ip, device_id, status |
| **Consent** | account_id, type (terms / privacy / marketing / contact_transfer / verification), document_version, granted_at, revoked_at, source |
| **RoleProfile** | account_id, type (REALTOR / AGENCY / COMPANY / DEVELOPER), status (DRAFT / PENDING / NEEDS_INFO / APPROVED / REJECTED / REVOKED), organization_id (null для частного риелтора), full_name, photo, experience_years, specializations[], districts[] (M2M geo), about, reviewed_by, reviewed_at, decision_comment |
| **RoleDocument** | role_profile_id, kind, file (приватный бакет), status |
| **Organization** | type, name, inn (14 цифр), legal_form (ИП / ОсОО), legal_address, actual_address, logo, contact_person, phone, website, verification_status, policies (JSON: watermark_required, lead_sla_hours, pipeline_stages) |
| **Team** | organization_id, name, manager_membership_id |
| **Membership** | account_id, organization_id, team_id, org_role, status (INVITED / ACTIVE / DEACTIVATED), invited_by, joined_at |
| **Invitation** | organization_id, code, phone, org_role, team_id, expires_at, accepted_at |

### 8.2 Гео и справочники
| Модель | Поля |
|---|---|
| **Country / City / District** | name_ru / name_ky / name_en, slug, polygon (PostGIS MultiPolygon), center (Point), sort, is_active |
| **Category** | code (apartment / room / house / land / commercial / new_building), names, deal_types[], is_active, sort |
| **AttributeDefinition** | category_id, code, names, type (int / decimal / bool / enum / multienum / text / date), unit, required, filterable, public (показывать в Listing), enum_values (FK AttributeOption), validation (JSON: min / max / regex), sort |
| **AttributeOption** | attribute_id, code, names, sort |
| **Dictionary** (общие справочники) | kind (complaint_reason / reject_reason / amenity / document_type / renovation / building_type), code, names, sort |

### 8.3 Динамические формы
`GET /api/v1/dictionaries/categories/{code}/form/` возвращает JSON-схему формы: поля, тип, обязательность, варианты, валидацию и порядок. Приложение строит формы SELL-03 и R-03 и экран фильтров C-03 по этой схеме. Новый параметр добавляется в админке без релиза приложения.

### 8.4 Недвижимость и публикации
| Модель | Поля |
|---|---|
| **Workspace** | kind (PERSONAL / ORGANIZATION), account_id / organization_id |
| **Property** | workspace_id (владелец данных), created_by, responsible_membership_id, category_id, deal_type (SALE / RENT), city_id, district_id, address, location (Point), hide_exact_address, attributes (JSONB, валидируется по AttributeDefinition), price, currency, bargain, business_status (ACTIVE / RESERVED / SOLD / RENTED / ARCHIVED), owner_name*, owner_phone*, commission*, source*, exclusive*, contract_until*, internal_notes*, tags[], completeness_pct, duplicate_of_id, deleted_at. (*внутренние поля, никогда не публикуются) |
| **PropertyHistory** | property_id, actor_id, field, old, new, at |
| **Media** | owner (generic FK), kind (photo / video / plan / document), s3_key, status (UPLOADING / PROCESSING / READY / FAILED), width, height, duration, variants (JSON: превью / HLS), sort, is_cover, perceptual_hash (поиск дублей фото) |
| **Listing** | property_id, version, status (DRAFT / PENDING / PUBLISHED / REJECTED / PAUSED / ARCHIVED), snapshot (JSONB публичных полей), public_media[] (ordered), title, description, contact_mode (SELF / ORGANIZATION / RESPONSIBLE), channels (call / whatsapp / telegram), show_in_reels, placement_type (FREE_SLOT / BONUS / PAID / PLAN), published_at, expires_at, rejection_reason_id, rejection_comment, author_type (OWNER / REALTOR / AGENCY / DEVELOPER), is_verified |
| **PriceHistory** | listing_id, old_price, new_price, at |
| **Reel** | author_account_id, listing_id (nullable), profile_kind, media_id, caption, status (PENDING / PUBLISHED / REJECTED / HIDDEN), stats |
| **SavedSearch** | account_id, name, params (JSONB), notify (INSTANT / DAILY / OFF), channels, last_notified_at |
| **Favorite** | account_id, target (listing / pro_profile), created_at |
| **ViewHistory** | account_id, listing_id, viewed_at |
| **Complaint** | author_id, target (listing / reel / profile), reason_id, comment, attachments, status, handled_by, decision |

### 8.5 Застройщики
**Complex** (organization_id, name, address, location, class, description, infrastructure[], documents, status) → **Building** (complex_id, name, queue, floors, sections, deadline_quarter, construction_status) → **Layout** (building_id, scheme, rooms, area_total / living / kitchen, finishing) → **Unit** (layout_id, section, floor, number, area, price, status: FREE / RESERVED / SOLD / OFF, price_history) + **Promotion** (акции ЖК).

### 8.6 CRM
| Модель | Поля |
|---|---|
| **Contact** | workspace_id, name, phone, messenger_pref, request (JSONB: цель, бюджет, районы, параметры), responsible_membership_id, tags[], legal_basis (CONSENT_APP / CONSENT_VERBAL / CONTRACT), consent_id, source, deleted_at |
| **Lead** | workspace_id, contact_id, property_id / listing_id, source (CATALOG_CALL / CATALOG_WHATSAPP / CATALOG_TELEGRAM / REELS / REALTOR_REQUEST / MANUAL / RECOMMENDATION / COMPLEX_FORM), stage (NEW / FIRST_CONTACT / VIEWING / NEGOTIATION / WON / LOST), lost_reason, deal_amount, responsible_membership_id, client_consent_id, first_response_at |
| **Activity** | lead_id / contact_id, kind (call / message / meeting / note / stage_change / task_done), payload, actor_id, at |
| **Task** | workspace_id, title, kind, due_at, remind_before, linked (lead / contact / property), assignee_membership_id, done_at |
| **RealtorRequest** | client_account_id, goal, params (JSONB), timing, channel, consent_id, status, chosen_pro_id, lead_id |
| **ContactEvent** | listing_id, account_id (nullable), kind (reveal_phone / call_click / whatsapp_click / telegram_click), consent_given, at |

### 8.7 Совместный доступ
| Модель | Поля |
|---|---|
| **AccessGrant** | owner_workspace_id, grantee (account / organization), scope (PROPERTIES / CONTACTS / ANALYTICS), object_ids[] или filter (JSONB), rights (VIEW / WORK), hidden_fields[], expires_at, status (INVITED / ACTIVE / REVOKED / EXPIRED) |
| **DataOperation** | kind (SHARING / IMPORT / TRANSFER), from_workspace, to_workspace, records, duplicate_rule, status, confirmations (обе стороны для TRANSFER), report |
| **RecordOrigin** | record (generic), origin_workspace_id, operation_id — происхождение импортированных записей |

### 8.8 Деньги, тарифы, продвижение
| Модель | Поля |
|---|---|
| **Plan** | code (PRO / MAX / ULTRA), names, prices (JSON по периодам), limits (JSON: listings, reels, pdf, seats, export), features[], version, is_active |
| **Product** | code (analytics_report / promo_raise / promo_highlight / promo_ads / extra_listing / paid_placement), price, currency, params, version |
| **Order** | account_id, workspace_id, product / plan, amount, currency, status (CREATED / PENDING / PAID / FAILED / EXPIRED / REFUNDED), idempotency_key (unique), provider, provider_payment_id, paid_at |
| **PaymentEvent** | order_id, raw_payload, signature_valid, event_type, received_at (каждый webhook сохраняется) |
| **Subscription** | workspace_id, plan_id, period, started_at, ends_at, auto_renew, status |
| **Entitlement** | account_id / workspace_id, kind (REPORT / PROMOTION / EXTRA_LISTINGS / PLAN), target_id, valid_until, source_order_id |
| **Promotion** | listing_id, kind (RAISE / HIGHLIGHT / ADS), starts_at, ends_at, paid_with (MONEY / BONUS), order_id / ledger_id |
| **Refund** | order_id, amount, reason, initiated_by, provider_refund_id, status |

### 8.9 Бонусы
| Модель | Поля |
|---|---|
| **LedgerEntry** (append-only, без UPDATE / DELETE на уровне БД) | account_id, amount (±int), kind (TASK / REFERRAL / PROMO / COMPENSATION / SPEND / REFUND / REVERSAL / EXPIRE), reference (generic), related_entry_id, idempotency_key (unique), created_by, comment, expires_at |
| **Balance** (материализованный, пересчитываемый) | account_id, amount, updated_at |
| **Quest** (задание) | names, description, audience (B2C / REALTOR / AGENCY), kind (ONE_TIME / REPEATABLE / REFERRAL), trigger_event, conditions (JSON), reward, limits (per_account / per_period / budget), verification (AUTO / MANUAL), starts_at, ends_at, status |
| **QuestProgress** | quest_id, account_id, progress, status (AVAILABLE / IN_PROGRESS / ON_REVIEW / DONE / REJECTED), ledger_entry_id |
| **RewardItem** | code, names, cost, kind (extra_listing / raise / highlight / analytics_discount / partner_coupon), params, is_active |
| **Referral** | referrer_id, referee_id, program, status (REGISTERED / QUALIFIED / REWARDED / BLOCKED), fraud_flags |

### 8.10 Сервисные модели
**Notification** (account_id, type, title, body, deep_link, read_at), **NotificationTemplate** (event, locale, channel, text), **AnalyticsEvent** (раздел 13.6), **AuditEvent** (actor, action, entity, before, after, ip, user_agent, at — неизменяемая), **ConfigKey** (key, value JSON, description, updated_by, critical), **ContentBlock** (онбординг, блоки главной, баннеры, FAQ, LegalDocument с версиями).

---

## 9. REST API

### 9.1 Соглашения
- База: `https://api.kirpichi.kg/api/v1/`. JSON, UTF-8, даты в ISO 8601 UTC.
- Аутентификация: `Authorization: Bearer <access>`.
- Заголовки: `Accept-Language` (ru / ky / en), `X-Device-Id`, `X-App-Version`, `X-Workspace-Id` (активное пространство в B2B), `Idempotency-Key` (обязателен для POST в разделах billing, rewards, listings/publish, leads).
- Пагинация: курсорная. Ответ `{ "results": [...], "next": "<cursor>", "previous": null }`. Размер по умолчанию 20, максимум 50.
- Формат ошибки:
```json
{ "error": { "code": "plan_limit_reached", "message": "Лимит объявлений исчерпан", "details": { "used": 25, "limit": 25 }, "fields": { "price": ["Обязательное поле"] } } }
```
- Коды: 400 — валидация; 401 — нет или истёк токен; 403 — нет прав (код причины из 5.2); 404; 409 — конфликт или дубликат; 422 — бизнес-правило; 429 — rate limit (`Retry-After`).
- Версионирование: breaking changes только в `/api/v2/`. Приложение передаёт версию; backend может вернуть `426 upgrade_required`.

### 9.2 Эндпоинты
**Аутентификация и аккаунт**
| Метод | Путь | Назначение | Экраны |
|---|---|---|---|
| GET | `/app/config/` | мин. версия, техработы, feature flags, лимиты медиа | AUTH-01, AUTH-09 |
| POST | `/auth/otp/request/` | `{phone, consent_version}` → отправка SMS | AUTH-04 |
| POST | `/auth/otp/verify/` | `{phone, code, device}` → `{access, refresh, is_new}` | AUTH-05 |
| POST | `/auth/token/refresh/` | ротация refresh | — |
| POST | `/auth/logout/` | отзыв refresh, удаление push-токена | P-01 |
| POST | `/auth/qr/approve/` | подтверждение входа в веб-CRM по QR | W-01 |
| GET / PATCH | `/me/` | профиль | AUTH-06, P-02 |
| POST | `/me/phone/change/` | смена номера (OTP на новый номер) | P-02 |
| GET / PATCH | `/me/settings/` | язык, город, валюта, push по типам | P-03 |
| GET / POST / DELETE | `/me/consents/` | согласия | P-03 |
| POST | `/me/data-export/` · `/me/delete/` | выгрузка ПД · удаление аккаунта | P-03 |
| POST | `/me/devices/` | регистрация push-токена | AUTH-07 |
| GET | `/me/cabinets/` | доступные роли и пространства | AUTH-08 |

**Справочники и гео:** `GET /geo/cities/`, `/geo/districts/?city=`, `/geo/suggest/?q=` (улицы, районы, ЖК), `/dictionaries/categories/`, `/dictionaries/categories/{code}/form/`, `/dictionaries/{kind}/`, `/content/home/`, `/content/onboarding/`, `/content/legal/{doc}/`.

**Каталог (публичный, доступен гостю)**
| Метод | Путь | Назначение |
|---|---|---|
| GET | `/catalog/listings/` | поиск: `deal, category, city, district[], price_min/max, price_m2_min/max, rooms[], area_min/max, floor_*, renovation[], building_type[], author_type[], has_video, verified, published_since, q, bbox, polygon, sort` |
| GET | `/catalog/listings/count/` | счётчик для кнопки фильтров |
| GET | `/catalog/listings/map/` | облегчённые точки для карты (id, цена, координаты) |
| GET | `/catalog/listings/{id}/` | карточка (публичный snapshot) |
| GET | `/catalog/listings/{id}/similar/` · `/price-history/` | похожие · история цены |
| POST | `/catalog/listings/{id}/contact-events/` | `{kind, consent_transfer}` → при согласии создаётся Lead у автора |
| GET | `/catalog/home/` | блоки главной |
| GET | `/catalog/complexes/{id}/` · `/layouts/` | ЖК и планировки |
| POST | `/catalog/complexes/{id}/requests/` | заявка в отдел продаж застройщика |
| GET | `/catalog/pros/{id}/` · `/listings/` · `/reels/` | публичный профиль специалиста |
| GET | `/reels/feed/?tab=for_you|nearby|new_buildings&cursor=` | лента Reels |
| POST | `/reels/{id}/events/` | показ, досмотр 25/50/75/100, сохранение, переход |
| POST | `/complaints/` | жалоба |

**B2C-пользователь:** `GET/POST/DELETE /me/favorites/`, `GET/POST/PATCH/DELETE /me/saved-searches/`, `GET/DELETE /me/history/`, `GET /me/notifications/`, `POST /me/notifications/read-all/`, `GET /me/purchases/`.

**Подбор риелтора:** `POST /realtor-requests/` → `GET /realtor-requests/{id}/matches/` → `POST /realtor-requests/{id}/choose/ {pro_id}` → `POST /realtor-requests/{id}/cancel/`.

**Частные объявления и публикация (общие для B2C и B2B)**
| Метод | Путь | Назначение |
|---|---|---|
| POST | `/properties/` | создать черновик (PERSONAL workspace для частника) |
| GET / PATCH / DELETE | `/properties/{id}/` | карточка (внутренние поля — только владельцу) |
| GET | `/properties/?status=&publication=&scope=mine|org|shared` | реестр |
| POST | `/media/presign/` | `{kind, mime, size}` → `{upload_url, media_id}` |
| POST | `/media/{id}/complete/` | запуск обработки |
| POST | `/properties/{id}/listing/` | настроить и отправить на модерацию (проверка лимита / слота) |
| POST | `/listings/{id}/pause/` · `/resume/` · `/mark-sold/` · `/archive/` | управление |
| GET | `/listings/{id}/stats/?period=` | показы, просмотры, избранное, клики, лиды |
| GET | `/me/listing-quota/` | лимит бесплатных публикаций / тарифа |

**CRM (B2B)**
| Метод | Путь |
|---|---|
| CRUD | `/crm/contacts/`, `/crm/contacts/{id}/` (+ `/match-properties/`, `/merge/`) |
| CRUD | `/crm/leads/` (фильтры stage, source, property, responsible), `/crm/leads/{id}/stage/`, `/crm/leads/{id}/activities/`, `/crm/leads/{id}/merge/` |
| CRUD | `/crm/tasks/` |
| POST | `/crm/pdf/ {property_id, template_id, fields[], photos[]}` → ссылка на PDF |
| CRUD | `/sharing/grants/`, `POST /sharing/grants/{id}/accept|revoke/` |
| POST | `/sharing/operations/` (SHARING / IMPORT / TRANSFER), `/sharing/operations/{id}/confirm/` |
| GET | `/analytics/portfolio/`, `/analytics/listings/{id}/` |
| CRUD | `/orgs/{id}/members/`, `/orgs/{id}/invitations/`, `/orgs/{id}/teams/`, `/orgs/{id}/roles/` |
| GET | `/orgs/{id}/audit/` |
| POST | `/exports/` (асинхронно, ссылка с ограниченным сроком жизни) |

**Роли:** `POST /roles/applications/`, `PATCH /roles/applications/{id}/`, `POST /roles/applications/{id}/submit/`, `GET /roles/applications/{id}/`, `POST /invitations/{code}/accept/`.

**Деньги**
| Метод | Путь | Назначение |
|---|---|---|
| GET | `/billing/plans/` · `/billing/products/` | тарифы и разовые услуги (цены из конфигурации) |
| POST | `/billing/orders/` | `{product|plan, period, target_id, use_bonus}` + Idempotency-Key → `{order_id, payment_url}` |
| GET | `/billing/orders/{id}/` | статус (polling на PAY-03 каждые 2 с, максимум 60 с) |
| POST | `/billing/webhooks/{provider}/` | приём webhook (проверка подписи, идемпотентность по provider_payment_id) |
| GET | `/billing/subscription/` · PATCH `auto_renew` | подписка |
| GET | `/analytics/reports/{listing_id}/` | купленный отчёт (проверка Entitlement) · `/pdf/` |

**Бонусы:** `GET /rewards/balance/`, `/rewards/ledger/`, `/rewards/quests/`, `/rewards/quests/{id}/`, `POST /rewards/quests/{id}/claim/`, `GET /rewards/items/`, `POST /rewards/redeem/ {item, target_id}` (Idempotency-Key), `GET /rewards/referrals/`.

**Застройщик (веб):** CRUD `/dev/complexes/`, `/dev/buildings/`, `/dev/layouts/`, `/dev/units/` (+ `bulk-price/`, `import/`), `/dev/promotions/`.

**Админка:** очереди `/admin-api/role-applications/`, `/admin-api/moderation/`, `/admin-api/complaints/` с действиями `approve | reject | request-info`, ручные операции `/admin-api/ledger/adjust/` и `/admin-api/refunds/` — только для сотрудников с отдельным правом, с обязательным `reason`.

---

## 10. Статусные модели

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PENDING: отправить
  PENDING --> PUBLISHED: одобрено
  PENDING --> REJECTED: отказ + причина
  REJECTED --> PENDING: исправить
  PUBLISHED --> PAUSED: снять / подписка истекла / жалоба
  PAUSED --> PENDING: возобновить
  PUBLISHED --> PENDING: существенная правка
  PUBLISHED --> ARCHIVED: продано / сдано
  PAUSED --> ARCHIVED
```
*Listing.* Существенными правками считаются цена (изменение > X % ⚠), адрес, категория, фото и описание. Остальные правки применяются без повторной модерации.

| Сущность | Переходы |
|---|---|
| Lead | NEW → FIRST_CONTACT → VIEWING → NEGOTIATION → WON (сумма). Из любого этапа → LOST (причина обязательна) |
| RoleProfile | DRAFT → PENDING → APPROVED / NEEDS_INFO (→ PENDING) / REJECTED (→ апелляция → PENDING). APPROVED → REVOKED |
| Order | CREATED → PENDING → PAID → Entitlement выдан. PENDING → FAILED / EXPIRED (сверка с провайдером). PAID → REFUNDED |
| QuestProgress | AVAILABLE → IN_PROGRESS → ON_REVIEW → DONE (+LedgerEntry) / REJECTED. Позже фрод → REVERSAL |
| Complaint | NEW → IN_PROGRESS → CONFIRMED (объект скрыт) / DISMISSED. CONFIRMED → APPEAL → RESTORED / CONFIRMED |
| AccessGrant | INVITED → ACTIVE → REVOKED / EXPIRED |

Все переходы выполняются только сервисными функциями backend (`services.py`), никогда прямым PATCH поля `status`. Каждый переход пишется в историю или аудит.

---

## 11. Ключевые бизнес-правила

1. **Публикация.** Внутренние поля Property (собственник, комиссия, заметки, источник, эксклюзив) никогда не попадают в Listing, ответы каталога, PDF и выгрузки для третьих лиц. Покрывается тестом сериализаторов.
2. **Лимиты.** У частника N бесплатных публикаций ⚠, сверх лимита — за «кирпичи» или деньги. У риелтора лимит по тарифу. Проверка лимита и резерв слота выполняются атомарно (`select_for_update`).
3. **Лид.** Создаётся только: (а) при согласии клиента на передачу контакта (C-12, C-40, C-14), (б) вручную риелтором (R-25), (в) из формы ЖК. Клик по кнопке «Позвонить» без согласия — это `ContactEvent`, а не лид.
4. **Дубли.** При создании Property проверяются адрес + категория + площадь ± 3 % + perceptual hash фото: показывается предупреждение (409 с `possible_duplicates`). Дубли лидов и контактов — по телефону внутри workspace.
5. **Модерация.** Автопроверки: телефоны и ссылки в тексте, стоп-слова, аномальная цена относительно района, повтор фото чужих объявлений. Результат — флаги для модератора, а не автоотказ ⚠.
6. **Платежи.** Доступ выдаётся только по webhook с валидной подписью или по результату сверки со статусом провайдера. Редирект на `return_url` ничего не активирует. Повторный webhook не создаёт второй Entitlement.
7. **Бонусы.** Баланс меняется только записью LedgerEntry. Списание проверяет баланс в транзакции. Возврат — отдельной записью со ссылкой на исходную. Саморефералы (совпадение телефона, устройства или платёжных данных) блокируются. «Кирпичи» не выводятся в деньги.
8. **Подписка истекла.** Публикации переходят в PAUSED, CRM доступна только на чтение ⚠ (политика в ConfigKey).
9. **Уход сотрудника.** Membership деактивируется, объекты и клиенты остаются у организации, руководитель получает задачу на переназначение ответственного.
10. **Передача клиентских данных** другому workspace возможна только при `legal_basis` = согласие. Массовая передача без основания блокируется.
11. **Статистика.** View — каждое открытие карточки. Собственные просмотры автора и боты (по User-Agent и частоте) исключаются. Уникальность в MVP не считается.
12. **Push** не содержит персональных данных клиентов («Новый лид по объекту №123», без имени и телефона).
13. **Удаление аккаунта** — мягкое, ПД обезличиваются через N дней ⚠. Финансовые записи и Ledger хранятся по закону.

---

## 12. Интеграции

| Интеграция | Требование | Статус |
|---|---|---|
| SMS-шлюз | Адаптер `SmsProvider` (send, status). Резервный провайдер. Шаблон «Кирпичи: код 1234» | Провайдер ⚠ |
| Платёжный провайдер | Адаптер `PaymentProvider` (create_payment, get_status, refund, verify_webhook). Методы: карты, Элкарт, кошельки, QR — что поддерживает провайдер | Провайдер ⚠ |
| Карты и геокодинг | Адаптер на backend для подсказок адресов и обратного геокодинга, клиентские тайлы в RN | Провайдер ⚠ |
| Push | FCM (Android), APNs (iOS) через expo-notifications. Backend отправляет через FCM HTTP v1 / Expo Push API | Да |
| S3 / CDN | Приватный бакет для документов и CRM-медиа, публичный (через CDN) для опубликованных медиа | Да |
| Мессенджеры | Только deep links: `https://wa.me/{phone}?text=…`, `https://t.me/{username}`. Текст: «Здравствуйте! Нашёл ваше объявление в Кирпичах: {url}» | Да |
| Email | Транзакционные письма (чеки, выгрузки) через SMTP / ESP | Опционально |

Все адаптеры имеют фейковую реализацию для dev и stage (OTP-код `0000` только на stage с allow-list номеров).

---

## 13. Нефункциональные требования

### 13.1 Производительность
| Метрика | Цель |
|---|---|
| Холодный старт приложения (средний Android, 4G) | ≤ 2.5 с до интерактивной главной (кеш) |
| Ответ API p95 (каталог, карточка) | ≤ 300 мс; поиск с гео-фильтром p95 ≤ 500 мс |
| Прокрутка ленты и списков | 60 fps, FlashList, без «прыжков» изображений |
| Первый кадр Reels | ≤ 1 с при предзагрузке |
| Размер приложения | ≤ 60 МБ (Android AAB) |
| Изображения | WebP, превью ≤ 80 КБ, ленивая загрузка |

### 13.2 Поддерживаемые платформы
iOS 15+, Android 8.0 (API 26)+. Телефоны (планшет — масштабированная вёрстка без отдельного дизайна). Ориентация — портретная.

### 13.3 Офлайн и плохая сеть
Кеш последней выдачи, карточек из избранного и черновиков (MMKV). Офлайн-баннер (carbon). Действия записи — с повтором. Загрузка медиа возобновляется после обрыва.

### 13.4 Безопасность
- Только HTTPS (TLS 1.2+). Certificate pinning — по решению ⚠.
- Токены хранятся в SecureStore. Refresh с ротацией, обнаружение повторного использования → отзыв всех сессий.
- Rate limits: OTP — 1 запрос в 60 с и 5 в час на номер, 20 в час на IP. Проверка кода — 5 попыток. Поиск — 60 в минуту на устройство.
- Документы ролей и CRM-медиа — приватные S3-ключи, выдача по presigned GET на 5 мин после проверки прав.
- Защита от IDOR: все запросы к объектам фильтруются по workspace или правам в queryset (тесты на каждый ViewSet).
- Админка: 2FA, отдельный домен, allow-list IP ⚠, журнал всех действий.
- OWASP MASVS L1 для приложения, OWASP ASVS L2 для API.

### 13.5 Персональные данные
Журнал согласий с версиями документов. Минимизация: телефон клиента показывается риелтору только при наличии лида. Выгрузка и удаление ПД по запросу. Хранение в соответствии с законодательством КР о персональных данных ⚠ (юридическая проверка).

### 13.6 Аналитика событий
Таблица `AnalyticsEvent` (event, account_id / device_id, entity, props JSONB, at), пишется батчем через `POST /events/batch/`. Обязательные события:
`app_open, onboarding_done, otp_requested, otp_verified, search, filter_apply, map_open, listing_impression, listing_view, gallery_open, favorite_add, contact_reveal, call_click, whatsapp_click, telegram_click, lead_created, saved_search_created, reels_view_25/50/75/100, reels_to_card, analytics_preview, order_created, order_paid, listing_submitted, listing_approved, quest_done, reward_redeemed, role_applied, role_approved, cabinet_switch`.

### 13.7 Качество и сопровождение
- Покрытие тестами: backend ≥ 70 % в целом и ≥ 80 % для billing, rewards и permissions. Mobile — unit-тесты для хуков и форм, E2E (Maestro) для 10 сквозных сценариев (14.3).
- CI: lint, typecheck, тесты, сборка. Миграции проверяются на обратную совместимость.
- OTA-обновления (EAS Update) — только JS-исправления; каналы `production` / `staging`.
- Логи без ПД (маскирование телефонов `+996 *** ** 34`).

---

## 14. Этапы, приёмка и сдача

### 14.1 Этапы
| Этап | Содержание | Экраны |
|---|---|---|
| 0. Фундамент | Репозитории, CI/CD, окружения, дизайн-токены и UI-kit, OpenAPI-генерация, справочники и гео, конфигурация | — |
| 1. Вход и каталог | OTP, профиль, главная, поиск, фильтры, карта, карточка, галерея, связь (ContactEvent), избранное, сохранённые поиски, история, уведомления, жалобы | AUTH-*, C-01…C-33, P-01…P-03 |
| 2. Частный продавец и модерация | Мастер публикации, медиа-загрузка, мои объявления, очередь модерации в админке | SELL-*, A-00…A-06 |
| 3. Роли и кабинет риелтора | Заявки на роль, верификация, B2B-кабинет: объекты, публикация, лиды, клиенты, задачи, Reels, PDF, подбор риелтора | ROLE-*, R-*, C-40…C-43, A-03 |
| 4. Деньги и бонусы | Платёжный провайдер, тарифы, продвижение, аналитика объекта, бонусы, задания, рефералы, финансы в админке | PAY-*, R-13, R-14, C-15, C-16, BON-*, A-07…A-11 |
| 5. Веб-CRM и застройщик | Фронтенд веб-CRM, совместный доступ, команды, застройщик | W-*, D-* |

### 14.2 Критерии готовности (DoD) для каждой задачи
Экран соответствует приложению А (поля, кнопки, состояния: загрузка, пусто, ошибка, офлайн). Токены из `theme` — без «магических» цветов и отступов. Тексты в i18n (RU обязательно, KG / EN — ключи). Доступность (labels, размеры нажатия). Права проверены на backend и покрыты тестом. События аналитики отправляются. Есть OpenAPI-описание. Проверено на iOS и Android.

### 14.3 Приёмочные сценарии
1. **Клиент находит квартиру и связывается с риелтором:** гость → поиск с фильтрами → карточка → «Позвонить» → вход по OTP → согласие на передачу контакта → у риелтора появляется лид с источником «Кирпичи: звонок».
2. **Частный продавец публикует квартиру:** мастер из 5 шагов → модерация → публикация → push автору → статистика в SELL-05.
3. **Публикация из CRM:** объект с внутренними полями → публикация → в каталоге нет ни одного внутреннего поля (проверка по ответу API).
4. **Лид из B2C в CRM:** согласие → лид → push риелтору без ПД → смена этапа → история.
5. **Подписка:** лимит исчерпан → оплата → webhook → лимит увеличен. Повторный webhook ничего не меняет.
6. **Бонусы:** задание → начисление → списание на поднятие → объявление поднято. Двойное нажатие «Подтвердить» не создаёт двойного списания.
7. **Совместная база:** выдать доступ к 10 объектам → коллега видит их без внутренних полей → отзыв → доступ пропадает сразу → всё в аудите.
8. **Подбор риелтора:** запрос → выбор → лид «Подбор риелтора» → смена риелтора отзывает согласие.
9. **Подключение роли:** анкета → документы → проверка → одобрено → B2B-кабинет.
10. **Аналитика за 200 сом:** превью → заказ → оплата → отчёт и PDF → доступ в «Мои покупки».

### 14.4 Что передаётся заказчику
Исходный код (mobile, backend, web) в репозиториях заказчика. Сборки в App Store Connect / Google Play Console заказчика. Инфраструктура как код (docker-compose / Terraform). OpenAPI-спецификация. README по развёртыванию. Учётные записи сервисов на имя заказчика. Чек-лист приёмки по 14.3.

---

## 15. Открытые решения

| # | Вопрос | Где влияет |
|---|---|---|
| 1 | Платёжный провайдер и методы оплаты | PAY-*, billing |
| 2 | SMS-провайдер; длина, срок жизни кода и число попыток OTP | AUTH-04, AUTH-05 |
| 3 | Провайдер карт и геокодинга | C-04, SELL-03, R-03 |
| 4 | Цены, лимиты и периоды тарифов Pro / Max / Ultra; что происходит при истечении подписки | R-13, W-20, правило 8 |
| 5 | Число бесплатных публикаций частника, стоимость в «кирпичах», срок публикации | SELL-01, SELL-07 |
| 6 | Правовой режим и срок жизни «кирпичей», можно ли оплачивать ими аналитику и продвижение | BON-*, C-15, R-14 |
| 7 | Состав отчёта аналитики, срок доступа, правила возврата | C-15, C-16 |
| 8 | Модель подбора риелтора (выбор клиентом / автоматически), платность для риелтора | C-40…C-43 |
| 9 | Показывать ли телефон автора гостю без входа | C-12 |
| 10 | SLA модерации объявлений и заявок на роль | SELL-08, ROLE-05 |
| 11 | Набор документов для каждой роли | ROLE-03 |
| 12 | Модель отзывов о риелторах | C-41 |
| 13 | Порог «существенной правки» для повторной модерации; автоотказ по флагам | Listing |
| 14 | Лицензия на шрифт Flecha (или только Inter) | Дизайн |
| 15 | Языки на старте (RU / KG / EN) | Весь интерфейс |
| 16 | Сроки хранения и обезличивания ПД, юридическая проверка | P-03, правило 13 |
| 17 | Коммерческая схема маркетплейса аналитики | W-33, W-34 |
| 18 | Веб-CRM: срок старта фронтенда (этап 5) или раньше | W-*, D-* |

---

## Приложение А. Спецификация экранов

Для каждого экрана указаны назначение, роли, откуда на него попадают, структура сверху вниз, поля (● — обязательное), кнопки и переходы, состояния и правила. В разделах 1–9 описаны экраны мобильного приложения на React Native, в разделах 10–11 — веб-CRM и кабинет застройщика (общий API), в разделе 12 — админка.

### А.1. Вход, аккаунт и роли
*Запуск приложения, OTP-авторизация, профиль, переключение кабинетов. Платформа: Мобильное приложение (Flutter).*

| ID | Экран |
|---|---|
| AUTH-01 | Splash / загрузка |
| AUTH-02 | Онбординг (3 слайда) |
| AUTH-03 | Выбор языка и города |
| AUTH-04 | Вход: номер телефона |
| AUTH-05 | Ввод OTP-кода |
| AUTH-06 | Заполнение профиля (новый аккаунт) |
| AUTH-07 | Разрешения (push, геолокация) |
| AUTH-08 | Переключатель кабинетов (bottom sheet) |
| AUTH-09 | Обязательное обновление / техработы |
| AUTH-10 | Гостевой барьер «Войдите, чтобы продолжить» |

#### AUTH-01 · Splash / загрузка

Первый экран при запуске. Проверяет версию приложения, наличие сохранённой сессии и обрабатывает входящую deep link (ссылка на объект, Reels, реферальный код).

**Роли:** Гость, B2C-клиент, Риелтор, Агентство / компания, Застройщик, Администратор  
**Откуда:** AUTH-09 (Повторить)

**Структура экрана (сверху вниз):**
1. Логотип «Кирпичи» по центру
2. Индикатор загрузки
3. Версия приложения внизу мелким шрифтом

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| — (автопереход) | Если первый запуск → онбординг | AUTH-02 Онбординг (3 слайда) |
| — (автопереход) | Есть действующий токен → главная активного кабинета (B2C или B2B) | C-01 Главная (таб «Главная») |
| — (автопереход) | Есть токен и последний активный кабинет = профессиональный | R-01 Дашборд риелтора (таб «Дашборд») |
| — (автопереход) | Нет сессии, онбординг уже пройден → главная в гостевом режиме | C-01 Главная (таб «Главная») |
| — (автопереход) | Версия ниже минимально поддерживаемой → экран обязательного обновления | AUTH-09 Обязательное обновление / техработы |

**Состояния:**
- Загрузка: не более ~2–3 c, затем переход даже при медленной сети (данные догружаются на целевом экране)
- Нет интернета: переход на главную с офлайн-плашкой и кешем последней выдачи
- Deep link: параметры сохраняются и применяются после входа (например, откроется карточка объекта или будет привязан реферальный код)

**Правила:**
- Минимальная версия и флаг принудительного обновления приходят с backend (конфигурация), а не зашиты в Flutter
- Обновление токена (refresh) выполняется здесь же, без показа экрана входа

---

#### AUTH-02 · Онбординг (3 слайда)

Короткое знакомство с платформой при первом запуске: поиск недвижимости, Reels, бонусы «кирпичи».

**Роли:** Гость  
**Откуда:** AUTH-01 (— (автопереход))

**Структура экрана (сверху вниз):**
1. Кнопка «Пропустить» справа сверху
2. Иллюстрация слайда
3. Заголовок + 1–2 строки текста
4. Индикатор слайдов (3 точки)
5. Основная кнопка «Далее» / «Начать»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Пропустить | Сразу к выбору города | AUTH-03 Выбор языка и города |
| Далее | Следующий слайд (свайп влево делает то же) | — |
| Начать (на 3-м слайде) | Сохраняет флаг onboarding_done=true локально | AUTH-03 Выбор языка и города |

**Правила:**
- Тексты слайдов редактируются через админку (контент-конфигурация) или задаются в локализации приложения

> ⚠ **Требует решения:** Тексты и иллюстрации онбординга

---

#### AUTH-03 · Выбор языка и города

Устанавливает язык интерфейса и город по умолчанию для выдачи каталога. Первый рынок — Кыргызстан.

**Роли:** Гость, B2C-клиент  
**Откуда:** AUTH-02 (Пропустить); C-01 (Город в шапке)

**Структура экрана (сверху вниз):**
1. Заголовок «Где вы ищете недвижимость?»
2. Переключатель языка (RU / KG / EN)
3. Поле поиска города
4. Список городов из справочника
5. Кнопка «Определить автоматически»
6. Кнопка «Продолжить»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Язык интерфейса | Сегмент-переключатель | ● | Значения из справочника языков. По умолчанию — язык системы телефона, если поддерживается, иначе RU |
| Город | Выбор из списка + поиск | ● | Справочник «География» (город → район), управляется в админке A-07. Поиск по подстроке, без учёта регистра |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Определить автоматически | Запрашивает разрешение на геолокацию и подставляет ближайший город из справочника | — |
| Продолжить | Сохраняет язык и город в локальных настройках (и в профиле, если пользователь авторизован) | AUTH-04 Вход: номер телефона |
| Продолжить без входа | Гостевой режим: каталог и Reels доступны, избранное и контакты требуют входа | C-01 Главная (таб «Главная») |

**Состояния:**
- Геолокация запрещена: тост «Выберите город вручную», список остаётся активным
- Справочник не загрузился: кнопка «Повторить»

> ⚠ **Требует решения:** Поддерживаемые языки на старте (RU/KG/EN?)

---

#### AUTH-04 · Вход: номер телефона

Единая точка входа и регистрации. Один номер = один аккаунт; профессиональные роли подключаются к этому же аккаунту.

**Роли:** Гость  
**Откуда:** AUTH-03 (Продолжить); AUTH-05 (Изменить номер); AUTH-10 (Войти); P-01 (Войти (гость))

**Структура экрана (сверху вниз):**
1. Кнопка «Назад»
2. Заголовок «Вход в Кирпичи»
3. Поле телефона с маской и кодом страны
4. Чекбокс согласия с условиями
5. Кнопка «Получить код»
6. Ссылки на Пользовательское соглашение и Политику конфиденциальности

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Код страны | Выпадающий список | ● | По умолчанию +996 (Кыргызстан). Список стран — из конфигурации |
| Номер телефона | Телефон (маска) | ● | Маска по стране: для +996 — 9 цифр (XXX XX XX XX). Валидация длины и префикса оператора. Кнопка «Получить код» неактивна, пока номер невалиден |
| Согласие с условиями и обработкой ПД | Чекбокс | ● | Обязателен при первой регистрации. Фиксируется версия документа и дата согласия в журнале согласий (backend) |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Получить код | POST /api/v1/auth/otp/ — отправка SMS-кода. Блокируется на время таймера повторной отправки | AUTH-05 Ввод OTP-кода |
| Пользовательское соглашение | Открывает документ во встроенном просмотрщике | — |
| Политика конфиденциальности | Открывает документ во встроенном просмотрщике | — |
| Назад | Возврат на предыдущий экран (гостевой режим сохраняется) | — |

**Состояния:**
- Слишком много попыток с номера/устройства: «Попробуйте через N минут» (rate limit на backend)
- Номер заблокирован администратором: экран-сообщение с контактом поддержки
- Ошибка сети: кнопка повторить, введённый номер сохраняется

**Правила:**
- Антибот: лимит запросов OTP на номер, IP и устройство
- Текст SMS не содержит ничего, кроме кода и названия сервиса

---

#### AUTH-05 · Ввод OTP-кода

Подтверждение номера одноразовым кодом. Успешная проверка создаёт аккаунт (если его не было) и сессию.

**Роли:** Гость  
**Откуда:** AUTH-04 (Получить код); P-02 (Сменить номер)

**Структура экрана (сверху вниз):**
1. Кнопка «Назад»
2. Текст «Код отправлен на +996 XXX…» + ссылка «Изменить»
3. 4–6 ячеек ввода кода
4. Таймер «Отправить повторно через 0:59»
5. Кнопка «Отправить код повторно»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Код из SMS | Цифровые ячейки | ● | Длина кода задаётся конфигурацией (4–6). Автоподстановка из SMS (Android SMS Retriever / iOS one-time-code). Проверка запускается автоматически после ввода последней цифры |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Изменить номер | Возврат к вводу телефона | AUTH-04 Вход: номер телефона |
| Отправить код повторно | Активна после окончания таймера; повторный POST /auth/otp/ | — |
| — (успешная проверка, новый пользователь) | Создаётся Account, выдаются access/refresh токены | AUTH-06 Заполнение профиля (новый аккаунт) |
| — (успешная проверка, существующий пользователь) | Вход; применяется отложенная deep link, если была | C-01 Главная (таб «Главная») |

**Состояния:**
- Неверный код: ячейки подсвечиваются красным, счётчик оставшихся попыток
- Код истёк: сообщение + активная кнопка повторной отправки
- Попытки исчерпаны: блокировка ввода на N минут

> ⚠ **Требует решения:** Длина OTP, срок жизни кода, число попыток

---

#### AUTH-06 · Заполнение профиля (новый аккаунт)

Минимальные данные B2C-профиля после первой регистрации. Можно пропустить — данные запрашиваются позже при первом обращении к риелтору.

**Роли:** B2C-клиент  
**Откуда:** AUTH-05 (— (успешная проверка, новый пользователь))

**Структура экрана (сверху вниз):**
1. Заголовок «Как к вам обращаться?»
2. Аватар (необязательно)
3. Поле «Имя»
4. Поле «Реферальный код» (свернуто/предзаполнено)
5. Кнопка «Готово»
6. Ссылка «Пропустить»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Аватар | Фото (камера/галерея) | ○ | JPEG/PNG/HEIC, обрезка 1:1, сжатие на клиенте, загрузка в S3 через backend |
| Имя | Текст | ● | 2–50 символов, буквы, пробел, дефис. Показывается риелтору при обращении |
| Реферальный код | Текст | ○ | Подставляется автоматически, если вход был по реферальной ссылке. Проверяется на backend; саморефералы блокируются. Привязка возможна только при регистрации |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Готово | Сохраняет профиль; привязывает реферала (начисление — только после квалифицирующего события) | AUTH-07 Разрешения (push, геолокация) |
| Пропустить | Профиль без имени; имя будет запрошено при первом контакте | AUTH-07 Разрешения (push, геолокация) |

**Состояния:**
- Реферальный код не найден: подсказка под полем, сохранение остального профиля не блокируется

---

#### AUTH-07 · Разрешения (push, геолокация)

Объясняет пользователю, зачем нужны уведомления и геолокация, перед системными диалогами.

**Роли:** B2C-клиент  
**Откуда:** AUTH-06 (Готово)

**Структура экрана (сверху вниз):**
1. Иллюстрация
2. Блок «Уведомления: новые объекты по сохранённым поискам, ответы риелторов»
3. Блок «Геолокация: объекты рядом на карте»
4. Кнопка «Разрешить»
5. Ссылка «Не сейчас»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Разрешить | Последовательно вызывает системные запросы push и геолокации; push-токен отправляется на backend | C-01 Главная (таб «Главная») |
| Не сейчас | Переход без запросов; повторное предложение — при сохранении поиска или открытии карты | C-01 Главная (таб «Главная») |

---

#### AUTH-08 · Переключатель кабинетов (bottom sheet)

Переключение между B2C-кабинетом и подключёнными профессиональными ролями внутри одного аккаунта. Не создаёт новый аккаунт.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** P-01 (Сменить кабинет); R-01 (Название кабинета)

**Структура экрана (сверху вниз):**
1. Заголовок «Кабинет»
2. Строка «Личный (покупатель)» ✓
3. Строки подключённых ролей: Риелтор / Агентство «Название» / Стройкомпания «Название» со статусом
4. Кнопка «+ Подключить профессиональную роль»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Активный кабинет | Радио-список | ● | Только роли со статусом «Одобрено» доступны для выбора; роли «На проверке» / «Нужны сведения» показываются неактивными со статусом |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Личный (покупатель) | Переключение на B2C-таббар | C-01 Главная (таб «Главная») |
| Риелтор / Агентство | Переключение на B2B-таббар; права проверяются по роли, членству и тарифу | R-01 Дашборд риелтора (таб «Дашборд») |
| Стройкомпания | Открывает подсказку «Кабинет застройщика работает в веб-CRM» + ссылку | W-01 Вход в веб-CRM |
| Роль «На проверке» | Открывает статус заявки | ROLE-05 Статус заявки на роль |
| + Подключить профессиональную роль | Старт мастера подключения роли | ROLE-01 Выбор профессиональной роли |

**Правила:**
- Последний активный кабинет запоминается и открывается при следующем запуске
- Права каждой роли проверяются backend-ом отдельно; переключение в UI не даёт прав само по себе

---

#### AUTH-09 · Обязательное обновление / техработы

Блокирующий экран, если версия приложения устарела или включён режим технических работ.

**Роли:** Гость, B2C-клиент, Риелтор, Агентство / компания, Застройщик, Администратор  
**Откуда:** AUTH-01 (— (автопереход))

**Структура экрана (сверху вниз):**
1. Иллюстрация
2. Заголовок и текст причины
3. Кнопка «Обновить» (App Store / Google Play)
4. Кнопка «Повторить» (для техработ)

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Обновить | Открывает страницу приложения в магазине | — |
| Повторить | Повторная проверка статуса сервиса | AUTH-01 Splash / загрузка |

---

#### AUTH-10 · Гостевой барьер «Войдите, чтобы продолжить»

Bottom sheet, который появляется у гостя при действиях, требующих аккаунта: избранное, связь с риелтором, публикация, покупка аналитики, бонусы.

**Роли:** Гость  
**Откуда:** C-02 (Сердечко); C-10 (Избранное (сердечко))

**Структура экрана (сверху вниз):**
1. Иконка действия
2. Текст «Чтобы сохранить объект, войдите по номеру телефона»
3. Кнопка «Войти»
4. Ссылка «Позже»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Войти | Переход ко входу; после входа исходное действие выполняется автоматически (pending action) | AUTH-04 Вход: номер телефона |
| Позже | Закрывает шторку | — |

---

### А.2. B2C — поиск, карточка, Reels
*Главная, каталог, фильтры, карта, карточка объекта, связь, видеолента, избранное. Платформа: Мобильное приложение (Flutter).*

| ID | Экран |
|---|---|
| C-01 | Главная (таб «Главная») |
| C-02 | Поиск — список результатов |
| C-03 | Фильтры |
| C-04 | Поиск на карте |
| C-05 | Сохранение поиска (bottom sheet) |
| C-10 | Карточка объекта (объявление) |
| C-11 | Полноэкранный просмотр медиа |
| C-12 | Связаться с автором (bottom sheet) |
| C-13 | Жалоба на объявление / Reels / профиль |
| C-14 | Карточка ЖК (публичная) |
| C-15 | Аналитика объекта — превью (200 сом) |
| C-16 | Отчёт аналитики объекта |
| C-20 | Лента Reels (таб «Reels») |
| C-31 | Избранное (таб «Избранное») |
| C-32 | Сохранённые поиски |
| C-33 | История просмотров |

#### C-01 · Главная (таб «Главная»)

Стартовый экран B2C: быстрый вход в поиск по категориям, подборки, новые объекты, новостройки и Reels.

**Роли:** Гость, B2C-клиент  
**Откуда:** AUTH-01 (— (автопереход)); AUTH-03 (Продолжить без входа); AUTH-05 (— (успешная проверка, существующий пользователь)); AUTH-07 (Разрешить); AUTH-08 (Личный (покупатель)); C-43 (Отменить запрос); SELL-08 (На главную); P-01 (Выйти); Таббар B2C

**Структура экрана (сверху вниз):**
1. Шапка: город (тап → смена города), иконка уведомлений с бейджем, баланс «кирпичей» (для авторизованных)
2. Строка поиска «Район, ЖК, улица…» (тап → поиск)
3. Чипы сделки: Купить · Снять · Новостройки
4. Плитки категорий: Квартиры · Дома и участки · Коммерческая · Новостройки
5. Карусель «Reels рядом с вами» (превью видео)
6. Блок «Новые объекты» (горизонтальный список карточек)
7. Блок «Новостройки» (ЖК застройщиков)
8. Баннер «Найти персонального риелтора»
9. Баннер заданий «Получите кирпичи» (для авторизованных)
10. Нижний таббар B2C: Главная · Поиск · Reels · Избранное · Профиль

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Город в шапке | Смена города | AUTH-03 Выбор языка и города |
| Колокольчик | Центр уведомлений (гость → барьер входа) | C-30 Центр уведомлений |
| Баланс «кирпичей» | Кошелёк бонусов | BON-01 Кошелёк «кирпичей» |
| Строка поиска | Открывает поиск с фокусом на поле ввода и подсказками | C-02 Поиск — список результатов |
| Чип «Купить» / «Снять» | Поиск с предустановленным типом сделки | C-02 Поиск — список результатов |
| Плитка категории | Поиск с фильтром по категории | C-02 Поиск — список результатов |
| Плитка / чип «Новостройки» | Поиск с категорией «Новостройки» | C-02 Поиск — список результатов |
| Превью Reels | Лента Reels с этого видео | C-20 Лента Reels (таб «Reels») |
| Карточка объекта в подборке | Карточка объекта | C-10 Карточка объекта (объявление) |
| Сердечко на карточке | Добавить / убрать из избранного (гость → барьер) | — |
| Карточка ЖК | Карточка ЖК (публичная) | C-14 Карточка ЖК (публичная) |
| Баннер «Найти риелтора» | Запрос на подбор риелтора | C-40 Запрос на подбор риелтора |
| Баннер заданий | Каталог заданий | BON-02 Каталог заданий |
| Таб «Поиск» | Переход | C-02 Поиск — список результатов |
| Таб «Reels» | Переход | C-20 Лента Reels (таб «Reels») |
| Таб «Избранное» | Переход | C-31 Избранное (таб «Избранное») |
| Таб «Профиль» | Переход | P-01 Профиль (таб «Профиль») |

**Состояния:**
- Загрузка: скелетоны блоков
- Нет интернета: кешированная главная + плашка «Нет соединения»
- Пустой блок (нет новостроек в городе): блок скрывается
- Pull-to-refresh обновляет все блоки

**Правила:**
- Порядок и видимость блоков главной настраиваются в админке (контент-конфигурация)
- Платно продвигаемые объекты в подборках помечаются меткой «Реклама» / «Продвижение»

---

#### C-02 · Поиск — список результатов

Основная выдача каталога. Одинаково работает для частных и профессиональных публикаций.

**Роли:** Гость, B2C-клиент  
**Откуда:** C-01 (Строка поиска); C-03 (Показать N объектов); C-04 (Список); C-05 (Сохранить); C-14 (Планировка); C-32 (Строка поиска); C-30 (Уведомление «Новые объекты по поиску»); Таббар B2C

**Структура экрана (сверху вниз):**
1. Строка поиска с текущим запросом + кнопка «Назад»
2. Панель: Фильтры (с бейджем числа активных) · Сортировка · Карта
3. Чипы активных фильтров с крестиком (горизонтальный скролл)
4. Счётчик «Найдено 1 248 объектов»
5. Список карточек: фото-карусель, цена, цена за м², комнаты · площадь · этаж, район/адрес, метка автора (Частное / Риелтор / Агентство / Застройщик), значок «Проверено», метки «Продвижение», сердечко
6. Кнопка «Сохранить поиск» (плавающая или в конце первой страницы)
7. Нижний таббар B2C: Главная · Поиск · Reels · Избранное · Профиль

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Поисковый запрос | Текст с подсказками | ○ | Подсказки: районы, улицы, ЖК, застройщики. Минимум 2 символа для запроса подсказок, debounce ~300 мс |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Фильтры | Экран фильтров | C-03 Фильтры |
| Сортировка | Bottom sheet: Сначала новые · Дешевле · Дороже · По цене за м² · По релевантности | — |
| Карта | Те же результаты на карте | C-04 Поиск на карте |
| Крестик на чипе фильтра | Снимает фильтр, выдача обновляется | — |
| Карточка объекта | Карточка объекта | C-10 Карточка объекта (объявление) |
| Сердечко | Избранное (гость → барьер) | AUTH-10 Гостевой барьер «Войдите, чтобы продолжить» |
| Сохранить поиск | Сохраняет параметры и включает уведомления о новых объектах (гость → барьер) | C-05 Сохранение поиска (bottom sheet) |
| Подсказка «ЖК …» | Карточка ЖК | C-14 Карточка ЖК (публичная) |

**Состояния:**
- Загрузка следующей страницы: пагинация (курсорная), спиннер внизу
- Пусто: «Ничего не найдено» + кнопки «Сбросить фильтры» и «Сохранить поиск — сообщим, когда появится»
- Ошибка: «Не удалось загрузить» + «Повторить»

**Правила:**
- Заблокированные, снятые с публикации и проданные объекты в выдачу не попадают
- Антидубликаты: схожие объекты (адрес + фото + характеристики) группируются или скрываются по правилу backend
- Каждый показ карточки в выдаче пишется как событие impression (аналитика), не как лид

---

#### C-03 · Фильтры

Полный набор фильтров каталога. Набор полей зависит от выбранной категории (динамическая форма из справочника).

**Роли:** Гость, B2C-клиент  
**Откуда:** C-02 (Фильтры); C-04 (Фильтры)

**Структура экрана (сверху вниз):**
1. Шапка: «Фильтры» + «Сбросить»
2. Секции полей (ниже)
3. Липкая кнопка «Показать 1 248 объектов» (счётчик обновляется при изменении)

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Тип сделки | Сегмент | ● | Купить / Снять. «Посуточно» — только после отдельного продуктового решения |
| Категория | Чипы | ● | Квартиры, Комнаты, Дома, Участки, Коммерческая, Новостройки (из справочника категорий) |
| Город → район | Мультивыбор | ○ | Справочник географии; можно выбрать несколько районов |
| Цена от / до | Число + валюта | ○ | Сом / USD (валюта отображения — из настроек). Ползунок + поля ввода. «От» ≤ «До» |
| Цена за м² | Диапазон | ○ | Только для продажи |
| Комнаты | Чипы мультивыбор | ○ | Студия, 1, 2, 3, 4, 5+ |
| Площадь общая, м² | Диапазон | ○ | Для участков — площадь земли в сотках |
| Этаж | Диапазон + чекбоксы | ○ | «Не первый», «Не последний», «Только последний» |
| Этажность дома | Диапазон | ○ |  |
| Состояние / ремонт | Мультивыбор | ○ | ПСО, черновая, косметический, евроремонт, дизайнерский (справочник) |
| Тип дома | Мультивыбор | ○ | Кирпич, монолит, панель и т.д. (справочник) |
| Документы | Мультивыбор | ○ | Красная книга, тех. паспорт, договор долевого участия (справочник) |
| Срок сдачи | Выбор квартала/года | ○ | Только для новостроек |
| Коммуникации | Мультивыбор | ○ | Для домов/участков: свет, вода, газ, канализация |
| Автор объявления | Мультивыбор | ○ | Собственник / Риелтор / Агентство / Застройщик |
| Только с видео (Reels) | Переключатель | ○ |  |
| Только проверенные | Переключатель | ○ | Объявления/авторы с отметкой проверки модерации |
| Дата публикации | Сегмент | ○ | За сутки / неделю / месяц / всё время |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сбросить | Очищает все фильтры, кроме города | — |
| Показать N объектов | Применяет фильтры, возврат к выдаче | C-02 Поиск — список результатов |
| Закрыть (крестик) | Возврат без применения изменений | C-02 Поиск — список результатов |

**Правила:**
- Список полей и значений приходит с backend по категории — новые параметры добавляются без релиза приложения
- Счётчик — отдельный лёгкий запрос count с debounce

---

#### C-04 · Поиск на карте

Те же результаты, что в списке, на карте с кластеризацией. Поиск в видимой области и по радиусу.

**Роли:** Гость, B2C-клиент  
**Откуда:** C-02 (Карта); C-10 (Мини-карта)

**Структура экрана (сверху вниз):**
1. Карта на весь экран
2. Сверху: строка поиска, Фильтры, переключатель «Список»
3. Кластеры с количеством / пины с ценой
4. Кнопка «Моё местоположение»
5. Кнопка «Искать в этой области» (появляется после сдвига карты)
6. Нижняя шторка с карточкой выбранного объекта / списком объектов кластера

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Пин объекта | Открывает мини-карточку в шторке | — |
| Кластер | Приближение или список объектов кластера в шторке | — |
| Мини-карточка | Карточка объекта | C-10 Карточка объекта (объявление) |
| Искать в этой области | Фильтр по границам видимой области (bbox) | — |
| Нарисовать область | Произвольный полигон пальцем; фильтр по полигону | — |
| Моё местоположение | Центрирует карту (нужно разрешение геолокации) | — |
| Список | Возврат к списку с теми же фильтрами | C-02 Поиск — список результатов |
| Фильтры | Переход | C-03 Фильтры |

**Правила:**
- Точный адрес может скрываться автором — тогда пин показывается в приблизительной зоне (круг)
- Провайдер карт — ⚠ выбрать (2GIS / Google / OSM)

> ⚠ **Требует решения:** Провайдер карт и геокодинга

---

#### C-05 · Сохранение поиска (bottom sheet)

Сохраняет текущие параметры поиска и настраивает уведомления о новых объектах.

**Роли:** B2C-клиент  
**Откуда:** C-02 (Сохранить поиск); C-32 (Изменить)

**Структура экрана (сверху вниз):**
1. Заголовок «Сохранить поиск»
2. Краткое описание параметров
3. Поле названия
4. Частота уведомлений
5. Кнопка «Сохранить»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Название | Текст | ● | По умолчанию генерируется: «2-комн., Октябрьский р-н, до 80 000 $»; до 60 символов |
| Уведомления | Сегмент | ● | Сразу / Раз в день / Выключены |
| Канал | Чекбоксы | ○ | Push (по умолчанию) / Email (если указан) |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | Создаёт SavedSearch; push-разрешение запрашивается, если не выдано | C-02 Поиск — список результатов |
| Перейти к сохранённым | Список сохранённых поисков | C-32 Сохранённые поиски |

> ⚠ **Требует решения:** Лимит числа сохранённых поисков на аккаунт

---

#### C-10 · Карточка объекта (объявление)

Главный экран конверсии: превращает просмотр в обращение к конкретному специалисту или владельцу.

**Роли:** Гость, B2C-клиент  
**Откуда:** C-01 (Карточка объекта в подборке); C-02 (Карточка объекта); C-04 (Мини-карточка); C-11 (Закрыть); C-13 (Отправить); C-14 (Квартира/лот); C-16 (Открыть объект); C-20 (Подробнее об объекте); C-31 (Карточка объекта); C-33 (Карточка); C-41 (Объект); SELL-05 (Открыть как покупатель); C-30 (Уведомление «Цена снижена»); R-05 (Посмотреть в каталоге); D-05 (Лот)

**Структура экрана (сверху вниз):**
1. Медиа-галерея на всю ширину: фото, видео/Reels, планировка; счётчик 1/12
2. Поверх галереи: Назад, Поделиться, Избранное
3. Цена крупно + цена за м² + валюта-переключатель; метка «Цена снижена» при наличии
4. Ключевые параметры иконками: комнаты · площадь · этаж/этажность · тип дома
5. Адрес, район, мини-карта (тап → полноэкранная карта)
6. Описание (сворачиваемое, «Читать полностью»)
7. Таблица характеристик (все заполненные поля категории)
8. Блок «Динамика цены» (график изменений)
9. Блок автора: фото, имя, тип (Собственник/Риелтор/Агентство/Застройщик), отметка «Проверен», рейтинг/отзывы, «На платформе с …», кнопка профиля
10. Блок «Аналитика объекта — 200 сом» (тизер с замазанными показателями)
11. Блок «Похожие объекты» (карусель)
12. Дата публикации/обновления, ID объявления, число просмотров, ссылка «Пожаловаться»
13. Липкая нижняя панель: «Позвонить» · «Написать» (WhatsApp/Telegram)

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Галерея (тап по фото) | Полноэкранный просмотр медиа | C-11 Полноэкранный просмотр медиа |
| Поделиться | Системный share с deep link на объявление | — |
| Избранное (сердечко) | Добавить / убрать (гость → барьер). Событие favorite в аналитику | AUTH-10 Гостевой барьер «Войдите, чтобы продолжить» |
| Мини-карта | Полноэкранная карта с объектом и инфраструктурой | C-04 Поиск на карте |
| Динамика цены | Раскрывает историю изменений цены (дата, старая, новая) | — |
| Блок автора / «Профиль» | Публичный профиль риелтора/агентства/застройщика | C-41 Публичный профиль специалиста / агентства / застройщика |
| Позвонить | Шторка выбора контакта и способа связи | C-12 Связаться с автором (bottom sheet) |
| Написать | Шторка выбора мессенджера | C-12 Связаться с автором (bottom sheet) |
| Узнать аналитику | Превью платного отчёта | C-15 Аналитика объекта — превью (200 сом) |
| Похожий объект | Другая карточка | C-10 Карточка объекта (объявление) |
| Пожаловаться | Форма жалобы | C-13 Жалоба на объявление / Reels / профиль |
| ЖК (если новостройка) | Карточка ЖК | C-14 Карточка ЖК (публичная) |

**Состояния:**
- Объявление снято / продано: заглушка «Объявление больше не актуально» + похожие объекты; контакты скрыты
- Объявление заблокировано: «Недоступно» без деталей
- Своё объявление: вместо кнопок связи — «Редактировать» и «Статистика» (переход в B2B/мои объявления)

**Правила:**
- Открытие карточки = событие view (не уникальный человек, не лид)
- Собственные просмотры автора и технический трафик исключаются из статистики
- Внутренние CRM-поля (комиссия, заметки, источник, контакты собственника) никогда не попадают в публичную карточку — показывается только опубликованный снимок (Listing)

---

#### C-11 · Полноэкранный просмотр медиа

Просмотр фото, видео и планировок объекта.

**Роли:** Гость, B2C-клиент  
**Откуда:** C-10 (Галерея (тап по фото))

**Структура экрана (сверху вниз):**
1. Чёрный фон, медиа по центру
2. Свайп влево/вправо, pinch-zoom
3. Вкладки: Фото · Видео · Планировка
4. Счётчик и кнопка «Закрыть»
5. Внизу кнопка «Связаться»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Закрыть | Возврат к карточке на той же позиции | C-10 Карточка объекта (объявление) |
| Связаться | Переход | C-12 Связаться с автором (bottom sheet) |

---

#### C-12 · Связаться с автором (bottom sheet)

Выбор способа связи: звонок, WhatsApp, Telegram. Фиксирует событие контакта и, при необходимости, создаёт лид в CRM автора.

**Роли:** B2C-клиент  
**Откуда:** C-10 (Позвонить); C-11 (Связаться); C-14 (Позвонить); C-43 (Позвонить / Написать); C-41 (Позвонить / Написать)

**Структура экрана (сверху вниз):**
1. Аватар и имя автора, тип
2. Кнопка «Позвонить +996 …» (номер показывается после нажатия «Показать номер»)
3. Кнопка WhatsApp
4. Кнопка Telegram
5. Чекбокс «Передать риелтору моё имя и номер» (согласие)
6. Подсказка «Сообщите, что нашли объявление в Кирпичах»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Согласие на передачу контакта | Чекбокс | ○ | Если включено — у автора в CRM создаётся лид с именем и телефоном клиента (C → Lead). Если выключено — фиксируется только анонимное событие клика |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Показать номер | Событие contact_reveal; номер отображается | — |
| Позвонить | Системный звонок (tel:). Событие call_click | — |
| WhatsApp | Официальная ссылка wa.me с шаблоном текста и ссылкой на объект. Событие messenger_click | — |
| Telegram | Ссылка t.me на username автора с шаблоном текста | — |

**Правила:**
- Клик ≠ лид: лид создаётся только при согласии клиента или после фиксации обращения риелтором вручную
- Прямой чат внутри приложения и автоматическая загрузка переписок не входят в MVP
- Гость должен войти, чтобы увидеть номер (настраивается)

> ⚠ **Требует решения:** Показывать ли номер гостю без входа

---

#### C-13 · Жалоба на объявление / Reels / профиль

Отправка жалобы в очередь модерации.

**Роли:** B2C-клиент  
**Откуда:** C-10 (Пожаловаться); C-20 (… → Пожаловаться); C-41 (Пожаловаться)

**Структура экрана (сверху вниз):**
1. Заголовок «Что не так?»
2. Список причин (радио)
3. Поле комментария
4. Прикрепить скриншот
5. Кнопка «Отправить»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Причина | Радио | ● | Объект продан/сдан · Неверная цена · Чужие фото · Мошенничество · Дубликат · Неверный адрес · Неприемлемый контент · Другое (справочник) |
| Комментарий | Многострочный текст | ○ | До 1000 символов; обязателен при причине «Другое» |
| Скриншот | Изображение | ○ | До 3 файлов |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Отправить | Создаёт Complaint, привязанный к объекту; уходит в очередь A-05 | C-10 Карточка объекта (объявление) |

**Правила:**
- Повторная жалоба от того же пользователя на тот же объект не создаётся (показывается «Вы уже пожаловались»)

---

#### C-14 · Карточка ЖК (публичная)

Публичная страница жилого комплекса застройщика: корпуса, планировки, доступные квартиры.

**Роли:** Гость, B2C-клиент  
**Откуда:** C-01 (Карточка ЖК); C-02 (Подсказка «ЖК …»); C-10 (ЖК (если новостройка)); C-41 (ЖК); D-02 (Предпросмотр)

**Структура экрана (сверху вниз):**
1. Галерея / видео ЖК
2. Название, застройщик (тап → профиль), адрес, класс
3. Сроки сдачи по корпусам/очередям
4. Инфраструктура (иконки)
5. Вкладки: Планировки · Квартиры · О ЖК · Документы · Reels
6. Список планировок: схема, комнаты, площадь, цена от, количество свободных
7. Акции застройщика
8. Липкая панель: «Позвонить в отдел продаж» · «Оставить заявку»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Планировка | Список квартир этой планировки (выдача с фильтром ЖК) | C-02 Поиск — список результатов |
| Квартира/лот | Карточка лота (тот же шаблон, что карточка объекта) | C-10 Карточка объекта (объявление) |
| Застройщик | Профиль застройщика | C-41 Публичный профиль специалиста / агентства / застройщика |
| Оставить заявку | Форма: имя, телефон, интересующая планировка, комментарий → лид в CRM отдела продаж застройщика | — |
| Позвонить | Переход | C-12 Связаться с автором (bottom sheet) |

**Правила:**
- Шахматка и бронирование — только после отдельного согласования (Этап 5)

---

#### C-15 · Аналитика объекта — превью (200 сом)

Показывает, что входит в платный аналитический отчёт по объекту, до оплаты.

**Роли:** B2C-клиент  
**Откуда:** C-10 (Узнать аналитику)

**Структура экрана (сверху вниз):**
1. Заголовок «Аналитика объекта»
2. Список показателей с замазанными значениями: цена за м² vs район, динамика цен в районе, срок экспозиции похожих объектов, история цены объекта, сравнение с похожими
3. Источник данных и дата актуальности
4. Цена «200 сом» + «Оплатить» 
5. Опция «Списать N кирпичей» (если разрешено правилами)
6. Ссылка «Условия и возврат»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Оплатить 200 сом | Создание заказа на backend (Order) и переход к оплате | PAY-01 Оформление заказа |
| Использовать кирпичи | Применяет скидку/доступ за бонусы, если разрешено каталогом вознаграждений | PAY-01 Оформление заказа |
| Условия | Текст оферты на аналитику | — |

**Состояния:**
- Уже куплено: кнопка «Открыть отчёт»
- Недостаточно данных по району: продажа отключена, «Аналитика пока недоступна для этого объекта»

**Правила:**
- Только достоверные данные: если выборка меньше порога — показатель не показывается
- Цена берётся из конфигурации, не из кода Flutter

> ⚠ **Требует решения:** Окончательный состав отчёта, срок доступа, правила возврата, можно ли платить «кирпичами»

---

#### C-16 · Отчёт аналитики объекта

Купленный отчёт. Доступен из карточки объекта и из «Мои покупки».

**Роли:** B2C-клиент  
**Откуда:** P-04 (Открыть отчёт); PAY-04 (Открыть отчёт)

**Структура экрана (сверху вниз):**
1. Шапка: объект (фото, адрес, цена), дата формирования
2. Карточки показателей с графиками
3. Сравнительная таблица похожих объектов (обезличенно)
4. Кнопка «Скачать PDF»
5. Дисклеймер о характере данных

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Скачать PDF | Генерация PDF на backend, системный share/save | — |
| Открыть объект | Переход | C-10 Карточка объекта (объявление) |

**Правила:**
- Доступ привязан к аккаунту (Entitlement); повторный доступ — по правилу конфигурации

---

#### C-20 · Лента Reels (таб «Reels»)

Вертикальная лента коротких видео, каждое привязано к объекту или профессиональному профилю.

**Роли:** Гость, B2C-клиент  
**Откуда:** C-01 (Превью Reels); C-41 (Reels); Таббар B2C

**Структура экрана (сверху вниз):**
1. Видео на весь экран, автоплей, свайп вверх — следующее
2. Справа колонка: аватар автора (+ подписаться), Сохранить (сердечко), Поделиться, «…» (пожаловаться / не интересно)
3. Снизу: цена, параметры, адрес, кнопка «Подробнее об объекте»
4. Сверху: переключатель «Для вас / Рядом / Новостройки»
5. Нижний таббар B2C: Главная · Поиск · Reels · Избранное · Профиль

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Подробнее об объекте | Карточка привязанного объекта. Событие reels_to_card | C-10 Карточка объекта (объявление) |
| Аватар автора | Профиль автора | C-41 Публичный профиль специалиста / агентства / застройщика |
| Сохранить | Объект в избранное (гость → барьер) | — |
| Поделиться | Deep link на Reels | — |
| … → Пожаловаться | Переход | C-13 Жалоба на объявление / Reels / профиль |
| … → Не интересно | Сигнал для ранжирования ленты | — |
| Тап по видео | Пауза / воспроизведение; двойной тап — сохранить | — |

**Правила:**
- Метрики: показ, досмотр до 25/50/75/100 %, сохранение, переход в карточку
- Если объект снят/заблокирован — видео автоматически скрывается из ленты
- Видео предзагружаются по 1–2 вперёд; на слабом интернете — пониженное качество

---

#### C-31 · Избранное (таб «Избранное»)

Всё сохранённое пользователем в трёх вкладках.

**Роли:** B2C-клиент  
**Откуда:** C-01 (Таб «Избранное»); Таббар B2C

**Структура экрана (сверху вниз):**
1. Вкладки: Объекты · Поиски · Риелторы
2. Объекты: список карточек со статусом («Цена снижена», «Снято с публикации»)
3. Поиски: сохранённые поиски с количеством новых
4. Риелторы: сохранённые профили
5. Ссылка «История просмотров»
6. Нижний таббар B2C: Главная · Поиск · Reels · Избранное · Профиль

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Карточка объекта | Переход | C-10 Карточка объекта (объявление) |
| Сердечко | Убрать из избранного (с undo-тостом) | — |
| Вкладка «Поиски» / сохранённый поиск | Список сохранённых поисков | C-32 Сохранённые поиски |
| Профиль риелтора | Переход | C-41 Публичный профиль специалиста / агентства / застройщика |
| История просмотров | Переход | C-33 История просмотров |
| Сравнить (выбор 2–3 объектов) | Экран сравнения: таблица параметров рядом | — |

**Состояния:**
- Гость: заглушка «Войдите, чтобы сохранять объекты» + кнопка входа
- Пусто: «Нажмите ♡ на объявлении, чтобы сохранить»

**Правила:**
- Снятые объекты остаются в избранном с пометкой, контакты скрыты

---

#### C-32 · Сохранённые поиски

Управление сохранёнными поисками и уведомлениями по ним.

**Роли:** B2C-клиент  
**Откуда:** C-05 (Перейти к сохранённым); C-31 (Вкладка «Поиски» / сохранённый поиск); P-01 (Сохранённые поиски)

**Структура экрана (сверху вниз):**
1. Список: название, параметры кратко, «+12 новых», переключатель уведомлений
2. Свайп: Удалить / Переименовать

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Строка поиска | Открывает выдачу с параметрами, новые помечены | C-02 Поиск — список результатов |
| Переключатель уведомлений | Вкл/выкл push по поиску | — |
| Изменить | Редактирование названия и частоты | C-05 Сохранение поиска (bottom sheet) |
| Удалить | Удаление с подтверждением | — |

---

#### C-33 · История просмотров

Объекты, которые пользователь открывал, по датам.

**Роли:** B2C-клиент  
**Откуда:** C-31 (История просмотров)

**Структура экрана (сверху вниз):**
1. Группировка: Сегодня / Вчера / Ранее
2. Карточки объектов
3. Кнопка «Очистить историю»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Карточка | Переход | C-10 Карточка объекта (объявление) |
| Очистить историю | Удаление истории пользователя с подтверждением | — |

---

### А.3. B2C — персональный риелтор
*Запрос на подбор, выбор специалиста, согласие на передачу контакта. Платформа: Мобильное приложение (Flutter).*

| ID | Экран |
|---|---|
| C-40 | Запрос на подбор риелтора |
| C-42 | Подобранные риелторы |
| C-43 | Запрос отправлен / статус запроса |
| C-41 | Публичный профиль специалиста / агентства / застройщика |

#### C-40 · Запрос на подбор риелтора

Клиент описывает задачу, система подбирает подходящих риелторов по специализации и городу.

**Роли:** B2C-клиент  
**Откуда:** C-01 (Баннер «Найти риелтора»); C-42 (Изменить запрос); C-41 (Выбрать персональным риелтором)

**Структура экрана (сверху вниз):**
1. Шаги-индикатор 1/3
2. Шаг 1: Цель (купить / продать / снять / сдать)
3. Шаг 2: Параметры объекта
4. Шаг 3: Контакт и согласие
5. Кнопка «Подобрать риелтора»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Цель | Радио | ● | Купить / Продать / Снять / Сдать |
| Тип недвижимости | Чипы | ● | Справочник категорий |
| Город, районы | Мультивыбор | ● | Справочник географии |
| Бюджет от / до (или ожидаемая цена) | Диапазон | ● | Для «Продать/Сдать» — ожидаемая цена |
| Комнаты | Чипы | ○ |  |
| Сроки | Радио | ○ | Срочно / В течение месяца / Присматриваюсь |
| Комментарий | Текст | ○ | До 500 символов |
| Предпочтительный канал связи | Радио | ● | Звонок / WhatsApp / Telegram |
| Согласие на передачу контакта выбранному риелтору | Чекбокс | ● | Без согласия контакт не передаётся; фиксируется в журнале согласий |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Далее / Назад | Переход между шагами, черновик сохраняется | — |
| Подобрать риелтора | Создаёт RealtorRequest, запускает подбор | C-42 Подобранные риелторы |

> ⚠ **Требует решения:** Способ распределения лидов (клиент выбирает сам / автоматически / аукцион); Платность для риелтора и приоритеты подбора

---

#### C-42 · Подобранные риелторы

Список подходящих специалистов. Клиент выбирает, кому отправить запрос.

**Роли:** B2C-клиент  
**Откуда:** C-40 (Подобрать риелтора); C-43 (Сменить риелтора)

**Структура экрана (сверху вниз):**
1. Сводка запроса (тап → изменить)
2. Карточки риелторов: фото, имя, агентство, специализация, районы, число активных объектов, отзывы, отметка «Проверен», метка «Продвижение» для платного приоритета
3. Кнопка «Выбрать» на карточке

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Карточка риелтора | Публичный профиль | C-41 Публичный профиль специалиста / агентства / застройщика |
| Выбрать | Подтверждение отправки запроса этому риелтору | C-43 Запрос отправлен / статус запроса |
| Изменить запрос | Переход | C-40 Запрос на подбор риелтора |

**Состояния:**
- Никого не нашлось: «Пока нет специалистов по вашему запросу» + «Расширить район» / «Уведомить, когда появятся»

---

#### C-43 · Запрос отправлен / статус запроса

Подтверждение и отслеживание: риелтор получил лид в CRM.

**Роли:** B2C-клиент  
**Откуда:** C-42 (Выбрать); P-01 (Персональный риелтор); C-30 (Уведомление «Риелтор ответил»)

**Структура экрана (сверху вниз):**
1. Статус: Отправлено → Просмотрено риелтором → Риелтор связался
2. Карточка риелтора
3. Кнопки связи
4. Кнопка «Сменить риелтора»
5. Кнопка «Отменить запрос»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Позвонить / Написать | Переход | C-12 Связаться с автором (bottom sheet) |
| Сменить риелтора | Отзывает согласие для текущего (лид у него помечается «Клиент выбрал другого специалиста»), возврат к списку | C-42 Подобранные риелторы |
| Отменить запрос | Закрывает RealtorRequest, отзывает согласие | C-01 Главная (таб «Главная») |

**Правила:**
- У риелтора создаётся Lead с источником «Подбор риелтора» (см. R-21)
- Клиент может сменить риелтора в любой момент

---

#### C-41 · Публичный профиль специалиста / агентства / застройщика

Витрина профессионала: кто он, какие объекты ведёт, отзывы.

**Роли:** Гость, B2C-клиент  
**Откуда:** C-10 (Блок автора / «Профиль»); C-14 (Застройщик); C-20 (Аватар автора); C-31 (Профиль риелтора); C-42 (Карточка риелтора); R-31 (Предпросмотр); W-17 (Предпросмотр витрины)

**Структура экрана (сверху вниз):**
1. Шапка: фото/логотип, имя/название, тип, «Проверен», агентство (тап → профиль агентства)
2. Статистика: активных объектов, лет на рынке, районы, специализация
3. Кнопки: Позвонить · Написать · Сохранить
4. Вкладки: Объекты · Reels · Отзывы · О себе
5. Для застройщика: вкладка «ЖК»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Позвонить / Написать | Переход | C-12 Связаться с автором (bottom sheet) |
| Сохранить | В избранное → вкладка «Риелторы» | — |
| Объект | Переход | C-10 Карточка объекта (объявление) |
| ЖК | Переход | C-14 Карточка ЖК (публичная) |
| Reels | Переход | C-20 Лента Reels (таб «Reels») |
| Оставить отзыв | Доступно, если был подтверждённый контакт/лид | — |
| Пожаловаться | Переход | C-13 Жалоба на объявление / Reels / профиль |
| Выбрать персональным риелтором | Запрос на подбор с этим специалистом | C-40 Запрос на подбор риелтора |

> ⚠ **Требует решения:** Модель отзывов (кто может оставлять, модерация)

---

### А.4. B2C — частный продавец
*Разовая публикация без подписки: мастер, модерация, мои объявления. Платформа: Мобильное приложение (Flutter).*

| ID | Экран |
|---|---|
| SELL-01 | Мои объявления (частное лицо) |
| SELL-02 | Мастер публикации: шаг 1 — категория и сделка |
| SELL-03 | Мастер: шаг 2 — адрес и параметры |
| SELL-04 | Мастер: шаг 3 — фото и видео |
| SELL-06 | Мастер: шаг 4 — цена и описание |
| SELL-07 | Мастер: шаг 5 — контакты и предпросмотр |
| SELL-08 | Объявление отправлено на проверку |
| SELL-05 | Управление объявлением |

#### SELL-01 · Мои объявления (частное лицо)

Список собственных публикаций частного пользователя без B2B-подписки.

**Роли:** B2C-клиент  
**Откуда:** SELL-02 (Закрыть); SELL-08 (К моим объявлениям); P-01 (Мои объявления)

**Структура экрана (сверху вниз):**
1. Счётчик лимита: «Бесплатно: 1 из 1 использовано»
2. Вкладки: Активные · На проверке · Черновики · Архив
3. Карточки: фото, цена, статус, просмотры/обращения за 7 дней, срок до окончания
4. Кнопка «+ Разместить объявление»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| + Разместить объявление | Мастер публикации (проверка лимита на backend) | SELL-02 Мастер публикации: шаг 1 — категория и сделка |
| Карточка объявления | Управление объявлением | SELL-05 Управление объявлением |
| Черновик | Продолжить мастер с места остановки | SELL-02 Мастер публикации: шаг 1 — категория и сделка |

**Состояния:**
- Лимит исчерпан: кнопка открывает выбор «Разместить за N кирпичей» / «Оплатить» / «Стать риелтором»

> ⚠ **Требует решения:** Число бесплатных публикаций, стоимость за «кирпичи», срок действия

---

#### SELL-02 · Мастер публикации: шаг 1 — категория и сделка

Начало создания объявления. Набор следующих полей зависит от категории.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** SELL-01 (+ Разместить объявление); SELL-03 (Назад)

**Структура экрана (сверху вниз):**
1. Прогресс 1/5
2. Тип сделки
3. Категория
4. Кнопка «Далее»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Тип сделки | Радио | ● | Продажа / Аренда (долгосрочная) |
| Категория | Плитки | ● | Квартира, Комната, Дом, Участок, Коммерческая (справочник). Новостройки публикуют только застройщики/риелторы |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Далее | Создаёт черновик Property/Listing | SELL-03 Мастер: шаг 2 — адрес и параметры |
| Закрыть | Черновик сохраняется | SELL-01 Мои объявления (частное лицо) |

---

#### SELL-03 · Мастер: шаг 2 — адрес и параметры

Местоположение и характеристики объекта (динамическая форма по категории).

**Роли:** B2C-клиент, Риелтор  
**Откуда:** SELL-02 (Далее); SELL-04 (Назад); SELL-07 (Редактировать (из предпросмотра)); SELL-05 (Редактировать)

**Структура экрана (сверху вниз):**
1. Прогресс 2/5
2. Город, район, улица, дом
3. Карта с перетаскиваемым пином
4. Чекбокс «Скрыть точный адрес»
5. Блок параметров категории
6. Кнопка «Далее»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Город / район | Выбор | ● | Справочник |
| Улица, дом | Автокомплит | ● | Геокодинг; пин на карте можно уточнить вручную |
| Скрыть точный адрес | Переключатель | ○ | В каталоге показывается приблизительная зона |
| Комнаты | Чипы | ● | Для квартир/домов |
| Площадь общая / жилая / кухня, м² | Числа | ● | Общая обязательна; жилая ≤ общей |
| Этаж / этажность | Числа | ● | Для квартир; этаж ≤ этажность |
| Площадь участка, сотки | Число | ● | Для домов и участков |
| Тип дома, год постройки | Выбор / число | ○ |  |
| Состояние / ремонт | Выбор | ● | Справочник |
| Санузел, балкон, мебель, техника, парковка | Чипы | ○ | Справочник удобств |
| Коммуникации | Мультивыбор | ○ | Для домов/участков |
| Документы | Мультивыбор | ○ | Справочник документов |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Далее | Валидация обязательных полей; ошибки подсвечиваются у поля | SELL-04 Мастер: шаг 3 — фото и видео |
| Назад | Переход | SELL-02 Мастер публикации: шаг 1 — категория и сделка |

---

#### SELL-04 · Мастер: шаг 3 — фото и видео

Загрузка медиа в S3 через backend.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** SELL-03 (Далее); SELL-06 (Назад)

**Структура экрана (сверху вниз):**
1. Прогресс 3/5
2. Сетка фото с перетаскиванием порядка; первое — обложка
3. Кнопка «+ Фото» (камера/галерея)
4. Блок «Видео / Reels»
5. Блок «Планировка»
6. Подсказки по качеству фото

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Фото | Изображения | ● | Минимум 3, максимум 30 (конфигурация). JPEG/PNG/HEIC, сжатие на клиенте, превью генерируются на backend. Проверка на дубликаты фото других объявлений |
| Видео / Reels | Видео | ○ | До 60 c, вертикальное 9:16, до 200 МБ; обложка выбирается кадром. Загрузка фоновая с возобновлением |
| Планировка | Изображение | ○ |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| + Фото | Переход | — |
| Удалить (крестик на фото) | Переход | — |
| Далее | Нельзя перейти, пока идёт загрузка или фото меньше минимума | SELL-06 Мастер: шаг 4 — цена и описание |
| Назад | Переход | SELL-03 Мастер: шаг 2 — адрес и параметры |

**Состояния:**
- Ошибка загрузки файла: значок ⟳ на миниатюре, повтор без потери остальных
- Слабый интернет: загрузка в фоне, черновик сохраняется

---

#### SELL-06 · Мастер: шаг 4 — цена и описание

Коммерческие условия и текст объявления.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** SELL-04 (Далее)

**Структура экрана (сверху вниз):**
1. Прогресс 4/5
2. Цена и валюта
3. Торг
4. Для аренды: залог, срок, коммунальные
5. Заголовок (автогенерация)
6. Описание
7. Кнопка «Далее»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Цена | Число | ● | > 0; проверка на аномалию относительно района (предупреждение, не блок) |
| Валюта | Сегмент | ● | Сом / USD |
| Торг уместен | Переключатель | ○ |  |
| Залог, мин. срок аренды, коммунальные включены | Числа / переключатели | ○ | Только для аренды |
| Описание | Многострочный текст | ● | 50–3000 символов. Запрещены телефоны и ссылки в тексте (автопроверка) |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Далее | Переход | SELL-07 Мастер: шаг 5 — контакты и предпросмотр |
| Назад | Переход | SELL-04 Мастер: шаг 3 — фото и видео |

---

#### SELL-07 · Мастер: шаг 5 — контакты и предпросмотр

Финальная проверка: как объявление увидят покупатели, и отправка на модерацию.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** SELL-06 (Далее); SELL-05 (Опубликовать снова)

**Структура экрана (сверху вниз):**
1. Прогресс 5/5
2. Контактный телефон (по умолчанию из аккаунта)
3. Каналы связи: звонок / WhatsApp / Telegram
4. Предпросмотр карточки как в каталоге
5. Способ размещения: Бесплатно / За кирпичи / Оплата
6. Чекбокс правил размещения
7. Кнопка «Отправить на проверку»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Телефон для связи | Телефон | ● | Номер аккаунта или другой номер с подтверждением OTP |
| WhatsApp / Telegram | Переключатели + username | ○ | Telegram — username без @ |
| Способ размещения | Радио | ● | Доступные варианты зависят от лимита: бесплатный слот / N «кирпичей» / платное размещение |
| Согласие с правилами размещения | Чекбокс | ● |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Отправить на проверку | Публикация → статус «На модерации». Списание «кирпичей» — только после одобрения (или резерв с возвратом при отказе) | SELL-08 Объявление отправлено на проверку |
| Оплатить размещение | Переход | PAY-01 Оформление заказа |
| Редактировать (из предпросмотра) | Возврат к нужному шагу | SELL-03 Мастер: шаг 2 — адрес и параметры |

---

#### SELL-08 · Объявление отправлено на проверку

Подтверждение отправки и ожидаемые сроки модерации.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** SELL-07 (Отправить на проверку)

**Структура экрана (сверху вниз):**
1. Иллюстрация
2. «Объявление на проверке. Обычно это занимает до N часов»
3. Кнопки «К моим объявлениям» и «На главную»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| К моим объявлениям | Переход | SELL-01 Мои объявления (частное лицо) |
| На главную | Переход | C-01 Главная (таб «Главная») |

> ⚠ **Требует решения:** SLA модерации

---

#### SELL-05 · Управление объявлением

Статус, статистика и действия над своим объявлением.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** SELL-01 (Карточка объявления); C-30 (Уведомление «Объявление одобрено/отклонено»); PAY-04 (К объявлению)

**Структура экрана (сверху вниз):**
1. Превью карточки и статус-бейдж
2. Причина отклонения (если «Отклонено») с кнопкой «Исправить»
3. Статистика: показы, просмотры, избранное, клики «Позвонить/Написать» (график 7/30 дней)
4. Кнопки действий

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Редактировать | Мастер с заполненными данными; существенные правки → повторная модерация | SELL-03 Мастер: шаг 2 — адрес и параметры |
| Поднять / Выделить | Покупка продвижения | R-14 Продвижение объявления |
| Снять с публикации | Статус «Приостановлено», объявление исчезает из выдачи и Reels | — |
| Отметить «Продано / Сдано» | Бизнес-статус + снятие с выдачи | — |
| Опубликовать снова | Для архивных — новая версия публикации, проверка лимита | SELL-07 Мастер: шаг 5 — контакты и предпросмотр |
| Удалить | Удаление черновика / перенос в архив с подтверждением | — |
| Открыть как покупатель | Переход | C-10 Карточка объекта (объявление) |

---

### А.5. Бонусы, задания и рефералы
*Кошелёк «кирпичей», задания, каталог вознаграждений, история операций. Платформа: Мобильное приложение (Flutter).*

| ID | Экран |
|---|---|
| BON-01 | Кошелёк «кирпичей» |
| BON-02 | Каталог заданий |
| BON-03 | Детали задания |
| BON-04 | Каталог вознаграждений (потратить) |
| BON-07 | Подтверждение списания |
| BON-05 | История операций |
| BON-06 | Реферальная программа |

#### BON-01 · Кошелёк «кирпичей»

Баланс внутренней бонусной единицы и вход во все бонусные разделы. «Кирпичи» ≠ сом, не выводятся в деньги.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** C-01 (Баланс «кирпичей»); P-01 (Бонусы)

**Структура экрана (сверху вниз):**
1. Крупный баланс «N кирпичей» + «Сгорят N кирпичей DD.MM» (если есть срок)
2. Кнопки: Задания · Потратить · Пригласить друга
3. Блок «Активные задания» (2–3 карточки с прогрессом)
4. Последние операции (5 строк) + «Вся история»
5. Ссылка «Как работают кирпичи» (правила)

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Задания | Переход | BON-02 Каталог заданий |
| Потратить | Каталог вознаграждений | BON-04 Каталог вознаграждений (потратить) |
| Пригласить друга | Переход | BON-06 Реферальная программа |
| Вся история | Переход | BON-05 История операций |
| Как работают кирпичи | Правила программы (текст из админки) | — |

**Правила:**
- Баланс = сумма записей Ledger; любое изменение баланса — только через запись в журнале
- B2C и B2B-задания показываются в зависимости от активного кабинета

> ⚠ **Требует решения:** Срок жизни «кирпичей», правовой режим бонусов

---

#### BON-02 · Каталог заданий

Доступные активности с наградой.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** C-01 (Баннер заданий); BON-01 (Задания); R-01 (Баннер заданий)

**Структура экрана (сверху вниз):**
1. Вкладки: Доступные · В процессе · Выполненные
2. Фильтр: Разовые · Повторяемые · Реферальные
3. Карточка задания: иконка, название, награда «+50 🧱», прогресс-бар, срок

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Карточка задания | Переход | BON-03 Детали задания |

**Состояния:**
- Пусто: «Новые задания скоро появятся»

---

#### BON-03 · Детали задания

Условия, прогресс и кнопка выполнения.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** BON-02 (Карточка задания)

**Структура экрана (сверху вниз):**
1. Название и награда
2. Условия по пунктам (что именно засчитывается)
3. Прогресс 2/5
4. Срок и ограничения (раз на аккаунт / раз в неделю)
5. Кнопка действия
6. Статус проверки

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Выполнить | Deep link к экрану, где выполняется действие (например, заполнить профиль → AUTH-06, сохранить поиск → C-05, опубликовать объявление → SELL-02) | — |
| Забрать награду | Появляется, если награда требует ручного получения; начисление через Ledger | — |

**Состояния:**
- На проверке (антифрод / ручная проверка)
- Отклонено: причина
- Выполнено: дата и сумма начисления

**Правила:**
- Начисление только за подтверждённое событие на backend
- Каталог заданий, сроки, лимиты и награды — из админки A-08

---

#### BON-04 · Каталог вознаграждений (потратить)

На что можно потратить «кирпичи». Конфигурируемый список.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** BON-01 (Потратить); BON-07 (Отмена)

**Структура экрана (сверху вниз):**
1. Баланс сверху
2. Карточки: Дополнительная публикация · Поднятие объявления · Выделение · Скидка на аналитику · Партнёрские купоны · (B2B) промоблоки
3. На карточке: цена в кирпичах, условия, кнопка «Получить»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Получить | Подтверждение «Списать N кирпичей?» → идемпотентное списание → активация. Для продвижения — выбор объявления | BON-07 Подтверждение списания |

**Состояния:**
- Не хватает: кнопка неактивна, «Не хватает N кирпичей» + «Задания»

**Правила:**
- Ни одно списание не проводится дважды (idempotency key)
- Возврат бонусов привязывается к исходной операции

---

#### BON-07 · Подтверждение списания

Модальное окно подтверждения траты бонусов.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** BON-04 (Получить); R-14 (Купить за кирпичи)

**Структура экрана (сверху вниз):**
1. Что получаете
2. Сколько спишется, баланс после
3. Кнопки «Подтвердить» / «Отмена»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Подтвердить | Списание; при успехе — экран результата и активация услуги | BON-05 История операций |
| Отмена | Переход | BON-04 Каталог вознаграждений (потратить) |

---

#### BON-05 · История операций

Полный журнал начислений и списаний.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** BON-01 (Вся история); BON-07 (Подтвердить); C-30 (Уведомление «Начислены кирпичи»)

**Структура экрана (сверху вниз):**
1. Фильтр: Все · Начисления · Списания · Возвраты
2. Строки: дата, описание (задание / реферал / промо / компенсация / покупка), сумма ±, статус

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Строка операции | Детали: ID операции, основание, связанная операция (для возврата) | — |

---

#### BON-06 · Реферальная программа

Персональный код и ссылка, статистика приглашений.

**Роли:** B2C-клиент, Риелтор  
**Откуда:** BON-01 (Пригласить друга); P-01 (Пригласить друга)

**Структура экрана (сверху вниз):**
1. Условия: «Получите N кирпичей, когда друг выполнит …»
2. Код и ссылка с кнопками «Копировать» и «Поделиться»
3. Статистика: приглашено · зарегистрировались · квалифицированы · начислено
4. Список приглашённых (маскированные имена) со статусами

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Копировать | Переход | — |
| Поделиться | Системный share с реферальной ссылкой | — |
| Условия программы | Переход | — |

**Правила:**
- Отдельные программы для клиентов, риелторов и агентств
- Начисление только после квалифицирующего события; саморефералы (тот же телефон/устройство) блокируются

---

### А.6. Профиль, уведомления, платежи
*Меню профиля, настройки, центр уведомлений, покупки, общий модуль оплаты. Платформа: Мобильное приложение (Flutter).*

| ID | Экран |
|---|---|
| P-01 | Профиль (таб «Профиль») |
| P-02 | Редактирование профиля |
| P-03 | Настройки |
| P-04 | Мои покупки и чеки |
| C-30 | Центр уведомлений |
| PAY-01 | Оформление заказа |
| PAY-02 | Страница провайдера (WebView / SDK) |
| PAY-03 | Ожидание подтверждения оплаты |
| PAY-04 | Оплата успешна |
| PAY-05 | Оплата не прошла |

#### P-01 · Профиль (таб «Профиль»)

Меню аккаунта B2C. В B2B-режиме тот же экран дополнен профессиональными пунктами.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** C-01 (Таб «Профиль»); P-02 (Сохранить); ROLE-06 (Отклонить); Таббар B2C; Таббар B2B

**Структура экрана (сверху вниз):**
1. Шапка: аватар, имя, телефон, «Редактировать»
2. Плашка активного кабинета + «Сменить кабинет»
3. Баланс «кирпичей»
4. Пункты меню: Мои объявления · Мои покупки · Персональный риелтор · Сохранённые поиски · Бонусы · Пригласить друга · Уведомления · Настройки · Помощь и поддержка · О приложении
5. Баннер «Стать риелтором / Подключить бизнес» (если нет проф. роли)
6. Кнопка «Выйти»
7. Для гостя: экран-приглашение войти

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Редактировать | Переход | P-02 Редактирование профиля |
| Сменить кабинет | Переход | AUTH-08 Переключатель кабинетов (bottom sheet) |
| Мои объявления | Переход | SELL-01 Мои объявления (частное лицо) |
| Мои покупки | Переход | P-04 Мои покупки и чеки |
| Персональный риелтор | Статус запроса или новый запрос | C-43 Запрос отправлен / статус запроса |
| Сохранённые поиски | Переход | C-32 Сохранённые поиски |
| Бонусы | Переход | BON-01 Кошелёк «кирпичей» |
| Пригласить друга | Переход | BON-06 Реферальная программа |
| Уведомления | Переход | C-30 Центр уведомлений |
| Настройки | Переход | P-03 Настройки |
| Публичный профиль (в B2B-режиме) | Редактирование витрины специалиста | R-31 Редактирование публичного профиля |
| Помощь | FAQ + контакт поддержки (WhatsApp/Telegram/email) | — |
| Стать риелтором / Подключить бизнес | Переход | ROLE-01 Выбор профессиональной роли |
| Выйти | Подтверждение; отзыв refresh-токена, удаление push-токена | C-01 Главная (таб «Главная») |
| Войти (гость) | Переход | AUTH-04 Вход: номер телефона |

---

#### P-02 · Редактирование профиля

Личные данные B2C-аккаунта.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** P-01 (Редактировать)

**Структура экрана (сверху вниз):**
1. Аватар
2. Поля
3. Кнопка «Сохранить»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Аватар | Фото | ○ | Как в AUTH-06 |
| Имя | Текст | ● | 2–50 символов |
| Телефон | Телефон (только чтение) | ● | Смена номера — отдельный сценарий: OTP на старый и новый номер |
| Email | Email | ○ | Для чеков и уведомлений; подтверждение письмом |
| Предпочтительный мессенджер | Радио | ○ | WhatsApp / Telegram — подставляется в формы обращений |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | PATCH профиля | P-01 Профиль (таб «Профиль») |
| Сменить номер | OTP-сценарий для нового номера | AUTH-05 Ввод OTP-кода |

---

#### P-03 · Настройки

Язык, город, валюта, уведомления, приватность, удаление аккаунта.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** P-01 (Настройки)

**Структура экрана (сверху вниз):**
1. Секция «Общие»: язык, город по умолчанию, валюта отображения цен
2. Секция «Уведомления»: переключатели по типам
3. Секция «Приватность»: согласия, скачать мои данные, удалить аккаунт
4. Документы: соглашение, политика
5. Версия приложения

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Язык | Выбор | ● |  |
| Город | Выбор | ● |  |
| Валюта отображения | Сегмент | ● | Сом / USD; конвертация по курсу из конфигурации, исходная валюта автора показывается мелко |
| Push: новые объекты по поискам | Переключатель | ○ |  |
| Push: изменение цены в избранном | Переключатель | ○ |  |
| Push: ответы и статусы запросов | Переключатель | ○ |  |
| Push: бонусы и задания | Переключатель | ○ |  |
| Маркетинговые уведомления | Переключатель | ○ | Отдельное согласие |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Мои согласия | Список выданных согласий с датой; отзыв согласия | — |
| Скачать мои данные | Запрос выгрузки персональных данных (асинхронно, ссылка на email/в уведомления) | — |
| Удалить аккаунт | Предупреждение о последствиях (проф. роли, объекты, бонусы сгорят) → подтверждение OTP → удаление по правилам хранения | — |

**Правила:**
- Удаление аккаунта с активной ролью в организации требует передачи объектов организации (объекты компании не теряются)

---

#### P-04 · Мои покупки и чеки

История денежных операций: аналитика, подписки, продвижение.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** P-01 (Мои покупки); PAY-03 (Вернуться); R-13 (История платежей)

**Структура экрана (сверху вниз):**
1. Список: дата, услуга, сумма в сомах, статус (Оплачено / Ожидает / Ошибка / Возврат)
2. Фильтр по типу услуги

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Строка покупки | Детали заказа: номер Order, способ оплаты, чек, ссылка на услугу (отчёт/подписка) | — |
| Открыть отчёт | Переход | C-16 Отчёт аналитики объекта |
| Запросить возврат | Форма обращения по правилам сервиса → очередь A-10 | — |

**Правила:**
- Денежные операции и «кирпичи» — разные журналы; здесь только сомы

---

#### C-30 · Центр уведомлений

Внутренние уведомления по всем ролям аккаунта.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** C-01 (Колокольчик); P-01 (Уведомления); R-01 (Колокольчик)

**Структура экрана (сверху вниз):**
1. Вкладки: Все · Объекты · Запросы · Бонусы · Система (для B2B: Лиды · Задачи · Лимиты)
2. Строки: иконка типа, текст, время, точка непрочитанного
3. Кнопка «Прочитать все»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Уведомление «Новые объекты по поиску» | Переход | C-02 Поиск — список результатов |
| Уведомление «Цена снижена» | Переход | C-10 Карточка объекта (объявление) |
| Уведомление «Риелтор ответил» | Переход | C-43 Запрос отправлен / статус запроса |
| Уведомление «Объявление одобрено/отклонено» | Переход | SELL-05 Управление объявлением |
| Уведомление «Начислены кирпичи» | Переход | BON-05 История операций |
| Уведомление «Новый лид» (B2B) | Переход | R-21 Карточка лида |
| Уведомление «Заявка на роль одобрена» | Переход | ROLE-05 Статус заявки на роль |
| Прочитать все | Переход | — |

**Правила:**
- Push не содержит секретных данных клиентов (только «Новый лид по объекту №…»)
- Тап по push открывает тот же экран, что и тап по уведомлению в списке; если нужна другая роль — сначала переключение кабинета

---

#### PAY-01 · Оформление заказа

Общий экран оплаты цифровой услуги: подписка, аналитика, продвижение, платное размещение.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** C-15 (Оплатить 200 сом); SELL-07 (Оплатить размещение); PAY-05 (Повторить); R-13 (Оформить / Повысить); R-14 (Купить за сомы); W-33 (Купить); W-20 (Оплатить)

**Структура экрана (сверху вниз):**
1. Что покупается (название, описание, срок)
2. Сумма в сомах; скидка «кирпичами», если применена
3. Выбор способа оплаты (список от платёжного провайдера)
4. Email для чека
5. Чекбокс оферты
6. Кнопка «Оплатить N сом»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Способ оплаты | Радио | ● | Карта / Элкарт / электронные кошельки / QR — по возможностям провайдера ⚠ |
| Email для чека | Email | ○ | Предзаполняется из профиля |
| Согласие с офертой | Чекбокс | ● |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Оплатить | Backend создаёт Order (сумма в сомах, idempotency key) и платёжную сессию провайдера | PAY-02 Страница провайдера (WebView / SDK) |
| Отмена | Возврат к исходному экрану без создания платежа | — |

**Правила:**
- Цена берётся с backend из конфигурации тарифов
- Повторное нажатие не создаёт второй заказ

> ⚠ **Требует решения:** Платёжный партнёр и доступные методы

---

#### PAY-02 · Страница провайдера (WebView / SDK)

Ввод платёжных данных на стороне провайдера. Приложение не хранит данные карт.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** PAY-01 (Оплатить)

**Структура экрана (сверху вниз):**
1. Шапка «Оплата» + закрыть
2. Встроенная страница провайдера

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| — (возврат с провайдера) | Приложение не считает оплату успешной по редиректу; переходит к ожиданию подтверждения | PAY-03 Ожидание подтверждения оплаты |
| Закрыть | Предупреждение «Платёж может быть в обработке»; заказ остаётся в статусе «Ожидает» | PAY-03 Ожидание подтверждения оплаты |

---

#### PAY-03 · Ожидание подтверждения оплаты

Ожидание серверного подтверждения (webhook провайдера).

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** PAY-02 (— (возврат с провайдера))

**Структура экрана (сверху вниз):**
1. Спиннер «Подтверждаем оплату…»
2. Номер заказа
3. Через 30 с: «Это занимает больше времени. Мы уведомим вас» + «Вернуться»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| — (webhook: успех) | Идемпотентная активация Entitlement | PAY-04 Оплата успешна |
| — (webhook: неуспех) | Переход | PAY-05 Оплата не прошла |
| Вернуться | Заказ отслеживается в «Мои покупки»; итог придёт уведомлением | P-04 Мои покупки и чеки |

**Правила:**
- Повтор webhook не создаёт двойную активацию
- Сверка статуса по ID провайдера, если webhook не пришёл

---

#### PAY-04 · Оплата успешна

Подтверждение и переход к купленной услуге.

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** PAY-03 (— (webhook: успех))

**Структура экрана (сверху вниз):**
1. Галочка
2. «Оплачено: …»
3. Чек (скачать)
4. Кнопка перехода к услуге

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Открыть отчёт | Для аналитики | C-16 Отчёт аналитики объекта |
| Перейти в кабинет | Для подписки | R-01 Дашборд риелтора (таб «Дашборд») |
| К объявлению | Для продвижения | SELL-05 Управление объявлением |
| Скачать чек | Переход | — |

---

#### PAY-05 · Оплата не прошла

Ошибка платежа; доступ не открыт, деньги не списаны (или будут возвращены провайдером).

**Роли:** B2C-клиент, Риелтор, Агентство / компания, Застройщик  
**Откуда:** PAY-03 (— (webhook: неуспех))

**Структура экрана (сверху вниз):**
1. Иконка ошибки
2. Причина от провайдера (понятным текстом)
3. Кнопки «Повторить» / «Другой способ» / «Поддержка»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Повторить | Переход | PAY-01 Оформление заказа |
| Поддержка | Переход | — |

---

### А.7. Подключение профессиональной роли
*Выбор роли, анкета, документы, модерация, статусы заявки. Платформа: Мобильное приложение + веб.*

| ID | Экран |
|---|---|
| ROLE-01 | Выбор профессиональной роли |
| ROLE-02 | Анкета: данные специалиста / организации |
| ROLE-03 | Анкета: документы |
| ROLE-04 | Проверка и отправка заявки |
| ROLE-05 | Статус заявки на роль |
| ROLE-06 | Принятие приглашения в организацию |

#### ROLE-01 · Выбор профессиональной роли

Старт подключения: какую роль добавить к аккаунту.

**Роли:** B2C-клиент  
**Откуда:** AUTH-08 (+ Подключить профессиональную роль); P-01 (Стать риелтором / Подключить бизнес); ROLE-02 (Назад)

**Структура экрана (сверху вниз):**
1. Заголовок «Кем вы работаете?»
2. Карточки: Риелтор (частный) · Сотрудник агентства (по приглашению) · Агентство недвижимости · Риелторская компания (несколько команд) · Строительная компания
3. Под каждой: что даёт кабинет
4. Кнопка «Продолжить»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Тип роли | Радио-карточки | ● | Риелтор / Агентство / Риелторская компания / Стройкомпания. Сотрудник агентства подключается только по приглашению от организации (ссылка/код) |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Продолжить | Переход | ROLE-02 Анкета: данные специалиста / организации |
| У меня есть приглашение | Ввод кода приглашения организации → принятие членства | ROLE-06 Принятие приглашения в организацию |

---

#### ROLE-02 · Анкета: данные специалиста / организации

Сведения для профиля и верификации. Набор полей зависит от роли.

**Роли:** B2C-клиент  
**Откуда:** ROLE-01 (Продолжить); ROLE-03 (Назад); ROLE-05 (Исправить и отправить повторно (статус «Нужны сведения»))

**Структура экрана (сверху вниз):**
1. Прогресс 1/3
2. Поля для риелтора или организации
3. Кнопка «Далее»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| ФИО (риелтор) | Текст | ● | Как в документе |
| Фото профиля (риелтор) | Фото | ● | Лицо, без логотипов; модерация |
| Опыт работы, лет | Число | ● |  |
| Специализация | Мультивыбор | ● | Квартиры / Дома / Коммерческая / Новостройки / Аренда |
| Города и районы работы | Мультивыбор | ● | Справочник |
| О себе | Текст | ○ | До 1000 символов, без контактов |
| Название организации | Текст | ● | Для агентства/компании/стройкомпании |
| ИНН, форма (ИП/ОсОО) | Текст / выбор | ● | Формат ИНН КР — 14 цифр |
| Юр. адрес, фактический адрес | Текст | ● |  |
| Логотип | Изображение | ● | Для организаций |
| Руководитель / контактное лицо | Текст + телефон | ● |  |
| Сайт, соцсети | URL | ○ |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Далее | Сохраняет черновик заявки (RoleApplication) | ROLE-03 Анкета: документы |
| Назад | Переход | ROLE-01 Выбор профессиональной роли |

---

#### ROLE-03 · Анкета: документы

Загрузка подтверждающих документов.

**Роли:** B2C-клиент  
**Откуда:** ROLE-02 (Далее)

**Структура экрана (сверху вниз):**
1. Прогресс 2/3
2. Список требуемых документов для роли с подсказками
3. Загрузка: фото/PDF
4. Кнопка «Далее»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Документ, удостоверяющий личность (риелтор) | Фото/PDF | ● | Хранится в защищённом хранилище, доступ только у модераторов |
| Свидетельство о регистрации (организации) | PDF/фото | ● |  |
| Договор с агентством / доверенность | PDF | ○ | Если риелтор работает от агентства |
| Разрешение на строительство (стройкомпания) | PDF | ● | Для публикации ЖК |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Далее | Переход | ROLE-04 Проверка и отправка заявки |
| Назад | Переход | ROLE-02 Анкета: данные специалиста / организации |

> ⚠ **Требует решения:** Окончательный набор документов для каждой роли

---

#### ROLE-04 · Проверка и отправка заявки

Сводка, согласия и выбор тарифа (для B2B-ролей).

**Роли:** B2C-клиент  
**Откуда:** ROLE-03 (Далее)

**Структура экрана (сверху вниз):**
1. Прогресс 3/3
2. Сводка данных (редактировать по разделам)
3. Выбор тарифа: Pro · Max · Ultra (можно позже)
4. Согласие на проверку данных
5. Кнопка «Отправить на проверку»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Тариф | Карточки тарифов | ○ | Оплата — после одобрения роли или сразу (⚠ решение) |
| Согласие на обработку данных для верификации | Чекбокс | ● |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Отправить на проверку | Статус заявки «На проверке», уходит в очередь A-03 | ROLE-05 Статус заявки на роль |
| Подробнее о тарифах | Переход | R-13 Тарифы и подписка |

---

#### ROLE-05 · Статус заявки на роль

Отслеживание модерации профессиональной роли.

**Роли:** B2C-клиент  
**Откуда:** AUTH-08 (Роль «На проверке»); C-30 (Уведомление «Заявка на роль одобрена»); ROLE-04 (Отправить на проверку)

**Структура экрана (сверху вниз):**
1. Статус-трекер: Отправлено → На проверке → Одобрено / Нужны сведения
2. Комментарий модератора
3. Кнопка действия по статусу

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Исправить и отправить повторно (статус «Нужны сведения») | Открывает анкету на нужном шаге | ROLE-02 Анкета: данные специалиста / организации |
| Перейти в кабинет (статус «Одобрено») | Переключение в профессиональный кабинет | R-01 Дашборд риелтора (таб «Дашборд») |
| Оформить подписку | Переход | R-13 Тарифы и подписка |

**Состояния:**
- На проверке: доступ к профессиональным функциям ограничен
- Нужны сведения: перечень, чего не хватает
- Одобрено: профиль активен
- Отклонено: причина и возможность апелляции

> ⚠ **Требует решения:** SLA модерации заявок

---

#### ROLE-06 · Принятие приглашения в организацию

Сотрудник присоединяется к агентству/компании по коду или ссылке.

**Роли:** B2C-клиент  
**Откуда:** ROLE-01 (У меня есть приглашение); W-16 (Пригласить)

**Структура экрана (сверху вниз):**
1. Логотип и название организации
2. Кто пригласил, какая роль в команде
3. Что увидит организация (объекты и клиенты, созданные в её пространстве)
4. Кнопки «Принять» / «Отклонить»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Принять | Создаёт Membership; объекты, созданные в пространстве организации, принадлежат организации | R-01 Дашборд риелтора (таб «Дашборд») |
| Отклонить | Переход | P-01 Профиль (таб «Профиль») |

**Правила:**
- Личные объекты риелтора не передаются организации автоматически

---

### А.8. B2B — мобильный кабинет риелтора
*Дашборд, объекты, публикации, лиды, клиенты, задачи, Reels, PDF, продвижение, тарифы. Платформа: Мобильное приложение (Flutter).*

| ID | Экран |
|---|---|
| R-01 | Дашборд риелтора (таб «Дашборд») |
| R-02 | Мои объекты (таб «Объекты») |
| R-03 | Создание / редактирование объекта (CRM-карточка) |
| R-04 | Публикация объекта (маппинг в объявление) |
| R-05 | Карточка объекта в кабинете |
| R-06 | Статистика объекта / портфеля |
| R-10 | Загрузка Reels |
| R-11 | Генерация PDF-презентации объекта |
| R-13 | Тарифы и подписка |
| R-14 | Продвижение объявления |
| R-20 | Лиды (таб «Лиды») |
| R-21 | Карточка лида |
| R-22 | Клиенты |
| R-23 | Карточка клиента / создание клиента |
| R-24 | Задачи (таб «Задачи») |
| R-25 | Зафиксировать обращение (ручной лид) |
| R-31 | Редактирование публичного профиля |

#### R-01 · Дашборд риелтора (таб «Дашборд»)

Главный экран профессионального кабинета: что требует внимания сегодня.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** AUTH-01 (— (автопереход)); AUTH-08 (Риелтор / Агентство); PAY-04 (Перейти в кабинет); ROLE-05 (Перейти в кабинет (статус «Одобрено»)); ROLE-06 (Принять); Таббар B2B

**Структура экрана (сверху вниз):**
1. Шапка: аватар + название кабинета (тап → переключатель кабинетов), уведомления, баланс «кирпичей»
2. Плашка тарифа: «Pro · до 12.01 · объявления 18/25» (красная при истечении/лимите)
3. Плитки KPI за 7 дней: показы · просмотры · обращения · новые лиды (тап → статистика)
4. Блок «Новые лиды» (3 последних, статус «Не обработан»)
5. Блок «Задачи на сегодня» (с чекбоксами)
6. Блок «Требует внимания»: отклонённые публикации, истекающие продвижения, неполные карточки
7. Быстрые действия: + Объект · + Клиент · + Reels · Зафиксировать обращение
8. Баннер B2B-заданий
9. Нижний таббар B2B: Дашборд · Объекты · Лиды · Задачи · Профиль

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Название кабинета | Переход | AUTH-08 Переключатель кабинетов (bottom sheet) |
| Колокольчик | Переход | C-30 Центр уведомлений |
| Плашка тарифа | Переход | R-13 Тарифы и подписка |
| Плитка KPI | Статистика портфеля | R-06 Статистика объекта / портфеля |
| Лид в блоке | Переход | R-21 Карточка лида |
| Все лиды | Переход | R-20 Лиды (таб «Лиды») |
| Задача | Отметить выполненной / открыть | R-24 Задачи (таб «Задачи») |
| Отклонённая публикация | Переход | R-05 Карточка объекта в кабинете |
| + Объект | Переход | R-03 Создание / редактирование объекта (CRM-карточка) |
| + Клиент | Переход | R-23 Карточка клиента / создание клиента |
| + Reels | Переход | R-10 Загрузка Reels |
| Зафиксировать обращение | Переход | R-25 Зафиксировать обращение (ручной лид) |
| Баннер заданий | Переход | BON-02 Каталог заданий |
| Открыть веб-CRM | Подсказка с адресом сайта и входом по QR | W-01 Вход в веб-CRM |

**Состояния:**
- Роль на проверке: дашборд в режиме ограниченного доступа с баннером статуса
- Подписка истекла: публикации приостановлены по правилу, CRM доступна в режиме чтения ⚠

> ⚠ **Требует решения:** Что происходит с объявлениями и CRM при истечении подписки

---

#### R-02 · Мои объекты (таб «Объекты»)

Реестр собственных и доверенных объектов (CRM-объекты), с публикационным статусом.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-03 (Удалить черновик); R-23 (Подобрать объекты); Таббар B2B

**Структура экрана (сверху вниз):**
1. Поиск по адресу/ID
2. Фильтры-чипы: Все · Активные · Резерв · Проданы · Архив; Публикация: Опубликовано · На модерации · Черновик · Отклонено · Не публикуется
3. Переключатель «Мои / Организации / Доступные мне» (для сотрудников)
4. Карточки: фото, адрес, цена, бизнес-статус + статус публикации (два бейджа), лидов/просмотров за 7 дней
5. FAB «+ Объект»
6. Нижний таббар B2B: Дашборд · Объекты · Лиды · Задачи · Профиль

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Карточка | Переход | R-05 Карточка объекта в кабинете |
| + Объект | Переход | R-03 Создание / редактирование объекта (CRM-карточка) |
| Свайп → Опубликовать / Снять | Быстрое действие с подтверждением | R-04 Публикация объекта (маппинг в объявление) |
| Свайп → В архив | Переход | — |

**Правила:**
- Статус внутреннего объекта и статус публикации — разные поля
- Доверенные объекты (по сотрудничеству) помечаются значком владельца и правами (просмотр / работа)

---

#### R-03 · Создание / редактирование объекта (CRM-карточка)

Внутренняя карточка объекта. Черновик не становится общедоступным без отдельной команды публикации.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-01 (+ Объект); R-02 (+ Объект); R-05 (Редактировать)

**Структура экрана (сверху вниз):**
1. Секции-аккордеон: Основное · Адрес · Параметры · Медиа · Цена и условия · Собственник и внутреннее · Теги
2. Индикатор заполненности карточки (%)
3. Кнопки «Сохранить» и «Сохранить и опубликовать»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Категория, тип сделки | Выбор | ● | Как в SELL-02; для риелтора доступны новостройки (переуступка) |
| Адрес, район, точка на карте | Автокомплит + карта | ● |  |
| Параметры категории | Динамическая форма | ● | Как в SELL-03 |
| Фото / видео / планировки / документы | Медиа | ○ | S3; документы видны только владельцу и уполномоченным |
| Цена, валюта, торг | Число / выбор | ● |  |
| Бизнес-статус | Выбор | ● | Активный / Резерв / Продано / Сдано / Архив |
| Собственник: имя, телефон | Текст / телефон | ○ | Внутреннее поле, никогда не публикуется |
| Комиссия | Число / % | ○ | Внутреннее поле |
| Источник объекта | Выбор | ○ | Собственник напрямую / Партнёр / Холодный поиск / Рекомендация |
| Эксклюзив, срок договора | Переключатель + дата | ○ | Внутреннее |
| Внутренние заметки | Текст | ○ | Внутреннее |
| Пространство (владелец данных) | Выбор | ● | Личное / Организация «…» — определяет собственника данных |
| Ответственный | Выбор сотрудника | ○ | Для организаций |
| Теги | Чипы | ○ | Произвольные + справочник |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | Создаёт/обновляет Property (без публикации). Проверка дублей с предупреждением | R-05 Карточка объекта в кабинете |
| Сохранить и опубликовать | Переход к настройке публикации | R-04 Публикация объекта (маппинг в объявление) |
| Удалить черновик | Только для объектов без истории публикаций | R-02 Мои объекты (таб «Объекты») |

**Состояния:**
- Найден похожий объект: «Возможно, дубликат: …» — Открыть / Всё равно сохранить

**Правила:**
- Каждое изменение пишется в историю (кто, когда, что)

---

#### R-04 · Публикация объекта (маппинг в объявление)

Создание публичной версии (Listing) из CRM-объекта: какие поля и медиа показывать в каталоге.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-02 (Свайп → Опубликовать / Снять); R-03 (Сохранить и опубликовать); R-05 (Опубликовать / Настроить публикацию)

**Структура экрана (сверху вниз):**
1. Предупреждение «Внутренние поля не публикуются»
2. Чекбоксы публичных полей и медиа
3. Опция «Скрыть точный адрес»
4. Контакт в объявлении: я / агентство / ответственный
5. Каналы связи
6. Лимит: «Будет использовано 19 из 25 объявлений»
7. Предпросмотр карточки
8. Кнопка «Отправить на модерацию»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Публичные медиа | Мультивыбор | ● | Минимум 3 фото; порядок; обложка |
| Заголовок и описание для каталога | Текст | ● | Можно отличаться от внутреннего описания |
| Скрыть точный адрес | Переключатель | ○ |  |
| Контакт в объявлении | Выбор | ● | Мой номер / номер агентства / ответственный сотрудник |
| Показывать в Reels | Переключатель | ○ | Если у объекта есть видео |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Отправить на модерацию | Создаёт снимок публичных данных (версию Listing); статус «На модерации». Проверка лимита тарифа на backend | R-05 Карточка объекта в кабинете |
| Купить доп. объявление | Если лимит исчерпан | R-13 Тарифы и подписка |

**Правила:**
- Правки опубликованного объекта создают новую версию; существенные изменения проходят повторную модерацию
- Снятие с публикации не удаляет CRM-карточку

---

#### R-05 · Карточка объекта в кабинете

Всё об объекте для риелтора: данные, публикация, лиды, статистика, история, доступы.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-01 (Отклонённая публикация); R-02 (Карточка); R-03 (Сохранить); R-04 (Отправить на модерацию); R-10 (Опубликовать); R-21 (Объект)

**Структура экрана (сверху вниз):**
1. Галерея и ключевые данные
2. Два статуса: бизнес и публикации; причина отклонения при «Отклонено»
3. Вкладки: Обзор · Лиды (N) · Статистика · История · Доступы
4. Панель действий

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Редактировать | Переход | R-03 Создание / редактирование объекта (CRM-карточка) |
| Опубликовать / Настроить публикацию | Переход | R-04 Публикация объекта (маппинг в объявление) |
| Снять с публикации | Статус «Приостановлено» | — |
| Отметить «Продано / Сдано» | Бизнес-статус; публичное объявление снимается с выдачи автоматически | — |
| Продвинуть | Переход | R-14 Продвижение объявления |
| Создать PDF | Переход | R-11 Генерация PDF-презентации объекта |
| Добавить Reels | Переход | R-10 Загрузка Reels |
| Статистика | Переход | R-06 Статистика объекта / портфеля |
| Лид в списке | Переход | R-21 Карточка лида |
| Поделиться объектом с коллегой | Выдача доступа (сотрудничество) | W-31 Выдать доступ (модальное окно) |
| Посмотреть в каталоге | Переход | C-10 Карточка объекта (объявление) |

---

#### R-06 · Статистика объекта / портфеля

Воронка от показов до лидов по объекту или по всему портфелю риелтора.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-01 (Плитка KPI); R-05 (Статистика); R-14 (Отчёт по продвижению)

**Структура экрана (сверху вниз):**
1. Период: 7 / 30 / 90 дней / свой
2. Воронка: Показы → Открытия → Избранное/клики → Обращения (лиды) → Сделки
3. Графики по дням
4. Источники: каталог / карта / Reels / продвижение / прямые ссылки
5. Сравнение со средними по району (если тариф Max+)

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Период | Переход | — |
| Экспорт | Доступно по тарифу; PDF/CSV | — |

**Правила:**
- Просмотр ≠ уникальный человек; собственные просмотры и боты отфильтрованы
- Сделки — только факт, отмеченный в CRM
- Расширенная аналитика — по тарифу Max/Ultra

---

#### R-10 · Загрузка Reels

Публикация короткого видео, привязанного к объекту или профилю.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-01 (+ Reels); R-05 (Добавить Reels); D-07 (+ Reels)

**Структура экрана (сверху вниз):**
1. Выбор видео (галерея/камера)
2. Обрезка до 60 c, выбор обложки
3. Привязка: объект (выбор из моих) / профиль
4. Подпись
5. Кнопка «Опубликовать»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Видео | Видео 9:16 | ● | До 60 c / 200 МБ; фоновая загрузка с возобновлением; транскодинг на backend |
| Обложка | Кадр / изображение | ● |  |
| Привязанный объект | Выбор | ○ | Только активные опубликованные объекты |
| Подпись | Текст | ○ | До 300 символов, без телефонов |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Опубликовать | Reels → модерация; после одобрения попадает в ленту | R-05 Карточка объекта в кабинете |

**Правила:**
- Видео автоматически скрывается, если привязанный объект снят или заблокирован

---

#### R-11 · Генерация PDF-презентации объекта

Красивая карточка недвижимости для отправки клиенту.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-05 (Создать PDF); R-23 (Отправить подборку)

**Структура экрана (сверху вниз):**
1. Выбор шаблона (бренд агентства / личный)
2. Чекбоксы полей и фото для включения
3. Контакт на PDF
4. Предпросмотр первой страницы
5. Кнопки «Сформировать» / «Поделиться»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Шаблон | Выбор | ● | Шаблоны организации из W-19 |
| Поля | Мультивыбор | ● | Только публичные параметры; внутренние заметки и контакты собственника недоступны для выбора |
| Фото | Мультивыбор | ● | До 12 |
| Водяной знак | Переключатель | ○ | Может быть принудительно включён политикой компании |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сформировать | Генерация на backend, версия шаблона и дата фиксируются | — |
| Поделиться | Системный share: WhatsApp, Telegram, email | — |

---

#### R-13 · Тарифы и подписка

Сравнение Pro / Max / Ultra, текущая подписка, лимиты, покупка.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** ROLE-04 (Подробнее о тарифах); ROLE-05 (Оформить подписку); R-01 (Плашка тарифа); R-04 (Купить доп. объявление)

**Структура экрана (сверху вниз):**
1. Текущий тариф, дата окончания, автопродление
2. Использование лимитов: объявления 18/25, Reels, PDF, сотрудники
3. Сравнительная таблица тарифов
4. Период: месяц / квартал / год
5. Доп. пакеты: объявления сверх лимита
6. Кнопка «Оформить / Повысить»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Тариф | Карточки | ● | Pro / Max / Ultra — цены и лимиты из конфигурации |
| Период | Сегмент | ● | ⚠ варианты периодов не утверждены |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Оформить / Повысить | Переход | PAY-01 Оформление заказа |
| Купить доп. объявления | Переход | PAY-01 Оформление заказа |
| Отключить автопродление | Переход | — |
| История платежей | Переход | P-04 Мои покупки и чеки |

**Правила:**
- Роль, тариф и разрешения проверяются раздельно: тариф не даёт прав, которых нет у роли

> ⚠ **Требует решения:** Цены, лимиты, периоды, сверхлимиты, даунгрейд

---

#### R-14 · Продвижение объявления

Покупка опций видимости: поднятие, выделение, реклама в Reels.

**Роли:** B2C-клиент, Риелтор, Агентство / компания  
**Откуда:** SELL-05 (Поднять / Выделить); R-05 (Продвинуть); W-05 (Продвинуть); W-11 (Продвинуть); D-07 (Продвижение)

**Структура экрана (сверху вниз):**
1. Выбранное объявление (или выбор)
2. Опции: Поднятие (позиция в выдаче) · Выделение (визуальный акцент) · Реклама (пометка «Реклама»)
3. Срок / число показов
4. Цена в сомах или «кирпичах» (если разрешено)
5. Кнопка «Купить»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Объявление | Выбор | ● | Только активные и не заблокированные |
| Опция | Карточки | ● |  |
| Срок | Сегмент | ● | 1 / 3 / 7 дней (конфигурация) |
| Оплата | Радио | ● | Сомы / «кирпичи» |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Купить за сомы | Переход | PAY-01 Оформление заказа |
| Купить за кирпичи | Переход | BON-07 Подтверждение списания |
| Отчёт по продвижению | Показы и переходы за период | R-06 Статистика объекта / портфеля |

**Правила:**
- Платное продвижение учитывается отдельно от тарифа; сортировка и маркировка прозрачны для пользователя

---

#### R-20 · Лиды (таб «Лиды»)

Все обращения: из каталога (с согласием), подбора риелтора, ручные.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-01 (Все лиды); Таббар B2B

**Структура экрана (сверху вниз):**
1. Вкладки по этапам: Новые · В работе · Просмотр · Переговоры · Закрытые
2. Фильтр: источник, объект, ответственный, период
3. Строка лида: имя, объект, источник, время, этап, просрочена ли задача
4. FAB «+ Лид»
5. Нижний таббар B2B: Дашборд · Объекты · Лиды · Задачи · Профиль

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Лид | Переход | R-21 Карточка лида |
| + Лид | Ручная фиксация | R-25 Зафиксировать обращение (ручной лид) |
| Звонок (свайп) | Звонок клиенту + предложение записать результат | — |

**Правила:**
- Новые лиды без реакции N часов подсвечиваются (SLA реакции — настройка организации)

---

#### R-21 · Карточка лида

Работа с конкретным обращением: этап, контакты, история, задачи.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** C-30 (Уведомление «Новый лид» (B2B)); R-01 (Лид в блоке); R-05 (Лид в списке); R-20 (Лид); R-24 (Связанный лид); R-25 (Создать)

**Структура экрана (сверху вниз):**
1. Имя, телефон (кнопки звонок/WhatsApp/Telegram), источник, дата
2. Объект интереса (тап → объект)
3. Степпер этапов: Новая → Первый контакт → Подбор/просмотр → Переговоры → Закрыто
4. Лента активности: звонки, встречи, заметки, смена этапа
5. Задачи по лиду
6. Нижняя панель: + Заметка · + Задача · Сменить этап

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Этап | Выбор | ● | Смена этапа пишется в историю |
| Причина закрытия | Выбор + текст | ● | Обязательна при «Закрыто — отказ»: Не дозвонились · Купил у другого · Не подошла цена · Передумал · Дубликат · Другое |
| Сумма сделки | Число | ○ | При «Закрыто — успех»; используется в отчётах |
| Ответственный | Выбор | ○ | Для организаций |
| Заметка | Текст | ○ |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Позвонить / WhatsApp / Telegram | Действие + автоматическая запись в ленту активности | — |
| Объект | Переход | R-05 Карточка объекта в кабинете |
| Клиент | Карточка контакта | R-23 Карточка клиента / создание клиента |
| + Задача | Переход | R-24 Задачи (таб «Задачи») |
| Сменить этап | Переход | — |
| Объединить с дубликатом | Если найден лид с тем же телефоном | — |

**Правила:**
- Лид ≠ клиент: Contact → Lead (интерес к объекту)

---

#### R-22 · Клиенты

База контактов риелтора/организации.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-23 (Сохранить)

**Структура экрана (сверху вниз):**
1. Поиск по имени/телефону
2. Фильтры: тип запроса, бюджет, район, ответственный, теги
3. Строки: имя, запрос кратко, последний контакт, открытые лиды

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Клиент | Переход | R-23 Карточка клиента / создание клиента |
| + Клиент | Переход | R-23 Карточка клиента / создание клиента |
| Импорт из контактов телефона | Выбор контактов с подтверждением правового основания | — |

---

#### R-23 · Карточка клиента / создание клиента

Контакт, его запрос, интересы и история работы.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-01 (+ Клиент); R-21 (Клиент); R-22 (Клиент)

**Структура экрана (сверху вниз):**
1. Контакт и кнопки связи
2. Запрос: покупка/аренда, бюджет, районы, параметры
3. Подходящие объекты (автоподбор из моих и каталога)
4. Лиды клиента
5. История: звонки, встречи, заметки
6. Согласия клиента

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Имя | Текст | ● |  |
| Телефон | Телефон | ● | Проверка дубликатов в пространстве |
| Предпочтительный канал | Выбор | ○ |  |
| Тип запроса | Выбор | ○ | Купить / Снять / Продать / Сдать |
| Бюджет, районы, комнаты | Диапазон / мультивыбор | ○ |  |
| Основание обработки / согласие | Выбор | ● | Согласие получено устно / через приложение / договор |
| Ответственный, теги | Выбор / чипы | ○ |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | Переход | R-22 Клиенты |
| Подобрать объекты | Выдача по запросу клиента | R-02 Мои объекты (таб «Объекты») |
| Отправить подборку | Ссылки/PDF на объекты через мессенджер | R-11 Генерация PDF-презентации объекта |
| Создать лид | Переход | R-25 Зафиксировать обращение (ручной лид) |
| Удалить данные клиента | По правилам хранения, с журналом | — |

---

#### R-24 · Задачи (таб «Задачи»)

Напоминания по лидам, клиентам и объектам.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-01 (Задача); R-21 (+ Задача); Таббар B2B

**Структура экрана (сверху вниз):**
1. Группы: Просрочено · Сегодня · Завтра · Позже
2. Строка: чекбокс, текст, связь (лид/клиент/объект), время
3. FAB «+ Задача»
4. Нижний таббар B2B: Дашборд · Объекты · Лиды · Задачи · Профиль

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Текст задачи | Текст | ● |  |
| Тип | Выбор | ○ | Звонок / Встреча / Показ / Документы / Другое |
| Дата и время | Дата-время | ● |  |
| Напоминание | Выбор | ○ | За 15 мин / 1 ч / 1 день |
| Связано с | Выбор | ○ | Лид / клиент / объект |
| Исполнитель | Выбор | ○ | Для организаций |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Чекбокс | Выполнено | — |
| Задача | Редактирование | — |
| Связанный лид | Переход | R-21 Карточка лида |

---

#### R-25 · Зафиксировать обращение (ручной лид)

Риелтор вручную заводит обращение, пришедшее по телефону/мессенджеру, — это и есть подтверждённый лид.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-01 (Зафиксировать обращение); R-20 (+ Лид); R-23 (Создать лид)

**Структура экрана (сверху вниз):**
1. Клиент: выбрать существующего или новый
2. Объект интереса
3. Источник
4. Комментарий
5. Кнопка «Создать»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Клиент | Поиск / новый | ● |  |
| Объект | Выбор | ○ |  |
| Источник | Выбор | ● | Кирпичи: звонок · Кирпичи: WhatsApp · Кирпичи: Telegram · Reels · Рекомендация · Другое |
| Комментарий | Текст | ○ |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Создать | Lead на этапе «Новая» или «Первый контакт» | R-21 Карточка лида |

---

#### R-31 · Редактирование публичного профиля

Как риелтор/агентство выглядит для клиентов.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** P-01 (Публичный профиль (в B2B-режиме))

**Структура экрана (сверху вниз):**
1. Фото/логотип, имя, о себе, специализация, районы, мессенджеры
2. Предпросмотр публичного профиля

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| О себе | Текст | ○ | Без контактов |
| Специализация, районы | Мультивыбор | ● |  |
| Telegram / WhatsApp | Username / телефон | ○ |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | Значимые изменения (фото, имя) → повторная модерация | — |
| Предпросмотр | Переход | C-41 Публичный профиль специалиста / агентства / застройщика |

---

### А.9. Web CRM — сайт для риелторов и агентств
*Отдельный сайт на общем backend: объекты, клиенты, воронка, сотрудничество, команды, отчёты. Платформа: Веб (React + TypeScript*).*

| ID | Экран |
|---|---|
| W-01 | Вход в веб-CRM |
| W-02 | Выбор рабочего пространства |
| W-03 | Дашборд |
| W-04 | Недвижимость — таблица объектов |
| W-05 | Карточка объекта (веб) |
| W-06 | Клиенты — таблица |
| W-07 | Карточка клиента (веб) |
| W-08 | Сделки — воронка (канбан) |
| W-09 | Карточка лида (веб) |
| W-10 | Задачи и календарь |
| W-11 | Публикации |
| W-30 | Сотрудничество — доступы |
| W-31 | Выдать доступ (модальное окно) |
| W-32 | Объединение баз — мастер |
| W-33 | Маркетплейс аналитики (B2B) |
| W-34 | Публикация аналитического отчёта |
| W-15 | Аналитика |
| W-16 | Команда: сотрудники и роли |
| W-17 | Профиль организации |
| W-18 | Отчёты и экспорт |
| W-19 | Шаблоны PDF |
| W-20 | Подписка и счета |
| W-21 | Журнал аудита организации |

#### W-01 · Вход в веб-CRM

Вход по телефону и OTP или по QR-коду из мобильного приложения.

**Роли:** Риелтор, Агентство / компания, Застройщик  
**Откуда:** AUTH-08 (Стройкомпания); R-01 (Открыть веб-CRM)

**Структура экрана (сверху вниз):**
1. Логотип
2. Вкладки: По номеру · По QR-коду
3. Поле телефона → поле кода
4. QR-код (обновляется каждые 60 с)
5. Ссылка «Нет профессиональной роли? Подключить в приложении»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Телефон | Телефон | ● | Как AUTH-04 |
| Код | OTP | ● | Как AUTH-05 |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Получить код / Войти | Переход | W-02 Выбор рабочего пространства |
| QR-вход | Сканирование в приложении (Профиль → Войти в веб-CRM) подтверждает сессию | W-02 Выбор рабочего пространства |

**Правила:**
- Без одобренной профессиональной роли вход в CRM невозможен: экран «Подключите роль в приложении»
- Веб-сессии видны и отзываются в настройках безопасности

---

#### W-02 · Выбор рабочего пространства

Если пользователь состоит в нескольких пространствах: личное (риелтор) и организации.

**Роли:** Риелтор, Агентство / компания, Застройщик  
**Откуда:** W-01 (Получить код / Войти)

**Структура экрана (сверху вниз):**
1. Карточки пространств: Личное · Агентство «…» (роль: руководитель) · Стройкомпания «…»
2. Последнее пространство отмечено

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Личное / Агентство | Переход | W-03 Дашборд |
| Стройкомпания | Переход | D-01 Дашборд застройщика |

**Правила:**
- Переключатель пространства всегда доступен в шапке CRM

---

#### W-03 · Дашборд

Показатели и задачи на сегодня.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-02 (Личное / Агентство); Левое меню CRM

**Структура экрана (сверху вниз):**
1. Шапка: переключатель пространства, глобальный поиск (объекты/клиенты/лиды), уведомления, профиль
2. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
3. Виджеты KPI: новые лиды · в работе · сделки за месяц · конверсия · активные объявления / лимит
4. Воронка мини-график
5. Задачи на сегодня
6. Последние лиды
7. Объекты, требующие внимания (отклонены, без фото, истекает продвижение)
8. Для руководителя: рейтинг сотрудников

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Виджет «Новые лиды» | Переход | W-08 Сделки — воронка (канбан) |
| Задача | Переход | W-10 Задачи и календарь |
| Лид | Переход | W-09 Карточка лида (веб) |
| Объект | Переход | W-05 Карточка объекта (веб) |
| Глобальный поиск | Результаты по типам | — |
| + Создать (кнопка в шапке) | Объект / Клиент / Лид / Задача | W-05 Карточка объекта (веб) |
| Рейтинг сотрудников | Переход | W-15 Аналитика |

---

#### W-04 · Недвижимость — таблица объектов

Реестр собственных, организационных и доверенных объектов.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-07 (Подобрать объекты); Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Панель: поиск · фильтры · сохранённые представления · вид Таблица/Карточки/Карта · Импорт · Экспорт · + Объект
3. Таблица: чекбокс · фото · ID · адрес · категория · комнаты · площадь · цена · бизнес-статус · статус публикации · ответственный · владелец данных · лиды · обновлён
4. Массовые действия: сменить ответственного · теги · опубликовать · снять · архив · поделиться
5. Пагинация, выбор колонок

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Фильтры | Панель | ○ | Все параметры каталога + внутренние: источник, комиссия, эксклюзив, ответственный, теги, владелец данных, статусы |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Строка | Переход | W-05 Карточка объекта (веб) |
| + Объект | Переход | W-05 Карточка объекта (веб) |
| Импорт | CSV/XLSX: загрузка → сопоставление колонок → проверка дублей → отчёт об импорте (по тарифу и правам) | — |
| Экспорт | CSV/XLSX по правам и подписке, запись в аудит | W-18 Отчёты и экспорт |
| Поделиться (массово) | Переход | W-31 Выдать доступ (модальное окно) |
| Опубликовать (массово) | Проверка лимита и обязательных полей по каждому | W-11 Публикации |

---

#### W-05 · Карточка объекта (веб)

Полная CRM-карточка с вкладками.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-03 (Объект); W-04 (Строка); W-09 (Объект); W-11 (Строка); W-15 (Строка объекта)

**Структура экрана (сверху вниз):**
1. Шапка: адрес, ID, два статуса, кнопки действий
2. Вкладки: Паспорт · Медиа и документы · Внутреннее · Публикация · Лиды · Статистика · История изменений · Доступы
3. Правая колонка: ответственный, владелец данных, теги, задачи

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Все поля |  | ● | Те же, что в мобильной карточке R-03 |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | Переход | — |
| Публикация → Настроить | Переход | W-11 Публикации |
| Создать PDF | Переход | W-19 Шаблоны PDF |
| Продвинуть | Переход | R-14 Продвижение объявления |
| Доступы → Выдать | Переход | W-31 Выдать доступ (модальное окно) |
| Лид | Переход | W-09 Карточка лида (веб) |
| Статистика | Переход | W-15 Аналитика |
| Отметить «Продано» | Снимает публикацию | — |
| История | Журнал: кто/когда/старое→новое | — |

---

#### W-06 · Клиенты — таблица

База контактов с фильтрами и сегментами.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Поиск, фильтры, сегменты
3. Таблица: имя · телефон · запрос · бюджет · районы · ответственный · последний контакт · открытые лиды · источник · согласие

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Строка | Переход | W-07 Карточка клиента (веб) |
| + Клиент | Переход | W-07 Карточка клиента (веб) |
| Найти дубликаты | Список предполагаемых дублей → объединение | — |
| Экспорт | По правам; в аудит | W-18 Отчёты и экспорт |

---

#### W-07 · Карточка клиента (веб)

Контакт, запрос, подбор, лиды, история, согласия.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-06 (Строка); W-09 (Клиент)

**Структура экрана (сверху вниз):**
1. Контакт и каналы
2. Запрос
3. Подходящие объекты
4. Лиды
5. Лента активности
6. Согласия и основание обработки
7. Доступ: кто видит клиента

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Поля |  | ● | Как R-23 |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Создать лид | Переход | W-09 Карточка лида (веб) |
| Подобрать объекты | Переход | W-04 Недвижимость — таблица объектов |
| Передать коллеге | Только с согласия клиента; иначе кнопка неактивна | W-31 Выдать доступ (модальное окно) |
| Удалить персональные данные | Переход | — |

**Правила:**
- Данные клиента доступны только уполномоченным; передача — по согласию субъекта

---

#### W-08 · Сделки — воронка (канбан)

Путь лида от заявки до сделки.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-03 (Виджет «Новые лиды»); Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Колонки: Новая заявка · Первый контакт · Подбор/просмотр · Переговоры · Закрыто (успех) · Закрыто (отказ)
3. Карточки лидов: имя, объект, сумма, ответственный, дни в этапе, просроченная задача
4. Фильтры: ответственный, источник, объект, период
5. Переключатель вид Канбан / Таблица

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Перетаскивание карточки | Смена этапа; при «Отказ» — модал причины | — |
| Карточка | Переход | W-09 Карточка лида (веб) |
| + Лид | Переход | W-09 Карточка лида (веб) |
| Отчёт по конверсии | Переход | W-15 Аналитика |

**Правила:**
- Этапы воронки — настраиваемые для организации ⚠ (по умолчанию — 5 этапов из бизнес-карты)

---

#### W-09 · Карточка лида (веб)

Как R-21, расширенная для десктопа.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-03 (Лид); W-05 (Лид); W-07 (Создать лид); W-08 (Карточка); W-10 (Связанный лид); D-06 (Заявка)

**Структура экрана (сверху вниз):**
1. Левая колонка: клиент, объект, источник, этап, сумма
2. Центр: лента активности с вводом заметки
3. Правая колонка: задачи, дубликаты, ответственный

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Поля |  | ● | Как R-21 |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Клиент | Переход | W-07 Карточка клиента (веб) |
| Объект | Переход | W-05 Карточка объекта (веб) |
| + Задача | Переход | W-10 Задачи и календарь |
| Объединить | Переход | — |

---

#### W-10 · Задачи и календарь

Задачи сотрудника/команды в виде списка и календаря.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-03 (Задача); W-09 (+ Задача); Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Вид: Список · Календарь (день/неделя/месяц)
3. Фильтр: мои / команды / по сотруднику

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Задача | Модал редактирования (поля как R-24) | — |
| + Задача | Переход | — |
| Связанный лид | Переход | W-09 Карточка лида (веб) |

---

#### W-11 · Публикации

Все публичные объявления пространства и их статусы модерации.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-04 (Опубликовать (массово)); W-05 (Публикация → Настроить); Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Вкладки: Опубликовано · На модерации · Отклонено · Приостановлено · Черновики публикаций
3. Таблица: объект, версия, дата, просмотры, лиды, продвижение, лимит
4. Счётчик лимита тарифа

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Строка | Настройка публикации (как R-04) | W-05 Карточка объекта (веб) |
| Исправить (отклонено) | Причина модератора + переход к правке | W-05 Карточка объекта (веб) |
| Снять / Возобновить | Переход | — |
| Продвинуть | Переход | R-14 Продвижение объявления |
| Увеличить лимит | Переход | W-20 Подписка и счета |

---

#### W-30 · Сотрудничество — доступы

Обмен данными по приглашению. По умолчанию базы закрыты.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-31 (Отправить приглашение); W-32 (Запустить); Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Вкладки: Я поделился · Поделились со мной · Входящие приглашения · Объединение баз
3. Таблица: кому/от кого, что (объекты/аналитика/клиенты), права, срок, статус
4. Кнопка «+ Выдать доступ»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| + Выдать доступ | Переход | W-31 Выдать доступ (модальное окно) |
| Принять / Отклонить приглашение | Переход | — |
| Отозвать | Мгновенно снимает доступ; запись в аудит | — |
| Объединение баз | Переход | W-32 Объединение баз — мастер |
| Маркетплейс аналитики | Переход | W-33 Маркетплейс аналитики (B2B) |

---

#### W-31 · Выдать доступ (модальное окно)

Владелец выбирает, кому и какие данные открыть.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** R-05 (Поделиться объектом с коллегой); W-04 (Поделиться (массово)); W-05 (Доступы → Выдать); W-07 (Передать коллеге); W-30 (+ Выдать доступ)

**Структура экрана (сверху вниз):**
1. Шаг 1: что (объекты списком / по фильтру / аналитика / клиенты)
2. Шаг 2: кому (риелтор по телефону/ID, сотрудник, организация)
3. Шаг 3: права и срок
4. Сводка и «Отправить приглашение»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Что открыть | Выбор + список | ● | Клиенты доступны только с отметкой согласия субъекта; без неё — пункт неактивен |
| Получатель | Поиск по телефону / ID | ● | Только пользователи с проф. ролью |
| Права | Радио | ● | Просмотр / Работа (лиды, заметки) — без права изменения владельца |
| Срок | Дата / бессрочно | ● |  |
| Скрыть внутренние поля | Чекбоксы | ○ | Комиссия, собственник, заметки — скрыты по умолчанию |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Отправить приглашение | Получатель подтверждает доступ; владелец данных не меняется | W-30 Сотрудничество — доступы |

---

#### W-32 · Объединение баз — мастер

Три технически разные операции: SHARING, IMPORT, TRANSFER.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-30 (Объединение баз)

**Структура экрана (сверху вниз):**
1. Шаг 1: выбор модели — Общий доступ (SHARING) · Импорт копии (IMPORT) · Передача владения (TRANSFER)
2. Шаг 2: выбор записей и второй стороны
3. Шаг 3: проверка дублей и полей (для IMPORT)
4. Шаг 4: подтверждения (для TRANSFER — отдельное подтверждение обеими сторонами)
5. Итог и журнал происхождения записей

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Модель | Радио | ● | SHARING — записи остаются у владельца; IMPORT — копия с сохранением источника; TRANSFER — смена владельца после двойного подтверждения |
| Записи | Выбор | ● | Массовая передача клиентских данных без основания запрещена |
| Правило при дубле | Радио | ● | Пропустить / Объединить / Создать новую (IMPORT) |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Запустить | Асинхронная операция; отчёт по результату; запись в аудит | W-30 Сотрудничество — доступы |
| Отозвать доступ (SHARING) | Без удаления оригинала | — |

---

#### W-33 · Маркетплейс аналитики (B2B)

Платный обмен обезличенной статистикой между участниками B2B.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-30 (Маркетплейс аналитики); W-34 (Отправить на проверку)

**Структура экрана (сверху вниз):**
1. Вкладки: Каталог отчётов · Мои отчёты · Мои покупки
2. Карточка отчёта: тема (спрос по району/цене/типу), период, автор, цена, рейтинг
3. Кнопка «+ Опубликовать отчёт»

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Купить | Переход | PAY-01 Оформление заказа |
| Открыть купленный | Ограниченный отчёт по сроку доступа | — |
| + Опубликовать отчёт | Переход | W-34 Публикация аналитического отчёта |

**Правила:**
- Продажа персональных данных и контактов запрещена

> ⚠ **Требует решения:** Коммерческая схема, комиссия платформы

---

#### W-34 · Публикация аналитического отчёта

Формирование агрегатов, автоматическая проверка обезличивания, цена.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-33 (+ Опубликовать отчёт)

**Структура экрана (сверху вниз):**
1. Выбор метрик и среза (район · цена · тип · период)
2. Предпросмотр агрегатов
3. Результат проверки обезличивания (k-анонимность: группы меньше порога скрыты)
4. Описание, цена, срок доступа
5. «Отправить на проверку»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Срез | Выбор | ● |  |
| Описание | Текст | ● |  |
| Цена, сом | Число | ● |  |
| Срок доступа покупателя | Выбор | ● |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Отправить на проверку | Модерация отчёта администрацией | W-33 Маркетплейс аналитики (B2B) |

---

#### W-15 · Аналитика

От просмотров — к измеримым лидам: по объекту, риелтору, агентству.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-03 (Рейтинг сотрудников); W-05 (Статистика); W-08 (Отчёт по конверсии); Левое меню CRM; Меню застройщика

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Срез: Объекты · Риелторы · Агентство · Источники · Продвижение
3. Период и сравнение с прошлым периодом
4. Воронка, графики, таблица с сортировкой
5. Причины потерь лидов

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Строка объекта | Переход | W-05 Карточка объекта (веб) |
| Экспорт | Переход | W-18 Отчёты и экспорт |

**Правила:**
- Отчёт без лишних PII; просмотр ≠ уникальный человек

---

#### W-16 · Команда: сотрудники и роли

Управление сотрудниками организации.

**Роли:** Агентство / компания  
**Откуда:** Левое меню CRM; Меню застройщика

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Таблица: сотрудник, роль в команде, команда/отдел, статус, объектов, лидов, последний вход
3. Кнопка «Пригласить»
4. Вкладка «Роли и права»: матрица разрешений

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Телефон приглашаемого | Телефон | ● |  |
| Роль в команде | Выбор | ● | Руководитель / Менеджер команды / Риелтор / Ассистент / Наблюдатель |
| Команда | Выбор | ○ | Для риелторских компаний с несколькими командами |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Пригласить | Приглашение (код/ссылка) → сотрудник принимает в приложении | ROLE-06 Принятие приглашения в организацию |
| Деактивировать | Доступ закрывается; объекты и клиенты остаются у организации; мастер переназначения ответственного | — |
| Изменить роль | Переход | — |

**Правила:**
- Уход сотрудника не приводит к потере объектов и клиентов компании

---

#### W-17 · Профиль организации

Реквизиты, верификация, публичная витрина агентства.

**Роли:** Агентство / компания  
**Откуда:** Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Реквизиты (как ROLE-02)
3. Статус верификации
4. Публичный профиль: логотип, описание, районы
5. Политики: обязательный водяной знак, SLA реакции на лиды, этапы воронки

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | Изменение реквизитов → повторная верификация | — |
| Предпросмотр витрины | Переход | C-41 Публичный профиль специалиста / агентства / застройщика |

---

#### W-18 · Отчёты и экспорт

Выгрузки CSV/XLSX/PDF по правам и подписке.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-04 (Экспорт); W-06 (Экспорт); W-15 (Экспорт); Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Шаблоны отчётов: по сотрудникам, объектам, лидам, источникам
3. История выгрузок (кто, что, когда)

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сформировать | Асинхронно; ссылка на скачивание с ограниченным сроком | — |

**Правила:**
- Каждая выгрузка пишется в аудит

---

#### W-19 · Шаблоны PDF

Брендированные шаблоны презентаций объектов.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-05 (Создать PDF); Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Список шаблонов с версиями
3. Редактор: логотип, цвета, блоки, контакт, водяной знак

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить версию | Переход | — |
| Сделать шаблоном по умолчанию | Переход | — |

---

#### W-20 · Подписка и счета

Тариф организации, лимиты, счета, акты.

**Роли:** Риелтор, Агентство / компания  
**Откуда:** W-11 (Увеличить лимит); Левое меню CRM; Меню застройщика

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Как R-13 + распределение лимитов между сотрудниками
3. Счета и закрывающие документы

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Оплатить | Переход | PAY-01 Оформление заказа |
| Скачать счёт | Переход | — |

---

#### W-21 · Журнал аудита организации

Изменения, передачи, выгрузки, удаления в пространстве.

**Роли:** Агентство / компания  
**Откуда:** Левое меню CRM

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Недвижимость · Клиенты · Сделки (воронка) · Задачи · Публикации · Сотрудничество · Аналитика · Отчёты · Команда* · Настройки (* для организаций)
2. Фильтры: сотрудник, тип действия, объект, период
3. Строки: время, кто, действие, сущность, старое → новое, IP/устройство

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Строка | Детали события | — |

---

### А.10. Кабинет застройщика (веб)
*ЖК → корпуса → планировки → квартиры/лоты, маркетинг, отдел продаж. Платформа: Веб (React + TypeScript*).*

| ID | Экран |
|---|---|
| D-01 | Дашборд застройщика |
| D-02 | Жилой комплекс — карточка |
| D-03 | Корпуса и очереди |
| D-04 | Планировки |
| D-05 | Квартиры / лоты — таблица |
| D-06 | Отдел продаж — заявки |
| D-07 | Маркетинг ЖК |

#### D-01 · Дашборд застройщика

Сводка по проектам и продажам.

**Роли:** Застройщик  
**Откуда:** W-02 (Стройкомпания); Меню застройщика

**Структура экрана (сверху вниз):**
1. Левое меню застройщика: Дашборд · Жилые комплексы · Квартиры/лоты · Маркетинг · Отдел продаж · Аналитика · Команда · Подписка
2. Виджеты: свободно/резерв/продано по ЖК, заявки за неделю, просмотры страниц ЖК
3. Список ЖК с прогрессом продаж

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| ЖК | Переход | D-02 Жилой комплекс — карточка |
| + ЖК | Переход | D-02 Жилой комплекс — карточка |
| Заявки | Переход | D-06 Отдел продаж — заявки |

---

#### D-02 · Жилой комплекс — карточка

Название, адрес, инфраструктура, документы, корпуса.

**Роли:** Застройщик  
**Откуда:** D-01 (ЖК); Меню застройщика

**Структура экрана (сверху вниз):**
1. Левое меню застройщика: Дашборд · Жилые комплексы · Квартиры/лоты · Маркетинг · Отдел продаж · Аналитика · Команда · Подписка
2. Вкладки: Общее · Корпуса и очереди · Планировки · Документы · Медиа · Публикация

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Название ЖК | Текст | ● |  |
| Адрес, точка на карте | Адрес | ● |  |
| Класс | Выбор | ● | Эконом / Комфорт / Бизнес / Премиум |
| Инфраструктура | Мультивыбор | ○ | Паркинг, школа, детсад, двор без машин… |
| Описание | Текст | ● |  |
| Документы | PDF | ● | Разрешение на строительство, декларация |
| Медиа | Фото/видео/3D-тур (ссылка) | ● |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Корпус | Переход | D-03 Корпуса и очереди |
| Опубликовать ЖК | Модерация → публичная страница C-14 | — |
| Предпросмотр | Переход | C-14 Карточка ЖК (публичная) |

---

#### D-03 · Корпуса и очереди

Структура ЖК.

**Роли:** Застройщик  
**Откуда:** D-02 (Корпус)

**Структура экрана (сверху вниз):**
1. Левое меню застройщика: Дашборд · Жилые комплексы · Квартиры/лоты · Маркетинг · Отдел продаж · Аналитика · Команда · Подписка
2. Таблица корпусов: название, очередь, этажей, секций, срок сдачи, статус строительства

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Корпус | Текст | ● |  |
| Очередь | Число | ○ |  |
| Этажность, секции | Числа | ● |  |
| Срок сдачи | Квартал/год | ● |  |
| Статус строительства | Выбор | ● | Котлован / Каркас / Отделка / Сдан |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Планировки корпуса | Переход | D-04 Планировки |
| Лоты корпуса | Переход | D-05 Квартиры / лоты — таблица |

---

#### D-04 · Планировки

Типовые планировки, к которым привязываются квартиры.

**Роли:** Застройщик  
**Откуда:** D-03 (Планировки корпуса)

**Структура экрана (сверху вниз):**
1. Левое меню застройщика: Дашборд · Жилые комплексы · Квартиры/лоты · Маркетинг · Отдел продаж · Аналитика · Команда · Подписка
2. Сетка планировок: схема, тип, комнаты, площадь, кол-во лотов

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Схема | Изображение | ● |  |
| Комнаты, площадь общая/жилая/кухня | Числа | ● |  |
| Отделка | Выбор | ● |  |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Создать лоты по планировке | Массовое создание на этажах/секциях | D-05 Квартиры / лоты — таблица |

---

#### D-05 · Квартиры / лоты — таблица

Доступность квартир: этаж, номер, статус, цена.

**Роли:** Застройщик  
**Откуда:** D-03 (Лоты корпуса); D-04 (Создать лоты по планировке); Меню застройщика

**Структура экрана (сверху вниз):**
1. Левое меню застройщика: Дашборд · Жилые комплексы · Квартиры/лоты · Маркетинг · Отдел продаж · Аналитика · Команда · Подписка
2. Таблица: ЖК · корпус · секция · этаж · номер · планировка · площадь · цена · цена за м² · статус
3. Массовое изменение цен (на %, на сумму)
4. Импорт из XLSX

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Статус лота | Выбор | ● | Свободно / Резерв / Продано / Не в продаже |
| Цена | Число | ● | История цен сохраняется |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Лот | Карточка лота (публичная — как C-10) | C-10 Карточка объекта (объявление) |
| Массовое изменение | Переход | — |
| Импорт | Переход | — |

**Правила:**
- Шахматка, бронирование онлайн и учёт договоров — после отдельного согласования (Этап 5)

---

#### D-06 · Отдел продаж — заявки

CRM отдела продаж: заявки с публичных страниц ЖК, ответственные менеджеры.

**Роли:** Застройщик  
**Откуда:** D-01 (Заявки); Меню застройщика

**Структура экрана (сверху вниз):**
1. Левое меню застройщика: Дашборд · Жилые комплексы · Квартиры/лоты · Маркетинг · Отдел продаж · Аналитика · Команда · Подписка
2. Воронка заявок (как W-08)
3. Распределение по менеджерам

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Заявка | Переход | W-09 Карточка лида (веб) |
| Назначить менеджера | Переход | — |

---

#### D-07 · Маркетинг ЖК

Презентация ЖК, Reels, акции.

**Роли:** Застройщик  
**Откуда:** Меню застройщика

**Структура экрана (сверху вниз):**
1. Левое меню застройщика: Дашборд · Жилые комплексы · Квартиры/лоты · Маркетинг · Отдел продаж · Аналитика · Команда · Подписка
2. Акции: название, срок, условия, привязка к ЖК/лотам
3. Reels застройщика
4. Продвижение ЖК

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| + Акция | Переход | — |
| + Reels | Переход | R-10 Загрузка Reels |
| Продвижение | Переход | R-14 Продвижение объявления |

---

### А.11. Админ-панель
*Пользователи, верификация, модерация, справочники, тарифы, бонусы, финансы, аудит. Платформа: Веб (Django Admin / Web).*

| ID | Экран |
|---|---|
| A-00 | Вход в админ-панель |
| A-01 | Дашборд администратора |
| A-02 | Пользователи и организации |
| A-03 | Заявки на профессиональные роли |
| A-04 | Модерация объявлений и Reels |
| A-05 | Жалобы и апелляции |
| A-06 | Справочники |
| A-07 | Тарифы и лимиты |
| A-08 | Задания и реферальные программы |
| A-09 | Бонусный журнал (Ledger) и ручные операции |
| A-10 | Финансы: заказы, платежи, возвраты |
| A-11 | Продвижение и реклама |
| A-12 | Уведомления и шаблоны |
| A-13 | Контент приложения |
| A-14 | Сотрудники админки и права |
| A-15 | Аудит платформы |
| A-16 | Конфигурация платформы |

#### A-00 · Вход в админ-панель

Отдельный вход для сотрудников платформы.

**Роли:** Администратор  
**Откуда:** точка входа (запуск, deep link, push)

**Структура экрана (сверху вниз):**
1. Логин/телефон
2. Пароль
3. 2FA-код
4. Кнопка «Войти»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Логин | Текст | ● |  |
| Пароль | Пароль | ● |  |
| Код 2FA | OTP/TOTP | ● | Обязателен для всех сотрудников админки |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Войти | Переход | A-01 Дашборд администратора |

**Правила:**
- Доступ к admin только из разрешённых сетей/VPN (рекомендация)
- Сессия ограничена по времени

---

#### A-01 · Дашборд администратора

Операционная сводка платформы.

**Роли:** Администратор  
**Откуда:** A-00 (Войти); Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Очереди: заявки на роли · модерация объявлений · жалобы · Reels · отчёты маркетплейса — с количеством и временем ожидания
3. Платежи за сутки: успешные / ошибки / возвраты в ожидании
4. Новые пользователи, активные объявления
5. Алерты: несошедшиеся платежи, подозрения на фрод

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Очередь заявок | Переход | A-03 Заявки на профессиональные роли |
| Очередь модерации | Переход | A-04 Модерация объявлений и Reels |
| Жалобы | Переход | A-05 Жалобы и апелляции |
| Платежи с ошибками | Переход | A-10 Финансы: заказы, платежи, возвраты |
| Алерт фрода | Переход | A-09 Бонусный журнал (Ledger) и ручные операции |

---

#### A-02 · Пользователи и организации

Поиск и карточки аккаунтов.

**Роли:** Администратор  
**Откуда:** A-04 (Открыть автора); A-05 (Заблокировать автора); Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Поиск: телефон, имя, ID, ИНН
3. Таблица: ID, имя, телефон (маскирован без права), роли, статус, дата регистрации
4. Карточка: роли и членства, объявления, платежи, бонусный баланс, жалобы, сессии, история модерации

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Заблокировать / Разблокировать | Обязательна причина; объявления скрываются; запись в аудит | — |
| Сбросить сессии | Переход | — |
| Ручная операция с кирпичами | Переход | A-09 Бонусный журнал (Ledger) и ручные операции |
| Отозвать роль | С причиной; уведомление пользователю | — |

**Правила:**
- Просмотр полного телефона и документов — отдельное право, логируется

---

#### A-03 · Заявки на профессиональные роли

Верификация риелторов, агентств, стройкомпаний.

**Роли:** Администратор  
**Откуда:** A-01 (Очередь заявок); Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Очередь со временем ожидания и SLA
3. Карточка заявки: анкета, документы (просмотр), проверки (дубли ИНН/телефона), история
4. Панель решения

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Решение | Радио | ● | Одобрить / Запросить сведения / Отклонить |
| Причина / что нужно | Шаблон + текст | ● | Обязательна для «Запросить» и «Отклонить»; видна пользователю в ROLE-05 |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Применить решение | Статус заявки меняется, уведомление пользователю | — |
| Взять в работу | Закрепляет заявку за модератором | — |

---

#### A-04 · Модерация объявлений и Reels

Цикл принятия решений по контенту.

**Роли:** Администратор  
**Откуда:** A-01 (Очередь модерации); Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Очередь: тип (объявление / Reels / профиль / отчёт), автор, время, флаги автопроверок (дубль, стоп-слова, телефон в тексте, аномальная цена)
3. Просмотр: публичная версия + diff с прошлой версией
4. Панель решения

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Решение | Радио | ● | Разрешить / Отклонить / Отклонить с правом исправления |
| Причина | Справочник причин + текст | ● | Для отклонения |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Разрешить | Listing → Опубликовано | — |
| Отклонить | Listing → Отклонено, причина автору (SELL-05 / R-05) | — |
| Открыть автора | Переход | A-02 Пользователи и организации |

---

#### A-05 · Жалобы и апелляции

Обработка жалоб пользователей и апелляций авторов.

**Роли:** Администратор  
**Откуда:** A-01 (Жалобы); Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Вкладки: Жалобы · Апелляции
3. Группировка жалоб по объекту (N жалоб)
4. Карточка: объект, причины, комментарии, скриншоты, история модерации

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Скрыть из поиска | Блокировка публикации с причиной | — |
| Отклонить жалобу | Переход | — |
| Заблокировать автора | Переход | A-02 Пользователи и организации |
| Пересмотреть (апелляция) | Повторная проверка другим модератором | — |

---

#### A-06 · Справочники

Категории, параметры, география — без релиза приложения.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Разделы: Категории · Параметры категорий (поля динамических форм) · География (страна → город → район, полигоны) · Причины жалоб/отклонений · Удобства · Типы документов · Языки

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Параметр категории | Конструктор | ● | Код, название RU/KG/EN, тип (число/выбор/мультивыбор/текст), обязательность, участвует в фильтре, порядок |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Добавить / Изменить | Версионирование справочника; клиенты получают обновление | — |

---

#### A-07 · Тарифы и лимиты

Конфигурация Pro/Max/Ultra, цены, лимиты, доп. пакеты.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Тарифы: цена по периодам, лимиты (объявления, Reels, сотрудники, PDF, экспорт), функции (матрица)
3. Цены разовых услуг: аналитика (200 сом), продвижение, платное размещение
4. Курсы валют отображения

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | Новая версия конфигурации; применяется к новым покупкам; аудит | — |

**Правила:**
- Цены хранятся в конфигурации, не в коде Flutter

---

#### A-08 · Задания и реферальные программы

Конструктор заданий и программ.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Список заданий: аудитория (B2C/B2B/роль), тип (разовое/повторяемое/реферальное), награда, срок, статус
3. Редактор задания

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Название, описание | Текст | ● |  |
| Аудитория | Выбор | ● |  |
| Событие-условие | Выбор события + параметры | ● | Напр. profile_completed, listing_approved, saved_search_created |
| Награда, кирпичей | Число | ● |  |
| Лимиты | Числа | ● | Раз на аккаунт / период / общий бюджет кампании |
| Срок | Даты | ○ |  |
| Проверка | Радио | ● | Автоматическая / ручная |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Опубликовать / Приостановить | Переход | — |

---

#### A-09 · Бонусный журнал (Ledger) и ручные операции

Просмотр всех операций с «кирпичами», компенсации, антифрод.

**Роли:** Администратор  
**Откуда:** A-01 (Алерт фрода); A-02 (Ручная операция с кирпичами); Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Фильтры: пользователь, тип операции, период
3. Таблица операций (неизменяемая)
4. Подозрительные начисления (флаги антифрода)
5. Кнопка «Ручная операция»

**Поля:**

| Поле | Тип | Обяз. | Правила и назначение |
|---|---|:-:|---|
| Пользователь | Поиск | ● |  |
| Сумма ± | Число | ● |  |
| Основание | Выбор + текст | ● | Компенсация / Исправление ошибки / Промо |
| Связанная операция | ID | ○ | Для возврата |

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Провести | Отдельное право; запись в Ledger и аудит; баланс не редактируется напрямую | — |
| Отменить начисление (фрод) | Создаёт сторнирующую запись | — |

---

#### A-10 · Финансы: заказы, платежи, возвраты

Денежный контур (сомы).

**Роли:** Администратор  
**Откуда:** A-01 (Платежи с ошибками); Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Вкладки: Заказы · Платежи · Возвраты · Сверка с провайдером
3. Таблица: Order, пользователь, услуга, сумма, статус, ID провайдера, webhook-события

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сверить с провайдером | Запрос статуса по ID провайдера | — |
| Оформить возврат | Отдельное право; через провайдера; доступ (Entitlement) отзывается; основание обязательно | — |
| Активировать вручную | Только при подтверждённой оплате; аудит | — |

**Правила:**
- Настройка каталога и денежные операции разделены по правам

---

#### A-11 · Продвижение и реклама

Правила сортировки и маркировки платных размещений.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Опции продвижения, цены, сроки
3. Правила: сколько продвигаемых на странице выдачи, метка «Реклама»
4. Активные продвижения

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить правила | Переход | — |
| Остановить продвижение | С возвратом по правилам | — |

---

#### A-12 · Уведомления и шаблоны

Шаблоны push/email/внутренних уведомлений по событиям.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Список событий → шаблон RU/KG/EN, каналы, условия
3. Журнал доставки (ошибки, повторы)
4. Ручные рассылки (маркетинг — только по согласию)

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить шаблон | Переход | — |
| Тестовая отправка | Переход | — |

---

#### A-13 · Контент приложения

Онбординг, блоки главной, баннеры, правила программ, FAQ, юридические документы с версиями.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Разделы контента
3. Версии документов (соглашение, политика) — новая версия требует повторного согласия

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Опубликовать | Переход | — |

---

#### A-14 · Сотрудники админки и права

RBAC для операторов платформы.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Сотрудники
3. Роли: Модератор · Старший модератор · Финансист · Контент-менеджер · Поддержка · Суперадмин
4. Матрица прав

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Пригласить | Переход | — |
| Изменить роль | Переход | — |
| Отключить | Переход | — |

---

#### A-15 · Аудит платформы

Все критичные действия: модерация, деньги, бонусы, доступы к ПД, экспорт.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Фильтры: сотрудник, тип, сущность, период
3. Неизменяемый журнал

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Экспорт журнала | Переход | — |

---

#### A-16 · Конфигурация платформы

Флаги и параметры без релиза: лимиты OTP, минимальная версия приложения, режим техработ, лимиты медиа, пороги антифрода.

**Роли:** Администратор  
**Откуда:** Меню админки

**Структура экрана (сверху вниз):**
1. Левое меню: Дашборд · Пользователи · Заявки на роли · Модерация · Жалобы · Справочники · Тарифы · Задания и бонусы · Финансы · Продвижение · Уведомления · Контент · Сотрудники админки · Аудит · Конфигурация
2. Ключ · значение · описание · последнее изменение

**Кнопки и действия:**

| Элемент | Что делает | Переход |
|---|---|---|
| Сохранить | Двойное подтверждение для критичных ключей | — |

---
