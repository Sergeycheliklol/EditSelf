/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Button, Divider, ErrorBoundary, Flex, FormSwitch, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { ColorPicker, GuildStore, IconUtils, React, TextInput, useLayoutEffect, useMemo, useRef, useState } from "@webpack/common";

import { ClanTagIconMode, ClanTagOverride, hasCustomClanTag } from "./data";
import { getLocalImage } from "./images";

const cl = classNameFactory("vc-editSelf-");

export const CUSTOM_CLAN_GUILD_ID = "editself_custom_clan";
const CLAN_URL_PREFIX = "editself:url:";
const CLAN_ICON_PREFIX = "editself:icon:";
const CLAN_LOCAL_PREFIX = "editself:local:";

export interface ClanPresetIconDef {
    id: string;
    label: string;
    labelRu: string;
    defaultColor: string;
    renderPath: (color: string) => string;
}

export const CLAN_PRESET_ICONS: ClanPresetIconDef[] = [
    {
        id: "crown",
        label: "Crown",
        labelRu: "Корона",
        defaultColor: "#f5c542",
        renderPath: c => `<path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z" fill="${c}" stroke="rgba(0,0,0,0.35)" stroke-width="1" stroke-linejoin="round"/><rect x="3.5" y="18.5" width="17" height="2.2" rx="1" fill="${c}"/>`
    },
    {
        id: "lightning",
        label: "Lightning",
        labelRu: "Молния",
        defaultColor: "#facc15",
        renderPath: c => `<path d="M13.5 2 4.5 13.5h6l-1 8.5 10-12h-6l0-8Z" fill="${c}" stroke="rgba(0,0,0,0.35)" stroke-width="1" stroke-linejoin="round"/>`
    },
    {
        id: "star",
        label: "Star",
        labelRu: "Звезда",
        defaultColor: "#fde047",
        renderPath: c => `<path d="M12 2.5 14.9 8.5l6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9L12 2.5Z" fill="${c}" stroke="rgba(0,0,0,0.3)" stroke-width="1" stroke-linejoin="round"/>`
    },
    {
        id: "skull",
        label: "Skull",
        labelRu: "Череп",
        defaultColor: "#e2e8f0",
        renderPath: c => `<path d="M12 3C7.2 3 4 6.3 4 10.6c0 2.5 1.3 4.6 3.2 5.8V19c0 1.1.9 2 2 2h5.6c1.1 0 2-.9 2-2v-2.6c1.9-1.2 3.2-3.3 3.2-5.8C20 6.3 16.8 3 12 3Z" fill="${c}"/><circle cx="9.2" cy="11.2" r="1.9" fill="#11131a"/><circle cx="14.8" cy="11.2" r="1.9" fill="#11131a"/><path d="M10 17v3M12 17v3M14 17v3" stroke="#11131a" stroke-width="1.4" stroke-linecap="round"/>`
    },
    {
        id: "heart",
        label: "Heart",
        labelRu: "Сердце",
        defaultColor: "#f43f5e",
        renderPath: c => `<path d="M12 20.8S3.5 15.2 3.5 9.2A4.8 4.8 0 0 1 12 6.2a4.8 4.8 0 0 1 8.5 3c0 6-8.5 11.6-8.5 11.6Z" fill="${c}" stroke="rgba(0,0,0,0.3)" stroke-width="1"/>`
    },
    {
        id: "sword",
        label: "Swords",
        labelRu: "Мечи",
        defaultColor: "#93c5fd",
        renderPath: c => `<path d="M4 4l4 1 10 10-2 2L6 7 4 4Zm16 0-4 1L6 15l2 2L18 7l2-3Z" fill="${c}"/><path d="M5.5 14.5 9.5 18.5M18.5 14.5 14.5 18.5M4.5 19.5l3-3M19.5 19.5l-3-3" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`
    },
    {
        id: "fire",
        label: "Fire",
        labelRu: "Огонь",
        defaultColor: "#fb923c",
        renderPath: c => `<path d="M12.5 2.5c.8 3.6-2.5 5.4-2.5 8 0 1.4 1 2.2 2.2 2.2 1.8 0 2.5-1.7 2.8-3.4 2.8 2 4.5 4.7 4.5 7.4a7.5 7.5 0 1 1-15 0c0-4.2 3-7.6 5.2-10.2.7-.8 2-2.4 2.8-4Z" fill="${c}"/><path d="M12 13.5c-1.5 1.4-2.5 2.7-2.5 4.2a2.5 2.5 0 0 0 5 0c0-1.5-1-2.8-2.5-4.2Z" fill="#fef08a"/>`
    },
    {
        id: "diamond",
        label: "Diamond",
        labelRu: "Алмаз",
        defaultColor: "#38bdf8",
        renderPath: c => `<path d="M6.5 4h11L21 9.5 12 20.5 3 9.5 6.5 4Z" fill="${c}" stroke="rgba(0,0,0,0.3)" stroke-width="1" stroke-linejoin="round"/><path d="M3 9.5h18M8.5 9.5 12 20.5 15.5 9.5M8.5 9.5 12 4l3.5 5.5" stroke="rgba(255,255,255,0.45)" stroke-width="1" fill="none"/>`
    },
    {
        id: "shield",
        label: "Shield",
        labelRu: "Щит",
        defaultColor: "#818cf8",
        renderPath: c => `<path d="M12 2.5 4.5 5.6v6c0 4.9 3.2 8.7 7.5 10 4.3-1.3 7.5-5.1 7.5-10v-6L12 2.5Z" fill="${c}" stroke="rgba(0,0,0,0.3)" stroke-width="1"/><path d="M12 5.2v13.6" stroke="rgba(255,255,255,0.35)" stroke-width="1.4"/>`
    },
    {
        id: "sparkles",
        label: "Sparkles",
        labelRu: "Искры",
        defaultColor: "#f0abfc",
        renderPath: c => `<path d="M10.5 2.5 12.2 8.2 18 10l-5.8 1.8-1.7 5.7-1.8-5.7L3 10l5.7-1.8 1.8-5.7Z" fill="${c}"/><path d="M18 14l.9 2.6 2.6.9-2.6.9L18 21l-.9-2.6-2.6-.9 2.6-.9.9-2.6Z" fill="#ffffff"/>`
    },
    {
        id: "moon",
        label: "Moon",
        labelRu: "Луна",
        defaultColor: "#c4b5fd",
        renderPath: c => `<path d="M15.8 3.5a8.5 8.5 0 1 0 4.7 13.7A7 7 0 0 1 15.8 3.5Z" fill="${c}" stroke="rgba(0,0,0,0.28)" stroke-width="1"/>`
    },
    {
        id: "ghost",
        label: "Ghost",
        labelRu: "Призрак",
        defaultColor: "#f8fafc",
        renderPath: c => `<path d="M12 3a7.5 7.5 0 0 0-7.5 7.5V20l2.5-2 2.5 2 2.5-2 2.5 2 2.5-2 2.5 2v-9.5A7.5 7.5 0 0 0 12 3Z" fill="${c}"/><circle cx="9.5" cy="10.5" r="1.4" fill="#11131a"/><circle cx="14.5" cy="10.5" r="1.4" fill="#11131a"/>`
    },
    {
        id: "rocket",
        label: "Rocket",
        labelRu: "Ракета",
        defaultColor: "#fb7185",
        renderPath: c => `<path d="M14.5 3.5c3.5-.5 6 0 6 0s.5 2.5 0 6c-.8 4.2-4.8 7.5-7.5 9l-5-5c1.5-2.7 4.8-6.7 6.5-10Z" fill="${c}"/><circle cx="15" cy="9" r="1.8" fill="#e0f2fe"/><path d="M7.5 14 4 15.5 6.5 18l-2 2.5 4.5-1.5 2-2.5-3.5-2.5Z" fill="#facc15"/>`
    },
    {
        id: "paw",
        label: "Paw",
        labelRu: "Лапка",
        defaultColor: "#f9a8d4",
        renderPath: c => `<circle cx="6.5" cy="9.5" r="2.2" fill="${c}"/><circle cx="10.2" cy="6.2" r="2.2" fill="${c}"/><circle cx="14.6" cy="6.4" r="2.2" fill="${c}"/><circle cx="18" cy="10" r="2.1" fill="${c}"/><path d="M12 11c-3.2 0-5.4 2.5-5.4 5 0 1.8 1.5 3 3.4 2.7l2-.4 2 .4c1.9.3 3.4-.9 3.4-2.7 0-2.5-2.2-5-5.4-5Z" fill="${c}"/>`
    },
    {
        id: "void",
        label: "Void",
        labelRu: "Бездна",
        defaultColor: "#a855f7",
        renderPath: c => `<circle cx="12" cy="12" r="9.5" fill="none" stroke="${c}" stroke-width="2.2" opacity=".85"/><circle cx="12" cy="12" r="5.5" fill="#09090b" stroke="#e9d5ff" stroke-width="1.3"/><ellipse cx="12" cy="12" rx="10" ry="3.4" transform="rotate(-30 12 12)" fill="none" stroke="${c}" stroke-width="1.5"/>`
    },
    {
        id: "code",
        label: "Dev",
        labelRu: "Код",
        defaultColor: "#34d399",
        renderPath: c => `<path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 5l-3 14" fill="none" stroke="${c}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`
    },
    {
        id: "clover",
        label: "Clover",
        labelRu: "Клевер",
        defaultColor: "#4ade80",
        renderPath: c => `<circle cx="9.2" cy="8.8" r="3.6" fill="${c}"/><circle cx="14.8" cy="8.8" r="3.6" fill="${c}"/><circle cx="9.2" cy="14.2" r="3.6" fill="${c}"/><circle cx="14.8" cy="14.2" r="3.6" fill="${c}"/><path d="M12 15v6.5" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`
    },
    {
        id: "butterfly",
        label: "Butterfly",
        labelRu: "Бабочка",
        defaultColor: "#60a5fa",
        renderPath: c => `<path d="M12 11C9.5 6 4 5 3.5 9.2c-.4 3.2 2.6 4.8 4.5 5-2 .6-3.2 2.4-2 4.3 1.4 2.2 4.8 1 6-2.5 1.2 3.5 4.6 4.7 6 2.5 1.2-1.9 0-3.7-2-4.3 1.9-.2 4.9-1.8 4.5-5C20 5 14.5 6 12 11Z" fill="${c}"/><rect x="11.2" y="7" width="1.6" height="10.5" rx=".8" fill="#1e1b4b"/>`
    }
];

const CLAN_PRESET_MAP = new Map<string, ClanPresetIconDef>(
    CLAN_PRESET_ICONS.map(item => [item.id, item])
);

const CLAN_TINT_SWATCHES = [
    "#f5c542", "#f43f5e", "#a855f7", "#38bdf8", "#34d399",
    "#fb923c", "#f472b6", "#818cf8", "#e2e8f0", "#facc15"
];

function isRussianLocale(): boolean {
    return typeof navigator !== "undefined" && /^ru/i.test(navigator.language || "");
}

export function clampClanTagText(raw: string): string {
    return Array.from(raw.replace(/[\r\n\t]+/g, "").trim()).slice(0, 4).join("");
}

function sanitizeHexColor(raw?: string, fallback = "#f5c542"): string {
    if (!raw) return fallback;
    const cleaned = raw.trim().replace(/^#/, "");
    return /^[0-9a-fA-F]{6}$/.test(cleaned) ? `#${cleaned.toLowerCase()}` : fallback;
}

function hexToInt(hex: string): number {
    const parsed = Number.parseInt(hex.replace(/^#/, ""), 16);
    return Number.isNaN(parsed) ? 0xf5c542 : parsed;
}

function intToHex(color: number): string {
    return `#${Math.max(0, Math.min(0xffffff, Math.floor(color))).toString(16).padStart(6, "0")}`;
}

export function buildPresetClanIconUri(iconId?: string, color?: string): string {
    const def = (iconId && CLAN_PRESET_MAP.get(iconId)) || CLAN_PRESET_ICONS[0];
    const safeColor = sanitizeHexColor(color, def.defaultColor);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${def.renderPath(safeColor)}</svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getClanTagPreviewIconSrc(
    clanTag?: ClanTagOverride | null,
    localIconUrl?: string,
    userId?: string
): string | undefined {
    if (!clanTag) return undefined;
    if (clanTag.iconMode === "none") return undefined;
    if (clanTag.iconMode === "file") {
        return localIconUrl || (userId ? getLocalImage(userId, "clanIcon") : undefined);
    }
    if (clanTag.iconMode === "url") {
        const url = clanTag.iconUrl?.trim();
        return url && /^https?:\/\//i.test(url) ? url : undefined;
    }
    if (clanTag.iconMode === "guild") {
        if (clanTag.guildId && clanTag.guildBadge) {
            const cdn = window.GLOBAL_ENV?.CDN_HOST || "cdn.discordapp.com";
            return `https://${cdn}/clan-badges/${clanTag.guildId}/${clanTag.guildBadge}.png?size=32`;
        }
        if (clanTag.guildIconUrl && /^https?:\/\//i.test(clanTag.guildIconUrl)) {
            return clanTag.guildIconUrl;
        }
        if (clanTag.guildId) {
            const guild = GuildStore?.getGuild?.(clanTag.guildId);
            if (guild?.icon) {
                return IconUtils.getGuildIconURL({ id: guild.id, icon: guild.icon, size: 32, canAnimate: true }) ?? undefined;
            }
        }
        return undefined;
    }
    return buildPresetClanIconUri(clanTag.presetIcon, clanTag.iconColor);
}

export function buildDiscordPrimaryGuild(clanTag?: ClanTagOverride | null, userId?: string) {
    if (!hasCustomClanTag(clanTag) || !clanTag) {
        return null;
    }
    const tag = clampClanTagText(clanTag.tag);
    if (!tag) return null;

    let identityGuildId = CUSTOM_CLAN_GUILD_ID;
    let badge: string | null = null;

    if (clanTag.iconMode === "guild" && clanTag.guildId) {
        identityGuildId = clanTag.guildId;
        if (clanTag.guildBadge) {
            badge = clanTag.guildBadge;
        } else {
            const iconUrl = getClanTagPreviewIconSrc(clanTag, undefined, userId);
            badge = iconUrl ? `${CLAN_URL_PREFIX}${iconUrl}` : null;
        }
    } else if (clanTag.iconMode === "file") {
        badge = userId && getLocalImage(userId, "clanIcon")
            ? `${CLAN_LOCAL_PREFIX}${userId}`
            : null;
    } else if (clanTag.iconMode === "url") {
        const url = clanTag.iconUrl?.trim();
        badge = url && /^https?:\/\//i.test(url) ? `${CLAN_URL_PREFIX}${url}` : null;
    } else if (clanTag.iconMode === "preset") {
        const def = (clanTag.presetIcon && CLAN_PRESET_MAP.get(clanTag.presetIcon)) || CLAN_PRESET_ICONS[0];
        const color = sanitizeHexColor(clanTag.iconColor, def.defaultColor);
        badge = `${CLAN_ICON_PREFIX}${def.id}:${color}`;
    }

    return {
        identityGuildId,
        identityEnabled: true,
        tag,
        badge
    };
}

export function resolveCustomClanBadgeUrl(_guildId: unknown, badge: unknown): string | null | undefined {
    if (typeof badge !== "string") return undefined;
    if (badge.startsWith(CLAN_LOCAL_PREFIX)) {
        const uid = badge.slice(CLAN_LOCAL_PREFIX.length).trim();
        return (uid ? getLocalImage(uid, "clanIcon") : undefined) ?? null;
    }
    if (badge.startsWith(CLAN_URL_PREFIX)) {
        const url = badge.slice(CLAN_URL_PREFIX.length).trim();
        return /^https?:\/\//i.test(url) ? url : null;
    }
    if (badge.startsWith(CLAN_ICON_PREFIX)) {
        const payload = badge.slice(CLAN_ICON_PREFIX.length);
        const sepIdx = payload.indexOf(":");
        const iconId = sepIdx >= 0 ? payload.slice(0, sepIdx) : payload;
        const color = sepIdx >= 0 ? payload.slice(sepIdx + 1) : undefined;
        return buildPresetClanIconUri(iconId, color);
    }
    return undefined;
}

export function isCustomClanGuildId(guildId: unknown): boolean {
    return guildId === CUSTOM_CLAN_GUILD_ID;
}

interface GuildOptionEntry {
    id: string;
    name: string;
    guildTag?: string;
    guildBadge?: string;
    iconUrl?: string;
}

export function ClanTagEditor({
    userId,
    value,
    previewName,
    clanIconBlob,
    busy,
    onSelectFile,
    onClearFile,
    onChange
}: {
    userId: string;
    value: ClanTagOverride | null;
    previewName: string;
    clanIconBlob?: Blob;
    busy: boolean;
    onSelectFile(file: File): void;
    onClearFile(): void;
    onChange(next: ClanTagOverride | null): void;
}) {
    const ru = isRussianLocale();
    const [guildQuery, setGuildQuery] = useState("");
    const [filePreviewUrl, setFilePreviewUrl] = useState<string>();
    const fileInputRef = useRef<HTMLInputElement>(null);

    useLayoutEffect(() => {
        if (!clanIconBlob) {
            setFilePreviewUrl(undefined);
            return;
        }
        const url = URL.createObjectURL(clanIconBlob);
        setFilePreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [clanIconBlob]);

    const current: ClanTagOverride = {
        enabled: Boolean(value?.enabled),
        tag: value?.tag ?? "",
        iconMode: value?.iconMode ?? "preset",
        presetIcon: value?.presetIcon ?? "crown",
        iconColor: value?.iconColor ?? "#f5c542",
        iconUrl: value?.iconUrl ?? "",
        guildId: value?.guildId ?? "",
        guildBadge: value?.guildBadge ?? "",
        guildIconUrl: value?.guildIconUrl ?? ""
    };

    const userGuilds = useMemo<GuildOptionEntry[]>(() => {
        try {
            const raw = GuildStore?.getGuilds?.();
            if (!raw || typeof raw !== "object") return [];
            const list: GuildOptionEntry[] = [];
            for (const guild of Object.values(raw) as any[]) {
                if (!guild?.id || !guild?.name) continue;
                const guildTag = typeof guild.profile?.tag === "string" && guild.profile.tag.trim()
                    ? guild.profile.tag.trim()
                    : undefined;
                const guildBadge = typeof guild.profile?.badge === "string" && guild.profile.badge.trim()
                    ? guild.profile.badge.trim()
                    : undefined;
                const iconUrl = guild.icon
                    ? (IconUtils.getGuildIconURL({ id: guild.id, icon: guild.icon, size: 64, canAnimate: true }) ?? undefined)
                    : undefined;
                list.push({ id: guild.id, name: guild.name, guildTag, guildBadge, iconUrl });
            }
            // Show servers that already have a real Guild Tag first, then alphabetically.
            return list.sort((a, b) => {
                const aHas = a.guildTag ? 1 : 0;
                const bHas = b.guildTag ? 1 : 0;
                if (aHas !== bHas) return bHas - aHas;
                return a.name.localeCompare(b.name);
            });
        } catch {
            return [];
        }
    }, []);

    const filteredGuilds = useMemo(() => {
        const q = guildQuery.trim().toLowerCase();
        if (!q) return userGuilds;
        return userGuilds.filter(g =>
            g.name.toLowerCase().includes(q)
            || (g.guildTag && g.guildTag.toLowerCase().includes(q))
        );
    }, [userGuilds, guildQuery]);

    function update(patch: Partial<ClanTagOverride>) {
        const next: ClanTagOverride = { ...current, ...patch };
        if (!next.enabled && !next.tag.trim()) {
            onChange(null);
            return;
        }
        onChange(next);
    }

    function setMode(mode: ClanTagIconMode) {
        update({ iconMode: mode, enabled: true });
    }

    const previewTagText = clampClanTagText(current.tag);
    const previewIcon = getClanTagPreviewIconSrc(current, filePreviewUrl, userId);
    const activeColorHex = sanitizeHexColor(current.iconColor, CLAN_PRESET_MAP.get(current.presetIcon || "crown")?.defaultColor ?? "#f5c542");

    return (
        <div className={cl("clanEditor")}>
            <div className={cl("clanPreviewBanner")}>
                <div className={cl("clanPreviewRow")}>
                    <Span size="md" weight="semibold">{previewName}</Span>
                    <span className={cl("clanChip", (!current.enabled || !previewTagText) && "clanChipMuted")}>
                        {previewIcon && <img src={previewIcon} alt="" className={cl("clanChipIcon")} />}
                        <span className={cl("clanChipText")}>{previewTagText || "TAG"}</span>
                    </span>
                </div>
                {(value || clanIconBlob) && (
                    <Button
                        variant="secondary"
                        size="small"
                        disabled={busy}
                        onClick={() => {
                            onClearFile();
                            onChange(null);
                        }}
                    >
                        Reset
                    </Button>
                )}
            </div>

            <FormSwitch
                title={ru ? "Включить кастомный клан-тег" : "Enable custom Clan Tag"}
                description={ru
                    ? "Отображает ваш клан-тег рядом с ником в чате, списке участников и карточке профиля."
                    : "Displays your custom clan tag next to your name in chat, member list, and profile card."}
                disabled={busy}
                value={current.enabled}
                onChange={enabled => update({ enabled, tag: current.tag || (enabled ? "BOSS" : "") })}
                hideBorder
            />

            <Divider />

            <section className={cl("section")}>
                <Flex style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Heading>{ru ? "Текст клан-тега (до 4 символов)" : "Tag Text (up to 4 characters)"}</Heading>
                    <Paragraph size="xs" className={cl("description")}>
                        {Array.from(current.tag).length}/4
                    </Paragraph>
                </Flex>
                <div className={cl("inputRow")}>
                    <TextInput
                        aria-label="Clan tag text"
                        placeholder="BOSS, DEV, LOVE, VOID"
                        value={current.tag}
                        disabled={busy}
                        onChange={val => {
                            const clamped = Array.from(val.replace(/[\r\n\t]+/g, "")).slice(0, 4).join("");
                            update({ tag: clamped, enabled: clamped.trim().length > 0 ? true : current.enabled });
                        }}
                    />
                </div>
                <div className={cl("themePresetsRow")}>
                    {["BOSS", "DEV", "LOVE", "VOID", "PRO", "VIP", "GOD", "CAT"].map(sample => (
                        <button
                            key={sample}
                            type="button"
                            disabled={busy}
                            className={cl("themePresetChip")}
                            onClick={() => update({ tag: sample, enabled: true })}
                        >
                            <span>{sample}</span>
                        </button>
                    ))}
                </div>
            </section>

            <Divider />

            <section className={cl("section")}>
                <Heading>{ru ? "Источник иконки плашки" : "Badge Icon Source"}</Heading>
                <div className={cl("clanModeRow")}>
                    {([
                        ["preset", ru ? "Встроенные иконки" : "Built-in Icons"],
                        ["url", ru ? "Ссылка (URL)" : "Custom URL"],
                        ["file", ru ? "Файл с ПК" : "Upload File"],
                        ["guild", ru ? "Мои серверы" : "My Servers"],
                        ["none", ru ? "Без иконки" : "No Icon"]
                    ] as const).map(([mode, label]) => (
                        <button
                            key={mode}
                            type="button"
                            disabled={busy}
                            className={cl("clanModeBtn", current.iconMode === mode && "clanModeBtnActive")}
                            onClick={() => {
                                setMode(mode);
                                if (mode === "file" && !clanIconBlob) {
                                    setTimeout(() => fileInputRef.current?.click(), 0);
                                }
                            }}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={({ currentTarget }) => {
                        const file = currentTarget.files?.[0];
                        currentTarget.value = "";
                        if (file) {
                            onSelectFile(file);
                            update({ iconMode: "file", enabled: true });
                        }
                    }}
                />

                {current.iconMode === "preset" && (
                    <>
                        <div className={cl("clanIconGrid")}>
                            {CLAN_PRESET_ICONS.map(icon => {
                                const selected = (current.presetIcon || "crown") === icon.id;
                                const tint = selected ? activeColorHex : icon.defaultColor;
                                return (
                                    <button
                                        key={icon.id}
                                        type="button"
                                        disabled={busy}
                                        title={ru ? icon.labelRu : icon.label}
                                        className={cl("clanIconCard", selected && "clanIconCardSelected")}
                                        onClick={() => update({
                                            iconMode: "preset",
                                            presetIcon: icon.id,
                                            iconColor: icon.defaultColor,
                                            enabled: true
                                        })}
                                    >
                                        <img
                                            src={buildPresetClanIconUri(icon.id, tint)}
                                            alt={icon.label}
                                            className={cl("clanIconImg")}
                                        />
                                        <span className={cl("clanIconLabel")}>{ru ? icon.labelRu : icon.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className={cl("clanTintSection")}>
                            <Span size="xs" weight="semibold">{ru ? "Цвет иконки" : "Icon Colour"}</Span>
                            <div className={cl("clanTintRow")}>
                                <div className={cl("colourPicker", busy && "disabled")}>
                                    <ErrorBoundary noop={false}>
                                        <ColorPicker
                                            color={hexToInt(activeColorHex)}
                                            showEyeDropper
                                            onChange={next => {
                                                if (!busy && next != null) {
                                                    update({ iconColor: intToHex(next), enabled: true });
                                                }
                                            }}
                                        />
                                    </ErrorBoundary>
                                </div>
                                <div className={cl("clanSwatchRow")}>
                                    {CLAN_TINT_SWATCHES.map(hex => (
                                        <button
                                            key={hex}
                                            type="button"
                                            disabled={busy}
                                            title={hex.toUpperCase()}
                                            className={cl("clanSwatch", activeColorHex === hex && "clanSwatchActive")}
                                            style={{ backgroundColor: hex }}
                                            onClick={() => update({ iconColor: hex, enabled: true })}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    </>
                )}

                {current.iconMode === "url" && (
                    <div className={cl("urlFieldWrap")}>
                        <TextInput
                            aria-label="Clan badge icon URL"
                            placeholder="https://example.com/icon.png (.png, .webp, .svg, .gif)"
                            value={current.iconUrl ?? ""}
                            disabled={busy}
                            onChange={iconUrl => update({ iconMode: "url", iconUrl, enabled: true })}
                        />
                        <Paragraph size="xs" className={cl("description")}>
                            {ru
                                ? "Вставьте прямую ссылку на мини-иконку (квадратное изображение .png, .webp, .gif или .svg)."
                                : "Paste a direct URL to a square mini-icon (.png, .webp, .gif, or .svg)."}
                        </Paragraph>
                    </div>
                )}

                {current.iconMode === "file" && (
                    <div className={cl("clanFileBox")}>
                        <div className={cl("clanFileRow")}>
                            {filePreviewUrl ? (
                                <img src={filePreviewUrl} alt="Clan icon" className={cl("clanFilePreview")} />
                            ) : (
                                <div className={cl("clanFilePlaceholder")}>?</div>
                            )}
                            <Flex gap="8px" style={{ flexWrap: "wrap" }}>
                                <Button
                                    variant="primary"
                                    size="small"
                                    disabled={busy}
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    {ru ? (filePreviewUrl ? "Выбрать другой файл" : "Загрузить файл с ПК") : (filePreviewUrl ? "Replace File" : "Choose Image File")}
                                </Button>
                                {filePreviewUrl && (
                                    <Button
                                        variant="secondary"
                                        size="small"
                                        disabled={busy}
                                        onClick={onClearFile}
                                    >
                                        {ru ? "Удалить файл" : "Remove File"}
                                    </Button>
                                )}
                            </Flex>
                        </div>
                        <Paragraph size="xs" className={cl("description")}>
                            {ru
                                ? "Любая картинка или GIF с компьютера (PNG, GIF, WebP, JPEG, SVG). Сохраняется в IndexedDB и работает после перезапуска Discord."
                                : "Any local image or animated GIF (PNG, GIF, WebP, JPEG, SVG). Saved in IndexedDB and persists across Discord restarts."}
                        </Paragraph>
                    </div>
                )}

                {current.iconMode === "guild" && (
                    <div className={cl("clanGuildBox")}>
                        <TextInput
                            aria-label="Search servers"
                            placeholder={ru ? "Поиск по вашим серверам..." : "Search your servers..."}
                            value={guildQuery}
                            disabled={busy}
                            onChange={setGuildQuery}
                        />
                        <div className={cl("clanGuildList")}>
                            {filteredGuilds.length === 0 ? (
                                <Paragraph size="xs" className={cl("description")}>
                                    {ru ? "Серверы не найдены." : "No servers found."}
                                </Paragraph>
                            ) : (
                                filteredGuilds.slice(0, 40).map(g => {
                                    const selected = current.iconMode === "guild" && current.guildId === g.id;
                                    const badgeSrc = g.guildBadge
                                        ? `https://${window.GLOBAL_ENV?.CDN_HOST || "cdn.discordapp.com"}/clan-badges/${g.id}/${g.guildBadge}.png?size=32`
                                        : g.iconUrl;
                                    return (
                                        <button
                                            key={g.id}
                                            type="button"
                                            disabled={busy}
                                            className={cl("clanGuildItem", selected && "clanGuildItemSelected")}
                                            onClick={() => update({
                                                iconMode: "guild",
                                                guildId: g.id,
                                                guildBadge: g.guildBadge ?? "",
                                                guildIconUrl: g.iconUrl ?? "",
                                                tag: g.guildTag ?? (current.tag || clampClanTagText(g.name.toUpperCase())),
                                                enabled: true
                                            })}
                                        >
                                            {badgeSrc ? (
                                                <img src={badgeSrc} alt="" className={cl("clanGuildAvatar")} />
                                            ) : (
                                                <span className={cl("clanGuildAvatarFallback")}>
                                                    {Array.from(g.name)[0]?.toUpperCase() || "?"}
                                                </span>
                                            )}
                                            <span className={cl("clanGuildName")}>{g.name}</span>
                                            {g.guildTag && (
                                                <span className={cl("clanGuildTagPill")}>{g.guildTag}</span>
                                            )}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
