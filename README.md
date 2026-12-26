# EditSelf

Пользовательский плагин для **Equicord / Vencord** (Desktop), который позволяет локально кастомизировать **свой собственный профиль** (и любых других пользователей) в Discord: имя, стиль отображаемого имени (шрифт, свечение Neon, градиент и др.), прямые ссылки на анимированные аватар и баннер, кастомный фон плитки участника в голосовых каналах и личных звонках (GIF/фото + затемнение и размытие), двухцветную тему профиля (Nitro Gradient), значки с эволюцией подписки Nitro и бустов, локальный Custom Rich Presence, кастомный индикатор набора текста, клан-тег, косметику из встроенного каталога магазина Discord и пресеты образов с обменом по Base64-кодам.

Все изменения применяются **локально** (видны только вам в вашем клиенте) и надёжно сохраняются после перезапуска Discord.

> 🇬🇧 **[English version below](#english)**

---

## Возможности

- **Закреплённый живой предпросмотр профиля (`Live Mini-Profile Preview`):**
  - Широкое двухколоночное окно настроек: слева — все 10 вкладок редактора в одну строку, справа — закреплённая мини-карточка профиля, сниппет сообщения в чате (с индикатором набора текста) и мини-превью плитки голосового звонка (при включённом фоне плитки);
  - В реальном времени (без закрытия окна) отображает: баннер, аватар с украшением, рамку профиля (`Profile Frame`), эффект профиля (`Profile Effect`), кастомный ник со стилем (`Font + Effect + цвета`), клан-тег, все включённые значки (`Badges`), градиент темы профиля (`Theme Colors`), табличку (`Nameplate`), статус активности (`Activity`), индикатор набора текста (`Typing`) и фон плитки в звонке (`Call Tile Background`).
- **Кастомный фон плитки в голосовом канале и личном звонке (`Voice / Call Tile Background`, вкладка `Banner`):**
  - Ставит вашу GIF-анимацию или картинку на всю плитку участника позади аватара в голосовых каналах, личных/групповых звонках, Stage-каналах и всплывающем окне звонка (`background-size: cover; background-position: center;`);
  - Галочка **«Использовать мой баннер профиля»** для быстрого включения в 1 клик (автоматически берёт баннер из вкладки `Banner` или профиля Discord) **либо** загрузка отдельного изображения/GIF с ПК (в IndexedDB `VencordEditSelf`) / вставка прямой URL-ссылки;
  - Ползунки **Затемнения фона** (`0%–85%`) и **Размытия фона** (`0px–16px`), применяемые строго к фоновому слою, чтобы аватар, украшение, плашка имени и зелёная рамка речи всегда оставались чёткими — с живым предпросмотром плитки прямо в окне настроек;
  - Автоматически скрывается, когда вы включаете веб-камеру или демонстрацию экрана; сохраняется в `DataStore` и переносится в пресетах (`ES1:...`).
- **Конструктор кастомного индикатора набора текста (`Typing` — Custom Typing Indicator BETA):**
  - Полная локальная поддержка новой бета-функции Discord «Индикатор набора текста» без подписки Nitro;
  - **3 слота для эмодзи и своих картинок/GIF** вместо стандартных трёх точек: стандартные Unicode-эмодзи, поиск по кастомным эмодзи со всех ваших серверов (`EmojiStore`), а также вкладка **«Своё изображение (Файл / URL)»** — загрузка любой картинки или анимированного GIF с ПК (сохраняется в IndexedDB `VencordEditSelf`) либо вставка прямой URL-ссылки в любой из 3 слотов (`#1`, `#2`, `#3`);
  - **Выбор анимации движения** с живым предпросмотром прямо в окне настроек (работает и для эмодзи, и для ваших фото/GIF 16×16 / 18×18): официальные анимации Discord (**Пусто**, **Пульсация**, **Кольцо**, **Волна**) + бонусные локальные анимации EditSelf (**Прыжок**, **Вращение**, **Покачивание**);
  - **Текст при вводе:** все 13 официальных фраз Discord (*печатает...*, *думает...*, *болтает без умолку...*, *мяукает...*, *мурлычет...*, *лает...*, *щебечет...*, *жмёт случайные клавиши...* и др.) + **поле для произвольного текста** (можно написать любую фразу после ника, например *колдует...*, *сочиняет шедевр...*);
  - **Реальный индикатор в чате и ЛС:** патчит `TypingStore`, `User.typingIndicatorStyle`, `TypingUsers` и `CustomTypingIndicatorRow` — когда вы начинаете печатать в любом канале или ЛС, отображаются ваши 3 эмодзи с анимацией и ваш кастомный текст;
  - **Локальная разблокировка нативного меню Discord «Индикатор набора текста БЕТА»:** патчит эксперименты `2026-12-custom-typing-indicator-desktop` и `2026-11-cti-new-presets` и проверку перка `CUSTOM_TYPING_INDICATOR`, убирая требование Nitro в **Настройки → Внешний вид → Индикатор набора текста** и синхронизируя изменения с EditSelf локально без ошибок API;
  - Сохраняется в `DataStore` и переносится в пресетах (`ES1:...`).
- **Конструктор кастомных клан-тегов (`Clan Tag`):**
  - Создание собственного клан-тега (до 4 символов: `BOSS`, `DEV`, `LOVE`, `VOID` и любые другие);
  - 4 источника иконки плашки: встроенный набор из 18 мини-иконок (короны, молнии, звёзды, череп, сердце, мечи, огонь, алмаз, щит, бездна, код и др.) с выбором цвета, **загрузка файла с ПК (`Файл с ПК`)** с сохранением в IndexedDB (`VencordEditSelf`), вставка прямой URL-ссылки на картинку или выбор любого из ваших серверов (`GuildStore`);
  - Патчит `User.primaryGuild`, генератор URL `/clan-badges/` и компонент плашки клана — кастомный клан-тег отображается рядом с ником в чате, списке участников и карточке профиля, сохраняется в `DataStore` и переносится в пресетах (`ES1:...`).
- **Редактирование собственного аккаунта (без ограничений):**
  - ПКМ по панели аккаунта в левом нижнем углу → **Edit Self** (работает и отдельно, и вместе с `AccountPanelServerProfile`);
  - ПКМ по себе в чате или списке участников → **Edit User**;
  - ПКМ по аватару в **Настройки → Профили** → **Edit Self**;
  - Кнопка **Edit My Profile** прямо в настройках плагина **EditSelf**.
- **Отображаемое имя и цвет (`Display Name`):**
  - Локальная замена отображаемого имени и цвета ника;
  - Опции перекрытия цвета серверных ролей, скрытия серверных никнеймов или приоритета серверного ника.
- **Стили отображаемого имени (`Title` — Display Name Styles):**
  - Выбор всех актуальных шрифтов Discord (`gg sans`, `Tempo`, `Sakura`, `Jellybean`, `Modern`, `Medieval`, `8Bit`, `Vampyre`, `Monkey Bars`, `Mainframe`, `Headbang`, `Journal`) и эффектов (`Solid`, `Gradient`, `Neon`, `Toon`, `Pop`, `Glow`, `Prism`, `Gummy`) с интерактивными карточками предпросмотра;
  - Подбор одного или двух цветов (пресеты + пипетка), опция **Override server role colours**;
  - Полное отображение стиля с эффектами (свечение, градиент, обводка, тень) по всему Discord: в сообщениях чата (ЛС и серверы), профиле, списке участников и панели аккаунта.
- **Аватар и баннер (`Avatar` / `Banner`):**
  - Поддержка **прямых URL-ссылок** на анимированные и статичные изображения (`.gif`, `.webp`, `.png`, `.apng`) напрямую без скачивания на диск (с живым предпросмотром, определением формата и автоматическим переключением с локального файла);
  - Загрузка локальных файлов (хранятся в IndexedDB `VencordEditSelf`), переключение на дефолтный аватар Discord, цвет баннера, а также экспорт и импорт резервных копий изображений.
- **Тема профиля, косметика и визуальный каталог магазина (`Profile`):**
  - **Profile Theme Colors (Nitro Gradient):** два пикера цвета (**Primary Color** + **Accent Color**), пресеты градиентов и кнопка обмена цветов — работает даже на аккаунтах без Nitro;
  - Поддержка всех 4 типов косметики: **Avatar Decoration**, **Profile Effect**, **Nameplate** и **Profile Frame** (с нативным рендером `ProfileFramePreview` и `ProfileFrameRecord`);
  - Встроенное окно **Pick From Shop** с поиском, вкладками по категориям, предпросмотром и выбором строго одного предмета в каждой категории (повторный клик снимает предмет);
  - Кнопка **Apply in EditSelf** прямо внутри карточек и контекстного меню встроенного магазина Discord (`/shop`), копирование косметики по User ID или ссылке/SKU и изоляция превью в стандартном меню украшений.
- **Значки профиля и эволюция Nitro (`Badges`):**
  - **Nitro Subscription Tenure:** сетка эволюции подписки Nitro строго по официальной шкале Discord (`Off`, `Nitro` Начальный 0–1 мес., `1m` Бронза, `3m` Серебро, `6m` Золото, `1y` Платина, `2y` Алмаз, `3y` Изумруд, `5y` Рубин, `6y+` Опал) с официальными иконками и **настоящей карточкой прогресса Nitro** при наведении и клике (название уровня «NITRO РУБИН / ОПАЛ», точная дата «Подписчик Nitro с ...» и сетка прогресса уровней);
  - **Server Boosting Level:** выбор уровня буста сервера (`1m`–`24m`) с официальными иконками;
  - **«Бездна» Evolution (`ORB_VOID`, `badge_id: 23`):** выбор любого из 10 официальных уровней значка Бездны (**Затмение** `1`, **Метеорит** `500`, **Комета** `1 000`, **Космическое сияние** `5 000`, **Протозвезда** `10 000`, **Сверхгигант** `30 000`, **Туманность** `100 000`, **Магнитар** `200 000`, **Сверхновая** `300 000`, **Квазар** `500 000`) с автоматической подгрузкой живых нативных иконок Discord и открытием родной карточки прогресса «Бездна» со значением `burnt_orbs`;
  - **Quests & Earnable Badges («Можно получить») с выбором уровней эволюции:** для всех 6 прогрессивных значков Discord доступна индивидуальная настройка стадии эволюции (с официальными иконками, тултипами и прогрессом каждого уровня):
    - **Возраст учётной записи (`Account Age`):** `Off`, `1y`–`10y+` (Seed → Primordial, тултип «Учётная запись создана N лет назад»);
    - **Стриминг (`Streaming`):** `Off`, `1h`–`5k+` ч. (10 уровней: Newcomer → Phenomenon);
    - **Разные игры (`Game Variety`):** `Off`, `2`–`100+` игр (10 уровней: Sampler → Universalist);
    - **Время игры (`Game Time`):** `Off`, `1h`–`5k+` ч. (10 уровней: Casual → Eternal);
    - **Подарки (`Gifting`):** `Off`, `1`–`20+` подарков (6 уровней: Patron → Legend);
    - **Задания (`Quests`):** `Off`, `1`–`100+` заданий (6 уровней);
  - **Сетка стандартных значков Discord (только официальные значки, без утечки сторонних плагинов):** Early Supporter, HypeSquad Bravery / Brilliance / Balance / Events, Bug Hunter Lv.1 / Lv.2, Active Developer, Early Verified Bot Developer, Discord Staff, Partner, Moderator Programs Alumni, Orbs Apprentice, Legacy Username, Supports Commands;
  - **Синхронизация меню «Персонализируйте значки»:** переключатель **Hide original Discord badges** синхронизирует и карточку профиля, и стандартное окно `BadgeDirectoryStore`, а выбранный уровень Nitro локально разблокирует перестановку значков и убирает Nitro-баннер.
- **Локальный Custom Rich Presence (`Activity`):**
  - Настройка локального статуса активности в своём профиле: выбор типа (`Playing`, `Streaming`, `Listening`, `Watching`, `Competing`), название, верхняя строка (`details`), нижняя строка (`state`), прямая ссылка на картинку (`largeImage` — рендерится локально без Discord API и Application ID) и живой таймер времени;
  - Патчит `PresenceStore` и `SelfPresenceStore` строго по `userId`, не затрагивая реальные статусы других пользователей.
- **Пресеты и обмен образами (`Presets`):**
  - Сохранение текущего образа под своим именем (**Save Current Look**), применение в 1 клик (**Apply**) и удаление (**Delete**);
  - **Copy Preset Code** копирует компактный Base64-код образа (`ES1:...`) в буфер обмена, а **Import from Code** позволяет вставить код и сразу применить все настройки.
- **Голосовые каналы и звонки:**
  - Кастомный фон плитки участника (GIF/картинка + затемнение и размытие, как в `USRBG`, автоматически скрывается при включении камеры/стрима);
  - Кастомные аватар, украшение аватара и имя отображаются на плитках участников в звонках;
  - Зелёная рамка речи работает строго от реального микрофона, а анимация украшения аватара в звонке проигрывается только во время речи.
- **Сохранение после перезапуска:**
  - Все настройки, значки, тема, активность и пресеты хранятся в `@api/DataStore` (`EditSelf_Users` и `EditSelf_Presets`), изображения — в IndexedDB (`VencordEditSelf`), с автоматической подгрузкой при старте клиента.

> **Важно:**
> - Отключите встроенный плагин **EditUsers** при использовании **EditSelf**, чтобы их вебпак-патчи не конфликтовали.
> - Если в Equicord включён плагин **Declutter**, отключите в его настройках опцию **Remove Profile Frame**, иначе он будет скрывать рамки профиля.

---

## Установка для обычных пользователей (Windows, `.exe` установщик в 1 клик)

Не требуется Node.js, Git, Python или самостоятельная сборка — готовые сборки **Vencord** и **Equicord** с уже вшитым **EditSelf** и официальные CLI-патчеры (`VencordInstallerCli.exe` / `EquilotlCli.exe`) упакованы внутри одного офлайн-файла **`.exe`**.

1. Перейдите в раздел **[Releases](https://github.com/Sergeycheliklol/EditSelf/releases/latest)** и скачайте **`EditSelfInstaller.exe`**.
2. Запустите **`EditSelfInstaller.exe`**.
   - Установщик автоматически определит установленный Discord (Stable / PTB / Canary) и наличие Vencord или Equicord.
   - Выберите **`[1]` Vencord** или **`[2]` Equicord** (или просто нажмите **Enter** для рекомендованного варианта).
   - Установщик сам закроет Discord, безопасно обновит файлы выбранного клиента (сохранив все ваши настройки и плагины), пропатчит Discord и запустит его заново.
3. Откройте **Настройки Discord → Vencord / Equicord → Плагины (Plugins)** и включите **`EditSelf`** (при необходимости отключите **`EditUsers`**).
4. Нажмите **ПКМ по панели аккаунта** в левом нижнем углу и выберите **Edit Self**.

> **Дополнительные возможности `EditSelfInstaller.exe`:**
> - Пункт **`[3]` Удалить патч** полностью возвращает оригинальный Discord.
> - Поддерживаются CLI-флаги для автоматизации: `--vencord`, `--equicord`, `--uninstall`, `--branch stable|ptb|canary|auto`, `--no-launch`, `--no-pause`, `--verify`, `--help`.
> - В релизе также доступны архив `EditSelf-Equicord-Release.zip` и отдельные файлы `desktop.asar` / `equibop.asar` для ручной установки.

---

## Установка для разработчиков (сборка из исходников)

1. Клонируйте репозиторий в папку `src/userplugins/editSelf` внутри вашего локального **Equicord** или **Vencord**:
   ```bash
   git clone https://github.com/Sergeycheliklol/EditSelf.git src/userplugins/editSelf
   ```
2. Соберите и внедрите клиент:
   ```bash
   pnpm build
   pnpm inject
   ```
3. Включите плагин **EditSelf** (и отключите **EditUsers**) в **Настройки Discord → Equicord/Vencord → Plugins**.

---

<a id="english"></a>

## English

**EditSelf** is a feature-rich **Equicord / Vencord** (Desktop) userplugin that lets you locally customize **your own Discord profile** (as well as any other user): display name, Display Name Styles (fonts + effects), direct animated avatar & banner URLs, custom Voice / Call Tile Backgrounds (animated GIF/image + dim & blur), 2-color Nitro profile themes, custom profile badges with Nitro tenure evolution, local Custom Rich Presence activity, Custom Typing Indicator, Custom Clan Tag, visual shop cosmetics, and shareable Base64 presets.

All changes are **client-side (local only)** and persist across Discord restarts.

### Features

- **Pinned Live Mini-Profile Preview:** Wide two-column settings modal (all 10 tabs in a single row) with a sticky real-time profile card, chat snippet preview (including typing indicator), and live Voice Call Tile preview on the right showing every customization as you edit.
- **Voice / Call Tile Background (`Banner` tab):**
  - Renders your custom animated GIF or static image behind your avatar across the entire participant tile in voice channels, DM/Group DM calls, Stage channels, and call popouts (`background-size: cover; background-position: center;`);
  - 1-click **Use my profile banner** toggle (reuses your EditSelf or Discord profile banner) **or** dedicated local PC image/GIF upload (persisted in IndexedDB `VencordEditSelf`) / direct URL input;
  - Dedicated **Background Dim** (`0%–85%`) and **Background Blur** (`0px–16px`) sliders applied strictly to the background layer so your avatar, decoration, name pill, and green speaking ring stay crisp — with a live call tile preview right inside the settings modal;
  - Automatically hidden whenever your webcam or screen share is active; persists in `DataStore` and exports/imports in `ES1:...` presets.
- **Custom Typing Indicator Creator (`Typing` — Discord Beta Feature Unlocked):**
  - Full client-side constructor for Discord's new Beta **Custom Typing Indicator** without requiring Nitro;
  - **3 slots for emojis & custom photos/GIFs** replacing the default 3 dots: curated standard Unicode emojis, pasting any Unicode emoji, searchable custom static/animated server emojis from `EmojiStore`, plus a **Custom Image (File / URL)** tab to upload any local image/animated GIF from PC (stored in IndexedDB `VencordEditSelf`) or paste a direct image/GIF URL into any slot (`#1`, `#2`, `#3`);
  - **Motion animations** with live animated preview (works for both emojis and custom 16×16 / 18×18 images/GIFs): all official Discord animations (**None**, **Pulse**, **Ring**, **Wave**) plus bonus local EditSelf animations (**Bounce**, **Spin**, **Wobble**);
  - **Typing text:** all 13 official Discord typing phrases (*is typing...*, *is thinking...*, *is yapping...*, *is meowing...*, *is purring...*, *is keysmashing...*, etc.) **plus an arbitrary custom text field** so any phrase can appear after your nickname;
  - **Live in chat & DMs + native Beta Settings unlock:** patches `TypingStore`, `User.typingIndicatorStyle`, `TypingUsers`, experiments `2026-12-custom-typing-indicator-desktop` & `2026-11-cti-new-presets`, and the `CUSTOM_TYPING_INDICATOR` perk gate so your animated custom typing indicator renders whenever you type in any channel/DM AND Discord's native **User Settings → Appearance → Typing Indicator BETA** menu unlocks locally and syncs directly to EditSelf without Nitro API errors. Persists in `DataStore` and exports/imports in `ES1:...` presets.
- **Custom Clan Tag Creator (`Clan Tag`):** Design your own up-to-4-character guild/clan tag (`BOSS`, `DEV`, `LOVE`, `VOID`, etc.) with 18 built-in tintable mini-icons, **local PC file upload** (PNG/GIF/WebP/SVG stored in IndexedDB), direct image URL, or 1-click copy from your own Discord servers (`GuildStore`). Patches `User.primaryGuild` and `/clan-badges/` so your custom Clan Tag renders inline next to your name in chat, member list, and profile card, persists in `DataStore`, and exports/imports with presets (`ES1:...`).
- **Edit your own profile directly:** Right-click your bottom-left account panel → **Edit Self**, right-click yourself in chat/member list → **Edit User**, right-click your avatar in **User Settings → Profiles**, or use **Edit My Profile** in plugin settings.
- **Display Name & Colour (`Display Name`):** Custom display name, username colour, role colour override, and server nickname controls.
- **Display Name Styles (`Title`):** All Discord fonts and effects (`Solid`, `Gradient`, `Neon`, `Toon`, `Pop`, `Glow`, `Prism`, `Gummy`) with interactive previews, colour pickers, and full effect rendering in chat messages (servers & DMs), profiles, member list, and account panel.
- **Direct Animated Avatar & Banner URLs (`Avatar` / `Banner`):** Paste direct `.gif`, `.webp`, `.png`, or `.apng` image URLs without downloading to disk (live animated preview + format detection), or upload local files (IndexedDB `VencordEditSelf`) with backup export/import.
- **Profile Theme Colors & Shop Cosmetics (`Profile`):**
  - **2-color Nitro Profile Theme Gradient** (`Primary Color` + `Accent Color`, quick presets, works even without Nitro);
  - **Avatar Decorations**, **Profile Effects**, **Nameplates**, and **Profile Frames** (native `ProfileFramePreview` & `ProfileFrameRecord`);
  - Searchable **Pick From Shop** visual catalog, native **Apply in EditSelf** button in Discord's `/shop`, SKU input, and copy-from-user.
- **Profile Badges & Nitro Tenure Evolution (`Badges`):**
  - **Nitro Subscription Tenure** grid matching Discord's official scale 1-to-1 (`Off`, `Nitro` Starter 0–1m, `1m` Bronze, `3m` Silver, `6m` Gold, `1y` Platinum, `2y` Diamond, `3y` Emerald, `5y` Ruby, `6y+` Opal) with official icons and **Discord's native Nitro progress card** on hover & click (localized tier title, exact subscriber date, and full evolution progress grid);
  - **Server Boosting Levels (`1m`–`24m`)**, **The Void Evolution (`ORB_VOID`, `badge_id: 23`)** with all 10 cosmic tiers (**Eclipse** `1` → **Quasar** `500,000`), native `burnt_orbs` progress card syncing & auto-fetched Discord tier icons, **Progressive Quests & Earnable Badges** with full evolution tier selectors (Account Age `1y`–`10y+`, Streaming `1h`–`5k+`, Game Variety `2`–`100+`, Game Time `1h`–`5k+`, Gifting `1`–`20+`, Quests `1`–`100+`), and 15 pure official Discord profile badges (automatically isolating third-party badge plugins);
  - Syncs with Discord's **Customize Badges** modal (`BadgeDirectoryStore`), supports **Hide original Discord badges**, and locally unlocks badge reordering when a Nitro tier is selected.
- **Local Custom Rich Presence (`Activity`):** Configure local profile activity (`Playing`, `Streaming`, `Listening`, `Watching`, `Competing`), name, details, state, direct `largeImage` URL (rendered locally with zero API calls), and live elapsed timer without touching other users' statuses.
- **Presets & Shareable Base64 Codes (`Presets`):** Save full profile looks (**Save Current Look**), 1-click **Apply**, **Delete**, **Copy Preset Code** (`ES1:...` compact Base64), and **Import from Code**.
- **Voice Channels & Calls:** Custom Voice / Call Tile Background (animated GIF/image with dim & blur, auto-hidden during webcam/screen share), custom avatar, decoration, and name on voice/video tiles with real speaking-ring detection and speech-bound decoration animation.
- **Persistence:** Settings, badges, themes, activities, and presets persist via `@api/DataStore` (`EditSelf_Users`, `EditSelf_Presets`) and local images via IndexedDB (`VencordEditSelf`).

> **Notes:**
> - Disable the built-in **EditUsers** plugin while using **EditSelf** to prevent patch conflicts.
> - If you use Equicord's **Declutter** plugin, disable **Remove Profile Frame** in its settings so profile frames are not hidden.

### Quick Install for Users (Windows, 1-Click `.exe` Installer)

No Node.js, Git, Python, or manual building required — clean standalone **Vencord** and **Equicord** builds with **EditSelf** baked in, along with both official CLI patchers (`VencordInstallerCli.exe` and `EquilotlCli.exe`), are bundled inside a single offline executable.

1. Open **[Releases](https://github.com/Sergeycheliklol/EditSelf/releases/latest)** and download **`EditSelfInstaller.exe`**.
2. Run **`EditSelfInstaller.exe`**:
   - Automatically detects installed Discord branches (Stable / PTB / Canary) and any existing Vencord or Equicord setup;
   - Choose **`[1]` Vencord** or **`[2]` Equicord** (or press **Enter** for the recommended option);
   - Automatically closes Discord, deploys the clean build while preserving your settings, patches Discord offline, and relaunches it.
3. Open **User Settings → Vencord / Equicord → Plugins** and enable **`EditSelf`** (disable **`EditUsers`** if enabled).
4. Right-click your account panel in the bottom-left corner → **Edit Self**.

> Choose **`[3]`** inside `EditSelfInstaller.exe` (or run `EditSelfInstaller.exe --uninstall`) to restore vanilla Discord.  
> CLI flags: `--vencord`, `--equicord`, `--uninstall`, `--branch stable|ptb|canary|auto`, `--no-launch`, `--no-pause`, `--verify`, `--help`.

### Developer Installation (Build From Source)

```bash
git clone https://github.com/Sergeycheliklol/EditSelf.git src/userplugins/editSelf
pnpm build
pnpm inject
```

Enable **EditSelf** (and disable **EditUsers**) in **User Settings → Equicord/Vencord → Plugins**.

---

## Лицензия / License

GPL-3.0-or-later — based on Vencord's `EditUsers` plugin with extensive self-customization, badges & Nitro evolution, profile themes, local Rich Presence, shareable presets, shop catalog, display name styles, profile frames, and voice tile enhancements.
