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
import { ChannelRTCStore, GuildMemberStore, IconUtils, React, UserProfileStore, UserStore, VoiceStateStore } from "@webpack/common";

const CollectiblesCategoryStore = findStoreLazy("CollectiblesCategoryStore");
export let SortedVoiceStateStore: any = findStoreLazy("SortedVoiceStateStore");
export let SpeakingStore: any = findStoreLazy("SpeakingStore");

waitFor(filters.byStoreName("SortedVoiceStateStore"), m => {
    SortedVoiceStateStore = m;
});
waitFor(filters.byStoreName("SpeakingStore"), m => {
    SpeakingStore = m;
});

export const logger = new Logger("EditSelf");
export const DATASTORE_KEY = "EditSelf_Users";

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
    tag: UserTag;
    flags: OverrideFlags;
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
    tag: "",
    flags: OverrideFlags.None,
});

export const settings = definePluginSettings({})
    .withPrivateSettings<{
        users?: Record<string, Partial<UserOverride>>;
    }>();

let overridesCache: Record<string, Partial<UserOverride>> | null = null;
let dataVersion = 0;
let loadingOverrides: Promise<void> | undefined;
const dataListeners = new Set<() => void>();

function normalizeOverrides(raw: unknown): Record<string, Partial<UserOverride>> {
    const clean: Record<string, Partial<UserOverride>> = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return clean;
    }

    for (const [userId, override] of Object.entries(raw as Record<string, unknown>)) {
        if (override && typeof override === "object" && !Array.isArray(override) && Object.values(override).some(Boolean)) {
            clean[userId] = { ...(override as Partial<UserOverride>) };
        }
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
        CollectiblesCategoryStore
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
    if (Object.values(override).some(Boolean)) {
        next[userId] = {
            ...override,
            displayNameStyles: override.displayNameStyles
                ? {
                    ...override.displayNameStyles,
                    colors: Array.isArray(override.displayNameStyles.colors)
                        ? [...override.displayNameStyles.colors]
                        : []
                }
                : null
        };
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
