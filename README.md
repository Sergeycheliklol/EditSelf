# EditSelf

Пользовательский плагин для **Equicord / Vencord** (Desktop), который позволяет локально кастомизировать **свой собственный профиль** (и любых других пользователей) в Discord: имя, стиль отображаемого имени (шрифт, свечение Neon, градиент и др.), аватар, баннер, украшения из встроенного каталога магазина Discord, рамки профиля, таблички и отображение в голосовых звонках.

Все изменения применяются **локально** (видны только вам в вашем клиенте) и надёжно сохраняются после перезапуска Discord.

> 🇬🇧 **[English version below](#english)**

---

## Возможности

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
  - Загрузка локальных изображений (хранятся в IndexedDB `VencordEditSelf`) или вставка URL, поддержка гифок/анимаций, переключение на дефолтный аватар Discord и цвет баннера;
  - Экспорт и импорт резервных копий локальных аватаров и баннеров в настройках плагина.
- **Косметика профиля и визуальный каталог магазина (`Profile` → `Pick From Shop`):**
  - Поддержка всех 4 типов косметики: **Avatar Decoration**, **Profile Effect**, **Nameplate** и **Profile Frame** (с нативным рендером `ProfileFramePreview` и `ProfileFrameRecord` в каталоге и на профиле);
  - Встроенное окно **Pick From Shop** с поиском, вкладками по категориям, предпросмотром и выбором строго одного предмета в каждой категории (повторный клик снимает предмет);
  - Кнопка **Apply in EditSelf** прямо внутри карточек и контекстного меню встроенного магазина Discord (`/shop`), а также копирование косметики по User ID или ссылке/SKU;
  - Изоляция превью: выбранные украшения не ломают иконки в стандартном меню выбора украшений Discord.
- **Голосовые каналы и звонки:**
  - Кастомные аватар, украшение аватара и имя отображаются на плитках участников в звонках и голосовых каналах;
  - Зелёная рамка речи работает строго от реального микрофона, а анимация украшения аватара в звонке проигрывается только во время речи.
- **Сохранение после перезапуска:**
  - Все настройки и косметика хранятся через `@api/DataStore` (`EditSelf_Users`), изображения — в IndexedDB (`VencordEditSelf`), с автоматической подгрузкой рамок и перерисовкой UI при старте клиента.

> **Важно:**
> - Отключите встроенный плагин **EditUsers** при использовании **EditSelf**, чтобы их вебпак-патчи не конфликтовали.
> - Если в Equicord включён плагин **Declutter**, отключите в его настройках опцию **Remove Profile Frame**, иначе он будет скрывать рамки профиля.

---

## Установка для обычных пользователей (Windows, в 1 клик)

Не требуется Node.js, Git или самостоятельная сборка — всё уже вшито в готовую сборку Equicord.

1. Перейдите в раздел **[Releases](https://github.com/Sergeycheliklol/EditSelf/releases/latest)** и скачайте архив **`EditSelf-Equicord-Release.zip`**.
2. Распакуйте **весь** архив в любую папку.
3. Запустите **`install.bat`** и выберите ветку Discord (по умолчанию `1` — Discord Stable).
   Скрипт сам закроет Discord, скопирует готовую сборку Equicord + EditSelf в `%AppData%\Equicord\EditSelfBuild`, пропатчит клиент через `EquilotlCli.exe` и запустит Discord.
4. Откройте **Настройки Discord → Equicord → Плагины (Plugins)** и включите **`EditSelf`** (при необходимости отключите **`EditUsers`**).
5. Нажмите **ПКМ по панели аккаунта** в левом нижнем углу и выберите **Edit Self**.

> Для удаления патча и возврата обычного Discord запустите **`uninstall.bat`** из того же архива.  
> В релизе также доступны отдельные файлы `EquilotlCli.exe`, `desktop.asar` и `equibop.asar` для ручной установки.

---

## Установка для разработчиков (сборка из исходников)

1. Клонируйте репозиторий в папку `src/userplugins/editSelf` внутри вашего локального **Equicord** (или **Vencord**):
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

**EditSelf** is a custom **Equicord / Vencord** (Desktop) userplugin that lets you locally customize **your own Discord profile** (as well as any other user): display name, Display Name Styles (fonts + effects), avatar, banner, pronouns, message tags, shop cosmetics, profile frames, and voice call tiles.

All changes are **client-side (local only)** and persist across Discord restarts.

### Features

- **Edit your own profile directly:**
  - Right-click your bottom-left account panel → **Edit Self** (works standalone and with `AccountPanelServerProfile`);
  - Right-click yourself in chat or the member list → **Edit User**;
  - Right-click your avatar in **User Settings → Profiles** → **Edit Self**;
  - Click **Edit My Profile** in the **EditSelf** plugin settings.
- **Display Name & Colour (`Display Name`):** Custom display name, username colour, role colour override, and server nickname controls.
- **Display Name Styles (`Title`):** Interactive preview cards for all Discord fonts (`gg sans`, `Tempo`, `Sakura`, `Jellybean`, `Modern`, `Medieval`, `8Bit`, `Vampyre`, `Monkey Bars`, `Mainframe`, `Headbang`, `Journal`) and effects (`Solid`, `Gradient`, `Neon`, `Toon`, `Pop`, `Glow`, `Prism`, `Gummy`), single & dual colour pickers, and full effect rendering in chat messages (servers & DMs), profiles, member list, and account panel.
- **Avatar & Banner (`Avatar` / `Banner`):** Upload local images (stored in IndexedDB `VencordEditSelf`) or paste URLs, set banner colour, and export/import local image backups.
- **Profile Cosmetics & Visual Shop Picker (`Profile` → `Pick From Shop`):**
  - Supports **Avatar Decorations**, **Profile Effects**, **Nameplates**, and **Profile Frames** (using Discord's native `ProfileFramePreview` & `ProfileFrameRecord` rendering);
  - Searchable **Pick From Shop** visual catalog with single-slot selection per category and click-to-toggle removal;
  - Native **Apply in EditSelf** button inside Discord Shop product modals and card right-click context menus, plus SKU link input and copy-from-user;
  - Properly scoped so your equipped decoration never leaks into Discord's decoration picker previews.
- **Voice Channels & Calls:** Displays custom avatar, decoration, and display name on voice/video call tiles, preserving Discord's real speaking ring and binding voice decoration animation strictly to active speech.
- **Persistence:** Settings and cosmetics persist via `@api/DataStore` (`EditSelf_Users`) and images via IndexedDB (`VencordEditSelf`) with automatic preload on client startup.

> **Notes:**
> - Disable the built-in **EditUsers** plugin while using **EditSelf** to prevent patch conflicts.
> - If you use Equicord's **Declutter** plugin, disable **Remove Profile Frame** in its settings so profile frames are not hidden.

### Quick Install for Users (Windows, 1-Click)

1. Open **[Releases](https://github.com/Sergeycheliklol/EditSelf/releases/latest)** and download **`EditSelf-Equicord-Release.zip`**.
2. Extract **all** files from the archive into any folder.
3. Run **`install.bat`** and select your Discord branch (default `1` — Stable). It will copy the prebuilt Equicord + EditSelf bundle to `%AppData%\Equicord\EditSelfBuild`, patch Discord via `EquilotlCli.exe`, and launch Discord.
4. Open **User Settings → Equicord → Plugins** and enable **`EditSelf`** (disable **`EditUsers`** if enabled).
5. Right-click your account panel in the bottom-left corner → **Edit Self**.

> Run **`uninstall.bat`** to cleanly restore vanilla Discord. Standalone `EquilotlCli.exe`, `desktop.asar`, and `equibop.asar` are also attached to the release.

### Developer Installation (Build From Source)

```bash
git clone https://github.com/Sergeycheliklol/EditSelf.git src/userplugins/editSelf
pnpm build
pnpm inject
```

Enable **EditSelf** (and disable **EditUsers**) in **User Settings → Equicord/Vencord → Plugins**.

---

## Лицензия / License

GPL-3.0-or-later — based on Vencord's `EditUsers` plugin with extensive self-customization, shop catalog, display name styles, profile frames, and voice tile enhancements.
