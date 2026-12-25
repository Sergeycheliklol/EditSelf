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
> Manual packages (`EditSelf-Equicord-Release.zip`, `desktop.asar`, `equibop.asar`) are also attached to the release.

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
