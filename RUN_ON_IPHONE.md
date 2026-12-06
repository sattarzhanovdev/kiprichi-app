# Как запустить «Кирпичи» на iPhone

Эта инструкция устанавливает самостоятельную сборку **Release** через Xcode. После установки приложение запускается с иконки на iPhone без Expo Go и Metro. Для каталога и входа нужен доступ к API.

## 1. Подготовить Mac и iPhone

- Установи Xcode 26.4 или новее и открой его один раз, чтобы он закончил настройку. Если iPhone не появляется в Xcode, проверь, поддерживает ли установленная версия Xcode версию iOS на телефоне.
- Установи Node.js 22.13 или новее и CocoaPods. Если используешь Homebrew, CocoaPods можно установить командой `brew install cocoapods`.
- Войди в Apple Account в **Xcode → Settings → Accounts**.
- Подключи разблокированный iPhone к Mac по USB и подтверди «Доверять этому компьютеру». Включи **Настройки → Конфиденциальность и безопасность → Режим разработчика** на iPhone. После перезапуска подтверди включение. Если пункта ещё нет, сначала выбери подключённый iPhone в Xcode.

## 2. Подготовить проект

В Terminal перейди в папку, куда хочешь скачать проект, и выполни:

```bash
git clone https://github.com/sattarzhanovdev/kiprichi-app.git
cd kiprichi-app/mobile
npm ci --legacy-peer-deps
KIRPICHI_IOS_PERSONAL_TEAM=1 npx expo prebuild --platform ios --no-install
(cd ios && pod install)
```

Переменная `KIRPICHI_IOS_PERSONAL_TEAM=1` нужна для установки с личной командой Apple. Она убирает разрешение на push-уведомления из этой сборки. Для команды Apple с доступом к Push Notifications можно выполнить ту же команду prebuild без этого флага. При повторном запуске на том же Mac можно пропустить клонирование.

Добавь следующие строки в `mobile/ios/.xcode.env.local`. Если файл уже есть, обнови эти переменные и сохрани другие настройки. Для `NODE_BINARY` подставь путь, который показывает `command -v node`.

```bash
export NODE_BINARY="/usr/local/bin/node"
export EXPO_PUBLIC_API_URL="https://188.166.241.53"
```

Из папки `mobile` открой рабочее пространство:

```bash
open ios/Kirpichi.xcworkspace
```

## 3. Подписать и установить

1. В Xcode открой проект **Kirpichi**, выбери target **Kirpichi** и вкладку **Signing & Capabilities**.
2. Включи **Automatically manage signing** и выбери свою команду в поле **Team**. Прими запросы Xcode на создание подписи, если появятся.
3. Выбери схему **Kirpichi** и свой iPhone рядом с кнопкой запуска.
4. Открой **Product → Scheme → Edit Scheme → Run → Info**. В поле **Build Configuration** выбери **Release**.
5. Нажми **⌘R**. Xcode соберёт приложение, установит его и запустит на iPhone.

Если iPhone показывает «Ненадёжный разработчик», открой **Настройки → Основные → VPN и управление устройством**, выбери профиль разработчика и подтверди доверие. Когда срок личной подписи истечёт, снова подключи телефон и запусти сборку из Xcode.

## Если что-то пошло не так

| Ошибка | Что проверить |
| --- | --- |
| Xcode пишет про Push Notifications и Personal Team | Повтори генерацию с `KIRPICHI_IOS_PERSONAL_TEAM=1`, затем `pod install` и проверь подпись в Xcode. |
| Xcode просит запустить Metro | Проверь, что в настройках **Run** выбран **Release**, затем переустанови приложение через **⌘R**. |
| Приложение открывается, но данные не загружаются | Открой на iPhone [API списка городов](https://188.166.241.53/api/v1/geo/cities/). Если адрес поменялся, обнови `EXPO_PUBLIC_API_URL` и пересобери приложение. |
| Xcode пишет, что не находит Node | Проверь значение `NODE_BINARY` в `mobile/ios/.xcode.env.local`. |

[Документация Expo по локальной Release-сборке](https://docs.expo.dev/guides/local-app-production/) · [Режим разработчика на iPhone](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device)
