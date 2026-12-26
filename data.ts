/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { isPluginEnabled } from "@api/PluginManager";
import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import { AvatarDecorationData } from "@vencord/discord-types";
import { filters, findStoreLazy, waitFor } from "@webpack";
import { ChannelRTCStore, EmojiStore, GuildMemberStore, IconUtils, React, TypingStore, UserProfileStore, UserStore, VoiceStateStore } from "@webpack/common";

export { EmojiStore, TypingStore };

const CollectiblesCategoryStore = findStoreLazy("CollectiblesCategoryStore");
export let SortedVoiceStateStore: any = findStoreLazy("SortedVoiceStateStore");
export let SpeakingStore: any = findStoreLazy("SpeakingStore");
export let PresenceStore: any = findStoreLazy("PresenceStore");
export let SelfPresenceStore: any = findStoreLazy("SelfPresenceStore");
export let BadgeDirectoryStore: any = findStoreLazy("BadgeDirectoryStore");

waitFor(filters.byStoreName("SortedVoiceStateStore"), m => {
    SortedVoiceStateStore = m;
});
waitFor(filters.byStoreName("SpeakingStore"), m => {
    SpeakingStore = m;
});
waitFor(filters.byStoreName("PresenceStore"), m => {
    PresenceStore = m;
});
waitFor(filters.byStoreName("SelfPresenceStore"), m => {
    SelfPresenceStore = m;
});
waitFor(filters.byStoreName("BadgeDirectoryStore"), m => {
    BadgeDirectoryStore = m;
});

export const logger = new Logger("EditSelf");
export const DATASTORE_KEY = "EditSelf_Users";
export const PRESETS_DATASTORE_KEY = "EditSelf_Presets";

export const enum OverrideFlags {
    None = 0,
    PreferServerNicks = 1 << 0,
    DisableNicks = 1 << 1,
    KeepServerAvatar = 1 << 2,
    DisableServerAvatars = 1 << 3,
    KeepServerBanner = 1 << 4,
    DisableServerBanners = 1 << 5,
    OverrideRoleColor = 1 << 6,
    UseDefaultAvatar = 1 << 7,
}

export type UserTag = "" | "BOT" | "OFFICIAL" | "SERVER" | "ORIGINAL_POSTER" | "NONE";

export interface ProfileFrameLayer {
    id: string;
    type?: string | number;
    order?: string | number;
    anchor?: string | number;
    responsive?: boolean;
    src?: string;
}

export interface ProfileFrameConfig {
    skuId: string;
    productSkuId?: string;
    label?: string;
    innerWidth?: number;
    overflowTop?: number;
    overflowBottom?: number;
    overflowHorizontal?: number;
    layers: ProfileFrameLayer[];
}

export interface CosmeticOverride {
    skuId: string;
    productSkuId?: string;
    name?: string;
    asset?: string;
    label?: string;
    palette?: string;
    previewUrl?: string;
    frameConfig?: ProfileFrameConfig;
}

export interface DisplayNameStyleOverride {
    fontId: number;
    effectId: number;
    colors: number[];
    overrideRoleColor?: boolean;
}

export interface DiscordDisplayNameStyles {
    fontId: number;
    effectId: number;
    font_id: number;
    effect_id: number;
    colors: number[];
}

export interface ProfileThemeOverride {
    enabled: boolean;
    primaryColor: number;
    accentColor: number;
}

export const PROGRESSIVE_EARNABLE_IDS = [
    "account_age",
    "streaming",
    "game_variety",
    "game_time",
    "gifting",
    "quest_completed"
] as const;

export type ProgressiveEarnableId = typeof PROGRESSIVE_EARNABLE_IDS[number];

export interface BadgesOverride {
    selected: string[];
    boostLevel: number;
    nitroLevel?: number;
    voidLevel?: number;
    earnableLevels?: Partial<Record<ProgressiveEarnableId, number>>;
    hideOriginal?: boolean;
}

export type CustomActivityType = 0 | 1 | 2 | 3 | 5;

export interface CustomActivityOverride {
    enabled: boolean;
    type: CustomActivityType;
    name: string;
    details: string;
    state: string;
    largeImage: string;
    largeText?: string;
    streamUrl?: string;
    showTimestamp: boolean;
    startTimestamp?: number;
}

export const ORIG_PRIMARY_GUILD = Symbol("EditSelf.origPrimaryGuild");

export function getOriginalPrimaryGuild(user: unknown): any {
    if (!user || typeof user !== "object") return null;
    if (ORIG_PRIMARY_GUILD in user) {
        return (user as any)[ORIG_PRIMARY_GUILD] ?? null;
    }
    return (user as any).primaryGuild ?? null;
}

export type ClanTagIconMode = "preset" | "url" | "file" | "guild" | "none";

export interface ClanTagOverride {
    enabled: boolean;
    tag: string;
    iconMode: ClanTagIconMode;
    presetIcon?: string;
    iconColor?: string;
    iconUrl?: string;
    guildId?: string;
    guildBadge?: string;
    guildIconUrl?: string;
}

export interface TypingEmojiSlot {
    id?: string;
    name: string;
    animated?: boolean;
    imageUrl?: string;
    localSlot?: 0 | 1 | 2;
}

export interface TypingIndicatorOverride {
    enabled: boolean;
    emojis: [TypingEmojiSlot | null, TypingEmojiSlot | null, TypingEmojiSlot | null];
    animation: number;
    suggestion: number;
    customText: string;
}

export interface CallBackgroundOverride {
    enabled: boolean;
    useProfileBanner: boolean;
    imageUrl: string;
    dim: number;
    blur: number;
}

export interface UserOverride {
    username: string;
    usernameColor: string;
    avatarUrl: string;
    bannerUrl: string;
    bannerColor: string;
    pronouns: string;
    decoration: string | CosmeticOverride;
    profileEffect: string | CosmeticOverride;
    nameplate: string | CosmeticOverride;
    profileFrame: string | CosmeticOverride;
    displayNameStyles: DisplayNameStyleOverride | null;
    profileTheme: ProfileThemeOverride | null;
    badges: BadgesOverride | null;
    activity: CustomActivityOverride | null;
    clanTag: ClanTagOverride | null;
    typingIndicator: TypingIndicatorOverride | null;
    callBackground: CallBackgroundOverride | null;
    tag: UserTag;
    flags: OverrideFlags;
}

export interface EditSelfPreset {
    id: string;
    name: string;
    createdAt: number;
    override: Partial<UserOverride>;
}

export const emptyOverride: UserOverride = Object.freeze({
    username: "",
    usernameColor: "",
    avatarUrl: "",
    bannerUrl: "",
    bannerColor: "",
    pronouns: "",
    decoration: "",
    profileEffect: "",
    nameplate: "",
    profileFrame: "",
    displayNameStyles: null,
    profileTheme: null,
    badges: null,
    activity: null,
    clanTag: null,
    typingIndicator: null,
    callBackground: null,
    tag: "",
    flags: OverrideFlags.None,
});

export const settings = definePluginSettings({})
    .withPrivateSettings<{
        users?: Record<string, Partial<UserOverride>>;
        presets?: EditSelfPreset[];
    }>();

let overridesCache: Record<string, Partial<UserOverride>> | null = null;
let presetsCache: EditSelfPreset[] | null = null;
let dataVersion = 0;
let loadingOverrides: Promise<void> | undefined;
let loadingPresets: Promise<void> | undefined;
const dataListeners = new Set<() => void>();

export function getEffectiveNitroLevel(badges?: BadgesOverride | null): number {
    if (!badges) return 0;
    if (typeof badges.nitroLevel === "number" && Number.isFinite(badges.nitroLevel) && badges.nitroLevel >= 1) {
        return Math.min(9, Math.floor(badges.nitroLevel));
    }
    if (Array.isArray(badges.selected) && badges.selected.includes("premium")) {
        return 1;
    }
    return 0;
}

export function hasCustomNitro(badges?: BadgesOverride | null): boolean {
    return getEffectiveNitroLevel(badges) >= 1;
}

export function hasCustomBadges(badges?: BadgesOverride | null): boolean {
    if (!badges) return false;
    const hasEarnableLevel = Boolean(
        badges.earnableLevels
        && Object.values(badges.earnableLevels).some(lvl => typeof lvl === "number" && lvl >= 1)
    );
    return Boolean(
        (Array.isArray(badges.selected) && badges.selected.length > 0)
        || (typeof badges.boostLevel === "number" && badges.boostLevel >= 1 && badges.boostLevel <= 9)
        || getEffectiveNitroLevel(badges) >= 1
        || (typeof badges.voidLevel === "number" && badges.voidLevel >= 1 && badges.voidLevel <= 10)
        || hasEarnableLevel
        || badges.hideOriginal
    );
}

export function hasCustomProfileTheme(theme?: ProfileThemeOverride | null): boolean {
    return Boolean(
        theme?.enabled
        && typeof theme.primaryColor === "number"
        && !Number.isNaN(theme.primaryColor)
        && typeof theme.accentColor === "number"
        && !Number.isNaN(theme.accentColor)
    );
}

export function hasCustomActivity(activity?: CustomActivityOverride | null): boolean {
    return Boolean(activity?.enabled);
}

export function hasCustomClanTag(clanTag?: ClanTagOverride | null): boolean {
    return Boolean(clanTag?.enabled && typeof clanTag.tag === "string" && clanTag.tag.trim().length > 0);
}

export function hasCustomTypingIndicator(typing?: TypingIndicatorOverride | null): boolean {
    return Boolean(typing?.enabled);
}

export function hasCustomCallBackground(callBg?: CallBackgroundOverride | null): boolean {
    return Boolean(callBg?.enabled);
}

const progressiveIdSet = new Set<string>(PROGRESSIVE_EARNABLE_IDS);

function normalizeBadges(raw: unknown): BadgesOverride | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }
    const obj = raw as Partial<BadgesOverride>;
    const rawSelected = Array.isArray(obj.selected)
        ? Array.from(new Set(obj.selected.filter((id): id is string => typeof id === "string" && id.trim().length > 0)))
        : [];
    const hadLegacyPremium = rawSelected.includes("premium");

    const earnableLevels: Partial<Record<ProgressiveEarnableId, number>> = {};
    if (obj.earnableLevels && typeof obj.earnableLevels === "object" && !Array.isArray(obj.earnableLevels)) {
        for (const key of PROGRESSIVE_EARNABLE_IDS) {
            const val = (obj.earnableLevels as Record<string, unknown>)[key];
            if (typeof val === "number" && Number.isFinite(val) && val >= 1) {
                earnableLevels[key] = Math.min(10, Math.floor(val));
            }
        }
    }

    // Migrate any legacy boolean toggle of progressive badges in `selected` to tier 1 and strip third-party dir:* entries.
    const selected: string[] = [];
    for (const id of rawSelected) {
        if (id === "premium" || id.startsWith("dir:") || id.startsWith("orbs_upgrader_")) continue;
        if (progressiveIdSet.has(id)) {
            const progId = id as ProgressiveEarnableId;
            if (!earnableLevels[progId]) {
                earnableLevels[progId] = 1;
            }
            continue;
        }
        selected.push(id);
    }

    const rawBoost = typeof obj.boostLevel === "number" && Number.isFinite(obj.boostLevel)
        ? Math.max(0, Math.min(9, Math.floor(obj.boostLevel)))
        : 0;
    const voidLevel = typeof obj.voidLevel === "number" && Number.isFinite(obj.voidLevel)
        ? Math.max(0, Math.min(10, Math.floor(obj.voidLevel)))
        : 0;
    let nitroLevel = typeof obj.nitroLevel === "number" && Number.isFinite(obj.nitroLevel)
        ? Math.max(0, Math.min(9, Math.floor(obj.nitroLevel)))
        : 0;
    if (nitroLevel === 0 && hadLegacyPremium) {
        nitroLevel = 1;
    }
    const hideOriginal = Boolean(obj.hideOriginal);
    const hasEarnable = Object.keys(earnableLevels).length > 0;
    if (!selected.length && rawBoost === 0 && nitroLevel === 0 && voidLevel === 0 && !hasEarnable && !hideOriginal) {
        return null;
    }
    return {
        selected,
        boostLevel: rawBoost,
        nitroLevel,
        ...(voidLevel > 0 ? { voidLevel } : {}),
        ...(hasEarnable ? { earnableLevels } : {}),
        hideOriginal
    };
}

function normalizeProfileTheme(raw: unknown): ProfileThemeOverride | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }
    const obj = raw as Partial<ProfileThemeOverride>;
    const primaryColor = typeof obj.primaryColor === "number" && Number.isFinite(obj.primaryColor)
        ? Math.max(0, Math.min(0xffffff, Math.floor(obj.primaryColor)))
        : 0x5865f2;
    const accentColor = typeof obj.accentColor === "number" && Number.isFinite(obj.accentColor)
        ? Math.max(0, Math.min(0xffffff, Math.floor(obj.accentColor)))
        : 0xeb459e;
    const enabled = Boolean(obj.enabled);
    if (!enabled) {
        return null;
    }
    return {
        enabled,
        primaryColor,
        accentColor
    };
}

const validActivityTypes = new Set<number>([0, 1, 2, 3, 5]);

function normalizeActivity(raw: unknown): CustomActivityOverride | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }
    const obj = raw as Partial<CustomActivityOverride>;
    const enabled = Boolean(obj.enabled);
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    const details = typeof obj.details === "string" ? obj.details.trim() : "";
    const state = typeof obj.state === "string" ? obj.state.trim() : "";
    const largeImage = typeof obj.largeImage === "string" ? obj.largeImage.trim() : "";
    const largeText = typeof obj.largeText === "string" ? obj.largeText.trim() : "";
    const streamUrl = typeof obj.streamUrl === "string" ? obj.streamUrl.trim() : "";
    const showTimestamp = Boolean(obj.showTimestamp);
    const type: CustomActivityType = validActivityTypes.has(Number(obj.type))
        ? (Number(obj.type) as CustomActivityType)
        : 0;
    const startTimestamp = typeof obj.startTimestamp === "number" && Number.isFinite(obj.startTimestamp) && obj.startTimestamp > 0
        ? Math.floor(obj.startTimestamp)
        : undefined;

    if (!enabled && !name && !details && !state && !largeImage && !largeText && !streamUrl && !showTimestamp) {
        return null;
    }

    return {
        enabled,
        type,
        name,
        details,
        state,
        largeImage,
        largeText: largeText || undefined,
        streamUrl: streamUrl || undefined,
        showTimestamp,
        startTimestamp
    };
}

const validClanIconModes = new Set<string>(["preset", "url", "file", "guild", "none"]);

function normalizeClanTag(raw: unknown): ClanTagOverride | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }
    const obj = raw as Partial<ClanTagOverride>;
    const enabled = Boolean(obj.enabled);
    const tag = typeof obj.tag === "string"
        ? Array.from(obj.tag.replace(/[\r\n\t]+/g, "").trim()).slice(0, 4).join("")
        : "";
    const iconMode: ClanTagIconMode = typeof obj.iconMode === "string" && validClanIconModes.has(obj.iconMode)
        ? (obj.iconMode as ClanTagIconMode)
        : "preset";
    const presetIcon = typeof obj.presetIcon === "string" && obj.presetIcon.trim() ? obj.presetIcon.trim() : "crown";
    const iconColor = typeof obj.iconColor === "string" && obj.iconColor.trim() ? obj.iconColor.trim() : undefined;
    const iconUrl = typeof obj.iconUrl === "string" && obj.iconUrl.trim() ? obj.iconUrl.trim() : undefined;
    const guildId = typeof obj.guildId === "string" && obj.guildId.trim() ? obj.guildId.trim() : undefined;
    const guildBadge = typeof obj.guildBadge === "string" && obj.guildBadge.trim() ? obj.guildBadge.trim() : undefined;
    const guildIconUrl = typeof obj.guildIconUrl === "string" && obj.guildIconUrl.trim() ? obj.guildIconUrl.trim() : undefined;

    if (!enabled && !tag) {
        return null;
    }

    return {
        enabled,
        tag,
        iconMode,
        ...(presetIcon ? { presetIcon } : {}),
        ...(iconColor ? { iconColor } : {}),
        ...(iconUrl ? { iconUrl } : {}),
        ...(guildId ? { guildId } : {}),
        ...(guildBadge ? { guildBadge } : {}),
        ...(guildIconUrl ? { guildIconUrl } : {})
    };
}

const validTypingAnimations = new Set<number>([0, 1, 2, 3, 101, 102, 103]);

function normalizeTypingEmojiSlot(raw: unknown): TypingEmojiSlot | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }
    const obj = raw as Partial<TypingEmojiSlot>;
    const localSlot = (obj.localSlot === 0 || obj.localSlot === 1 || obj.localSlot === 2)
        ? obj.localSlot
        : undefined;
    const rawUrl = typeof obj.imageUrl === "string" ? obj.imageUrl.trim() : "";
    const imageUrl = rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : undefined;
    const id = typeof obj.id === "string" && /^\d{15,22}$/.test(obj.id.trim()) ? obj.id.trim() : undefined;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";

    if (localSlot !== undefined) {
        return {
            name: name ? name.slice(0, 48) : `image-${localSlot + 1}`,
            localSlot
        };
    }
    if (imageUrl) {
        return {
            name: name ? name.slice(0, 48) : "image",
            imageUrl
        };
    }
    if (!id && !name) {
        return null;
    }
    return {
        ...(id ? { id } : {}),
        name: id ? (name || "emoji") : Array.from(name).slice(0, 8).join(""),
        ...(obj.animated ? { animated: true } : {})
    };
}

export function normalizeTypingIndicator(raw: unknown): TypingIndicatorOverride | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }
    const obj = raw as Partial<TypingIndicatorOverride>;
    const enabled = Boolean(obj.enabled);
    const rawEmojis = Array.isArray(obj.emojis) ? obj.emojis : [];
    const emojis: [TypingEmojiSlot | null, TypingEmojiSlot | null, TypingEmojiSlot | null] = [
        normalizeTypingEmojiSlot(rawEmojis[0]),
        normalizeTypingEmojiSlot(rawEmojis[1]),
        normalizeTypingEmojiSlot(rawEmojis[2])
    ];
    const animNum = Number(obj.animation);
    const animation = Number.isFinite(animNum) && validTypingAnimations.has(Math.floor(animNum))
        ? Math.floor(animNum)
        : 0;
    const sugNum = Number(obj.suggestion);
    const suggestion = Number.isFinite(sugNum) && sugNum >= 0 && sugNum <= 12
        ? Math.floor(sugNum)
        : 0;
    const customText = typeof obj.customText === "string"
        ? obj.customText.replace(/[\r\n\t]+/g, " ").trim().slice(0, 80)
        : "";

    const hasAnyEmoji = emojis.some(Boolean);
    if (!enabled && !hasAnyEmoji && animation === 0 && suggestion === 0 && !customText) {
        return null;
    }

    return {
        enabled,
        emojis,
        animation,
        suggestion,
        customText
    };
}

export function normalizeCallBackground(raw: unknown): CallBackgroundOverride | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }
    const obj = raw as Partial<CallBackgroundOverride>;
    const enabled = Boolean(obj.enabled);
    const useProfileBanner = obj.useProfileBanner !== undefined ? Boolean(obj.useProfileBanner) : true;
    const rawUrl = typeof obj.imageUrl === "string" ? obj.imageUrl.trim() : "";
    const imageUrl = rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : "";
    const rawDim = Number(obj.dim);
    const dim = Number.isFinite(rawDim)
        ? Math.max(0, Math.min(85, Math.round(rawDim)))
        : 35;
    const rawBlur = Number(obj.blur);
    const blur = Number.isFinite(rawBlur)
        ? Math.max(0, Math.min(16, Math.round(rawBlur)))
        : 0;

    if (!enabled && !imageUrl && useProfileBanner && dim === 35 && blur === 0) {
        return null;
    }

    return {
        enabled,
        useProfileBanner,
        imageUrl,
        dim,
        blur
    };
}

export function sanitizeOverride(raw: Partial<UserOverride>): Partial<UserOverride> | null {
    const clean: Partial<UserOverride> = {
        ...raw,
        displayNameStyles: raw.displayNameStyles
            ? {
                ...raw.displayNameStyles,
                colors: Array.isArray(raw.displayNameStyles.colors)
                    ? [...raw.displayNameStyles.colors]
                    : []
            }
            : null,
        profileTheme: normalizeProfileTheme(raw.profileTheme),
        badges: normalizeBadges(raw.badges),
        activity: normalizeActivity(raw.activity),
        clanTag: normalizeClanTag(raw.clanTag),
        typingIndicator: normalizeTypingIndicator(raw.typingIndicator),
        callBackground: normalizeCallBackground(raw.callBackground)
    };

    const hasAnyValue = Object.entries(clean).some(([key, value]) => {
        if (key === "flags") return Boolean(value);
        if (value == null || value === "") return false;
        return true;
    });

    return hasAnyValue ? clean : null;
}

function normalizeOverrides(raw: unknown): Record<string, Partial<UserOverride>> {
    const clean: Record<string, Partial<UserOverride>> = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return clean;
    }

    for (const [userId, override] of Object.entries(raw as Record<string, unknown>)) {
        if (override && typeof override === "object" && !Array.isArray(override)) {
            const sanitized = sanitizeOverride(override as Partial<UserOverride>);
            if (sanitized) {
                clean[userId] = sanitized;
            }
        }
    }
    return clean;
}

function normalizePresets(raw: unknown): EditSelfPreset[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const clean: EditSelfPreset[] = [];
    const seen = new Set<string>();
    for (const item of raw) {
        if (!item || typeof item !== "object" || Array.isArray(item)) continue;
        const p = item as Partial<EditSelfPreset>;
        const id = typeof p.id === "string" && p.id.trim() ? p.id.trim() : "";
        const name = typeof p.name === "string" && p.name.trim() ? p.name.trim() : "";
        if (!id || !name || seen.has(id)) continue;
        const sanitized = p.override && typeof p.override === "object"
            ? sanitizeOverride(p.override)
            : null;
        if (!sanitized) continue;
        seen.add(id);
        clean.push({
            id,
            name,
            createdAt: typeof p.createdAt === "number" && Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
            override: sanitized
        });
    }
    return clean;
}

function getOverridesCache(): Record<string, Partial<UserOverride>> {
    if (overridesCache !== null) {
        return overridesCache;
    }

    if (settings.pluginName) {
        overridesCache = normalizeOverrides(settings.plain?.users);
        return overridesCache;
    }

    return {};
}

function getPresetsCache(): EditSelfPreset[] {
    if (presetsCache !== null) {
        return presetsCache;
    }
    if (settings.pluginName) {
        presetsCache = normalizePresets(settings.plain?.presets);
        return presetsCache;
    }
    return [];
}

export function getDataVersion() {
    return dataVersion;
}

export function bumpDataVersion() {
    dataVersion++;
    dataListeners.forEach(listener => listener());
}

export function subscribeData(listener: () => void) {
    dataListeners.add(listener);
    return () => {
        dataListeners.delete(listener);
    };
}

export function refreshDiscordUI() {
    bumpDataVersion();

    const stores = [
        UserStore,
        UserProfileStore,
        GuildMemberStore,
        VoiceStateStore,
        ChannelRTCStore,
        SortedVoiceStateStore,
        CollectiblesCategoryStore,
        BadgeDirectoryStore,
        PresenceStore,
        SelfPresenceStore,
        TypingStore
    ];

    for (const store of stores) {
        try {
            store?.emitChange?.();
        } catch (error) {
            logger.error("Could not emit store update", error);
        }
    }
}

export function loadUserOverrides(force = false) {
    if (force) {
        loadingOverrides = undefined;
    }

    // Ensure synchronous bootstrap from settings once pluginName is initialized.
    getOverridesCache();

    return loadingOverrides ??= DataStore.get<Record<string, Partial<UserOverride>>>(DATASTORE_KEY)
        .then(async stored => {
            if (stored && typeof stored === "object" && !Array.isArray(stored)) {
                const clean = normalizeOverrides(stored);
                overridesCache = clean;
                if (settings.pluginName) {
                    settings.store.users = { ...clean };
                }
            } else {
                const fallback = settings.pluginName ? normalizeOverrides(settings.plain?.users) : {};
                overridesCache = fallback;
                if (Object.keys(fallback).length > 0) {
                    await DataStore.set(DATASTORE_KEY, fallback).catch(error =>
                        logger.error("Could not migrate user overrides to DataStore", error)
                    );
                }
            }
            bumpDataVersion();
        })
        .catch(error => {
            loadingOverrides = undefined;
            logger.error("Could not load user overrides from DataStore", error);
        });
}

export function loadPresets(force = false) {
    if (force) {
        loadingPresets = undefined;
    }

    getPresetsCache();

    return loadingPresets ??= DataStore.get<EditSelfPreset[]>(PRESETS_DATASTORE_KEY)
        .then(async stored => {
            if (Array.isArray(stored)) {
                const clean = normalizePresets(stored);
                presetsCache = clean;
                if (settings.pluginName) {
                    settings.store.presets = [...clean];
                }
            } else {
                const fallback = settings.pluginName ? normalizePresets(settings.plain?.presets) : [];
                presetsCache = fallback;
                if (fallback.length > 0) {
                    await DataStore.set(PRESETS_DATASTORE_KEY, fallback).catch(error =>
                        logger.error("Could not migrate presets to DataStore", error)
                    );
                }
            }
            bumpDataVersion();
        })
        .catch(error => {
            loadingPresets = undefined;
            logger.error("Could not load presets from DataStore", error);
        });
}

export function getPresets(): EditSelfPreset[] {
    return getPresetsCache();
}

export function usePresets(): EditSelfPreset[] {
    try {
        if (settings.pluginName) {
            settings.use(["presets"]);
        }
        React.useSyncExternalStore(subscribeData, getDataVersion);
        return getPresetsCache();
    } catch (error) {
        logger.error("Could not read presets", error);
        return [];
    }
}

export async function savePreset(name: string, override: UserOverride): Promise<EditSelfPreset> {
    await loadPresets();
    const trimmedName = name.trim();
    if (!trimmedName) {
        throw new Error("Enter a name for the preset.");
    }
    const sanitized = sanitizeOverride(override);
    if (!sanitized) {
        throw new Error("Current look is empty. Customize at least one setting before saving a preset.");
    }

    const existing = [...getPresetsCache()];
    const sameNameIdx = existing.findIndex(p => p.name.toLowerCase() === trimmedName.toLowerCase());
    const entry: EditSelfPreset = {
        id: sameNameIdx >= 0 ? existing[sameNameIdx].id : `preset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: trimmedName,
        createdAt: Date.now(),
        override: sanitized
    };

    if (sameNameIdx >= 0) {
        existing[sameNameIdx] = entry;
    } else {
        existing.unshift(entry);
    }

    presetsCache = existing;
    if (settings.pluginName) {
        settings.store.presets = [...existing];
    }
    await DataStore.set(PRESETS_DATASTORE_KEY, existing);
    bumpDataVersion();
    return entry;
}

export async function deletePreset(id: string): Promise<void> {
    await loadPresets();
    const next = getPresetsCache().filter(p => p.id !== id);
    presetsCache = next;
    if (settings.pluginName) {
        settings.store.presets = [...next];
    }
    await DataStore.set(PRESETS_DATASTORE_KEY, next);
    bumpDataVersion();
}

export function getUserOverride(userId?: string) {
    if (!userId) {
        return emptyOverride;
    }
    const cache = getOverridesCache();
    return cache[userId] ?? (settings.pluginName ? settings.plain?.users?.[userId] : undefined) ?? emptyOverride;
}

export function useUserOverride(userId?: string) {
    try {
        if (settings.pluginName) {
            settings.use(["users"]);
        }
        React.useSyncExternalStore(subscribeData, getDataVersion);
        return getUserOverride(userId);
    } catch (error) {
        logger.error("Could not read user override", error);
        return emptyOverride;
    }
}

export async function saveUserOverride(userId: string, override: UserOverride) {
    await loadUserOverrides();

    const next = { ...getOverridesCache() };
    const sanitized = sanitizeOverride(override);
    if (sanitized) {
        next[userId] = sanitized;
    } else {
        delete next[userId];
    }

    overridesCache = next;
    if (settings.pluginName) {
        settings.store.users = { ...next };
    }
    await DataStore.set(DATASTORE_KEY, next);
    bumpDataVersion();
}

export const hasFlag = (field: OverrideFlags | undefined, flag: OverrideFlags) => Boolean((field ?? 0) & flag);

export function getNameColor(userId: string | undefined, roleColor?: string | null) {
    if (!isPluginEnabled("EditSelf")) {
        return;
    }

    const { usernameColor, flags } = getUserOverride(userId);
    if (usernameColor && (!roleColor || hasFlag(flags, OverrideFlags.OverrideRoleColor))) {
        return `#${usernameColor}`;
    }
}

export function getName(userId: string | undefined, nickname?: string | null) {
    const { username, flags } = getUserOverride(userId);
    if (hasFlag(flags, OverrideFlags.DisableNicks)) {
        return username || undefined;
    }

    if (hasFlag(flags, OverrideFlags.PreferServerNicks) && nickname) {
        return nickname;
    }
    return username || nickname || undefined;
}

const discordDisplayNameStylesCache = new WeakMap<DisplayNameStyleOverride, DiscordDisplayNameStyles>();

export function toDiscordDisplayNameStyles(style?: DisplayNameStyleOverride | null): DiscordDisplayNameStyles | null {
    if (!style || typeof style.fontId !== "number" || typeof style.effectId !== "number") {
        return null;
    }

    const cached = discordDisplayNameStylesCache.get(style);
    if (cached) {
        return cached;
    }

    const colors = Array.isArray(style.colors)
        ? style.colors.filter(c => typeof c === "number" && !Number.isNaN(c))
        : [];
    const safeColors = colors.length > 0 ? [...colors] : [0x5865f2];

    const normalized: DiscordDisplayNameStyles = {
        fontId: style.fontId,
        effectId: style.effectId,
        font_id: style.fontId,
        effect_id: style.effectId,
        colors: safeColors
    };
    discordDisplayNameStylesCache.set(style, normalized);
    return normalized;
}

export function getDecorationData(decoration: UserOverride["decoration"] | undefined): AvatarDecorationData | undefined {
    if (!decoration) {
        return;
    }

    if (typeof decoration === "string") {
        return { asset: decoration, skuId: "", expires_at: null };
    }

    if (!decoration.asset && !decoration.skuId) {
        return;
    }

    return {
        asset: decoration.asset ?? "",
        skuId: decoration.skuId,
        expires_at: null
    };
}

export function getDecorationUrl(decoration: UserOverride["decoration"] | undefined, size: number, canAnimate: boolean) {
    if (!decoration) {
        return;
    }

    try {
        // Older overrides only contain an asset hash and cannot be looked up by SKU.
        if (typeof decoration === "string") {
            const asset = encodeURIComponent(decoration);
            return `https://${window.GLOBAL_ENV.CDN_HOST}/avatar-decoration-presets/${asset}.png?size=${size}&passthrough=${canAnimate}`;
        }

        return IconUtils.getAvatarDecorationURL({
            avatarDecoration: { asset: decoration.asset ?? "", skuId: decoration.skuId, expires_at: null },
            size,
            canAnimate
        });
    } catch (error) {
        logger.error("Could not get decoration URL", error);
        return;
    }
}
