using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

[assembly: AssemblyTitle("EditSelf Installer")]
[assembly: AssemblyDescription("Standalone Windows installer for the EditSelf Discord plugin (Vencord & Equicord)")]
[assembly: AssemblyProduct("EditSelf")]
[assembly: AssemblyVersion("1.1.3.0")]
[assembly: AssemblyFileVersion("1.1.3.0")]

namespace EditSelfInstaller
{
    internal sealed class DiscordBranchInfo
    {
        public string Key;
        public string DisplayName;
        public string FolderName;
        public string ExeName;
        public string ProcessName;
        public string InstallDir;
        public string LatestAppDir;
        public string DetectedMod; // "vencord", "equicord", "unknown", or null
    }

    internal static class Program
    {
        private const string ResourceName = "EditSelfInstaller.payload.zip";
        private const string VersionString = "v1.1.3";

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool SetConsoleTitleW(string lpConsoleTitle);

        private static readonly string[][] BranchDefs = new string[][]
        {
            new string[] { "stable", "Discord (Stable)", "Discord", "Discord.exe", "Discord" },
            new string[] { "ptb", "Discord PTB", "DiscordPTB", "DiscordPTB.exe", "DiscordPTB" },
            new string[] { "canary", "Discord Canary", "DiscordCanary", "DiscordCanary.exe", "DiscordCanary" }
        };

        private static int Main(string[] args)
        {
            ConfigureConsole();

            string cliClient = null;   // "vencord" | "equicord" | "all"
            string cliBranch = null;   // "auto" | "stable" | "ptb" | "canary"
            bool cliUninstall = false;
            bool cliVerify = false;
            bool cliHelp = false;
            bool noLaunch = false;
            bool noPause = false;

            for (int i = 0; i < args.Length; i++)
            {
                string a = (args[i] ?? string.Empty).Trim().ToLowerInvariant();
                if (a == "--help" || a == "-h" || a == "/?")
                {
                    cliHelp = true;
                }
                else if (a == "--verify")
                {
                    cliVerify = true;
                }
                else if (a == "--uninstall" || a == "-u")
                {
                    cliUninstall = true;
                }
                else if (a == "--vencord")
                {
                    cliClient = "vencord";
                }
                else if (a == "--equicord")
                {
                    cliClient = "equicord";
                }
                else if (a == "--client" && i + 1 < args.Length)
                {
                    cliClient = (args[++i] ?? string.Empty).Trim().ToLowerInvariant();
                }
                else if (a == "--branch" && i + 1 < args.Length)
                {
                    cliBranch = (args[++i] ?? string.Empty).Trim().ToLowerInvariant();
                }
                else if (a == "--no-launch")
                {
                    noLaunch = true;
                }
                else if (a == "--no-pause" || a == "--silent" || a == "-y")
                {
                    noPause = true;
                }
            }

            if (cliHelp)
            {
                PrintHelp();
                return 0;
            }

            if (cliVerify)
            {
                return VerifyEmbeddedPayload() ? 0 : 1;
            }

            bool interactive = (cliClient == null && !cliUninstall);

            try
            {
                PrintBanner();

                if (!HasEmbeddedPayload())
                {
                    WriteError("Внутри установщика отсутствует встроенный пакет сборки (payload.zip).");
                    return 1;
                }

                List<DiscordBranchInfo> installedBranches = DetectInstalledBranches();
                string appData = GetAppDataDir();
                bool hasVencordData = HasVencordInstall(appData);
                bool hasEquicordData = HasEquicordInstall(appData);

                PrintEnvironmentSummary(installedBranches, hasVencordData, hasEquicordData);

                if (installedBranches.Count == 0 && string.IsNullOrEmpty(cliBranch))
                {
                    WriteWarn("В %LocalAppData% не найдено стандартной установки Discord (Stable / PTB / Canary).");
                    WriteWarn("Установщик всё равно попытается найти Discord через официальный CLI (-branch auto).");
                    Console.WriteLine();
                }

                string selectedAction; // "vencord", "equicord", "uninstall"
                if (cliUninstall)
                {
                    selectedAction = "uninstall";
                }
                else if (!string.IsNullOrEmpty(cliClient))
                {
                    if (cliClient != "vencord" && cliClient != "equicord")
                    {
                        WriteError("Неизвестный клиент: " + cliClient + ". Используйте --client vencord или --client equicord.");
                        return 1;
                    }
                    selectedAction = cliClient;
                }
                else
                {
                    string recommended = DetermineRecommendedClient(installedBranches, hasVencordData, hasEquicordData);
                    selectedAction = PromptAction(recommended, hasVencordData, hasEquicordData);
                    if (selectedAction == null)
                    {
                        Console.WriteLine("Выход.");
                        return 0;
                    }
                }

                string selectedBranch = cliBranch;
                if (string.IsNullOrEmpty(selectedBranch))
                {
                    if (installedBranches.Count == 1)
                    {
                        selectedBranch = installedBranches[0].Key;
                        WriteInfo("Автоматически выбрана ветка Discord: " + installedBranches[0].DisplayName);
                    }
                    else if (installedBranches.Count > 1 && interactive)
                    {
                        selectedBranch = PromptBranch(installedBranches);
                        if (selectedBranch == null)
                        {
                            Console.WriteLine("Отменено пользователем.");
                            return 0;
                        }
                    }
                    else
                    {
                        selectedBranch = "auto";
                    }
                }

                Console.WriteLine();
                if (selectedAction == "uninstall")
                {
                    return RunUninstall(selectedBranch, installedBranches, cliClient, noLaunch);
                }

                return RunInstall(selectedAction, selectedBranch, installedBranches, noLaunch);
            }
            catch (Exception ex)
            {
                Console.WriteLine();
                WriteError("Ошибка во время выполнения: " + ex.Message);
                return 1;
            }
            finally
            {
                if (!noPause && !Console.IsInputRedirected)
                {
                    Console.WriteLine();
                    Console.Write("Нажмите Enter, чтобы закрыть окно...");
                    try
                    {
                        Console.ReadLine();
                    }
                    catch
                    {
                    }
                }
            }
        }

        private static void ConfigureConsole()
        {
            try
            {
                Console.OutputEncoding = new UTF8Encoding(false);
                Console.InputEncoding = new UTF8Encoding(false);
            }
            catch
            {
            }

            try
            {
                SetConsoleTitleW("EditSelf Installer " + VersionString + " — Vencord / Equicord");
            }
            catch
            {
            }
        }

        private static void PrintBanner()
        {
            WriteColor("==============================================================", ConsoleColor.Cyan);
            WriteColor("        EditSelf Installer " + VersionString + " (Vencord & Equicord)", ConsoleColor.Cyan);
            WriteColor("      github.com/Sergeycheliklol/EditSelf  |  Offline Setup", ConsoleColor.DarkCyan);
            WriteColor("==============================================================", ConsoleColor.Cyan);
            Console.WriteLine();
        }

        private static void PrintHelp()
        {
            Console.WriteLine("EditSelf Installer " + VersionString + " — standalone Windows installer for Vencord and Equicord");
            Console.WriteLine();
            Console.WriteLine("Usage:");
            Console.WriteLine("  EditSelfInstaller.exe                        Interactive menu");
            Console.WriteLine("  EditSelfInstaller.exe --vencord              Install EditSelf on Vencord");
            Console.WriteLine("  EditSelfInstaller.exe --equicord             Install EditSelf on Equicord");
            Console.WriteLine("  EditSelfInstaller.exe --uninstall            Remove Vencord/Equicord patch (restore Discord)");
            Console.WriteLine();
            Console.WriteLine("Options:");
            Console.WriteLine("  --client <vencord|equicord>   Target client mod");
            Console.WriteLine("  --branch <auto|stable|ptb|canary>  Discord branch to patch (default: auto)");
            Console.WriteLine("  --no-launch                   Do not restart Discord after completion");
            Console.WriteLine("  --no-pause                    Exit immediately without waiting for Enter");
            Console.WriteLine("  --verify                      Verify embedded Vencord & Equicord payloads and exit");
            Console.WriteLine("  --help, -h                    Show this help message");
        }

        private static bool HasEmbeddedPayload()
        {
            using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(ResourceName))
            {
                return stream != null;
            }
        }

        private static bool VerifyEmbeddedPayload()
        {
            string[] required = new string[]
            {
                "vencord/dist/patcher.js",
                "vencord/dist/preload.js",
                "vencord/dist/renderer.js",
                "vencord/dist/renderer.css",
                "vencord/dist/package.json",
                "vencord/VencordInstallerCli.exe",
                "equicord/desktop.asar",
                "equicord/EquilotlCli.exe"
            };

            using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(ResourceName))
            {
                if (stream == null)
                {
                    Console.Error.WriteLine("FAIL: Embedded resource not found: " + ResourceName);
                    return false;
                }

                Console.WriteLine("Embedded payload size: " + stream.Length + " bytes");
                using (ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    HashSet<string> entries = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        string normalized = entry.FullName.Replace('\\', '/');
                        entries.Add(normalized);
                        Console.WriteLine(string.Format("  - {0} ({1} bytes)", normalized, entry.Length));
                    }

                    bool ok = true;
                    foreach (string req in required)
                    {
                        if (!entries.Contains(req))
                        {
                            Console.Error.WriteLine("MISSING required entry: " + req);
                            ok = false;
                        }
                    }

                    if (ok)
                    {
                        Console.WriteLine("OK: All required Vencord and Equicord payloads verified.");
                    }
                    return ok;
                }
            }
        }

        private static string GetAppDataDir()
        {
            string dir = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            if (string.IsNullOrEmpty(dir))
            {
                dir = Environment.GetEnvironmentVariable("APPDATA");
            }
            return dir;
        }

        private static string GetLocalAppDataDir()
        {
            string dir = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (string.IsNullOrEmpty(dir))
            {
                dir = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            }
            return dir;
        }

        private static bool HasVencordInstall(string appData)
        {
            if (string.IsNullOrEmpty(appData)) return false;
            string vcDir = Path.Combine(appData, "Vencord");
            return File.Exists(Path.Combine(vcDir, "dist", "patcher.js"))
                || Directory.Exists(Path.Combine(vcDir, "settings"));
        }

        private static bool HasEquicordInstall(string appData)
        {
            if (string.IsNullOrEmpty(appData)) return false;
            string eqDir = Path.Combine(appData, "Equicord");
            return File.Exists(Path.Combine(eqDir, "equicord.asar"))
                || Directory.Exists(Path.Combine(eqDir, "EditSelfBuild"))
                || Directory.Exists(Path.Combine(eqDir, "settings"));
        }

        private static List<DiscordBranchInfo> DetectInstalledBranches()
        {
            List<DiscordBranchInfo> result = new List<DiscordBranchInfo>();
            string localAppData = GetLocalAppDataDir();
            if (string.IsNullOrEmpty(localAppData))
            {
                return result;
            }

            foreach (string[] def in BranchDefs)
            {
                string installDir = Path.Combine(localAppData, def[2]);
                if (!Directory.Exists(installDir))
                {
                    continue;
                }

                string latestAppDir = FindLatestAppDir(installDir);
                if (latestAppDir == null && !File.Exists(Path.Combine(installDir, "Update.exe")))
                {
                    continue;
                }

                DiscordBranchInfo info = new DiscordBranchInfo();
                info.Key = def[0];
                info.DisplayName = def[1];
                info.FolderName = def[2];
                info.ExeName = def[3];
                info.ProcessName = def[4];
                info.InstallDir = installDir;
                info.LatestAppDir = latestAppDir;
                info.DetectedMod = DetectInjectedMod(latestAppDir);
                result.Add(info);
            }

            return result;
        }

        private static string FindLatestAppDir(string installDir)
        {
            try
            {
                string[] dirs = Directory.GetDirectories(installDir, "app-*");
                if (dirs.Length == 0) return null;
                Array.Sort(dirs, CompareVersionDirs);
                return dirs[dirs.Length - 1];
            }
            catch
            {
                return null;
            }
        }

        private static int CompareVersionDirs(string a, string b)
        {
            Version va = ParseAppDirVersion(a);
            Version vb = ParseAppDirVersion(b);
            if (va != null && vb != null) return va.CompareTo(vb);
            return string.Compare(a, b, StringComparison.OrdinalIgnoreCase);
        }

        private static Version ParseAppDirVersion(string path)
        {
            try
            {
                string name = Path.GetFileName(path);
                if (name != null && name.StartsWith("app-", StringComparison.OrdinalIgnoreCase))
                {
                    Version v;
                    if (Version.TryParse(name.Substring(4), out v))
                    {
                        return v;
                    }
                }
            }
            catch
            {
            }
            return null;
        }

        private static string DetectInjectedMod(string latestAppDir)
        {
            if (string.IsNullOrEmpty(latestAppDir)) return null;
            string resourcesDir = Path.Combine(latestAppDir, "resources");
            if (!Directory.Exists(resourcesDir)) return null;

            string appAsar = Path.Combine(resourcesDir, "app.asar");
            string origAsar = Path.Combine(resourcesDir, "_app.asar");
            string appDir = Path.Combine(resourcesDir, "app");

            // Newer Vencord/Equicord patches replace app.asar with a tiny stub (< 16 KB) and move original to _app.asar
            if (File.Exists(origAsar) && File.Exists(appAsar))
            {
                try
                {
                    FileInfo fi = new FileInfo(appAsar);
                    if (fi.Length < 32768)
                    {
                        string content = Encoding.UTF8.GetString(File.ReadAllBytes(appAsar));
                        if (content.IndexOf("equicord", StringComparison.OrdinalIgnoreCase) >= 0) return "equicord";
                        if (content.IndexOf("vencord", StringComparison.OrdinalIgnoreCase) >= 0) return "vencord";
                        return "unknown";
                    }
                }
                catch
                {
                    return "unknown";
                }
            }

            // Legacy folder-based patch: resources\app\index.js
            string legacyIndex = Path.Combine(appDir, "index.js");
            if (File.Exists(legacyIndex))
            {
                try
                {
                    string content = File.ReadAllText(legacyIndex, Encoding.UTF8);
                    if (content.IndexOf("equicord", StringComparison.OrdinalIgnoreCase) >= 0) return "equicord";
                    if (content.IndexOf("vencord", StringComparison.OrdinalIgnoreCase) >= 0) return "vencord";
                    return "unknown";
                }
                catch
                {
                    return "unknown";
                }
            }

            return null;
        }

        private static string DetermineRecommendedClient(List<DiscordBranchInfo> branches, bool hasVencordData, bool hasEquicordData)
        {
            foreach (DiscordBranchInfo b in branches)
            {
                if (b.DetectedMod == "equicord") return "equicord";
                if (b.DetectedMod == "vencord") return "vencord";
            }
            if (hasEquicordData && !hasVencordData) return "equicord";
            if (hasVencordData && !hasEquicordData) return "vencord";
            return "equicord";
        }

        private static void PrintEnvironmentSummary(List<DiscordBranchInfo> branches, bool hasVencordData, bool hasEquicordData)
        {
            Console.WriteLine("Обнаруженная конфигурация:");
            if (branches.Count == 0)
            {
                Console.WriteLine("  • Discord: стандартные папки в %LocalAppData% не найдены");
            }
            else
            {
                foreach (DiscordBranchInfo b in branches)
                {
                    string modTag = b.DetectedMod == null
                        ? "оригинальный (без модов)"
                        : (b.DetectedMod == "equicord"
                            ? "патч Equicord"
                            : (b.DetectedMod == "vencord" ? "патч Vencord" : "сторонний патч"));
                    Console.WriteLine(string.Format("  • {0}: найден ({1})", b.DisplayName, modTag));
                }
            }

            Console.WriteLine("  • Данные Vencord (%AppData%\\Vencord): " + (hasVencordData ? "найдены" : "нет"));
            Console.WriteLine("  • Данные Equicord (%AppData%\\Equicord): " + (hasEquicordData ? "найдены" : "нет"));
            Console.WriteLine();
        }

        private static string PromptAction(string recommended, bool hasVencordData, bool hasEquicordData)
        {
            string defaultChoice = recommended == "vencord" ? "1" : "2";
            string vcHint = recommended == "vencord" ? " (рекомендуется)" : (hasVencordData ? " (найден)" : "");
            string eqHint = recommended == "equicord" ? " (рекомендуется)" : (hasEquicordData ? " (найден)" : "");

            Console.WriteLine("Выберите действие:");
            Console.WriteLine("  [1] Установить / обновить EditSelf для Vencord" + vcHint);
            Console.WriteLine("  [2] Установить / обновить EditSelf для Equicord" + eqHint);
            Console.WriteLine("  [3] Удалить патч (вернуть оригинальный Discord)");
            Console.WriteLine("  [0] Выход");
            Console.WriteLine();

            while (true)
            {
                Console.Write(string.Format("Ваш выбор [по умолчанию {0}]: ", defaultChoice));
                string input = Console.ReadLine();
                if (input == null) return null;
                input = input.Trim('\uFEFF', ' ', '\t', '\r', '\n');
                if (input.Length == 0) input = defaultChoice;

                if (input == "1") return "vencord";
                if (input == "2") return "equicord";
                if (input == "3") return "uninstall";
                if (input == "0" || input.Equals("q", StringComparison.OrdinalIgnoreCase)) return null;

                WriteWarn("Введите 1, 2, 3 или 0.");
            }
        }

        private static string PromptBranch(List<DiscordBranchInfo> branches)
        {
            Console.WriteLine();
            Console.WriteLine("Найдено несколько веток Discord. Выберите нужную:");
            for (int i = 0; i < branches.Count; i++)
            {
                Console.WriteLine(string.Format("  [{0}] {1}", i + 1, branches[i].DisplayName));
            }
            Console.WriteLine("  [0] Отмена");
            Console.WriteLine();

            while (true)
            {
                Console.Write("Ветка Discord [по умолчанию 1]: ");
                string input = Console.ReadLine();
                if (input == null) return null;
                input = input.Trim('\uFEFF', ' ', '\t', '\r', '\n');
                if (input.Length == 0) return branches[0].Key;
                if (input == "0") return null;

                int idx;
                if (int.TryParse(input, out idx) && idx >= 1 && idx <= branches.Count)
                {
                    return branches[idx - 1].Key;
                }
                WriteWarn("Введите номер из списка.");
            }
        }

        private static int RunInstall(string targetClient, string branch, List<DiscordBranchInfo> installedBranches, bool noLaunch)
        {
            string modDisplay = targetClient == "vencord" ? "Vencord" : "Equicord";
            string appData = GetAppDataDir();
            if (string.IsNullOrEmpty(appData))
            {
                WriteError("Не удалось определить папку %AppData%.");
                return 1;
            }

            string tempDir = Path.Combine(Path.GetTempPath(), "EditSelfInstaller_" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(tempDir);

            try
            {
                // [1/5] Close Discord
                WriteStep("[1/5]", "Закрываю процессы Discord...");
                List<string> previouslyRunning = StopDiscordProcesses();

                // [2/5] Unpatch conflicting mod if switching between Vencord and Equicord
                DiscordBranchInfo targetBranchInfo = FindBranchInfo(installedBranches, branch);
                string currentMod = targetBranchInfo != null ? targetBranchInfo.DetectedMod : null;

                if (currentMod != null && currentMod != targetClient)
                {
                    WriteStep("[2/5]", "Обнаружен другой мод (" + currentMod + "). Снимаю старый патч перед установкой " + modDisplay + "...");
                    string oldCliEntry = currentMod == "vencord"
                        ? "vencord/VencordInstallerCli.exe"
                        : "equicord/EquilotlCli.exe";
                    string oldCliPath = Path.Combine(tempDir, Path.GetFileName(oldCliEntry));
                    ExtractSingleEntry(oldCliEntry, oldCliPath);

                    Dictionary<string, string> unpatchEnv = new Dictionary<string, string>();
                    if (currentMod == "vencord")
                    {
                        unpatchEnv["VENCORD_DEV_INSTALL"] = "1";
                        unpatchEnv["VENCORD_USER_DATA_DIR"] = Path.Combine(appData, "Vencord");
                    }
                    else
                    {
                        unpatchEnv["EQUICORD_DEV_INSTALL"] = "1";
                        unpatchEnv["EQUICORD_USER_DATA_DIR"] = Path.Combine(appData, "Equicord");
                        unpatchEnv["EQUICORD_DIRECTORY"] = "";
                    }

                    int unpatchCode = RunCliProcess(oldCliPath, "-uninstall -branch " + branch, unpatchEnv);
                    if (unpatchCode != 0)
                    {
                        WriteWarn("Снятие старого патча завершилось с кодом " + unpatchCode + " — продолжаю установку...");
                    }
                }
                else
                {
                    WriteStep("[2/5]", "Проверка совместимости пройдена (настройки пользователя сохраняются).");
                }

                // [3/5] Deploy embedded clean build with EditSelf baked in
                if (targetClient == "vencord")
                {
                    string vcBase = Path.Combine(appData, "Vencord");
                    string vcDist = Path.Combine(vcBase, "dist");
                    WriteStep("[3/5]", "Распаковываю сборку Vencord + EditSelf в: " + vcDist);
                    ExtractPrefixToDirectory("vencord/dist/", vcDist);
                }
                else
                {
                    string eqBase = Path.Combine(appData, "Equicord");
                    Directory.CreateDirectory(eqBase);
                    string targetAsar = Path.Combine(eqBase, "equicord.asar");
                    WriteStep("[3/5]", "Распаковываю сборку Equicord + EditSelf в: " + targetAsar);
                    ExtractSingleEntryAtomic("equicord/desktop.asar", targetAsar);
                }

                // [4/5] Patch Discord offline via official CLI
                string cliEntry = targetClient == "vencord"
                    ? "vencord/VencordInstallerCli.exe"
                    : "equicord/EquilotlCli.exe";
                string cliPath = Path.Combine(tempDir, Path.GetFileName(cliEntry));
                ExtractSingleEntry(cliEntry, cliPath);

                Dictionary<string, string> env = new Dictionary<string, string>();
                if (targetClient == "vencord")
                {
                    env["VENCORD_DEV_INSTALL"] = "1";
                    env["VENCORD_USER_DATA_DIR"] = Path.Combine(appData, "Vencord");
                }
                else
                {
                    env["EQUICORD_DEV_INSTALL"] = "1";
                    env["EQUICORD_USER_DATA_DIR"] = Path.Combine(appData, "Equicord");
                    env["EQUICORD_DIRECTORY"] = "";
                }

                WriteStep("[4/5]", "Внедряю " + modDisplay + " в Discord (ветка: " + branch + ")...");
                int exitCode = RunCliProcess(cliPath, "-install -branch " + branch, env);
                if (exitCode != 0)
                {
                    WriteWarn("Стандартный -install вернул код " + exitCode + ". Пробую -repair -branch " + branch + "...");
                    exitCode = RunCliProcess(cliPath, "-repair -branch " + branch, env);
                }

                if (exitCode != 0)
                {
                    WriteError("Не удалось внедрить " + modDisplay + " (код выхода CLI: " + exitCode + ").");
                    WriteWarn("Убедитесь, что Discord полностью закрыт, и попробуйте запустить установщик ещё раз.");
                    return 1;
                }

                // [5/5] Relaunch Discord
                if (!noLaunch)
                {
                    WriteStep("[5/5]", "Запускаю Discord...");
                    if (!RelaunchDiscord(previouslyRunning, branch))
                    {
                        WriteWarn("Не удалось автоматически запустить Discord — запустите его вручную с рабочего стола.");
                    }
                }
                else
                {
                    WriteStep("[5/5]", "Автозапуск Discord пропущен (--no-launch).");
                }

                Console.WriteLine();
                WriteColor("==============================================================", ConsoleColor.Green);
                WriteColor("  Готово! EditSelf установлен для " + modDisplay + "!", ConsoleColor.Green);
                WriteColor("==============================================================", ConsoleColor.Green);
                Console.WriteLine();
                Console.WriteLine("Что сделать в Discord:");
                Console.WriteLine("  1. Откройте Настройки Discord -> " + modDisplay + " -> Плагины (Plugins).");
                Console.WriteLine("  2. Найдите и включите плагин EditSelf.");
                Console.WriteLine("  3. Если включён встроенный плагин EditUsers — отключите его.");
                if (targetClient == "equicord")
                {
                    Console.WriteLine("     (Если включён Declutter -> Remove Profile Frame, отключите его для показа рамок профиля.)");
                }
                Console.WriteLine("  4. Перезапустите Discord (Ctrl+R) и нажмите ПКМ по своей панели профиля");
                Console.WriteLine("     в левом нижнем углу -> Edit Self.");

                return 0;
            }
            finally
            {
                SafeDeleteDirectory(tempDir);
            }
        }

        private static int RunUninstall(string branch, List<DiscordBranchInfo> installedBranches, string requestedClient, bool noLaunch)
        {
            string appData = GetAppDataDir();
            string tempDir = Path.Combine(Path.GetTempPath(), "EditSelfUninstaller_" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(tempDir);

            try
            {
                WriteStep("[1/3]", "Закрываю процессы Discord...");
                List<string> previouslyRunning = StopDiscordProcesses();

                DiscordBranchInfo targetBranchInfo = FindBranchInfo(installedBranches, branch);
                string detectedMod = targetBranchInfo != null ? targetBranchInfo.DetectedMod : null;

                string cliToUse = requestedClient;
                if (string.IsNullOrEmpty(cliToUse) || cliToUse == "all")
                {
                    cliToUse = detectedMod == "vencord" ? "vencord" : "equicord";
                }

                string cliEntry = cliToUse == "vencord"
                    ? "vencord/VencordInstallerCli.exe"
                    : "equicord/EquilotlCli.exe";
                string cliPath = Path.Combine(tempDir, Path.GetFileName(cliEntry));
                ExtractSingleEntry(cliEntry, cliPath);

                Dictionary<string, string> env = new Dictionary<string, string>();
                env["VENCORD_DEV_INSTALL"] = "1";
                env["EQUICORD_DEV_INSTALL"] = "1";
                if (!string.IsNullOrEmpty(appData))
                {
                    env["VENCORD_USER_DATA_DIR"] = Path.Combine(appData, "Vencord");
                    env["EQUICORD_USER_DATA_DIR"] = Path.Combine(appData, "Equicord");
                }

                WriteStep("[2/3]", "Удаляю патч из Discord (ветка: " + branch + ")...");
                int code = RunCliProcess(cliPath, "-uninstall -branch " + branch, env);

                if (code != 0)
                {
                    // Fallback to the other CLI in case detection wasn't exact
                    string otherEntry = cliToUse == "vencord"
                        ? "equicord/EquilotlCli.exe"
                        : "vencord/VencordInstallerCli.exe";
                    string otherPath = Path.Combine(tempDir, Path.GetFileName(otherEntry));
                    ExtractSingleEntry(otherEntry, otherPath);
                    code = RunCliProcess(otherPath, "-uninstall -branch " + branch, env);
                }

                if (code != 0)
                {
                    WriteError("Не удалось удалить патч (код выхода CLI: " + code + "). Возможно, Discord уже без модов.");
                    return 1;
                }

                if (!noLaunch)
                {
                    WriteStep("[3/3]", "Запускаю оригинальный Discord...");
                    RelaunchDiscord(previouslyRunning, branch);
                }
                else
                {
                    WriteStep("[3/3]", "Автозапуск Discord пропущен (--no-launch).");
                }

                Console.WriteLine();
                WriteColor("==============================================================", ConsoleColor.Green);
                WriteColor("  Патч успешно удалён. Восстановлен оригинальный Discord.", ConsoleColor.Green);
                WriteColor("==============================================================", ConsoleColor.Green);
                return 0;
            }
            finally
            {
                SafeDeleteDirectory(tempDir);
            }
        }

        private static DiscordBranchInfo FindBranchInfo(List<DiscordBranchInfo> branches, string branchKey)
        {
            if (branches == null || branches.Count == 0) return null;
            if (string.Equals(branchKey, "auto", StringComparison.OrdinalIgnoreCase))
            {
                return branches[0];
            }
            foreach (DiscordBranchInfo b in branches)
            {
                if (string.Equals(b.Key, branchKey, StringComparison.OrdinalIgnoreCase))
                {
                    return b;
                }
            }
            return branches[0];
        }

        private static List<string> StopDiscordProcesses()
        {
            List<string> runningKeys = new List<string>();
            bool killedAny = false;

            foreach (string[] def in BranchDefs)
            {
                string key = def[0];
                string exeName = def[3];
                string procName = def[4];

                Process[] procs = Process.GetProcessesByName(procName);
                if (procs.Length > 0)
                {
                    runningKeys.Add(key);
                    foreach (Process p in procs)
                    {
                        try
                        {
                            p.Kill();
                            killedAny = true;
                        }
                        catch
                        {
                        }
                        finally
                        {
                            p.Dispose();
                        }
                    }

                    // Ensure child processes are also terminated
                    RunSilentCommand("taskkill", "/F /IM " + exeName);
                }
            }

            if (killedAny)
            {
                Thread.Sleep(1500);
                Console.WriteLine("      Процессы Discord закрыты.");
            }
            else
            {
                Console.WriteLine("      Запущенных процессов Discord не обнаружено.");
            }

            return runningKeys;
        }

        private static void RunSilentCommand(string fileName, string arguments)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = fileName;
                psi.Arguments = arguments;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                using (Process p = Process.Start(psi))
                {
                    if (p != null)
                    {
                        p.WaitForExit(5000);
                    }
                }
            }
            catch
            {
            }
        }

        private static int RunCliProcess(string exePath, string arguments, Dictionary<string, string> envOverrides)
        {
            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = exePath;
            psi.Arguments = arguments;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = false;
            psi.WorkingDirectory = Path.GetDirectoryName(exePath);

            if (envOverrides != null)
            {
                foreach (KeyValuePair<string, string> kv in envOverrides)
                {
                    if (string.IsNullOrEmpty(kv.Value))
                    {
                        if (psi.EnvironmentVariables.ContainsKey(kv.Key))
                        {
                            psi.EnvironmentVariables.Remove(kv.Key);
                        }
                    }
                    else
                    {
                        psi.EnvironmentVariables[kv.Key] = kv.Value;
                    }
                }
            }

            using (Process proc = Process.Start(psi))
            {
                if (proc == null)
                {
                    throw new InvalidOperationException("Не удалось запустить " + Path.GetFileName(exePath));
                }
                proc.WaitForExit();
                return proc.ExitCode;
            }
        }

        private static void ExtractSingleEntry(string entryPath, string destinationPath)
        {
            string parentDir = Path.GetDirectoryName(destinationPath);
            if (!string.IsNullOrEmpty(parentDir))
            {
                Directory.CreateDirectory(parentDir);
            }

            using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(ResourceName))
            {
                if (stream == null) throw new InvalidOperationException("Не найден встроенный ресурс payload.zip");
                using (ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    ZipArchiveEntry entry = FindEntry(archive, entryPath);
                    if (entry == null)
                    {
                        throw new FileNotFoundException("Внутри установщика не найден файл: " + entryPath);
                    }
                    using (Stream src = entry.Open())
                    using (FileStream dst = new FileStream(destinationPath, FileMode.Create, FileAccess.Write, FileShare.None))
                    {
                        src.CopyTo(dst);
                    }
                }
            }
        }

        private static void ExtractSingleEntryAtomic(string entryPath, string destinationPath)
        {
            string tmpPath = destinationPath + ".tmp";
            ExtractSingleEntry(entryPath, tmpPath);
            if (File.Exists(destinationPath))
            {
                File.Delete(destinationPath);
            }
            File.Move(tmpPath, destinationPath);
        }

        private static void ExtractPrefixToDirectory(string prefix, string destinationDir)
        {
            Directory.CreateDirectory(destinationDir);
            string normPrefix = prefix.Replace('\\', '/');

            using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(ResourceName))
            {
                if (stream == null) throw new InvalidOperationException("Не найден встроенный ресурс payload.zip");
                using (ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    int extracted = 0;
                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        string fullName = entry.FullName.Replace('\\', '/');
                        if (!fullName.StartsWith(normPrefix, StringComparison.OrdinalIgnoreCase))
                        {
                            continue;
                        }

                        string relPath = fullName.Substring(normPrefix.Length);
                        if (string.IsNullOrEmpty(relPath) || relPath.EndsWith("/"))
                        {
                            continue;
                        }

                        string outPath = Path.Combine(destinationDir, relPath.Replace('/', Path.DirectorySeparatorChar));
                        string outDir = Path.GetDirectoryName(outPath);
                        if (!string.IsNullOrEmpty(outDir))
                        {
                            Directory.CreateDirectory(outDir);
                        }

                        string tmpPath = outPath + ".tmp";
                        using (Stream src = entry.Open())
                        using (FileStream dst = new FileStream(tmpPath, FileMode.Create, FileAccess.Write, FileShare.None))
                        {
                            src.CopyTo(dst);
                        }
                        if (File.Exists(outPath))
                        {
                            File.Delete(outPath);
                        }
                        File.Move(tmpPath, outPath);
                        extracted++;
                    }

                    if (extracted == 0)
                    {
                        throw new InvalidOperationException("Не удалось распаковать файлы из " + prefix);
                    }
                }
            }
        }

        private static ZipArchiveEntry FindEntry(ZipArchive archive, string entryPath)
        {
            string target = entryPath.Replace('\\', '/');
            foreach (ZipArchiveEntry e in archive.Entries)
            {
                if (string.Equals(e.FullName.Replace('\\', '/'), target, StringComparison.OrdinalIgnoreCase))
                {
                    return e;
                }
            }
            return null;
        }

        private static bool RelaunchDiscord(List<string> previouslyRunning, string selectedBranch)
        {
            List<string> candidates = new List<string>();
            if (previouslyRunning != null && previouslyRunning.Count > 0)
            {
                candidates.AddRange(previouslyRunning);
            }
            else if (!string.IsNullOrEmpty(selectedBranch) && !string.Equals(selectedBranch, "auto", StringComparison.OrdinalIgnoreCase))
            {
                candidates.Add(selectedBranch);
            }
            else
            {
                candidates.Add("stable");
                candidates.Add("ptb");
                candidates.Add("canary");
            }

            bool launchedAny = false;
            string localAppData = GetLocalAppDataDir();
            if (string.IsNullOrEmpty(localAppData)) return false;

            foreach (string key in candidates)
            {
                string[] def = FindBranchDef(key);
                if (def == null) continue;

                string baseDir = Path.Combine(localAppData, def[2]);
                string updateExe = Path.Combine(baseDir, "Update.exe");
                string exeName = def[3];

                try
                {
                    if (File.Exists(updateExe))
                    {
                        ProcessStartInfo psi = new ProcessStartInfo();
                        psi.FileName = updateExe;
                        psi.Arguments = "--processStart " + exeName;
                        psi.UseShellExecute = true;
                        psi.WorkingDirectory = baseDir;
                        Process.Start(psi);
                        Console.WriteLine("      Запущен " + def[1] + ".");
                        launchedAny = true;
                        if (previouslyRunning == null || previouslyRunning.Count == 0) break;
                        continue;
                    }

                    string latestAppDir = FindLatestAppDir(baseDir);
                    if (latestAppDir != null)
                    {
                        string directExe = Path.Combine(latestAppDir, exeName);
                        if (File.Exists(directExe))
                        {
                            ProcessStartInfo psi = new ProcessStartInfo();
                            psi.FileName = directExe;
                            psi.UseShellExecute = true;
                            psi.WorkingDirectory = latestAppDir;
                            Process.Start(psi);
                            Console.WriteLine("      Запущен " + def[1] + ".");
                            launchedAny = true;
                            if (previouslyRunning == null || previouslyRunning.Count == 0) break;
                        }
                    }
                }
                catch (Exception ex)
                {
                    WriteWarn("Не удалось запустить " + def[1] + ": " + ex.Message);
                }
            }

            return launchedAny;
        }

        private static string[] FindBranchDef(string key)
        {
            foreach (string[] def in BranchDefs)
            {
                if (string.Equals(def[0], key, StringComparison.OrdinalIgnoreCase))
                {
                    return def;
                }
            }
            return null;
        }

        private static void SafeDeleteDirectory(string path)
        {
            try
            {
                if (Directory.Exists(path))
                {
                    Directory.Delete(path, true);
                }
            }
            catch
            {
            }
        }

        private static void WriteStep(string prefix, string message)
        {
            WriteColor(prefix + " " + message, ConsoleColor.White);
        }

        private static void WriteInfo(string message)
        {
            WriteColor("[INFO] " + message, ConsoleColor.Gray);
        }

        private static void WriteWarn(string message)
        {
            WriteColor("[!] " + message, ConsoleColor.Yellow);
        }

        private static void WriteError(string message)
        {
            WriteColor("[ОШИБКА] " + message, ConsoleColor.Red);
        }

        private static void WriteColor(string text, ConsoleColor color)
        {
            if (Console.IsOutputRedirected)
            {
                Console.WriteLine(text);
                return;
            }
            ConsoleColor prev = Console.ForegroundColor;
            try
            {
                Console.ForegroundColor = color;
                Console.WriteLine(text);
            }
            finally
            {
                Console.ForegroundColor = prev;
            }
        }
    }
}
