/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Button, Divider, Flex, FormSwitch, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { React, useMemo } from "@webpack/common";

import { BadgesOverride, getEffectiveNitroLevel, hasCustomBadges } from "./data";

const cl = classNameFactory("vc-editSelf-");

export interface DiscordBadgeDef {
    id: string;
    label: string;
    description: string;
    icon: string;
    iconSrc: string;
    directoryBadgeId: number | string;
    rarity?: number;
    link?: string;
    publicFlagBit?: number;
}

export interface BoostBadgeDef extends DiscordBadgeDef {
    level: number;
    shortLabel: string;
    months: number;
}

export interface NitroTenureBadgeDef extends DiscordBadgeDef {
    level: number;
    shortLabel: string;
    tierName: string;
    months: number;
    glowColor?: string;
}

const badgeCdn = (hash: string) => `https://cdn.discordapp.com/badge-icons/${hash}.png`;

export const NITRO_TENURE_BADGES: NitroTenureBadgeDef[] = [
    {
        level: 1,
        shortLabel: "Nitro",
        tierName: "Classic Nitro",
        months: 0,
        id: "premium",
        label: "Discord Nitro (Classic)",
        description: "Discord Nitro",
        icon: "2ba85e8026a8614b640c2837bcdfe21b",
        iconSrc: badgeCdn("2ba85e8026a8614b640c2837bcdfe21b"),
        directoryBadgeId: 1,
        rarity: 1,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 2,
        shortLabel: "1m",
        tierName: "Bronze (1 Month)",
        months: 1,
        id: "premium_tenure_1_month_v2",
        label: "Nitro Bronze (1 Month)",
        description: "Nitro Bronze (1 Month)",
        icon: "4f33c4a9c64ce221936bd256c356f91f",
        iconSrc: badgeCdn("4f33c4a9c64ce221936bd256c356f91f"),
        directoryBadgeId: 1,
        rarity: 1,
        glowColor: "#b54913",
        link: "https://discord.com/settings/premium"
    },
    {
        level: 3,
        shortLabel: "3m",
        tierName: "Silver (3 Months)",
        months: 3,
        id: "premium_tenure_3_month_v2",
        label: "Nitro Silver (3 Months)",
        description: "Nitro Silver (3 Months)",
        icon: "premium_tenure_3_month_v2",
        iconSrc: "https://discord.com/assets/9d4d362c62da3c985845.svg",
        directoryBadgeId: 1,
        rarity: 1,
        glowColor: "#9e9e9e",
        link: "https://discord.com/settings/premium"
    },
    {
        level: 4,
        shortLabel: "6m",
        tierName: "Gold (6 Months)",
        months: 6,
        id: "premium_tenure_6_month_v2",
        label: "Nitro Gold (6 Months)",
        description: "Nitro Gold (6 Months)",
        icon: "2895086c18d5531d499862e41d1155a6",
        iconSrc: badgeCdn("2895086c18d5531d499862e41d1155a6"),
        directoryBadgeId: 1,
        rarity: 2,
        glowColor: "#ffa813",
        link: "https://discord.com/settings/premium"
    },
    {
        level: 5,
        shortLabel: "1y",
        tierName: "Platinum (1 Year)",
        months: 12,
        id: "premium_tenure_12_month_v2",
        label: "Nitro Platinum (1 Year)",
        description: "Nitro Platinum (1 Year)",
        icon: "0334688279c8359120922938dcb1d6f8",
        iconSrc: badgeCdn("0334688279c8359120922938dcb1d6f8"),
        directoryBadgeId: 1,
        rarity: 2,
        glowColor: "#5eacc2",
        link: "https://discord.com/settings/premium"
    },
    {
        level: 6,
        shortLabel: "2y",
        tierName: "Diamond (2 Years)",
        months: 24,
        id: "premium_tenure_24_month_v2",
        label: "Nitro Diamond (2 Years)",
        description: "Nitro Diamond (2 Years)",
        icon: "0d61871f72bb9a33a7ae568c1fb4f20a",
        iconSrc: badgeCdn("0d61871f72bb9a33a7ae568c1fb4f20a"),
        directoryBadgeId: 1,
        rarity: 3,
        glowColor: "#6d5cf2",
        link: "https://discord.com/settings/premium"
    },
    {
        level: 7,
        shortLabel: "3y",
        tierName: "Emerald (3 Years)",
        months: 36,
        id: "premium_tenure_36_month_v2",
        label: "Nitro Emerald (3 Years)",
        description: "Nitro Emerald (3 Years)",
        icon: "11e2d339068b55d3a506cff34d3780f3",
        iconSrc: badgeCdn("11e2d339068b55d3a506cff34d3780f3"),
        directoryBadgeId: 1,
        rarity: 3,
        glowColor: "#32c102",
        link: "https://discord.com/settings/premium"
    },
    {
        level: 8,
        shortLabel: "5y",
        tierName: "Ruby (5 Years)",
        months: 60,
        id: "premium_tenure_60_month_v2",
        label: "Nitro Ruby (5 Years)",
        description: "Nitro Ruby (5 Years)",
        icon: "cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4",
        iconSrc: badgeCdn("cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4"),
        directoryBadgeId: 1,
        rarity: 5,
        glowColor: "#f29cc3",
        link: "https://discord.com/settings/premium"
    },
    {
        level: 9,
        shortLabel: "6y+",
        tierName: "Opal (6+ Years)",
        months: 72,
        id: "premium_tenure_72_month_v2",
        label: "Nitro Opal (6+ Years)",
        description: "Nitro Opal (6+ Years)",
        icon: "5b154df19c53dce2af92c9b61e6be5e2",
        iconSrc: badgeCdn("5b154df19c53dce2af92c9b61e6be5e2"),
        directoryBadgeId: 1,
        rarity: 5,
        glowColor: "#078292",
        link: "https://discord.com/settings/premium"
    }
];

export const STANDARD_BADGES: DiscordBadgeDef[] = [
    {
        id: "early_supporter",
        label: "Early Supporter",
        description: "Early Supporter",
        icon: "7060786766c9c840eb3019e725d2b358",
        iconSrc: badgeCdn("7060786766c9c840eb3019e725d2b358"),
        directoryBadgeId: 11,
        rarity: 3,
        link: "https://discord.com/settings/premium",
        publicFlagBit: 1 << 9
    },
    {
        id: "hypesquad_house_1",
        label: "HypeSquad Bravery",
        description: "HypeSquad Bravery",
        icon: "8a88d63823d8a71cd5e390baa45efa02",
        iconSrc: badgeCdn("8a88d63823d8a71cd5e390baa45efa02"),
        directoryBadgeId: 5,
        rarity: 1,
        link: "https://discord.com/settings/hypesquad-online",
        publicFlagBit: 1 << 6
    },
    {
        id: "hypesquad_house_2",
        label: "HypeSquad Brilliance",
        description: "HypeSquad Brilliance",
        icon: "011940fd013da3f7fb926e4a1cd2e618",
        iconSrc: badgeCdn("011940fd013da3f7fb926e4a1cd2e618"),
        directoryBadgeId: 6,
        rarity: 1,
        link: "https://discord.com/settings/hypesquad-online",
        publicFlagBit: 1 << 7
    },
    {
        id: "hypesquad_house_3",
        label: "HypeSquad Balance",
        description: "HypeSquad Balance",
        icon: "3aa41de486fa12454c3761e8e223442e",
        iconSrc: badgeCdn("3aa41de486fa12454c3761e8e223442e"),
        directoryBadgeId: 7,
        rarity: 1,
        link: "https://discord.com/settings/hypesquad-online",
        publicFlagBit: 1 << 8
    },
    {
        id: "hypesquad",
        label: "HypeSquad Events",
        description: "HypeSquad Events",
        icon: "bf01d1073931f921909045f3a39fd264",
        iconSrc: badgeCdn("bf01d1073931f921909045f3a39fd264"),
        directoryBadgeId: 4,
        rarity: 3,
        link: "https://discord.com/hypesquad",
        publicFlagBit: 1 << 2
    },
    {
        id: "bug_hunter_level_1",
        label: "Bug Hunter Lv.1",
        description: "Discord Bug Hunter",
        icon: "2717692c7dca7289b35297368a940dd0",
        iconSrc: badgeCdn("2717692c7dca7289b35297368a940dd0"),
        directoryBadgeId: 8,
        rarity: 3,
        link: "https://support.discord.com/hc/en-us/articles/360046057772-Discord-Bugs",
        publicFlagBit: 1 << 3
    },
    {
        id: "bug_hunter_level_2",
        label: "Bug Hunter Lv.2",
        description: "Discord Bug Hunter",
        icon: "848f79194d4be5ff5f81505cbd0ce1e6",
        iconSrc: badgeCdn("848f79194d4be5ff5f81505cbd0ce1e6"),
        directoryBadgeId: 9,
        rarity: 5,
        link: "https://support.discord.com/hc/en-us/articles/360046057772-Discord-Bugs",
        publicFlagBit: 1 << 14
    },
    {
        id: "active_developer",
        label: "Active Developer",
        description: "Active Developer",
        icon: "6bdc42827a38498929a4920da12695d9",
        iconSrc: badgeCdn("6bdc42827a38498929a4920da12695d9"),
        directoryBadgeId: "editself_active_developer",
        rarity: 2,
        link: "https://support-dev.discord.com/hc/en-us/articles/10113997751447",
        publicFlagBit: 1 << 22
    },
    {
        id: "verified_developer",
        label: "Verified Bot Dev",
        description: "Early Verified Bot Developer",
        icon: "6df5892e0f35b051f8b61eace34f4967",
        iconSrc: badgeCdn("6df5892e0f35b051f8b61eace34f4967"),
        directoryBadgeId: 10,
        rarity: 3,
        publicFlagBit: 1 << 17
    },
    {
        id: "staff",
        label: "Discord Staff",
        description: "Discord Staff",
        icon: "5e74e9b61934fc1f67c65515d1f7e60d",
        iconSrc: badgeCdn("5e74e9b61934fc1f67c65515d1f7e60d"),
        directoryBadgeId: 22,
        rarity: 5,
        link: "https://discord.com/company",
        publicFlagBit: 1 << 0
    },
    {
        id: "partner",
        label: "Partner",
        description: "Partnered Server Owner",
        icon: "3f9748e53446a137a052f3454e2de41e",
        iconSrc: badgeCdn("3f9748e53446a137a052f3454e2de41e"),
        directoryBadgeId: 2,
        rarity: 5,
        link: "https://discord.com/partners",
        publicFlagBit: 1 << 1
    },
    {
        id: "certified_moderator",
        label: "Moderator Alumni",
        description: "Moderator Programs Alumni",
        icon: "certified_moderator",
        iconSrc: "https://discord.com/assets/c981e58b5ea4b7fedd3a643cf0c60564.svg",
        directoryBadgeId: 3,
        rarity: 3,
        link: "https://discord.com/safety",
        publicFlagBit: 1 << 18
    },
    {
        id: "orb_profile_badge",
        label: "Orbs",
        description: "Orbs Apprentice",
        icon: "orb_profile_badge",
        iconSrc: "https://cdn.discordapp.com/assets/content/7ec17eb0599fb95fce5411a3261bcbf6aaa81ce85ec91bcf1038f4cf36d35712.png",
        directoryBadgeId: 16,
        rarity: 2
    },
    {
        id: "quest_completed",
        label: "Quest Completed",
        description: "Completed a Quest",
        icon: "7d9ae358c8c5e118768335dbe68b4fb8",
        iconSrc: badgeCdn("7d9ae358c8c5e118768335dbe68b4fb8"),
        directoryBadgeId: 14,
        rarity: 1
    },
    {
        id: "legacy_username",
        label: "Legacy Username",
        description: "Originally known as",
        icon: "6de6d34650760ba5551a79732e98ed60",
        iconSrc: badgeCdn("6de6d34650760ba5551a79732e98ed60"),
        directoryBadgeId: 13,
        rarity: 1
    },
    {
        id: "bot_commands",
        label: "Supports Commands",
        description: "Supports Commands",
        icon: "6f9e37f9029ff57aef81db857890005e",
        iconSrc: badgeCdn("6f9e37f9029ff57aef81db857890005e"),
        directoryBadgeId: "editself_bot_commands",
        rarity: 1
    }
];

export const BOOST_BADGES: BoostBadgeDef[] = [
    {
        level: 1,
        shortLabel: "1m",
        months: 1,
        id: "guild_booster_lvl1",
        label: "Boost 1 Month",
        description: "Server boosting (1 Month)",
        icon: "51040c70d4f20a921ad6674ff86fc95c",
        iconSrc: badgeCdn("51040c70d4f20a921ad6674ff86fc95c"),
        directoryBadgeId: 12,
        rarity: 1,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 2,
        shortLabel: "2m",
        months: 2,
        id: "guild_booster_lvl2",
        label: "Boost 2 Months",
        description: "Server boosting (2 Months)",
        icon: "0e4080d1d333bc7ad29ef6528b6f2fb7",
        iconSrc: badgeCdn("0e4080d1d333bc7ad29ef6528b6f2fb7"),
        directoryBadgeId: 12,
        rarity: 1,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 3,
        shortLabel: "3m",
        months: 3,
        id: "guild_booster_lvl3",
        label: "Boost 3 Months",
        description: "Server boosting (3 Months)",
        icon: "72bed924410c304dbe3d00a6e593ff59",
        iconSrc: badgeCdn("72bed924410c304dbe3d00a6e593ff59"),
        directoryBadgeId: 12,
        rarity: 1,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 4,
        shortLabel: "6m",
        months: 6,
        id: "guild_booster_lvl4",
        label: "Boost 6 Months",
        description: "Server boosting (6 Months)",
        icon: "df199d2050d3ed4ebf84d64ae83989f8",
        iconSrc: badgeCdn("df199d2050d3ed4ebf84d64ae83989f8"),
        directoryBadgeId: 12,
        rarity: 2,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 5,
        shortLabel: "9m",
        months: 9,
        id: "guild_booster_lvl5",
        label: "Boost 9 Months",
        description: "Server boosting (9 Months)",
        icon: "996b3e870e8a22ce519b3a50e6bdd52f",
        iconSrc: badgeCdn("996b3e870e8a22ce519b3a50e6bdd52f"),
        directoryBadgeId: 12,
        rarity: 2,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 6,
        shortLabel: "12m",
        months: 12,
        id: "guild_booster_lvl6",
        label: "Boost 1 Year",
        description: "Server boosting (1 Year)",
        icon: "991c9f39ee33d7537d9f408c3e53141e",
        iconSrc: badgeCdn("991c9f39ee33d7537d9f408c3e53141e"),
        directoryBadgeId: 12,
        rarity: 2,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 7,
        shortLabel: "15m",
        months: 15,
        id: "guild_booster_lvl7",
        label: "Boost 15 Months",
        description: "Server boosting (15 Months)",
        icon: "cb3ae83c15e970e8f3d410bc62cb8b99",
        iconSrc: badgeCdn("cb3ae83c15e970e8f3d410bc62cb8b99"),
        directoryBadgeId: 12,
        rarity: 3,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 8,
        shortLabel: "18m",
        months: 18,
        id: "guild_booster_lvl8",
        label: "Boost 18 Months",
        description: "Server boosting (18 Months)",
        icon: "7142225d31238f6387d9f09efaa02759",
        iconSrc: badgeCdn("7142225d31238f6387d9f09efaa02759"),
        directoryBadgeId: 12,
        rarity: 3,
        link: "https://discord.com/settings/premium"
    },
    {
        level: 9,
        shortLabel: "24m",
        months: 24,
        id: "guild_booster_lvl9",
        label: "Boost 2 Years",
        description: "Server boosting (2 Years)",
        icon: "ec92202290b48d0879b7413d2dde3bab",
        iconSrc: badgeCdn("ec92202290b48d0879b7413d2dde3bab"),
        directoryBadgeId: 12,
        rarity: 5,
        link: "https://discord.com/settings/premium"
    }
];

const STANDARD_BADGE_MAP = new Map<string, DiscordBadgeDef>(
    STANDARD_BADGES.map(b => [b.id, b])
);

const BOOST_BADGE_MAP = new Map<number, BoostBadgeDef>(
    BOOST_BADGES.map(b => [b.level, b])
);

const NITRO_BADGE_MAP = new Map<number, NitroTenureBadgeDef>(
    NITRO_TENURE_BADGES.map(b => [b.level, b])
);

function getMonthsAgoDate(months: number): Date {
    const d = new Date();
    d.setMonth(d.getMonth() - Math.max(0, months));
    return d;
}

export function getNitroSinceIso(override?: BadgesOverride | null): string | undefined {
    const level = getEffectiveNitroLevel(override);
    if (level < 1) return undefined;
    const def = NITRO_BADGE_MAP.get(level);
    const months = def?.months ?? 1;
    return getMonthsAgoDate(Math.max(1, months)).toISOString();
}

export function getBoostSinceIso(override?: BadgesOverride | null): string | undefined {
    const level = override?.boostLevel ?? 0;
    if (level < 1) return undefined;
    const def = BOOST_BADGE_MAP.get(level);
    return getMonthsAgoDate(def?.months ?? 1).toISOString();
}

function formatSinceDate(months: number): string {
    const d = getMonthsAgoDate(Math.max(1, months));
    const locale = typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";
    try {
        return d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
    } catch {
        return d.toISOString().slice(0, 10);
    }
}

function formatNitroTooltip(def: NitroTenureBadgeDef): string {
    const dateStr = formatSinceDate(Math.max(1, def.months));
    const isRu = typeof navigator !== "undefined" && /^ru/i.test(navigator.language || "");
    if (isRu) {
        return `Подписчик Nitro с ${dateStr}`;
    }
    return `Subscriber since ${dateStr}`;
}

function formatBoostTooltip(def: BoostBadgeDef): string {
    const dateStr = formatSinceDate(def.months);
    const isRu = typeof navigator !== "undefined" && /^ru/i.test(navigator.language || "");
    if (isRu) {
        return `Бустит сервер с ${dateStr}`;
    }
    return `Server boosting since ${dateStr}`;
}

export interface DiscordProfileBadgeEntry {
    id: string;
    description: string;
    icon: string;
    iconSrc: string;
    link?: string;
    directoryBadgeId: number | string;
    name: string;
    rarity: number;
    obtainedAt?: string;
}

export function buildCustomBadgeEntries(override?: BadgesOverride | null): DiscordProfileBadgeEntry[] {
    if (!hasCustomBadges(override)) {
        return [];
    }

    const entries: DiscordProfileBadgeEntry[] = [];
    const seen = new Set<string>();

    const nitroLevel = getEffectiveNitroLevel(override);
    if (nitroLevel >= 1) {
        const nitro = NITRO_BADGE_MAP.get(nitroLevel);
        if (nitro) {
            seen.add(nitro.id);
            entries.push({
                id: nitro.id,
                name: nitro.label,
                description: formatNitroTooltip(nitro),
                icon: nitro.icon,
                iconSrc: nitro.iconSrc,
                directoryBadgeId: nitro.directoryBadgeId,
                rarity: nitro.rarity ?? 1,
                obtainedAt: getNitroSinceIso(override),
                ...(nitro.link ? { link: nitro.link } : {})
            });
        }
    }

    if (Array.isArray(override?.selected)) {
        for (const id of override.selected) {
            if (id === "premium") continue;
            const def = STANDARD_BADGE_MAP.get(id);
            if (!def || seen.has(def.id)) continue;
            seen.add(def.id);
            entries.push({
                id: def.id,
                name: def.label,
                description: def.description,
                icon: def.icon,
                iconSrc: def.iconSrc,
                directoryBadgeId: def.directoryBadgeId,
                rarity: def.rarity ?? 1,
                ...(def.link ? { link: def.link } : {})
            });
        }
    }

    const boostLevel = override?.boostLevel ?? 0;
    if (boostLevel >= 1 && boostLevel <= 9) {
        const boost = BOOST_BADGE_MAP.get(boostLevel);
        if (boost && !seen.has(boost.id)) {
            seen.add(boost.id);
            entries.push({
                id: boost.id,
                name: boost.label,
                description: formatBoostTooltip(boost),
                icon: boost.icon,
                iconSrc: boost.iconSrc,
                directoryBadgeId: boost.directoryBadgeId,
                rarity: boost.rarity ?? 1,
                obtainedAt: getBoostSinceIso(override),
                ...(boost.link ? { link: boost.link } : {})
            });
        }
    }

    return entries;
}

export function mergeProfileBadges(existing: unknown, override?: BadgesOverride | null): DiscordProfileBadgeEntry[] {
    const custom = buildCustomBadgeEntries(override);
    if (!hasCustomBadges(override)) {
        return Array.isArray(existing) ? existing : [];
    }

    if (override?.hideOriginal) {
        return custom;
    }

    const base = Array.isArray(existing) ? existing : [];
    const customIds = new Set(custom.map(b => b.id));
    const hasCustomBoost = (override?.boostLevel ?? 0) >= 1;
    const hasCustomNitro = getEffectiveNitroLevel(override) >= 1;

    const filteredBase = base.filter(item => {
        if (!item || typeof item !== "object") return false;
        const id = String((item as any).id ?? "");
        if (!id) return true;
        if (customIds.has(id)) return false;
        if (hasCustomBoost && id.startsWith("guild_booster_lvl")) return false;
        if (hasCustomNitro && (id === "premium" || id.startsWith("premium_tenure_"))) return false;
        return true;
    });

    return [...custom, ...filteredBase];
}

function toDirectoryBadgeEntry(
    entry: DiscordProfileBadgeEntry,
    userId: string,
    existingMatch?: Record<string, any>
): Record<string, any> {
    return {
        ...(existingMatch ?? {}),
        badge_id: entry.directoryBadgeId,
        name: entry.name,
        description: entry.description,
        info_label: existingMatch?.info_label ?? "EditSelf",
        rarity: entry.rarity ?? existingMatch?.rarity ?? 1,
        simple_icon_url: entry.iconSrc,
        simple_icon_raster_url: entry.iconSrc,
        complex_icon_static_url: entry.iconSrc,
        obtained_at: entry.obtainedAt ?? existingMatch?.obtained_at,
        owned: true,
        hidden: false,
        is_earnable: existingMatch?.is_earnable ?? false,
        tiers: [],
        current_tier: undefined,
        userId,
        originalBadgeId: entry.id
    };
}

export function mergeDirectoryBadges(
    existing: unknown,
    override: BadgesOverride | null | undefined,
    userId: string
): any[] {
    const base = Array.isArray(existing) ? existing : [];
    if (!hasCustomBadges(override)) {
        return base;
    }

    const custom = buildCustomBadgeEntries(override);
    const customByDirId = new Map<string, DiscordProfileBadgeEntry>();
    for (const entry of custom) {
        customByDirId.set(String(entry.directoryBadgeId), entry);
    }

    const existingByDirId = new Map<string, any>();
    for (const item of base) {
        if (item && typeof item === "object" && item.badge_id != null) {
            existingByDirId.set(String(item.badge_id), item);
        }
    }

    const result: any[] = [];
    const emittedIds = new Set<string>();

    // Emit custom badges first in EditSelf order (updating matching official entries in-place)
    for (const entry of custom) {
        const key = String(entry.directoryBadgeId);
        if (emittedIds.has(key)) continue;
        emittedIds.add(key);
        result.push(toDirectoryBadgeEntry(entry, userId, existingByDirId.get(key)));
    }

    // Handle remaining existing badges from BadgeDirectoryStore
    for (const item of base) {
        if (!item || typeof item !== "object") continue;
        const key = item.badge_id != null ? String(item.badge_id) : "";
        if (key && emittedIds.has(key)) continue;

        if (override?.hideOriginal) {
            // Keep catalog entries as unowned so they vanish from "Owned / Customize Badges"
            if (item.owned) {
                result.push({
                    ...item,
                    owned: false,
                    hidden: true
                });
            } else {
                result.push(item);
            }
        } else {
            result.push(item);
        }
    }

    return result;
}

export function resolveDirectoryBadgeById(
    badgeId: unknown,
    existing: any,
    override: BadgesOverride | null | undefined,
    userId: string
): any {
    if (!hasCustomBadges(override) || badgeId == null) {
        return existing;
    }

    const key = String(badgeId);
    const custom = buildCustomBadgeEntries(override);
    const match = custom.find(entry => String(entry.directoryBadgeId) === key || entry.id === key);
    if (match) {
        return toDirectoryBadgeEntry(match, userId, existing && typeof existing === "object" ? existing : undefined);
    }

    if (override?.hideOriginal && existing && typeof existing === "object" && existing.owned) {
        return {
            ...existing,
            owned: false,
            hidden: true
        };
    }

    return existing;
}

export function computePublicFlags(originalFlags: number | undefined, override?: BadgesOverride | null): number {
    let flags = typeof originalFlags === "number" ? originalFlags : 0;
    if (!override?.selected?.length) {
        return flags;
    }
    for (const id of override.selected) {
        const def = STANDARD_BADGE_MAP.get(id);
        if (def?.publicFlagBit) {
            flags |= def.publicFlagBit;
        }
    }
    return flags;
}

export function BadgesEditor({
    value,
    previewName,
    userAvatarUrl,
    busy,
    onChange
}: {
    value: BadgesOverride | null;
    previewName: string;
    userAvatarUrl?: string;
    busy: boolean;
    onChange(next: BadgesOverride | null): void;
}) {
    const nitroLevel = getEffectiveNitroLevel(value);
    const current: BadgesOverride = {
        selected: (value?.selected ?? []).filter(id => id !== "premium"),
        boostLevel: value?.boostLevel ?? 0,
        nitroLevel,
        hideOriginal: Boolean(value?.hideOriginal)
    };
    const selectedSet = useMemo(() => new Set(current.selected), [current.selected]);
    const previewBadges = useMemo(() => buildCustomBadgeEntries(current), [
        current.selected,
        current.boostLevel,
        current.nitroLevel,
        current.hideOriginal
    ]);

    function update(next: BadgesOverride) {
        if (!hasCustomBadges(next)) {
            onChange(null);
        } else {
            onChange(next);
        }
    }

    function toggleBadge(id: string) {
        if (busy) return;
        const nextSelected = selectedSet.has(id)
            ? current.selected.filter(item => item !== id)
            : [...current.selected, id];
        update({
            ...current,
            selected: nextSelected
        });
    }

    function selectNitroLevel(level: number) {
        if (busy) return;
        update({
            ...current,
            nitroLevel: current.nitroLevel === level ? 0 : level
        });
    }

    function selectBoostLevel(level: number) {
        if (busy) return;
        update({
            ...current,
            boostLevel: current.boostLevel === level ? 0 : level
        });
    }

    const totalSelected = previewBadges.length;
    const activeNitro = nitroLevel > 0 ? NITRO_BADGE_MAP.get(nitroLevel) : undefined;

    return (
        <div className={cl("badgesEditor")}>
            <div className={cl("badgePreviewBanner")}>
                {userAvatarUrl && (
                    <img src={userAvatarUrl} alt="" className={cl("titlePreviewAvatar")} />
                )}
                <div className={cl("badgePreviewInfo")}>
                    <Span size="md" weight="semibold">{previewName}</Span>
                    {previewBadges.length > 0 ? (
                        <div className={cl("badgePreviewPill")}>
                            {previewBadges.map(badge => (
                                <img
                                    key={badge.id}
                                    src={badge.iconSrc}
                                    alt={badge.description}
                                    title={badge.description}
                                    className={cl("badgePreviewIcon")}
                                />
                            ))}
                        </div>
                    ) : (
                        <Paragraph size="xs" className={cl("description")}>
                            No custom badges selected. Choose badges below to display them on your profile.
                        </Paragraph>
                    )}
                </div>
                {hasCustomBadges(current) && (
                    <Button
                        variant="secondary"
                        size="small"
                        disabled={busy}
                        onClick={() => onChange(null)}
                    >
                        Reset
                    </Button>
                )}
            </div>

            <section className={cl("section")}>
                <Flex style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Heading>Nitro Subscription Tenure</Heading>
                    <Paragraph size="xs" className={cl("description")}>
                        {activeNitro ? activeNitro.tierName : "Off"}
                    </Paragraph>
                </Flex>
                <div className={cl("boostGrid")}>
                    <button
                        type="button"
                        disabled={busy}
                        className={cl("boostCard", nitroLevel === 0 && "boostCardSelected")}
                        onClick={() => update({ ...current, nitroLevel: 0 })}
                    >
                        <Span size="xs" weight="semibold">Off</Span>
                    </button>
                    {NITRO_TENURE_BADGES.map(nitro => {
                        const active = nitroLevel === nitro.level;
                        return (
                            <button
                                key={nitro.id}
                                type="button"
                                disabled={busy}
                                title={`${nitro.label} — ${formatNitroTooltip(nitro)}`}
                                className={cl("boostCard", active && "boostCardSelected")}
                                style={active && nitro.glowColor ? {
                                    borderColor: nitro.glowColor,
                                    boxShadow: `inset 0 0 0 1px ${nitro.glowColor}`
                                } : undefined}
                                onClick={() => selectNitroLevel(nitro.level)}
                            >
                                <img src={nitro.iconSrc} alt={nitro.label} className={cl("boostCardIcon")} />
                                <Span size="xs" weight={active ? "semibold" : "medium"}>{nitro.shortLabel}</Span>
                            </button>
                        );
                    })}
                </div>
                {nitroLevel > 0 && (
                    <Paragraph size="xs" className={cl("description")}>
                        Also unlocks local badge reordering in Discord's "Customize Badges" menu.
                    </Paragraph>
                )}
            </section>

            <Divider />

            <section className={cl("section")}>
                <Flex style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Heading>Server Boosting Level</Heading>
                    <Paragraph size="xs" className={cl("description")}>
                        {current.boostLevel > 0
                            ? BOOST_BADGE_MAP.get(current.boostLevel)?.label
                            : "Off"}
                    </Paragraph>
                </Flex>
                <div className={cl("boostGrid")}>
                    <button
                        type="button"
                        disabled={busy}
                        className={cl("boostCard", current.boostLevel === 0 && "boostCardSelected")}
                        onClick={() => update({ ...current, boostLevel: 0 })}
                    >
                        <Span size="xs" weight="semibold">Off</Span>
                    </button>
                    {BOOST_BADGES.map(boost => {
                        const active = current.boostLevel === boost.level;
                        return (
                            <button
                                key={boost.id}
                                type="button"
                                disabled={busy}
                                title={`${boost.label} — ${formatBoostTooltip(boost)}`}
                                className={cl("boostCard", active && "boostCardSelected")}
                                onClick={() => selectBoostLevel(boost.level)}
                            >
                                <img src={boost.iconSrc} alt={boost.label} className={cl("boostCardIcon")} />
                                <Span size="xs" weight={active ? "semibold" : "medium"}>{boost.shortLabel}</Span>
                            </button>
                        );
                    })}
                </div>
            </section>

            <Divider />

            <section className={cl("section")}>
                <Flex style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Heading>Profile Badges ({totalSelected} active)</Heading>
                    <Paragraph size="xs" className={cl("description")}>
                        Click to toggle badges on your profile
                    </Paragraph>
                </Flex>
                <div className={cl("badgeGrid")}>
                    {STANDARD_BADGES.map(badge => {
                        const active = selectedSet.has(badge.id);
                        return (
                            <button
                                key={badge.id}
                                type="button"
                                disabled={busy}
                                title={badge.description}
                                className={cl("badgeCard", active && "badgeCardSelected")}
                                onClick={() => toggleBadge(badge.id)}
                            >
                                <img src={badge.iconSrc} alt={badge.label} className={cl("badgeCardIcon")} />
                                <span className={cl("badgeCardLabel")}>{badge.label}</span>
                                <span className={cl("badgeCardCheck", active && "badgeCardCheckActive")}>
                                    {active ? "✓" : ""}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </section>

            <Divider />

            <FormSwitch
                title="Hide original Discord badges"
                description="Show only the badges selected above in both your profile card and Discord's Customize Badges menu."
                disabled={busy}
                value={Boolean(current.hideOriginal)}
                onChange={enabled => update({ ...current, hideOriginal: enabled })}
                hideBorder
            />
        </div>
    );
}
