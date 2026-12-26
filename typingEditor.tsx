/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Button, Divider, Flex, FormSwitch, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { EmojiStore, GuildStore, React, TextInput, useEffect, useLayoutEffect, useMemo, useRef, useState } from "@webpack/common";

import { TypingEmojiSlot, TypingIndicatorOverride } from "./data";
import { getLocalImage, getTypingImageKind } from "./images";

const cl = classNameFactory("vc-editSelf-");

export interface TypingAnimationOption {
    id: number;
    label: string;
    labelRu: string;
    cssMod: string | null;
    native: boolean;
}

export const TYPING_ANIMATION_OPTIONS: TypingAnimationOption[] = [
    { id: 0, label: "None", labelRu: "Пусто", cssMod: null, native: true },
    { id: 1, label: "Pulse", labelRu: "Пульсация", cssMod: "typingAnim-pulse", native: true },
    { id: 2, label: "Ring", labelRu: "Кольцо", cssMod: "typingAnim-ring", native: true },
    { id: 3, label: "Wave", labelRu: "Волна", cssMod: "typingAnim-wave", native: true },
    { id: 101, label: "Bounce", labelRu: "Прыжок", cssMod: "typingAnim-bounce", native: false },
    { id: 102, label: "Spin", labelRu: "Вращение", cssMod: "typingAnim-spin", native: false },
    { id: 103, label: "Wobble", labelRu: "Покачивание", cssMod: "typingAnim-wobble", native: false },
];

export interface TypingSuggestionOption {
    id: number;
    labelEn: string;
    labelRu: string;
}

// Official Discord TypingSuggestion enum (module 76573 / 983391 / 887017)
export const TYPING_SUGGESTION_OPTIONS: TypingSuggestionOption[] = [
    { id: 0, labelEn: "is typing...", labelRu: "печатает..." },
    { id: 11, labelEn: "is thinking...", labelRu: "думает..." },
    { id: 1, labelEn: "is yapping...", labelRu: "болтает без умолку..." },
    { id: 2, labelEn: "is venting...", labelRu: "выливает накипевшее..." },
    { id: 3, labelEn: "is oversharing...", labelRu: "делится слишком личным..." },
    { id: 5, labelEn: "is babbling...", labelRu: "болтает обо всём подряд..." },
    { id: 6, labelEn: "is daydreaming...", labelRu: "витает в облаках..." },
    { id: 7, labelEn: "is meowing...", labelRu: "мяукает..." },
    { id: 8, labelEn: "is purring...", labelRu: "мурлычет..." },
    { id: 4, labelEn: "is barking...", labelRu: "лает..." },
    { id: 9, labelEn: "is chirping...", labelRu: "щебечет..." },
    { id: 12, labelEn: "is squeaking...", labelRu: "пищит…" },
    { id: 10, labelEn: "is keysmashing...", labelRu: "жмёт случайные клавиши..." },
];

const CUSTOM_PHRASE_SAMPLES_RU = [
    "сочиняет...",
    "колдует...",
    "готовит что-то...",
    "пишет шедевр...",
    "подбирает слова...",
    "взламывает чат...",
    "кодит...",
    "пропадает в мыслях..."
];

const CUSTOM_PHRASE_SAMPLES_EN = [
    "is composing...",
    "is casting a spell...",
    "is cooking...",
    "is writing a masterpiece...",
    "is choosing words...",
    "is hacking the chat...",
    "is coding...",
    "is lost in thought..."
];

const CURATED_UNICODE_EMOJIS = [
    "✨", "🔥", "⚡", "💫", "🌟", "💥", "💎", "👑",
    "❤️", "🩷", "💜", "💙", "🖤", "🤍", "❤️‍🔥", "💖",
    "😂", "😭", "😎", "😈", "👻", "💀", "🤡", "🥶",
    "🤯", "🤔", "🫠", "🥺", "😴", "🤩", "🫡", "👀",
    "🐱", "🐶", "🦊", "🐸", "🦋", "🐝", "🦄", "🐾",
    "🎮", "🎧", "🎵", "🎸", "🚀", "🛸", "🌙", "☄️",
    "⚔️", "🛡️", "🪄", "🔮", "🎲", "🏆", "💻", "⌨️",
    "🌸", "🌺", "🍀", "🍄", "☕", "🍕", "🍓", "🍒"
];

const DEFAULT_STARTER_EMOJIS: [TypingEmojiSlot, TypingEmojiSlot, TypingEmojiSlot] = [
    { name: "✨" },
    { name: "🔥" },
    { name: "⚡" }
];

export interface DiscordTypingEmojiEntry {
    id?: string;
    name: string;
    animated?: boolean;
    editSelfImageUrl?: string;
    editSelfLocalSlot?: 0 | 1 | 2;
    editSelfUserId?: string;
}

export interface DiscordTypingIndicatorConfig {
    emojis: DiscordTypingEmojiEntry[];
    animation: number;
    typingSuggestion: number;
    editSelfOverride?: boolean;
    editSelfCustomText?: string;
}

const typingConfigCache = new WeakMap<TypingIndicatorOverride, {
    userId?: string;
    config: DiscordTypingIndicatorConfig;
}>();

function isRussianLocale(): boolean {
    return typeof navigator !== "undefined" && /^ru/i.test(navigator.language || "");
}

export function isTypingSlotFilled(slot?: TypingEmojiSlot | null): slot is TypingEmojiSlot {
    return Boolean(slot && (slot.id || slot.imageUrl || slot.localSlot !== undefined || slot.name));
}

export function isCustomImageSlot(slot?: TypingEmojiSlot | null): boolean {
    return Boolean(slot && (slot.localSlot !== undefined || slot.imageUrl));
}

export function getTypingEmojiCdnUrl(slot: TypingEmojiSlot, size = 48): string | undefined {
    if (!slot.id) return undefined;
    const cdn = window.GLOBAL_ENV?.CDN_HOST || "cdn.discordapp.com";
    const ext = slot.animated ? "gif" : "webp";
    return `https://${cdn}/emojis/${slot.id}.${ext}?size=${size}&quality=lossless`;
}

export function resolveTypingSlotImageUrl(
    slot: TypingEmojiSlot,
    size = 48,
    localSlotUrls?: readonly (string | undefined)[],
    userId?: string
): string | undefined {
    if (slot.localSlot !== undefined) {
        return localSlotUrls?.[slot.localSlot]
            ?? (userId ? getLocalImage(userId, getTypingImageKind(slot.localSlot)) : undefined);
    }
    if (slot.imageUrl) {
        return slot.imageUrl;
    }
    return getTypingEmojiCdnUrl(slot, size);
}

export function useTypingBlobUrls(
    blobs?: readonly [Blob | undefined, Blob | undefined, Blob | undefined]
): [string | undefined, string | undefined, string | undefined] {
    const b0 = blobs?.[0];
    const b1 = blobs?.[1];
    const b2 = blobs?.[2];
    const [urls, setUrls] = useState<[string | undefined, string | undefined, string | undefined]>([
        undefined,
        undefined,
        undefined
    ]);

    useLayoutEffect(() => {
        const u0 = b0 ? URL.createObjectURL(b0) : undefined;
        const u1 = b1 ? URL.createObjectURL(b1) : undefined;
        const u2 = b2 ? URL.createObjectURL(b2) : undefined;
        setUrls([u0, u1, u2]);
        return () => {
            if (u0) URL.revokeObjectURL(u0);
            if (u1) URL.revokeObjectURL(u1);
            if (u2) URL.revokeObjectURL(u2);
        };
    }, [b0, b1, b2]);

    return urls;
}

export function getTypingSuggestionPhrase(suggestion: number, ru = isRussianLocale()): string {
    const found = TYPING_SUGGESTION_OPTIONS.find(o => o.id === suggestion) ?? TYPING_SUGGESTION_OPTIONS[0];
    return ru ? found.labelRu : found.labelEn;
}

export function getEffectiveTypingPhrase(override?: TypingIndicatorOverride | null, ru = isRussianLocale()): string {
    const custom = override?.customText?.trim();
    if (custom) return custom;
    return getTypingSuggestionPhrase(override?.suggestion ?? 0, ru);
}

export function getTypingAnimationClass(animation: number): string | undefined {
    const opt = TYPING_ANIMATION_OPTIONS.find(o => o.id === animation);
    return opt?.cssMod ? cl(opt.cssMod) : undefined;
}

export function getChatTypingAnimationClass(
    config: DiscordTypingIndicatorConfig | null | undefined,
    nativeClass: string | undefined
): string | undefined {
    if (!config) return nativeClass;
    const anim = Number(config.animation ?? 0);
    if (anim === 0) return undefined;
    // Bonus EditSelf animations (101=Bounce, 102=Spin, 103=Wobble) always use our keyframes.
    if (anim >= 100) {
        return getTypingAnimationClass(anim);
    }
    // For native animations (1=Pulse, 2=Ring, 3=Wave), prefer Discord's native class when 3 emojis are present,
    // and fall back to our matching CSS animation when using 1-2 custom items.
    return nativeClass ?? getTypingAnimationClass(anim);
}

export function buildDiscordTypingConfig(
    override?: TypingIndicatorOverride | null,
    userId?: string
): DiscordTypingIndicatorConfig | null {
    if (!override?.enabled) {
        return null;
    }

    const cached = typingConfigCache.get(override);
    if (cached && cached.userId === userId) {
        return cached.config;
    }

    const emojis: DiscordTypingEmojiEntry[] = override.emojis
        .filter(isTypingSlotFilled)
        .map(slot => {
            if (slot.localSlot !== undefined) {
                return {
                    name: `local:${slot.localSlot}:${slot.name || "img"}`,
                    editSelfLocalSlot: slot.localSlot,
                    editSelfUserId: userId
                };
            }
            if (slot.imageUrl) {
                return {
                    name: `url:${slot.imageUrl}`,
                    editSelfImageUrl: slot.imageUrl
                };
            }
            if (slot.id) {
                return { id: slot.id, name: slot.name || "", animated: Boolean(slot.animated) };
            }
            return { name: slot.name };
        });

    const customText = override.customText?.trim();
    const config: DiscordTypingIndicatorConfig = {
        emojis,
        animation: override.animation ?? 0,
        typingSuggestion: override.suggestion ?? 0,
        editSelfOverride: true,
        ...(customText ? { editSelfCustomText: customText } : {})
    };
    typingConfigCache.set(override, { userId, config });
    return config;
}

export function fromDiscordTypingConfig(
    raw: { emojis?: Array<DiscordTypingEmojiEntry>; animation?: number; typingSuggestion?: number; } | null | undefined,
    existingCustomText = ""
): TypingIndicatorOverride | null {
    if (!raw) {
        return existingCustomText.trim()
            ? {
                enabled: true,
                emojis: [null, null, null],
                animation: 0,
                suggestion: 0,
                customText: existingCustomText.trim()
            }
            : null;
    }

    const rawEmojis = Array.isArray(raw.emojis) ? raw.emojis : [];
    const toSlot = (e?: DiscordTypingEmojiEntry): TypingEmojiSlot | null => {
        if (!e) return null;
        if (e.editSelfLocalSlot === 0 || e.editSelfLocalSlot === 1 || e.editSelfLocalSlot === 2) {
            return { name: e.name || `image-${e.editSelfLocalSlot + 1}`, localSlot: e.editSelfLocalSlot };
        }
        if (typeof e.editSelfImageUrl === "string" && /^https?:\/\//i.test(e.editSelfImageUrl)) {
            return { name: "image", imageUrl: e.editSelfImageUrl };
        }
        if (e.id) {
            return { id: String(e.id), name: e.name || "emoji", animated: Boolean(e.animated) };
        }
        if (e.name) {
            return { name: String(e.name) };
        }
        return null;
    };

    return {
        enabled: true,
        emojis: [toSlot(rawEmojis[0]), toSlot(rawEmojis[1]), toSlot(rawEmojis[2])],
        animation: typeof raw.animation === "number" ? raw.animation : 0,
        suggestion: typeof raw.typingSuggestion === "number" ? raw.typingSuggestion : 0,
        customText: existingCustomText.trim()
    };
}

export function TypingEmojiGraphic({
    slot,
    size = 16,
    className,
    localSlotUrls,
    userId
}: {
    slot: TypingEmojiSlot;
    size?: number;
    className?: string;
    localSlotUrls?: readonly (string | undefined)[];
    userId?: string;
}) {
    const imgUrl = resolveTypingSlotImageUrl(slot, Math.max(32, size * 2), localSlotUrls, userId);
    const customImg = isCustomImageSlot(slot);

    if (imgUrl) {
        const combinedClass = [className, customImg ? cl("typingCustomImg") : undefined].filter(Boolean).join(" ");
        return (
            <img
                src={imgUrl}
                alt={slot.name || "emoji"}
                className={combinedClass || undefined}
                style={{ width: size, height: size }}
                draggable={false}
            />
        );
    }
    if (customImg) {
        return (
            <span
                className={className}
                style={{ fontSize: Math.max(11, size - 2), lineHeight: 1 }}
            >
                🖼️
            </span>
        );
    }
    return (
        <span
            className={className}
            style={{ fontSize: Math.max(12, size - 1), lineHeight: 1 }}
        >
            {slot.name}
        </span>
    );
}

export function TypingIndicatorPreviewBar({
    displayName,
    typing,
    compact = false,
    localSlotUrls,
    userId
}: {
    displayName: string;
    typing: TypingIndicatorOverride | null;
    compact?: boolean;
    localSlotUrls?: readonly (string | undefined)[];
    userId?: string;
}) {
    const ru = isRussianLocale();
    const active = Boolean(typing?.enabled);
    const filled = typing ? typing.emojis.filter(isTypingSlotFilled) : [];
    const animClass = active && filled.length > 0
        ? getTypingAnimationClass(typing?.animation ?? 0)
        : undefined;
    const phrase = active
        ? getEffectiveTypingPhrase(typing, ru)
        : getTypingSuggestionPhrase(0, ru);

    return (
        <div className={cl("typingPreviewLine", compact && "typingPreviewLineCompact", !active && "typingPreviewMuted")}>
            {active && filled.length > 0 ? (
                <div className={cl("typingEmojiRow")} aria-hidden="true">
                    {filled.map((slot, idx) => (
                        <span
                            key={`${slot.localSlot ?? slot.imageUrl ?? slot.id ?? slot.name}-${idx}`}
                            className={cl("typingEmojiItem") + (animClass ? ` ${animClass}` : "")}
                            style={{ animationDelay: `${idx * 0.28}s` }}
                        >
                            <TypingEmojiGraphic
                                slot={slot}
                                size={compact ? 16 : 18}
                                className={cl("typingEmojiGlyph")}
                                localSlotUrls={localSlotUrls}
                                userId={userId}
                            />
                        </span>
                    ))}
                </div>
            ) : (
                <div className={cl("typingDefaultDots")} aria-hidden="true">
                    <span className={cl("typingDefaultDot")} />
                    <span className={cl("typingDefaultDot")} />
                    <span className={cl("typingDefaultDot")} />
                </div>
            )}
            <span className={cl("typingPreviewSentence")}>
                <strong className={cl("typingPreviewName")}>{displayName}</strong>
                {" "}
                <span>{phrase}</span>
            </span>
        </div>
    );
}

interface CustomServerEmojiEntry {
    id: string;
    name: string;
    animated: boolean;
    guildName: string;
}

function collectCustomServerEmojis(): CustomServerEmojiEntry[] {
    try {
        const result: CustomServerEmojiEntry[] = [];
        const seen = new Set<string>();
        const guilds = GuildStore?.getGuilds?.() ?? {};
        const guildEntries = Object.values(guilds) as Array<{ id: string; name: string; }>;

        for (const guild of guildEntries) {
            if (!guild?.id) continue;
            const list: any[] = (EmojiStore as any)?.getGuildEmoji?.(guild.id)
                ?? (EmojiStore as any)?.getUsableGuildEmoji?.(guild.id)
                ?? [];
            if (!Array.isArray(list)) continue;
            for (const emoji of list) {
                if (!emoji?.id || seen.has(emoji.id)) continue;
                seen.add(emoji.id);
                result.push({
                    id: String(emoji.id),
                    name: String(emoji.name || "emoji"),
                    animated: Boolean(emoji.animated),
                    guildName: String(guild.name || "Server")
                });
            }
        }
        return result;
    } catch {
        return [];
    }
}

function detectImageBadge(url?: string, isLocal?: boolean, ru = false): string | null {
    if (isLocal) {
        return ru ? "Файл с ПК (IndexedDB)" : "Local File (IndexedDB)";
    }
    if (!url || !/^https?:\/\//i.test(url)) return null;
    try {
        const parsed = new URL(url);
        const lower = (parsed.searchParams.get("format") || parsed.pathname).toLowerCase();
        if (lower.endsWith(".gif") || lower === "gif") return "GIF";
        if (lower.endsWith(".apng") || lower === "apng") return "APNG";
        if (lower.endsWith(".webp") || lower === "webp") return "WEBP";
        if (lower.endsWith(".png") || lower === "png") return "PNG";
        if (lower.endsWith(".svg") || lower === "svg") return "SVG";
        return "URL";
    } catch {
        return "URL";
    }
}

export function TypingEditor({
    userId,
    value,
    previewName,
    typingBlobs,
    busy,
    onSelectSlotFile,
    onClearSlotFile,
    onClearAllSlotFiles,
    onDuplicateSlotFileToAll,
    onChange
}: {
    userId: string;
    value: TypingIndicatorOverride | null;
    previewName: string;
    typingBlobs: [Blob | undefined, Blob | undefined, Blob | undefined];
    busy: boolean;
    onSelectSlotFile(slot: 0 | 1 | 2, file: File): Promise<boolean>;
    onClearSlotFile(slot: 0 | 1 | 2): void;
    onClearAllSlotFiles(): void;
    onDuplicateSlotFileToAll(fromSlot: 0 | 1 | 2): void;
    onChange(next: TypingIndicatorOverride | null): void;
}) {
    const ru = isRussianLocale();
    const [activeSlot, setActiveSlot] = useState<0 | 1 | 2>(0);
    const [pickerTab, setPickerTab] = useState<"unicode" | "custom" | "image">("unicode");
    const [emojiSearch, setEmojiSearch] = useState("");
    const [manualEmojiInput, setManualEmojiInput] = useState("");
    const [customUrlInput, setCustomUrlInput] = useState("");
    const [urlError, setUrlError] = useState<string>();
    const [imgPreviewFailed, setImgPreviewFailed] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const localSlotUrls = useTypingBlobUrls(typingBlobs);

    const current: TypingIndicatorOverride = value ?? {
        enabled: false,
        emojis: [null, null, null],
        animation: 3,
        suggestion: 0,
        customText: ""
    };

    const activeSlotValue = current.emojis[activeSlot];
    const activeSlotCustomSrc = activeSlotValue && isCustomImageSlot(activeSlotValue)
        ? resolveTypingSlotImageUrl(activeSlotValue, 64, localSlotUrls, userId)
        : undefined;

    useEffect(() => {
        setCustomUrlInput(activeSlotValue?.imageUrl ?? "");
        setUrlError(undefined);
        setImgPreviewFailed(false);
    }, [activeSlot, activeSlotValue?.imageUrl]);

    useEffect(() => {
        setImgPreviewFailed(false);
    }, [activeSlotCustomSrc]);

    const serverEmojis = useMemo(() => collectCustomServerEmojis(), []);

    const filteredServerEmojis = useMemo(() => {
        const q = emojiSearch.trim().toLowerCase();
        if (!q) return serverEmojis.slice(0, 72);
        return serverEmojis
            .filter(e => e.name.toLowerCase().includes(q) || e.guildName.toLowerCase().includes(q))
            .slice(0, 72);
    }, [serverEmojis, emojiSearch]);

    function update(patch: Partial<TypingIndicatorOverride>) {
        const next: TypingIndicatorOverride = {
            ...current,
            ...patch,
            emojis: patch.emojis
                ? [patch.emojis[0], patch.emojis[1], patch.emojis[2]]
                : [current.emojis[0], current.emojis[1], current.emojis[2]]
        };
        const hasAny = next.emojis.some(Boolean) || next.animation !== 0 || next.suggestion !== 0 || Boolean(next.customText.trim());
        if (!next.enabled && !hasAny) {
            onChange(null);
            return;
        }
        onChange(next);
    }

    function setSlotEmoji(slotIndex: 0 | 1 | 2, emoji: TypingEmojiSlot | null, autoAdvance = false) {
        const prevSlot = current.emojis[slotIndex];
        const nextEmojis: [TypingEmojiSlot | null, TypingEmojiSlot | null, TypingEmojiSlot | null] = [
            current.emojis[0],
            current.emojis[1],
            current.emojis[2]
        ];
        nextEmojis[slotIndex] = emoji;

        // Clean up unused local file if slot previously pointed to one and no other slot references it.
        if (prevSlot?.localSlot !== undefined && emoji?.localSlot !== prevSlot.localSlot) {
            const stillUsed = nextEmojis.some(s => s?.localSlot === prevSlot.localSlot);
            if (!stillUsed) {
                onClearSlotFile(prevSlot.localSlot);
            }
        }

        update({
            enabled: true,
            emojis: nextEmojis
        });
        if (autoAdvance && emoji && slotIndex < 2) {
            setActiveSlot((slotIndex + 1) as 0 | 1 | 2);
        }
    }

    async function handleFilePicked(file: File) {
        setUrlError(undefined);
        const ok = await onSelectSlotFile(activeSlot, file);
        if (!ok) return;
        const cleanName = file.name ? file.name.slice(0, 48) : `image-${activeSlot + 1}`;
        setSlotEmoji(activeSlot, { name: cleanName, localSlot: activeSlot }, false);
    }

    function handleApplyUrlToSlot() {
        const trimmed = customUrlInput.trim();
        if (!trimmed) {
            setUrlError(ru ? "Вставьте ссылку на картинку или GIF." : "Paste an image or GIF URL first.");
            return;
        }
        if (!/^https?:\/\//i.test(trimmed)) {
            setUrlError(ru ? "Ссылка должна начинаться с http:// или https://." : "URL must start with http:// or https://.");
            return;
        }
        setUrlError(undefined);
        setImgPreviewFailed(false);
        setSlotEmoji(activeSlot, { name: "image", imageUrl: trimmed }, false);
    }

    function fillAllSlots(emoji: TypingEmojiSlot) {
        if (emoji.localSlot !== undefined) {
            onDuplicateSlotFileToAll(emoji.localSlot);
            update({
                enabled: true,
                emojis: [
                    { name: emoji.name, localSlot: 0 },
                    { name: emoji.name, localSlot: 1 },
                    { name: emoji.name, localSlot: 2 }
                ]
            });
            return;
        }
        onClearAllSlotFiles();
        update({
            enabled: true,
            emojis: [{ ...emoji }, { ...emoji }, { ...emoji }]
        });
    }

    function surpriseMe() {
        onClearAllSlotFiles();
        const pool: TypingEmojiSlot[] = [
            ...CURATED_UNICODE_EMOJIS.map(name => ({ name })),
            ...serverEmojis.slice(0, 40).map(e => ({ id: e.id, name: e.name, animated: e.animated }))
        ];
        const pick = () => pool[Math.floor(Math.random() * pool.length)];
        const animPool = TYPING_ANIMATION_OPTIONS.filter(a => a.id !== 0);
        const randomAnim = animPool[Math.floor(Math.random() * animPool.length)].id;
        const randomSug = TYPING_SUGGESTION_OPTIONS[Math.floor(Math.random() * TYPING_SUGGESTION_OPTIONS.length)].id;
        update({
            enabled: true,
            emojis: [pick(), pick(), pick()],
            animation: randomAnim,
            suggestion: randomSug,
            customText: ""
        });
    }

    const filledCount = current.emojis.filter(Boolean).length;
    const samplePhrases = ru ? CUSTOM_PHRASE_SAMPLES_RU : CUSTOM_PHRASE_SAMPLES_EN;
    const sampleAnimSlot = activeSlotValue ?? current.emojis.find(isTypingSlotFilled) ?? DEFAULT_STARTER_EMOJIS[0];
    const activeBadgeText = activeSlotValue && isCustomImageSlot(activeSlotValue)
        ? detectImageBadge(activeSlotValue.imageUrl, activeSlotValue.localSlot !== undefined, ru)
        : null;

    return (
        <div className={cl("typingEditor")}>
            <div className={cl("typingPreviewShell")}>
                <div className={cl("typingPreviewTop")}>
                    <Flex style={{ alignItems: "center", gap: "8px" }}>
                        <Span size="xs" weight="semibold" className={cl("livePreviewHeading")}>
                            {ru ? "ПРЕДПРОСМОТР" : "PREVIEW"}
                        </Span>
                        <span className={cl("typingBetaPill")}>{ru ? "БЕТА" : "BETA"}</span>
                    </Flex>
                    <Flex gap="6px">
                        <Button
                            variant="secondary"
                            size="small"
                            disabled={busy}
                            onClick={surpriseMe}
                        >
                            {ru ? "🎲 Удивите меня" : "🎲 Surprise Me"}
                        </Button>
                        {value && (
                            <Button
                                variant="secondary"
                                size="small"
                                disabled={busy}
                                onClick={() => {
                                    onClearAllSlotFiles();
                                    onChange(null);
                                }}
                            >
                                {ru ? "Сбросить" : "Reset"}
                            </Button>
                        )}
                    </Flex>
                </div>

                <div className={cl("typingChatMock")}>
                    <div className={cl("typingMockIndicatorRow")}>
                        <TypingIndicatorPreviewBar
                            displayName={previewName}
                            typing={current}
                            localSlotUrls={localSlotUrls}
                            userId={userId}
                        />
                    </div>
                    <div className={cl("typingMockInputBox")} aria-hidden="true">
                        <span className={cl("typingMockPlus")}>+</span>
                        <span className={cl("typingMockPlaceholder")}>
                            {ru ? `Написать @${previewName}` : `Message @${previewName}`}
                        </span>
                    </div>
                </div>
            </div>

            <FormSwitch
                title={ru ? "Включить кастомный индикатор набора текста" : "Enable custom typing indicator"}
                description={ru
                    ? "Показывает ваши 3 эмодзи или картинки/GIF с анимацией и кастомный текст, когда вы печатаете в любом чате или ЛС, а также разблокирует меню «Индикатор набора текста БЕТА» в настройках Discord."
                    : "Shows your 3 animated emojis or custom images/GIFs and phrase whenever you type in any channel or DM, and locally unlocks Discord's Beta Typing Indicator settings without Nitro."}
                disabled={busy}
                value={current.enabled}
                onChange={enabled => {
                    const shouldSeed = enabled && filledCount === 0 && !current.customText.trim();
                    update({
                        enabled,
                        ...(shouldSeed ? { emojis: [...DEFAULT_STARTER_EMOJIS] as [TypingEmojiSlot, TypingEmojiSlot, TypingEmojiSlot], animation: 3 } : {})
                    });
                }}
                hideBorder
            />

            <Divider />

            <section className={cl("section")}>
                <Flex style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Heading>{ru ? "Эмодзи / Картинки (3 слота вместо точек)" : "Emojis / Images (3 slots replacing dots)"}</Heading>
                    {filledCount > 0 && (
                        <Button
                            variant="secondary"
                            size="small"
                            disabled={busy}
                            onClick={() => {
                                onClearAllSlotFiles();
                                update({ emojis: [null, null, null] });
                            }}
                        >
                            {ru ? "Очистить слоты" : "Clear Slots"}
                        </Button>
                    )}
                </Flex>
                <Paragraph size="xs" className={cl("description")}>
                    {ru
                        ? "Выберите слот #1, #2 или #3, затем выберите эмодзи или загрузите своё фото / GIF с ПК или по ссылке. Если все слоты пустые, отображаются стандартные 3 точки."
                        : "Select slot #1, #2, or #3, then choose an emoji or upload your own photo/GIF from PC or URL. Leave all slots empty to keep Discord's 3 dots."}
                </Paragraph>

                <div className={cl("typingSlotsRow")}>
                    {([0, 1, 2] as const).map(idx => {
                        const slot = current.emojis[idx];
                        const isSelected = activeSlot === idx;
                        return (
                            <div key={idx} className={cl("typingSlotWrap")}>
                                <button
                                    type="button"
                                    disabled={busy}
                                    className={cl("typingSlotBtn", isSelected && "typingSlotBtnActive")}
                                    onClick={() => setActiveSlot(idx)}
                                    title={ru ? `Слот #${idx + 1}` : `Slot #${idx + 1}`}
                                >
                                    {slot ? (
                                        <TypingEmojiGraphic
                                            slot={slot}
                                            size={26}
                                            className={cl("typingSlotGraphic")}
                                            localSlotUrls={localSlotUrls}
                                            userId={userId}
                                        />
                                    ) : (
                                        <span className={cl("typingSlotEmpty")}>+</span>
                                    )}
                                    <span className={cl("typingSlotIndex")}>#{idx + 1}</span>
                                </button>
                                {slot && (
                                    <button
                                        type="button"
                                        disabled={busy}
                                        className={cl("typingSlotClear")}
                                        title={ru ? "Убрать из слота" : "Clear slot"}
                                        onClick={() => setSlotEmoji(idx, null, false)}
                                    >
                                        ×
                                    </button>
                                )}
                            </div>
                        );
                    })}

                    {activeSlotValue && (
                        <Button
                            variant="secondary"
                            size="small"
                            disabled={busy}
                            onClick={() => fillAllSlots(activeSlotValue)}
                        >
                            {ru ? "Во все 3 слота" : "Fill All 3"}
                        </Button>
                    )}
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
                            void handleFilePicked(file);
                        }
                    }}
                />

                <div className={cl("typingPickerPanel")}>
                    <div className={cl("typingPickerTabs")}>
                        <button
                            type="button"
                            disabled={busy}
                            className={cl("clanModeBtn", pickerTab === "unicode" && "clanModeBtnActive")}
                            onClick={() => setPickerTab("unicode")}
                        >
                            {ru ? "Стандартные эмодзи" : "Standard Emojis"}
                        </button>
                        <button
                            type="button"
                            disabled={busy}
                            className={cl("clanModeBtn", pickerTab === "custom" && "clanModeBtnActive")}
                            onClick={() => setPickerTab("custom")}
                        >
                            {ru ? `Эмодзи серверов (${serverEmojis.length})` : `Server Emojis (${serverEmojis.length})`}
                        </button>
                        <button
                            type="button"
                            disabled={busy}
                            className={cl("clanModeBtn", pickerTab === "image" && "clanModeBtnActive")}
                            onClick={() => setPickerTab("image")}
                        >
                            {ru ? "Своё изображение (Файл / URL)" : "Custom Image (File / URL)"}
                        </button>
                    </div>

                    {pickerTab === "unicode" && (
                        <>
                            <div className={cl("inputRow")}>
                                <TextInput
                                    aria-label="Custom unicode emoji"
                                    placeholder={ru ? `Вставьте любой эмодзи в слот #${activeSlot + 1}...` : `Paste any emoji for slot #${activeSlot + 1}...`}
                                    value={manualEmojiInput}
                                    disabled={busy}
                                    onChange={setManualEmojiInput}
                                />
                                <Button
                                    variant="secondary"
                                    size="small"
                                    disabled={busy || !manualEmojiInput.trim()}
                                    onClick={() => {
                                        const text = manualEmojiInput.trim();
                                        if (!text) return;
                                        setSlotEmoji(activeSlot, { name: Array.from(text).slice(0, 8).join("") }, true);
                                        setManualEmojiInput("");
                                    }}
                                >
                                    {ru ? "Поставить" : "Set"}
                                </Button>
                            </div>
                            <div className={cl("typingEmojiGrid")}>
                                {CURATED_UNICODE_EMOJIS.map(emoji => {
                                    const activeHere = activeSlotValue?.name === emoji
                                        && !activeSlotValue?.id
                                        && !activeSlotValue?.imageUrl
                                        && activeSlotValue?.localSlot === undefined;
                                    return (
                                        <button
                                            key={emoji}
                                            type="button"
                                            disabled={busy}
                                            className={cl("typingEmojiPickBtn", activeHere && "typingEmojiPickBtnActive")}
                                            onClick={() => setSlotEmoji(activeSlot, { name: emoji }, true)}
                                            title={emoji}
                                        >
                                            {emoji}
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    )}

                    {pickerTab === "custom" && (
                        <>
                            <TextInput
                                aria-label="Search server emojis"
                                placeholder={ru ? "Поиск по названию эмодзи или сервера..." : "Search custom emojis by name or server..."}
                                value={emojiSearch}
                                disabled={busy}
                                onChange={setEmojiSearch}
                            />
                            {filteredServerEmojis.length === 0 ? (
                                <Paragraph size="xs" className={cl("description")}>
                                    {ru ? "Серверные эмодзи не найдены." : "No matching server emojis found."}
                                </Paragraph>
                            ) : (
                                <div className={cl("typingEmojiGrid")}>
                                    {filteredServerEmojis.map(emoji => {
                                        const slot: TypingEmojiSlot = {
                                            id: emoji.id,
                                            name: emoji.name,
                                            animated: emoji.animated
                                        };
                                        const activeHere = activeSlotValue?.id === emoji.id;
                                        return (
                                            <button
                                                key={emoji.id}
                                                type="button"
                                                disabled={busy}
                                                className={cl("typingEmojiPickBtn", activeHere && "typingEmojiPickBtnActive")}
                                                onClick={() => setSlotEmoji(activeSlot, slot, true)}
                                                title={`:${emoji.name}: (${emoji.guildName})`}
                                            >
                                                <TypingEmojiGraphic slot={slot} size={22} className={cl("typingEmojiGlyph")} />
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}

                    {pickerTab === "image" && (
                        <div className={cl("typingImageSourceBox")}>
                            <div className={cl("typingImageSlotHeader")}>
                                <div className={cl("typingImageSlotThumbWrap")}>
                                    {activeSlotCustomSrc && !imgPreviewFailed ? (
                                        <img
                                            key={activeSlotCustomSrc}
                                            src={activeSlotCustomSrc}
                                            alt=""
                                            className={cl("typingImageSlotThumb")}
                                            onError={() => setImgPreviewFailed(true)}
                                        />
                                    ) : (
                                        <div className={cl("typingImageSlotPlaceholder")}>
                                            #{activeSlot + 1}
                                        </div>
                                    )}
                                </div>

                                <div className={cl("typingImageSlotMeta")}>
                                    <Flex style={{ alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                        <Span size="sm" weight="semibold">
                                            {ru ? `Своё фото / GIF для слота #${activeSlot + 1}` : `Custom Photo / GIF for Slot #${activeSlot + 1}`}
                                        </Span>
                                        {activeBadgeText && (
                                            <span className={cl("formatChip")}>{activeBadgeText}</span>
                                        )}
                                    </Flex>
                                    <Paragraph size="xs" className={cl("description")}>
                                        {ru
                                            ? "Поддерживаются PNG, анимированные GIF, WebP, APNG, JPEG и SVG. Локальные файлы сохраняются в IndexedDB и не сбрасываются после перезапуска."
                                            : "Supports PNG, animated GIF, WebP, APNG, JPEG, and SVG. Local files persist in IndexedDB across restarts."}
                                    </Paragraph>
                                    <Flex gap="8px" style={{ flexWrap: "wrap" }}>
                                        <Button
                                            variant="primary"
                                            size="small"
                                            disabled={busy}
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            {ru ? "Загрузить с ПК" : "Upload from PC"}
                                        </Button>
                                        {activeSlotValue && isCustomImageSlot(activeSlotValue) && (
                                            <Button
                                                variant="secondary"
                                                size="small"
                                                disabled={busy}
                                                onClick={() => setSlotEmoji(activeSlot, null, false)}
                                            >
                                                {ru ? "Убрать из слота" : "Remove from Slot"}
                                            </Button>
                                        )}
                                    </Flex>
                                </div>
                            </div>

                            <div className={cl("typingImageUrlSection")}>
                                <Span size="xs" weight="semibold">
                                    {ru ? `Прямая ссылка (URL) в слот #${activeSlot + 1}` : `Direct Image / GIF URL for Slot #${activeSlot + 1}`}
                                </Span>
                                <div className={cl("inputRow")}>
                                    <TextInput
                                        aria-label="Custom typing slot image URL"
                                        placeholder="https://example.com/icon.gif (.gif, .png, .webp, .apng)"
                                        value={customUrlInput}
                                        disabled={busy}
                                        onChange={val => {
                                            setCustomUrlInput(val);
                                            setUrlError(undefined);
                                        }}
                                    />
                                    <Button
                                        variant="secondary"
                                        size="small"
                                        disabled={busy || !customUrlInput.trim()}
                                        onClick={handleApplyUrlToSlot}
                                    >
                                        {ru ? "Применить в слот" : "Apply to Slot"}
                                    </Button>
                                </div>
                                {urlError && (
                                    <Paragraph size="xs" className={cl("urlErrorText")}>
                                        {urlError}
                                    </Paragraph>
                                )}
                                {imgPreviewFailed && activeSlotValue?.imageUrl && (
                                    <Paragraph size="xs" className={cl("urlErrorText")}>
                                        {ru
                                            ? "Не удалось загрузить превью по этой ссылке. Убедитесь, что ссылка ведёт напрямую на картинку или GIF."
                                            : "Could not load preview from this URL. Make sure it points directly to an image or GIF."}
                                    </Paragraph>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </section>

            <Divider />

            <section className={cl("section")}>
                <Heading>{ru ? "Анимация движения эмодзи" : "Emoji Animation"}</Heading>
                <Paragraph size="xs" className={cl("description")}>
                    {ru
                        ? "Выберите официальную анимацию Discord (Пусто, Пульсация, Кольцо, Волна) или дополнительную локальную анимацию EditSelf — работает и для эмодзи, и для ваших фото/GIF."
                        : "Choose an official Discord animation (None, Pulse, Ring, Wave) or a bonus local EditSelf animation — works for both emojis and custom images/GIFs."}
                </Paragraph>

                <div className={cl("typingAnimGrid")}>
                    {TYPING_ANIMATION_OPTIONS.map(opt => {
                        const selected = current.animation === opt.id;
                        return (
                            <button
                                key={opt.id}
                                type="button"
                                disabled={busy}
                                className={cl("typingAnimCard", selected && "typingAnimCardSelected")}
                                onClick={() => update({ animation: opt.id, enabled: true })}
                            >
                                <span
                                    className={cl("typingAnimDemo") + (opt.cssMod ? ` ${cl(opt.cssMod)}` : "")}
                                >
                                    <TypingEmojiGraphic
                                        slot={sampleAnimSlot}
                                        size={18}
                                        className={cl("typingEmojiGlyph")}
                                        localSlotUrls={localSlotUrls}
                                        userId={userId}
                                    />
                                </span>
                                <span className={cl("typingAnimLabel")}>
                                    {ru ? opt.labelRu : opt.label}
                                </span>
                                {!opt.native && (
                                    <span className={cl("typingBonusTag")}>EditSelf</span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </section>

            <Divider />

            <section className={cl("section")}>
                <Heading>{ru ? "Текст при вводе" : "Typing Text"}</Heading>
                <Paragraph size="xs" className={cl("description")}>
                    {ru
                        ? "Выберите стандартную фразу Discord или введите абсолютно любой свой текст ниже."
                        : "Pick an official Discord typing phrase or enter any custom phrase below."}
                </Paragraph>

                <div className={cl("typingPhraseGrid")}>
                    {TYPING_SUGGESTION_OPTIONS.map(opt => {
                        const selected = !current.customText.trim() && current.suggestion === opt.id;
                        return (
                            <button
                                key={opt.id}
                                type="button"
                                disabled={busy}
                                className={cl("typingPhraseChip", selected && "typingPhraseChipSelected")}
                                onClick={() => update({ suggestion: opt.id, customText: "", enabled: true })}
                            >
                                {ru ? opt.labelRu : opt.labelEn}
                            </button>
                        );
                    })}
                </div>

                <div className={cl("typingCustomPhraseBox")}>
                    <Flex style={{ justifyContent: "space-between", alignItems: "center" }}>
                        <Span size="xs" weight="semibold">
                            {ru ? "Свой произвольный текст (после ника)" : "Custom Arbitrary Phrase (after your name)"}
                        </Span>
                        {current.customText.trim() && (
                            <Button
                                variant="secondary"
                                size="small"
                                disabled={busy}
                                onClick={() => update({ customText: "" })}
                            >
                                {ru ? "Очистить" : "Clear"}
                            </Button>
                        )}
                    </Flex>
                    <TextInput
                        aria-label="Custom typing phrase"
                        placeholder={ru ? "Например: колдует..., сочиняет шедевр..., пишет код..." : "e.g. is casting a spell..., is cooking..., is coding..."}
                        value={current.customText}
                        disabled={busy}
                        onChange={val => update({ customText: val.slice(0, 80), enabled: val.trim() ? true : current.enabled })}
                    />
                    <div className={cl("themePresetsRow")}>
                        {samplePhrases.map(phrase => (
                            <button
                                key={phrase}
                                type="button"
                                disabled={busy}
                                className={cl("themePresetChip")}
                                onClick={() => update({ customText: phrase, enabled: true })}
                            >
                                <span>{phrase}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
}
