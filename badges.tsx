/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Button, Divider, Flex, FormSwitch, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { React, useMemo, UserStore, useStateFromStores } from "@webpack/common";

import {
    BadgeDirectoryStore,
    BadgesOverride,
    CustomDirectoryBadgeMeta,
    getEffectiveNitroLevel,
    hasCustomBadges
} from "./data";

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
    earnable?: boolean;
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
    tierNameRu: string;
    months: number;
    glowColor?: string;
}

const badgeCdn = (hash: string) => `https://cdn.discordapp.com/badge-icons/${hash}.png`;

// CSP-proof official Discord SVG/PNG fallbacks for icons not served on cdn.discordapp.com/badge-icons
const SILVER_3M_DATA_URI = "data:image/png;base64,"
    + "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";

const MOD_ALUMNI_DATA_URI = "data:image/svg+xml;base64,"
    + "PHN2ZyBoZWlnaHQ9IjI0IiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cGF0aCBkPSJtMTcuMjcxOSAzaC05LjU0MzgzYy0uMTQ5MTIgMS45Mzg2LTEuNzg5NDcgMy40Mjk4Mi0zLjcyODA3IDMuNDI5ODJ2Ljg5NDc0YzAgNC4zOTkxNCAyLjA4NzcyIDguNTAwMDQgNS43NDEyMyAxMS40MDc5NGwyLjc1ODc3IDIuMTYyMiAyLjc1ODgtMi4xNjIyYzMuNjUzNS0yLjgzMzQgNS43NDEyLTcuMDA4OCA1Ljc0MTItMTEuNDA3OTR2LS44OTQ3NGMtMS45Mzg2IDAtMy41MDQ0LTEuNDkxMjItMy43MjgxLTMuNDI5ODJ6bS02LjQ4NjggMTIuODk5MWMtMi4yMzY4NS0xLjc4OTUtMy41Nzg5Ni00LjMyNDUtMy41Nzg5Ni03LjA4MzMxdi0uNTIxOTNjMS4xOTI5OCAwIDIuMjM2ODQtLjg5NDc0IDIuMzExNC0yLjA4NzcyaDIuOTgyNDZ2MTEuMTA5NjZ6IiBmaWxsPSIjNTg2NWYyIi8+PC9zdmc+";

// Minimal inline SVG fallback for Orb Void (laurel / burnt orbs) if Discord catalog hasn't loaded yet
const ORB_VOID_FALLBACK_URI = "data:image/svg+xml;base64,"
    + "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iOSIgZmlsbD0iIzI0MTUzYiIgc3Ryb2tlPSIjYTg1NWY3IiBzdHJva2Utd2lkdGg9IjIiLz48Y2lyY2xlIGN5PSIxMiIgY3g9IjEyIiByPSI0LjUiIGZpbGw9IiNjMDg0ZmMiLz48L3N2Zz4=";

// Reference to original unpatched BadgeDirectoryStore methods (registered by index.tsx)
let rawGetDirectoryBadgesFn: ((userId?: string) => any[]) | undefined;
let rawGetDirectoryBadgeByIdFn: ((badgeId: unknown, userId?: string) => any) | undefined;

export function setRawDirectoryBadgeReaders(
    getBadges?: (userId?: string) => any[],
    getBadgeById?: (badgeId: unknown, userId?: string) => any
) {
    rawGetDirectoryBadgesFn = getBadges;
    rawGetDirectoryBadgeByIdFn = getBadgeById;
}

export function getRawDirectoryBadges(userId?: string): any[] {
    try {
        if (rawGetDirectoryBadgesFn) {
            const list = rawGetDirectoryBadgesFn(userId);
            return Array.isArray(list) ? list : [];
        }
        const list = BadgeDirectoryStore?.getBadges?.(userId);
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

export function getRawDirectoryBadgeById(badgeId: unknown, userId?: string): any {
    try {
        if (rawGetDirectoryBadgeByIdFn) {
            return rawGetDirectoryBadgeByIdFn(badgeId, userId);
        }
        return BadgeDirectoryStore?.getBadgeById?.(badgeId, userId);
    } catch {
        return undefined;
    }
}

export const NITRO_TENURE_BADGES: NitroTenureBadgeDef[] = [
    {
        level: 1,
        shortLabel: "Nitro",
        tierName: "Classic Nitro",
        tierNameRu: "Nitro",
        months: 0,
        id: "premium",
        label: "Discord Nitro",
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
        tierName: "Bronze",
        tierNameRu: "Бронза",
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
        tierName: "Silver",
        tierNameRu: "Серебро",
        months: 3,
        id: "premium_tenure_3_month_v2",
        label: "Nitro Silver (3 Months)",
        description: "Nitro Silver (3 Months)",
        icon: "premium_tenure_3_month_v2",
        iconSrc: SILVER_3M_DATA_URI,
        directoryBadgeId: 1,
        rarity: 1,
        glowColor: "#9e9e9e",
        link: "https://discord.com/settings/premium"
    },
    {
        level: 4,
        shortLabel: "6m",
        tierName: "Gold",
        tierNameRu: "Золото",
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
        tierName: "Platinum",
        tierNameRu: "Платина",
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
        tierName: "Diamond",
        tierNameRu: "Бриллиант",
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
        tierName: "Emerald",
        tierNameRu: "Изумруд",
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
        tierName: "Ruby",
        tierNameRu: "Рубин",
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
        tierName: "Opal",
        tierNameRu: "Опал",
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

export const EARNABLE_BADGES: DiscordBadgeDef[] = [
    {
        id: "streaming",
        label: "Streaming",
        description: "Streaming",
        icon: "streaming",
        iconSrc: "https://cdn.discordapp.com/assets/content/c56b451e3bf04181182c2529e9bd3659e569ea80f582858090007f0752401b38.svg",
        directoryBadgeId: 19,
        rarity: 2,
        earnable: true
    },
    {
        id: "game_variety",
        label: "Game Variety",
        description: "Game Variety",
        icon: "game_variety",
        iconSrc: "https://cdn.discordapp.com/assets/content/ed18d5976c01a4ea19f5a13af08f0547582405cbe48b098b0822e352b8e0a822.svg",
        directoryBadgeId: 21,
        rarity: 2,
        earnable: true
    },
    {
        id: "game_time",
        label: "Game Time",
        description: "Game Time",
        icon: "game_time",
        iconSrc: "https://cdn.discordapp.com/assets/content/b75fcc4dd1c65dfd4169a203e21023453fd6fe853c9b5c1fd839781fda98e80d.svg",
        directoryBadgeId: 20,
        rarity: 2,
        earnable: true
    },
    {
        id: "account_age",
        label: "Account Age",
        description: "Account Age",
        icon: "account_age",
        iconSrc: "https://cdn.discordapp.com/assets/content/74e1884f930b0d69986f92aeea77d3ff3d3d00c540f386b63e6ebb382d5e927d.svg",
        directoryBadgeId: 18,
        rarity: 2,
        earnable: true
    },
    {
        id: "gifting",
        label: "Gifting",
        description: "Gifting",
        icon: "ac305d1b9481f312ce4419e7f8296558",
        iconSrc: badgeCdn("ac305d1b9481f312ce4419e7f8296558"),
        directoryBadgeId: 17,
        rarity: 2,
        earnable: true
    },
    {
        id: "quest_completed",
        label: "Quest Completed",
        description: "Completed a Quest",
        icon: "7d9ae358c8c5e118768335dbe68b4fb8",
        iconSrc: badgeCdn("7d9ae358c8c5e118768335dbe68b4fb8"),
        directoryBadgeId: 14,
        rarity: 1,
        earnable: true
    },
    {
        id: "orb_profile_badge",
        label: "Orbs Apprentice",
        description: "Orbs Apprentice",
        icon: "orb_profile_badge",
        iconSrc: "https://cdn.discordapp.com/assets/content/7ec17eb0599fb95fce5411a3261bcbf6aaa81ce85ec91bcf1038f4cf36d35712.png",
        directoryBadgeId: 16,
        rarity: 2,
        earnable: true
    },
    {
        id: "orb_void",
        label: "Orb Void",
        description: "Orb Void",
        icon: "orb_void",
        iconSrc: ORB_VOID_FALLBACK_URI,
        directoryBadgeId: 23,
        rarity: 3,
        earnable: true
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
        iconSrc: MOD_ALUMNI_DATA_URI,
        directoryBadgeId: 3,
        rarity: 3,
        link: "https://discord.com/safety",
        publicFlagBit: 1 << 18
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

const ALL_STATIC_BADGES: DiscordBadgeDef[] = [...EARNABLE_BADGES, ...STANDARD_BADGES];

const STATIC_BADGE_MAP = new Map<string, DiscordBadgeDef>(
    ALL_STATIC_BADGES.map(b => [b.id, b])
);

const STATIC_BY_DIR_ID = new Map<string, DiscordBadgeDef>(
    ALL_STATIC_BADGES.map(b => [String(b.directoryBadgeId), b])
);

const BOOST_BADGE_MAP = new Map<number, BoostBadgeDef>(
    BOOST_BADGES.map(b => [b.level, b])
);

const NITRO_BADGE_MAP = new Map<number, NitroTenureBadgeDef>(
    NITRO_TENURE_BADGES.map(b => [b.level, b])
);

const NITRO_EVOLUTION_TIERS = NITRO_TENURE_BADGES.filter(b => b.level >= 2);

function isRussianLocale(): boolean {
    return typeof navigator !== "undefined" && /^ru/i.test(navigator.language || "");
}

function getMonthsAgoDate(months: number, extraDays = 5): Date {
    const d = new Date();
    d.setMonth(d.getMonth() - Math.max(0, months));
    d.setDate(d.getDate() - extraDays);
    return d;
}

export function getNitroSinceIso(override?: BadgesOverride | null): string | undefined {
    const level = getEffectiveNitroLevel(override);
    if (level < 1) return undefined;
    const def = NITRO_BADGE_MAP.get(level);
    const months = def?.months ?? 0;
    // Subtract months + 5 days so Discord's tenure formula (premiumSince + tenureReqNumMonths + 1 day <= now) always qualifies!
    return getMonthsAgoDate(months, months > 0 ? 5 : 15).toISOString();
}

export function getBoostSinceIso(override?: BadgesOverride | null): string | undefined {
    const level = override?.boostLevel ?? 0;
    if (level < 1) return undefined;
    const def = BOOST_BADGE_MAP.get(level);
    return getMonthsAgoDate(def?.months ?? 1, 5).toISOString();
}

function formatSinceDate(months: number, extraDays = 5): string {
    const d = getMonthsAgoDate(months, extraDays);
    const locale = typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";
    try {
        return d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
    } catch {
        return d.toISOString().slice(0, 10);
    }
}

function formatNitroTooltip(def: NitroTenureBadgeDef): string {
    const dateStr = formatSinceDate(def.months, def.months > 0 ? 5 : 15);
    if (isRussianLocale()) {
        return `Подписчик Nitro с ${dateStr}`;
    }
    return `Subscriber since ${dateStr}`;
}

function formatBoostTooltip(def: BoostBadgeDef): string {
    const dateStr = formatSinceDate(def.months, 5);
    if (isRussianLocale()) {
        return `Бустит сервер с ${dateStr}`;
    }
    return `Server boosting since ${dateStr}`;
}

function extractLiveDirectoryIcon(dirBadge: any, tierIdx?: number): string | undefined {
    if (!dirBadge || typeof dirBadge !== "object") return undefined;
    if (Array.isArray(dirBadge.tiers) && dirBadge.tiers.length > 0) {
        const tier = typeof tierIdx === "number"
            ? dirBadge.tiers[Math.min(dirBadge.tiers.length - 1, Math.max(0, tierIdx))]
            : (dirBadge.tiers.find((t: any) => t?.key === dirBadge.current_tier) ?? dirBadge.tiers[0]);
        const tierUrl = tier?.simple_icon_url ?? tier?.simple_icon_raster_url ?? tier?.complex_icon_static_url;
        if (typeof tierUrl === "string" && tierUrl) return tierUrl;
    }
    const url = dirBadge.simple_icon_url ?? dirBadge.simple_icon_raster_url ?? dirBadge.complex_icon_static_url;
    return typeof url === "string" && url ? url : undefined;
}

function findMatchingNitroTierIndex(tiers: any[], nitroLevel: number): number {
    if (!Array.isArray(tiers) || tiers.length === 0) return -1;
    const def = NITRO_BADGE_MAP.get(nitroLevel);
    if (def) {
        const byExactKey = tiers.findIndex(t => t?.key === def.id);
        if (byExactKey >= 0) return byExactKey;

        if (def.months > 0) {
            const byMonths = tiers.findIndex(t => {
                const k = String(t?.key ?? "").toLowerCase();
                return k.includes(`_${def.months}_month`) || k.includes(`${def.months}m`) || t?.threshold === def.months;
            });
            if (byMonths >= 0) return byMonths;
        }
    }
    // Evolution tiers start at level 2 (1m Bronze = index 0 .. 6y+ Opal = index 7)
    const fallbackIdx = Math.max(0, nitroLevel - 2);
    return Math.min(tiers.length - 1, fallbackIdx);
}

function findMatchingBoostTierIndex(tiers: any[], boostLevel: number): number {
    if (!Array.isArray(tiers) || tiers.length === 0) return -1;
    const def = BOOST_BADGE_MAP.get(boostLevel);
    if (def) {
        const byExactKey = tiers.findIndex(t => t?.key === def.id);
        if (byExactKey >= 0) return byExactKey;
    }
    return Math.min(tiers.length - 1, Math.max(0, boostLevel - 1));
}

function buildFallbackNitroTiers(): any[] {
    const ru = isRussianLocale();
    return NITRO_EVOLUTION_TIERS.map(t => ({
        key: t.id,
        name: ru ? t.tierNameRu : t.tierName,
        milestone_text: ru
            ? (t.months >= 12 ? `${t.months / 12} г. с Nitro` : `${t.months} мес. с Nitro`)
            : (t.months >= 12 ? `${t.months / 12} yr Nitro` : `${t.months} mo Nitro`),
        simple_icon_url: t.iconSrc,
        simple_icon_raster_url: t.iconSrc,
        complex_icon_static_url: t.iconSrc,
        rarity: t.rarity ?? 1
    }));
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
    nitroLevel?: number;
    boostLevel?: number;
}

export function buildCustomBadgeEntries(
    override?: BadgesOverride | null,
    userId?: string
): DiscordProfileBadgeEntry[] {
    if (!hasCustomBadges(override)) {
        return [];
    }

    const entries: DiscordProfileBadgeEntry[] = [];
    const seen = new Set<string>();
    const rawCatalog = userId ? getRawDirectoryBadges(userId) : [];
    const rawByDirId = new Map<string, any>();
    for (const item of rawCatalog) {
        if (item && typeof item === "object" && item.badge_id != null) {
            rawByDirId.set(String(item.badge_id), item);
        }
    }

    const nitroLevel = getEffectiveNitroLevel(override);
    if (nitroLevel >= 1) {
        const nitro = NITRO_BADGE_MAP.get(nitroLevel);
        if (nitro) {
            const liveDir = rawByDirId.get("1");
            const tierIdx = nitroLevel >= 2 && liveDir?.tiers
                ? findMatchingNitroTierIndex(liveDir.tiers, nitroLevel)
                : undefined;
            const liveIcon = nitroLevel >= 2 ? extractLiveDirectoryIcon(liveDir, tierIdx) : undefined;

            seen.add(nitro.id);
            entries.push({
                id: nitro.id,
                name: nitro.label,
                description: formatNitroTooltip(nitro),
                icon: nitro.icon,
                iconSrc: liveIcon ?? nitro.iconSrc,
                directoryBadgeId: nitro.directoryBadgeId,
                rarity: nitro.rarity ?? 1,
                obtainedAt: getNitroSinceIso(override),
                nitroLevel,
                ...(nitro.link ? { link: nitro.link } : {})
            });
        }
    }

    if (Array.isArray(override?.selected)) {
        for (const id of override.selected) {
            if (id === "premium") continue;
            const def = STATIC_BADGE_MAP.get(id);
            if (def) {
                if (seen.has(def.id)) continue;
                seen.add(def.id);
                const liveDir = rawByDirId.get(String(def.directoryBadgeId));
                const liveIcon = extractLiveDirectoryIcon(liveDir);
                entries.push({
                    id: def.id,
                    name: liveDir?.name || def.label,
                    description: liveDir?.name || def.description,
                    icon: def.icon,
                    iconSrc: liveIcon ?? def.iconSrc,
                    directoryBadgeId: def.directoryBadgeId,
                    rarity: liveDir?.rarity ?? def.rarity ?? 1,
                    ...(def.link ? { link: def.link } : {})
                });
                continue;
            }

            // Dynamic earnable badge discovered from Discord's live BadgeDirectoryStore (e.g. "dir:23" or "dir:15")
            if (id.startsWith("dir:")) {
                const rawDirId = id.slice(4);
                const numericId = /^\d+$/.test(rawDirId) ? Number(rawDirId) : rawDirId;
                const liveDir = rawByDirId.get(rawDirId);
                const cachedMeta = override.extraMeta?.[id];
                const badgeKey = cachedMeta?.id || id;
                if (seen.has(badgeKey)) continue;
                const iconSrc = extractLiveDirectoryIcon(liveDir) ?? cachedMeta?.iconSrc;
                const name = liveDir?.name ?? cachedMeta?.name;
                if (!iconSrc || !name) continue;
                seen.add(badgeKey);
                entries.push({
                    id: badgeKey,
                    name,
                    description: liveDir?.description || cachedMeta?.description || name,
                    icon: badgeKey,
                    iconSrc,
                    directoryBadgeId: liveDir?.badge_id ?? cachedMeta?.directoryBadgeId ?? numericId,
                    rarity: liveDir?.rarity ?? 2
                });
            }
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
                boostLevel,
                ...(boost.link ? { link: boost.link } : {})
            });
        }
    }

    return entries;
}

export function mergeProfileBadges(
    existing: unknown,
    override?: BadgesOverride | null,
    userId?: string
): DiscordProfileBadgeEntry[] {
    const custom = buildCustomBadgeEntries(override, userId);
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
    const hasExistingTiers = Array.isArray(existingMatch?.tiers) && existingMatch.tiers.length > 0;

    // 1. Nitro Subscription Tenure (badge_id === 1): preserve full tier progress grid!
    if (entry.directoryBadgeId === 1 && entry.nitroLevel && entry.nitroLevel >= 1) {
        const tiers = hasExistingTiers ? existingMatch!.tiers : buildFallbackNitroTiers();
        const selectedIdx = findMatchingNitroTierIndex(tiers, entry.nitroLevel);
        const selectedTier = selectedIdx >= 0 ? tiers[selectedIdx] : tiers[0];
        const nextTier = selectedIdx >= 0 && selectedIdx + 1 < tiers.length ? tiers[selectedIdx + 1] : null;
        const nitroDef = NITRO_BADGE_MAP.get(entry.nitroLevel);
        const targetMonths = nitroDef?.months ?? 1;
        const obtainedIso = entry.obtainedAt ?? getMonthsAgoDate(Math.max(1, targetMonths), 5).toISOString();

        const tierObtainedAt: Record<string, string> = {
            ...(existingMatch?.tier_obtained_at ?? {})
        };
        for (let i = 0; i <= Math.max(0, selectedIdx); i++) {
            const t = tiers[i];
            if (t?.key) {
                tierObtainedAt[t.key] = obtainedIso;
            }
        }

        const nextProgress = Array.isArray(existingMatch?.progress)
            ? existingMatch!.progress.map((p: any) => ({
                ...p,
                current: Math.max(p?.current ?? 0, targetMonths)
            }))
            : existingMatch?.progress;

        const tierSimple = selectedTier?.simple_icon_url ?? entry.iconSrc;
        const tierRaster = selectedTier?.simple_icon_raster_url ?? tierSimple;
        const tierComplexStatic = selectedTier?.complex_icon_static_url ?? tierSimple;
        const tierComplexAnim = selectedTier?.complex_icon_animated_url ?? existingMatch?.complex_icon_animated_url;

        return {
            ...(existingMatch ?? {}),
            badge_id: 1,
            name: existingMatch?.name ?? "Nitro",
            description: existingMatch?.description ?? entry.description,
            // Leave info_label undefined so BadgeMiniTooltip renders Discord's native localized "Подписчик Nitro с <date>"!
            info_label: undefined,
            rarity: selectedTier?.rarity ?? entry.rarity ?? existingMatch?.rarity ?? 1,
            simple_icon_url: entry.nitroLevel === 1 ? entry.iconSrc : tierSimple,
            simple_icon_raster_url: entry.nitroLevel === 1 ? entry.iconSrc : tierRaster,
            complex_icon_static_url: entry.nitroLevel === 1 ? entry.iconSrc : tierComplexStatic,
            complex_icon_animated_url: entry.nitroLevel === 1 ? undefined : tierComplexAnim,
            obtained_at: obtainedIso,
            tier_obtained_at: tierObtainedAt,
            owned: true,
            hidden: false,
            is_earnable: existingMatch?.is_earnable ?? true,
            tiers,
            current_tier: selectedTier?.key,
            next_tier: nextTier?.key ?? null,
            ...(nextProgress ? { progress: nextProgress } : {}),
            userId,
            originalBadgeId: entry.id
        };
    }

    // 2. Server Boosting (badge_id === 12): preserve existing tiers & select chosen boost level!
    if (entry.directoryBadgeId === 12 && entry.boostLevel && hasExistingTiers) {
        const tiers = existingMatch!.tiers;
        const selectedIdx = findMatchingBoostTierIndex(tiers, entry.boostLevel);
        const selectedTier = selectedIdx >= 0 ? tiers[selectedIdx] : tiers[0];
        const nextTier = selectedIdx >= 0 && selectedIdx + 1 < tiers.length ? tiers[selectedIdx + 1] : null;
        const obtainedIso = entry.obtainedAt ?? getMonthsAgoDate(1, 5).toISOString();

        const tierObtainedAt: Record<string, string> = {
            ...(existingMatch?.tier_obtained_at ?? {})
        };
        for (let i = 0; i <= Math.max(0, selectedIdx); i++) {
            if (tiers[i]?.key) {
                tierObtainedAt[tiers[i].key] = obtainedIso;
            }
        }

        return {
            ...(existingMatch ?? {}),
            badge_id: 12,
            info_label: undefined,
            rarity: selectedTier?.rarity ?? entry.rarity ?? existingMatch?.rarity ?? 1,
            simple_icon_url: selectedTier?.simple_icon_url ?? entry.iconSrc,
            simple_icon_raster_url: selectedTier?.simple_icon_raster_url ?? entry.iconSrc,
            complex_icon_static_url: selectedTier?.complex_icon_static_url ?? entry.iconSrc,
            obtained_at: obtainedIso,
            tier_obtained_at: tierObtainedAt,
            owned: true,
            hidden: false,
            tiers,
            current_tier: selectedTier?.key,
            next_tier: nextTier?.key ?? null,
            userId,
            originalBadgeId: entry.id
        };
    }

    // 3. Any other official catalog badge with tiers (Streaming, Game Time, Game Variety, Account Age, Gifting, Orb Void, etc.):
    if (existingMatch && hasExistingTiers) {
        const tiers = existingMatch.tiers;
        const activeTier = (existingMatch.current_tier != null
            ? tiers.find((t: any) => t?.key === existingMatch.current_tier)
            : undefined) ?? tiers[0];
        const activeIdx = Math.max(0, tiers.indexOf(activeTier));
        const obtainedIso = existingMatch.obtained_at ?? new Date().toISOString();
        const tierObtainedAt: Record<string, string> = {
            ...(existingMatch.tier_obtained_at ?? {})
        };
        if (activeTier?.key && !tierObtainedAt[activeTier.key]) {
            tierObtainedAt[activeTier.key] = obtainedIso;
        }
        return {
            ...existingMatch,
            owned: true,
            hidden: false,
            obtained_at: obtainedIso,
            tier_obtained_at: tierObtainedAt,
            current_tier: activeTier?.key,
            next_tier: tiers[activeIdx + 1]?.key ?? existingMatch.next_tier ?? null,
            simple_icon_url: activeTier?.simple_icon_url ?? existingMatch.simple_icon_url ?? entry.iconSrc,
            simple_icon_raster_url: activeTier?.simple_icon_raster_url ?? existingMatch.simple_icon_raster_url ?? entry.iconSrc,
            complex_icon_static_url: activeTier?.complex_icon_static_url ?? existingMatch.complex_icon_static_url ?? entry.iconSrc,
            userId,
            originalBadgeId: entry.id
        };
    }

    // 4. Non-tiered badge (Staff, Partner, Early Supporter, HypeSquad, Active Developer, Quest, Orbs, etc.)
    return {
        ...(existingMatch ?? {}),
        badge_id: entry.directoryBadgeId,
        name: existingMatch?.name ?? entry.name,
        description: existingMatch?.description ?? entry.description,
        info_label: existingMatch?.info_label,
        rarity: existingMatch?.rarity ?? entry.rarity ?? 1,
        simple_icon_url: existingMatch?.simple_icon_url ?? entry.iconSrc,
        simple_icon_raster_url: existingMatch?.simple_icon_raster_url ?? entry.iconSrc,
        complex_icon_static_url: existingMatch?.complex_icon_static_url ?? entry.iconSrc,
        obtained_at: entry.obtainedAt ?? existingMatch?.obtained_at,
        owned: true,
        hidden: false,
        is_earnable: existingMatch?.is_earnable ?? false,
        tiers: existingMatch?.tiers ?? [],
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

    const custom = buildCustomBadgeEntries(override, userId);
    const existingByDirId = new Map<string, any>();
    for (const item of base) {
        if (item && typeof item === "object" && item.badge_id != null) {
            existingByDirId.set(String(item.badge_id), item);
        }
    }

    const result: any[] = [];
    const emittedIds = new Set<string>();

    // Emit custom badges first in EditSelf order (upgrading official entries in-place while preserving their tiers!)
    for (const entry of custom) {
        const key = String(entry.directoryBadgeId);
        if (emittedIds.has(key)) continue;
        emittedIds.add(key);
        result.push(toDirectoryBadgeEntry(entry, userId, existingByDirId.get(key)));
    }

    // Handle remaining catalog badges
    for (const item of base) {
        if (!item || typeof item !== "object") continue;
        const key = item.badge_id != null ? String(item.badge_id) : "";
        if (key && emittedIds.has(key)) continue;

        if (override?.hideOriginal) {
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
    const custom = buildCustomBadgeEntries(override, userId);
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
        const def = STATIC_BADGE_MAP.get(id);
        if (def?.publicFlagBit) {
            flags |= def.publicFlagBit;
        }
    }
    return flags;
}

interface EditorBadgeItem {
    id: string;
    label: string;
    description: string;
    iconSrc: string;
    directoryBadgeId: number | string;
    dynamicMeta?: CustomDirectoryBadgeMeta;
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
    const currentUserId = UserStore?.getCurrentUser?.()?.id;
    const nitroLevel = getEffectiveNitroLevel(value);
    const current: BadgesOverride = {
        selected: (value?.selected ?? []).filter(id => id !== "premium"),
        boostLevel: value?.boostLevel ?? 0,
        nitroLevel,
        hideOriginal: Boolean(value?.hideOriginal),
        extraMeta: value?.extraMeta
    };
    const selectedSet = useMemo(() => new Set(current.selected), [current.selected]);

    // Read Discord's live BadgeDirectoryStore catalog reactively so we show live official icons (including 3m Silver and all "Можно получить" badges!)
    const rawCatalog = useStateFromStores(
        [BadgeDirectoryStore],
        () => getRawDirectoryBadges(currentUserId),
        [currentUserId]
    );
    const rawByDirId = useMemo(() => {
        const map = new Map<string, any>();
        for (const item of rawCatalog) {
            if (item && typeof item === "object" && item.badge_id != null) {
                map.set(String(item.badge_id), item);
            }
        }
        return map;
    }, [rawCatalog]);

    const liveNitroDir = rawByDirId.get("1");

    const earnableItems = useMemo<EditorBadgeItem[]>(() => {
        const list: EditorBadgeItem[] = [];
        const coveredDirIds = new Set<string>(["1", "12"]); // Nitro & Boost have dedicated grids

        for (const def of EARNABLE_BADGES) {
            const dirKey = String(def.directoryBadgeId);
            coveredDirIds.add(dirKey);
            const live = rawByDirId.get(dirKey);
            list.push({
                id: def.id,
                label: live?.name || def.label,
                description: live?.description || def.description,
                iconSrc: extractLiveDirectoryIcon(live) ?? def.iconSrc,
                directoryBadgeId: def.directoryBadgeId
            });
        }

        // Auto-discover any extra earnable / quest / promo badge from Discord's live BadgeDirectoryStore (e.g. laurel wreath, April Fools, future badges!)
        for (const item of rawCatalog) {
            if (!item || typeof item !== "object" || item.badge_id == null) continue;
            const dirKey = String(item.badge_id);
            if (coveredDirIds.has(dirKey) || STATIC_BY_DIR_ID.has(dirKey)) continue;
            if (typeof item.badge_id === "string" && (item.badge_id.startsWith("vc-") || item.badge_id.startsWith("editself_"))) continue;
            if (!item.is_earnable && !item.owned) continue;

            const iconSrc = extractLiveDirectoryIcon(item);
            if (!iconSrc) continue;
            const dynId = `dir:${dirKey}`;
            const label = String(item.name || `Badge #${dirKey}`);
            const description = String(item.description || label);
            coveredDirIds.add(dirKey);
            list.push({
                id: dynId,
                label,
                description,
                iconSrc,
                directoryBadgeId: item.badge_id,
                dynamicMeta: {
                    id: dynId,
                    directoryBadgeId: item.badge_id,
                    name: label,
                    description,
                    iconSrc
                }
            });
        }

        return list;
    }, [rawCatalog, rawByDirId]);

    const previewBadges = useMemo(
        () => buildCustomBadgeEntries(current, currentUserId),
        [current.selected, current.boostLevel, current.nitroLevel, current.hideOriginal, current.extraMeta, currentUserId]
    );

    function update(next: BadgesOverride) {
        if (!hasCustomBadges(next)) {
            onChange(null);
        } else {
            onChange(next);
        }
    }

    function toggleBadge(id: string, dynamicMeta?: CustomDirectoryBadgeMeta) {
        if (busy) return;
        const removing = selectedSet.has(id);
        const nextSelected = removing
            ? current.selected.filter(item => item !== id)
            : [...current.selected, id];

        let nextExtraMeta = current.extraMeta ? { ...current.extraMeta } : undefined;
        if (!removing && dynamicMeta) {
            nextExtraMeta = { ...(nextExtraMeta ?? {}), [id]: dynamicMeta };
        } else if (removing && nextExtraMeta) {
            delete nextExtraMeta[id];
        }

        update({
            ...current,
            selected: nextSelected,
            extraMeta: nextExtraMeta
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
    const ru = isRussianLocale();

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
                        {activeNitro ? (ru ? activeNitro.tierNameRu : activeNitro.tierName) : "Off"}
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
                        const liveTierIdx = nitro.level >= 2 && liveNitroDir?.tiers
                            ? findMatchingNitroTierIndex(liveNitroDir.tiers, nitro.level)
                            : undefined;
                        const iconSrc = (nitro.level >= 2 ? extractLiveDirectoryIcon(liveNitroDir, liveTierIdx) : undefined)
                            ?? nitro.iconSrc;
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
                                <img src={iconSrc} alt={nitro.label} className={cl("boostCardIcon")} />
                                <Span size="xs" weight={active ? "semibold" : "medium"}>{nitro.shortLabel}</Span>
                            </button>
                        );
                    })}
                </div>
                {nitroLevel > 0 && (
                    <Paragraph size="xs" className={cl("description")}>
                        Displays the native Nitro evolution progress card on hover/click and unlocks badge reordering.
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
                    <Heading>Quests &amp; Earnable Badges</Heading>
                    <Paragraph size="xs" className={cl("description")}>
                        Streaming, Gaming, Account Age, Gifting, Quests &amp; Orbs
                    </Paragraph>
                </Flex>
                <div className={cl("badgeGrid")}>
                    {earnableItems.map(badge => {
                        const active = selectedSet.has(badge.id);
                        return (
                            <button
                                key={badge.id}
                                type="button"
                                disabled={busy}
                                title={badge.description}
                                className={cl("badgeCard", active && "badgeCardSelected")}
                                onClick={() => toggleBadge(badge.id, badge.dynamicMeta)}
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
