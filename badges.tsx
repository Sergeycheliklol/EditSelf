/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Button, Divider, Flex, FormSwitch, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { FluxDispatcher, React, RestAPI, useEffect, useMemo, UserStore, useStateFromStores } from "@webpack/common";

import {
    BadgeDirectoryStore,
    BadgesOverride,
    getEffectiveNitroLevel,
    getUserOverride,
    hasCustomBadges,
    ProgressiveEarnableId,
    refreshDiscordUI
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
    labelRu: string;
    months: number;
    glowColor?: string;
    matchTokens: string[];
}

export interface VoidTierDef {
    level: number;
    orbs: number;
    orbsLabel: string;
    nameEn: string;
    nameRu: string;
    rarity: number;
    glowColor: string;
    iconSrc: string;
    matchTokens: string[];
}

export interface ProgressiveTierDef {
    level: number;
    shortLabel: string;
    tierName: string;
    tierNameRu: string;
    value: number;
    iconSrc: string;
    rarity?: number;
    tooltipEn: string;
    tooltipRu: string;
}

export interface ProgressiveBadgeDef {
    id: ProgressiveEarnableId;
    directoryBadgeId: number;
    labelEn: string;
    labelRu: string;
    unitEn: string;
    unitRu: string;
    tiers: ProgressiveTierDef[];
}

const badgeCdn = (hash: string) => `https://cdn.discordapp.com/badge-icons/${hash}.png`;
const contentSvg = (hash: string) => `https://cdn.discordapp.com/assets/content/${hash}.svg`;
const svgDataUri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

// CSP-proof official Discord SVG/PNG fallbacks for icons not served on cdn.discordapp.com/badge-icons
const SILVER_3M_DATA_URI = "data:image/png;base64,"
    + "iVBORw0KGgoAAAANSUhEUgAAAFAAAABQCAYAAACOEfKtAAAABGdBTUEAALGPC/xhBQAAAAFzUkdCAK7OHOkAAAAJcEhZcwAACxMAAAsTAQCanBgAAAgJSURBVHja7ZvrUhpZEMd5BN8gPkLeIPm+u7Umm4ta7kpEjdEYELIKooBRQTEyUUBRwBEFiRfEC+A1khhjNJXEze7W7kcfwUc4Oz1m2IHADDMcbma66l+hSurA/NKn+396BplMCimkkEIKKaSQQgoppJBCCim+8xh6ETgn/TFUBrqgdDbr34rP+mOEbyFWTwai14sOUG10hrsHp9EUuYHKBGSSvHORCwokSc7HqooCUNPnVKoNDmR2BtDi7uuS09LeG7QWf48ibz+irbdnKPrmEwrvHKPg6gHyLWwnAw3EzmmYwXBl4QAa7TcBoM48XTrAXr9H0Xcf0d6HP1H887+c2jn+gkJbR2h+cTcFZoFAqoxEBQAEBWKvigIsHD+mge2efuEFxiXI0OXIYQLiFLmOVL12U/6z0OA4A4Cu4GbBgEWOcgeWSXunf9Egey0edJkcznOVcbIyj43EQcAHWV3BvEBjAzv49E9eoKXT3NoB6hnyImaHqXsdqvwA7B2XwweYRklswDbffig4sHSKHZ2hUfdKAmJetjSkNyze+WxSFLDQwRENbPvkrOjAMsm1EM0vRGrhC1h8bnOPF9jK/lsa2Nbx55IFVnCIGqMjDgs7/GtpgW0cnpYdMD6IWGsiu5FAp2SAvfr4d1kD44F4oTI6r+My1FWwaN+o78oBA8HOiVEJAaVnef8QGamGCdfbQVk47IYafNRVALZ98kcCWGpZgkMDNE26HhqcRkyNxH6u7H6Bmjv6BenRUwsiV/awXPj6wQl6PjmPukw21NJhRDUNKvSgVUu/Ngw7kZ1cRmvUe7iAgSvIxj1MBjdYW5moyBlgu5Yg6x7qUU2jNivVNnVTAM1Ib3HnbnrDOzSkH35p4NUvdUpkGHGjxa1DGthq/J1oz8psZSxZWC3vqqxp0t3IVqoe+6X1oRy/WHCQTdmCA/14R4HuN3Ql1Nk/jsjwlmiA7uUo3iwUMEekTy9wVMol627XPsoaHqiqpjUJIOhBuykniFizUOgAQmz2uYObgsAxuvOb+huAuUL8vxbaz3MGYyHISpLc4pTR4qZniF39LlEdG7at0MwD/XS3KS08NkR/dF8wwKSOrLffzAmg3uIl+Mb7Hl8EaZ+5EOEJCQK3T5lymPtBZxWTfem2b6pUBpuoLDQ7/Hi2MUxmfjdNoDHXMifEaXIdLW0f8QID87p+eJLwYoN2T1awbtW2IKXOjLrNY7QeaUyoRtHJCxDk8K8KBuiYD18a615HHMtkBrZnrm4/3Re9J2/nBWcaTT8VmqFqnMnm4QXYph0WDHBuYzfRjbFNZqJHZzm5/VSNTM1xwrsvf4K8oQjvOtapAC9EMbWQqYOaAc81LJOZ1A4LwHZOvwhy+2w90Q1yAjTbvVmvZbK5OQEOOmYFf7+eYc/XbTxxA8tkZpxcSwDLxe0zqmvWcGafkLX8kT0Ep6ZMAMFgC/1+z8Z8lxlocNRjmcz0Dnux3hvhyr6nphHB60GtywTwoXpQdCfWGJzKkrzViWv7MtIPTXB6QrEA1ThOJODKYTE4K+ICeKv2Mbpdp0wSnCxAVpf/igE0OklYbGw2hA0gV83SD09i3cKPBVqZlztxNJCogTlu4Xw9M9OsHsDm3cATcnXhDp4TCQDzR3bRzGoETS+G0URgGektU3iaSL6emeHaciCCXMp+gsJjY8ArZgS2tEYDS5Vu0IXHxrAayQXORgJHLK6LrmvpyWqiYp3y8xppWAeAkeEoDWxyYSUtNLYStzxxzQXz8cwMVx1kIAKgtN6POl3wZR5tYTQDWQFji5hZwHeUYxtquEeSaczvFHFoN2UBgOmiMFmB90ODgdd88BmZHTOC4IGGJubwDBNSJzPyNlPGeyJ9hAd7M8lVSv2IYHigXqsbXwdmR22b/to3UnQrAWC7zioKIHTQbLNJiOrbDMjmDQiG55hbZNe//D+UKZcbK2obdRditzGImFksCXhJ2xfXTfZsoqZRRwDArgG76IZi876kL7yY8ECd/ZMMwPqCAaxu7LrJ1MJsb+aAF5vf3Ekyr3DhD3OoiRqjDY37XoqGNzLl/wrPfl6Q7Zuchdo4Vxamc/uZZHjuEgQSrIqYbpsp+wp6SzNdFkItZIAx5lXMBUFGdlucqK3LQgOtbzXQgtdKvRUZRlw5ZVz62leE7EuthZARdqqb4biwQmjct1ic2peuI9cotOcA8anJVrLAXMEQXUp8G9v0TgELVt9qpP4l4rJiB3sr64ccJQPMG9pMAGPX5j6b5/IwQP3Hw/NAJfGjRWorqxiIFudMwYHB2ReAza7FUHD7IKMTSMCjdE/RWSUrpWDq4a8tesoe+PIOzLO8zgssE7zqRq1RVopBbYvZfGxnNrBATPg937KAl5qJtEccHBMNzE1ZIQDmj+6JPu3ACExtsJUPvMQQgvqizJd+8NiACK+/IMDYAm+qeNJ3+TStgjq7N+vqZeUUdHf+anEYm8MGCcDAWgCw1E6Zi+Boyc66kuq2Yh4brlZoSXY2as12NBOKYf9RI2QcHCvZM0vYslVyVYWs3ONuU/d15uzMSG0k0Mh0QNSDQOwaZ3bM0sY4BVy8bLOOs8HAA+qNunDqdBsA9FhdNAzIpOmlzcSUByDBa9ALcol+D2QaU98Svxqg6hyd7dRnyK560Fu7QStPzUqhoqFRa8CU/EpsVTEBF17bqP+5mu7cdHbG2c2H3Qyov59VN2lJ+rYClWnfLTQppJBCCimkkEIKKaSQQgoppChQ/AeXCAN7C/wNGQAAAABJRU5ErkJggg==";

const MOD_ALUMNI_DATA_URI = "data:image/svg+xml;base64,"
    + "PHN2ZyBoZWlnaHQ9IjI0IiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cGF0aCBkPSJtMTcuMjcxOSAzaC05LjU0MzgzYy0uMTQ5MTIgMS45Mzg2LTEuNzg5NDcgMy40Mjk4Mi0zLjcyODA3IDMuNDI5ODJ2Ljg5NDc0YzAgNC4zOTkxNCAyLjA4NzcyIDguNTAwMDQgNS43NDEyMyAxMS40MDc5NGwyLjc1ODc3IDIuMTYyMiAyLjc1ODgtMi4xNjIyYzMuNjUzNS0yLjgzMzQgNS43NDEyLTcuMDA4OCA1Ljc0MTItMTEuNDA3OTR2LS44OTQ3NGMtMS45Mzg2IDAtMy41MDQ0LTEuNDkxMjItMy43MjgxLTMuNDI5ODJ6bS02LjQ4NjggMTIuODk5MWMtMi4yMzY4NS0xLjc4OTUtMy41Nzg5Ni00LjMyNDUtMy41Nzg5Ni03LjA4MzMxdi0uNTIxOTNjMS4xOTI5OCAwIDIuMjM2ODQtLjg5NDc0IDIuMzExNC0yLjA4NzcyaDIuOTgyNDZ2MTEuMTA5NjZ6IiBmaWxsPSIjNTg2NWYyIi8+PC9zdmc+";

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

function isThirdPartyOrbsBadge(item: any): boolean {
    if (!item || typeof item !== "object") return false;
    const origId = String(item.originalBadgeId ?? "");
    const badgeId = String(item.badge_id ?? "");
    const name = String(item.name ?? "");
    const icon = String(item.simple_icon_url ?? "");
    if (origId.startsWith("orbs_upgrader_") || badgeId.includes("orbs_upgrader_")) return true;
    if (/ПРЕСТИЖ|УР\.\s*[«"]/i.test(name)) return true;
    if (badgeId === "16" && icon.startsWith("data:image/")) return true;
    return false;
}

export function getRawDirectoryBadges(userId?: string): any[] {
    try {
        const list = rawGetDirectoryBadgesFn
            ? rawGetDirectoryBadgesFn(userId)
            : BadgeDirectoryStore?.getBadges?.(userId);
        return Array.isArray(list) ? list.filter(item => !isThirdPartyOrbsBadge(item)) : [];
    } catch {
        return [];
    }
}

export function getRawDirectoryBadgeById(badgeId: unknown, userId?: string): any {
    try {
        const res = rawGetDirectoryBadgeByIdFn
            ? rawGetDirectoryBadgeByIdFn(badgeId, userId)
            : BadgeDirectoryStore?.getBadgeById?.(badgeId, userId);
        return isThirdPartyOrbsBadge(res) ? undefined : res;
    } catch {
        return undefined;
    }
}

const voidFetchInFlight = new Map<string, Promise<void>>();
const voidFetchAttempted = new Set<string>();

export async function ensureVoidBadgeCatalogLoaded(userId?: string): Promise<void> {
    const currentId = UserStore?.getCurrentUser?.()?.id;
    const targetId = userId ?? currentId;
    if (!targetId) return;

    const existing = getRawDirectoryBadgeById(23, targetId);
    if (existing && Array.isArray(existing.tiers) && existing.tiers.length > 0) {
        return;
    }

    if (voidFetchAttempted.has(targetId)) {
        return voidFetchInFlight.get(targetId);
    }
    voidFetchAttempted.add(targetId);

    const task = (async () => {
        const pathId = targetId === currentId ? "@me" : targetId;
        const requestedAt = Date.now();
        let loaded = false;
        try {
            const res = await RestAPI.get({
                url: `/users/${pathId}/badges/23`,
                query: { with_progress: false }
            });
            if (res?.body && typeof res.body === "object") {
                FluxDispatcher.dispatch({
                    type: "BADGE_SUMMARY_FETCH_SUCCESS",
                    userId: targetId,
                    badge: res.body,
                    requestedAt
                });
                loaded = true;
            }
        } catch {
            // Fall through to full badge endpoint
        }
        if (!loaded) {
            try {
                const res = await RestAPI.get({
                    url: `/users/${pathId}/badges/23`
                });
                if (res?.body && typeof res.body === "object") {
                    FluxDispatcher.dispatch({
                        type: "BADGE_FETCH_SUCCESS",
                        userId: targetId,
                        badge: res.body,
                        requestedAt: Date.now()
                    });
                    loaded = true;
                }
            } catch {
                // Keep cosmic SVG fallback icons if Discord API doesn't expose badge 23 for this account
            }
        }
        if (loaded && (getUserOverride(targetId).badges?.voidLevel ?? 0) >= 1) {
            refreshDiscordUI();
        }
    })().finally(() => {
        voidFetchInFlight.delete(targetId);
    });

    voidFetchInFlight.set(targetId, task);
    return task;
}

export const VOID_EVOLUTION_TIERS: VoidTierDef[] = [
    {
        level: 1,
        orbs: 1,
        orbsLabel: "1",
        nameEn: "Eclipse",
        nameRu: "Затмение",
        rarity: 1,
        glowColor: "#8b7cf6",
        matchTokens: ["eclipse", "затмен"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="52%" stop-color="#0b0c15"/><stop offset="72%" stop-color="#8b7cf6"/><stop offset="100%" stop-color="#8b7cf6" stop-opacity="0"/></radialGradient></defs><circle cx="12" cy="12" r="10.5" fill="url(#g)"/><circle cx="12" cy="12" r="6" fill="#0d0e1a" stroke="#c4b5fd" stroke-width="1.2"/></svg>`)
    },
    {
        level: 2,
        orbs: 500,
        orbsLabel: "500",
        nameEn: "Meteorite",
        nameRu: "Метеорит",
        rarity: 1,
        glowColor: "#a78bfa",
        matchTokens: ["meteor", "метеор"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M19.5 4.5 11 13" stroke="#c4b5fd" stroke-width="3" stroke-linecap="round" opacity=".45"/><path d="M18 6 10.5 13.5" stroke="#f59e0b" stroke-width="1.8" stroke-linecap="round"/><path d="M7.5 10.8 11.5 9.8 14.2 13 12.6 17.4 8.2 18.2 5.4 14.8Z" fill="#4c1d95" stroke="#ddd6fe" stroke-width="1.2"/><circle cx="9.2" cy="13.5" r="1.2" fill="#a78bfa"/></svg>`)
    },
    {
        level: 3,
        orbs: 1000,
        orbsLabel: "1 000",
        nameEn: "Comet",
        nameRu: "Комета",
        rarity: 1,
        glowColor: "#60a5fa",
        matchTokens: ["comet", "комет"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M20.5 3.5 9 15" stroke="#60a5fa" stroke-width="4.5" stroke-linecap="round" opacity=".35"/><path d="M19.5 4.5 9.5 14.5" stroke="#93c5fd" stroke-width="2" stroke-linecap="round"/><circle cx="8.5" cy="15.5" r="4.3" fill="#1d4ed8" stroke="#e0f2fe" stroke-width="1.3"/><circle cx="7.4" cy="14.4" r="1.3" fill="#ffffff" opacity=".8"/></svg>`)
    },
    {
        level: 4,
        orbs: 5000,
        orbsLabel: "5 000",
        nameEn: "Cosmic Glow",
        nameRu: "Космическое сияние",
        rarity: 2,
        glowColor: "#34d399",
        matchTokens: ["cosmic", "glow", "aurora", "radiance", "сиян"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="a" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#6366f1"/><stop offset="50%" stop-color="#34d399"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient></defs><path d="M3 16c2.5-6 6-8 9-4s6.5 2 9-5" fill="none" stroke="url(#a)" stroke-width="4" stroke-linecap="round"/><path d="M4 18.5c3-4 6.5-5 9-2.5s5.5 1 7.5-3.5" fill="none" stroke="#a7f3d0" stroke-width="1.5" stroke-linecap="round" opacity=".85"/><circle cx="7" cy="7" r="1.2" fill="#fff"/><circle cx="17.5" cy="16.5" r="1" fill="#a7f3d0"/></svg>`)
    },
    {
        level: 5,
        orbs: 10000,
        orbsLabel: "10 000",
        nameEn: "Protostar",
        nameRu: "Протозвезда",
        rarity: 2,
        glowColor: "#f472b6",
        matchTokens: ["proto", "протозвезд"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-25 12 12)" fill="none" stroke="#f472b6" stroke-width="1.8" opacity=".8"/><circle cx="12" cy="12" r="5" fill="#ec4899" opacity=".35"/><circle cx="12" cy="12" r="3.2" fill="#fdf2f8" stroke="#f472b6" stroke-width="1.2"/></svg>`)
    },
    {
        level: 6,
        orbs: 30000,
        orbsLabel: "30 000",
        nameEn: "Supergiant",
        nameRu: "Сверхгигант",
        rarity: 2,
        glowColor: "#fb923c",
        matchTokens: ["supergiant", "giant", "сверхгигант"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><radialGradient id="s" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#f97316"/><stop offset="100%" stop-color="#dc2626" stop-opacity="0"/></radialGradient></defs><circle cx="12" cy="12" r="10.5" fill="url(#s)"/><circle cx="12" cy="12" r="6.2" fill="#fb923c" stroke="#fef3c7" stroke-width="1.1"/><circle cx="12" cy="12" r="3" fill="#fffbeb"/></svg>`)
    },
    {
        level: 7,
        orbs: 100000,
        orbsLabel: "100 000",
        nameEn: "Nebula",
        nameRu: "Туманность",
        rarity: 3,
        glowColor: "#c084fc",
        matchTokens: ["nebula", "туманн"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="9.5" cy="11" r="6" fill="#9333ea" opacity=".55"/><circle cx="15" cy="13" r="5.5" fill="#ec4899" opacity=".5"/><circle cx="12.5" cy="9" r="4.5" fill="#38bdf8" opacity=".5"/><circle cx="12" cy="12" r="2.2" fill="#ffffff"/><circle cx="6.5" cy="15.5" r="1" fill="#e9d5ff"/><circle cx="17.5" cy="7.5" r="1" fill="#bae6fd"/></svg>`)
    },
    {
        level: 8,
        orbs: 200000,
        orbsLabel: "200 000",
        nameEn: "Magnetar",
        nameRu: "Магнитар",
        rarity: 3,
        glowColor: "#22d3ee",
        matchTokens: ["magnetar", "pulsar", "магнитар"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9.5" ry="4.5" fill="none" stroke="#22d3ee" stroke-width="1.4" opacity=".8"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5" fill="none" stroke="#818cf8" stroke-width="1.4" opacity=".8"/><line x1="4" y1="4" x2="20" y2="20" stroke="#e0f2fe" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="12" r="3.4" fill="#06b6d4" stroke="#ecfeff" stroke-width="1.2"/></svg>`)
    },
    {
        level: 9,
        orbs: 300000,
        orbsLabel: "300 000",
        nameEn: "Supernova",
        nameRu: "Сверхновая",
        rarity: 5,
        glowColor: "#f43f5e",
        matchTokens: ["supernova", "сверхнов"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 1.5 14.3 9.2 22.5 12 14.3 14.8 12 22.5 9.7 14.8 1.5 12 9.7 9.2Z" fill="#f43f5e" stroke="#fecdd3" stroke-width="1"/><path d="M5 5 12 10 19 5 14 12 19 19 12 14 5 19 10 12Z" fill="#fbbf24" opacity=".75"/><circle cx="12" cy="12" r="2.8" fill="#ffffff"/></svg>`)
    },
    {
        level: 10,
        orbs: 500000,
        orbsLabel: "500 000",
        nameEn: "Quasar",
        nameRu: "Квазар",
        rarity: 5,
        glowColor: "#a855f7",
        matchTokens: ["quasar", "квазар"],
        iconSrc: svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="q" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="50%" stop-color="#a855f7"/><stop offset="100%" stop-color="#f472b6"/></linearGradient></defs><line x1="3.5" y1="3.5" x2="20.5" y2="20.5" stroke="#e0f2fe" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(-45 12 12)" fill="none" stroke="url(#q)" stroke-width="2.4"/><circle cx="12" cy="12" r="4.2" fill="#09090b" stroke="#f0abfc" stroke-width="1.5"/><circle cx="12" cy="12" r="1.8" fill="#ffffff"/></svg>`)
    }
];

export const NITRO_TENURE_BADGES: NitroTenureBadgeDef[] = [
    {
        level: 1,
        shortLabel: "Nitro",
        tierName: "Starter (0–1m)",
        tierNameRu: "Начальный (0–1 мес.)",
        labelRu: "Начальный (0–1 мес.)",
        months: 0,
        id: "premium",
        label: "Nitro Starter (0–1 Month)",
        description: "Discord Nitro",
        icon: "2ba85e8026a8614b640c2837bcdfe21b",
        iconSrc: contentSvg("f61ddf640d11d9bdfaf9de265eb862edf28986b659e545f293b54adf229433af"),
        directoryBadgeId: 1,
        rarity: 1,
        glowColor: "#65759e",
        matchTokens: ["starter", "initial", "base", "начальн"],
        link: "https://discord.com/settings/premium"
    },
    {
        level: 2,
        shortLabel: "1m",
        tierName: "Bronze (1m)",
        tierNameRu: "Бронза (1 мес.)",
        labelRu: "Бронза (1 месяц)",
        months: 1,
        id: "premium_tenure_1_month_v2",
        label: "Nitro Bronze (1 Month)",
        description: "Nitro Bronze (1 Month)",
        icon: "4f33c4a9c64ce221936bd256c356f91f",
        iconSrc: badgeCdn("4f33c4a9c64ce221936bd256c356f91f"),
        directoryBadgeId: 1,
        rarity: 1,
        glowColor: "#b54913",
        matchTokens: ["bronze", "бронз"],
        link: "https://discord.com/settings/premium"
    },
    {
        level: 3,
        shortLabel: "3m",
        tierName: "Silver (3m)",
        tierNameRu: "Серебро (3 мес.)",
        labelRu: "Серебро (3 месяца)",
        months: 3,
        id: "premium_tenure_3_month_v2",
        label: "Nitro Silver (3 Months)",
        description: "Nitro Silver (3 Months)",
        icon: "premium_tenure_3_month_v2",
        iconSrc: SILVER_3M_DATA_URI,
        directoryBadgeId: 1,
        rarity: 1,
        glowColor: "#9e9e9e",
        matchTokens: ["silver", "серебр"],
        link: "https://discord.com/settings/premium"
    },
    {
        level: 4,
        shortLabel: "6m",
        tierName: "Gold (6m)",
        tierNameRu: "Золото (6 мес.)",
        labelRu: "Золото (6 месяцев)",
        months: 6,
        id: "premium_tenure_6_month_v2",
        label: "Nitro Gold (6 Months)",
        description: "Nitro Gold (6 Months)",
        icon: "2895086c18d5531d499862e41d1155a6",
        iconSrc: badgeCdn("2895086c18d5531d499862e41d1155a6"),
        directoryBadgeId: 1,
        rarity: 2,
        glowColor: "#ffa813",
        matchTokens: ["gold", "золот"],
        link: "https://discord.com/settings/premium"
    },
    {
        level: 5,
        shortLabel: "1y",
        tierName: "Platinum (1y)",
        tierNameRu: "Платина (1 год)",
        labelRu: "Платина (1 год)",
        months: 12,
        id: "premium_tenure_12_month_v2",
        label: "Nitro Platinum (1 Year)",
        description: "Nitro Platinum (1 Year)",
        icon: "0334688279c8359120922938dcb1d6f8",
        iconSrc: badgeCdn("0334688279c8359120922938dcb1d6f8"),
        directoryBadgeId: 1,
        rarity: 2,
        glowColor: "#5eacc2",
        matchTokens: ["platinum", "платин"],
        link: "https://discord.com/settings/premium"
    },
    {
        level: 6,
        shortLabel: "2y",
        tierName: "Diamond (2y)",
        tierNameRu: "Алмаз (2 года)",
        labelRu: "Алмаз (2 года)",
        months: 24,
        id: "premium_tenure_24_month_v2",
        label: "Nitro Diamond (2 Years)",
        description: "Nitro Diamond (2 Years)",
        icon: "0d61871f72bb9a33a7ae568c1fb4f20a",
        iconSrc: badgeCdn("0d61871f72bb9a33a7ae568c1fb4f20a"),
        directoryBadgeId: 1,
        rarity: 3,
        glowColor: "#6d5cf2",
        matchTokens: ["diamond", "алмаз", "бриллиант"],
        link: "https://discord.com/settings/premium"
    },
    {
        level: 7,
        shortLabel: "3y",
        tierName: "Emerald (3y)",
        tierNameRu: "Изумруд (3 года)",
        labelRu: "Изумруд (3 года)",
        months: 36,
        id: "premium_tenure_36_month_v2",
        label: "Nitro Emerald (3 Years)",
        description: "Nitro Emerald (3 Years)",
        icon: "11e2d339068b55d3a506cff34d3780f3",
        iconSrc: badgeCdn("11e2d339068b55d3a506cff34d3780f3"),
        directoryBadgeId: 1,
        rarity: 3,
        glowColor: "#32c102",
        matchTokens: ["emerald", "изумруд"],
        link: "https://discord.com/settings/premium"
    },
    {
        level: 8,
        shortLabel: "5y",
        tierName: "Ruby (5y)",
        tierNameRu: "Рубин (5 лет)",
        labelRu: "Рубин (5 лет)",
        months: 60,
        id: "premium_tenure_60_month_v2",
        label: "Nitro Ruby (5 Years)",
        description: "Nitro Ruby (5 Years)",
        icon: "cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4",
        iconSrc: badgeCdn("cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4"),
        directoryBadgeId: 1,
        rarity: 5,
        glowColor: "#e83068",
        matchTokens: ["ruby", "рубин"],
        link: "https://discord.com/settings/premium"
    },
    {
        level: 9,
        shortLabel: "6y+",
        tierName: "Opal (6y+)",
        tierNameRu: "Опал (6+ лет)",
        labelRu: "Опал (6+ лет)",
        months: 72,
        id: "premium_tenure_72_month_v2",
        label: "Nitro Opal (6+ Years)",
        description: "Nitro Opal (6+ Years)",
        icon: "5b154df19c53dce2af92c9b61e6be5e2",
        iconSrc: badgeCdn("5b154df19c53dce2af92c9b61e6be5e2"),
        directoryBadgeId: 1,
        rarity: 5,
        glowColor: "#829ae8",
        matchTokens: ["opal", "опал"],
        link: "https://discord.com/settings/premium"
    }
];

function ruYearsLabel(years: number): string {
    if (years === 1) return "1 год";
    if (years >= 2 && years <= 4) return `${years} года`;
    if (years >= 10) return "10+ лет";
    return `${years} лет`;
}

export const PROGRESSIVE_EARNABLE_BADGES: ProgressiveBadgeDef[] = [
    {
        id: "account_age",
        directoryBadgeId: 18,
        labelEn: "Account Age",
        labelRu: "Возраст учётной записи",
        unitEn: "years",
        unitRu: "лет",
        tiers: [
            { level: 1, shortLabel: "1y", tierName: "Seed", tierNameRu: "Семя (1 год)", value: 1, rarity: 1, iconSrc: contentSvg("dda73966211a0c16533f8fcd9f1f27c27a628ef562927270e79df9b9c5e6cb12"), tooltipEn: "Account created 1 year ago (Seed)", tooltipRu: `Учётная запись создана ${ruYearsLabel(1)} назад` },
            { level: 2, shortLabel: "2y", tierName: "Sprout", tierNameRu: "Росток (2 года)", value: 2, rarity: 1, iconSrc: contentSvg("74e1884f930b0d69986f92aeea77d3ff3d3d00c540f386b63e6ebb382d5e927d"), tooltipEn: "Account created 2 years ago (Sprout)", tooltipRu: `Учётная запись создана ${ruYearsLabel(2)} назад` },
            { level: 3, shortLabel: "3y", tierName: "Bud", tierNameRu: "Бутон (3 года)", value: 3, rarity: 1, iconSrc: contentSvg("217dab12dcb72d4c95f2863e9dddd5c42003345a001684ea55a736172f32eea1"), tooltipEn: "Account created 3 years ago (Bud)", tooltipRu: `Учётная запись создана ${ruYearsLabel(3)} назад` },
            { level: 4, shortLabel: "4y", tierName: "Sapling", tierNameRu: "Саженец (4 года)", value: 4, rarity: 2, iconSrc: contentSvg("26b89419a4f562ab31a1a72eac04833aa1026af937f1d53c088ec258df3db84b"), tooltipEn: "Account created 4 years ago (Sapling)", tooltipRu: `Учётная запись создана ${ruYearsLabel(4)} назад` },
            { level: 5, shortLabel: "5y", tierName: "Blossom", tierNameRu: "Цветение (5 лет)", value: 5, rarity: 2, iconSrc: contentSvg("1db184b6d10a61a37dc30efdc74d587560fac5291c8bb329977e93bb5a312602"), tooltipEn: "Account created 5 years ago (Blossom)", tooltipRu: `Учётная запись создана ${ruYearsLabel(5)} назад` },
            { level: 6, shortLabel: "6y", tierName: "Redwood", tierNameRu: "Секвойя (6 лет)", value: 6, rarity: 2, iconSrc: contentSvg("6b0f2ed5be272942eeabea3a0289027d164c7b1ce6a76166d1c928a57db762c5"), tooltipEn: "Account created 6 years ago (Redwood)", tooltipRu: `Учётная запись создана ${ruYearsLabel(6)} назад` },
            { level: 7, shortLabel: "7y", tierName: "Sequoia", tierNameRu: "Гигант (7 лет)", value: 7, rarity: 3, iconSrc: contentSvg("c095e3e73591843a22dc979d1fcfe3d6cf6841d1f51387d208d19f8bed01deb7"), tooltipEn: "Account created 7 years ago (Sequoia)", tooltipRu: `Учётная запись создана ${ruYearsLabel(7)} назад` },
            { level: 8, shortLabel: "8y", tierName: "Bristlecone", tierNameRu: "Древний (8 лет)", value: 8, rarity: 3, iconSrc: contentSvg("867feeff5acd481c80bae557c586718fb5390bbaaa1cbde55fae296a7884e799"), tooltipEn: "Account created 8 years ago (Bristlecone)", tooltipRu: `Учётная запись создана ${ruYearsLabel(8)} назад` },
            { level: 9, shortLabel: "9y", tierName: "Stromatolite", tierNameRu: "Строматолит (9 лет)", value: 9, rarity: 5, iconSrc: contentSvg("a6f4c487be2aa012f41f1fba40e664f914ede9251f4b967d890ab5c065a29fb7"), tooltipEn: "Account created 9 years ago (Stromatolite)", tooltipRu: `Учётная запись создана ${ruYearsLabel(9)} назад` },
            { level: 10, shortLabel: "10y+", tierName: "Primordial", tierNameRu: "Первозданный (10+ лет)", value: 10, rarity: 5, iconSrc: contentSvg("1d8caace0299b12bcc469c35ce927e838abd9c645a22fe7c556f4394e57fa79b"), tooltipEn: "Account created 10+ years ago (Primordial)", tooltipRu: `Учётная запись создана ${ruYearsLabel(10)} назад` }
        ]
    },
    {
        id: "streaming",
        directoryBadgeId: 19,
        labelEn: "Streaming",
        labelRu: "Стриминг",
        unitEn: "hours",
        unitRu: "ч.",
        tiers: [
            { level: 1, shortLabel: "1h", tierName: "Newcomer", tierNameRu: "Новичок (1 ч.)", value: 1, rarity: 1, iconSrc: contentSvg("c56b451e3bf04181182c2529e9bd3659e569ea80f582858090007f0752401b38"), tooltipEn: "Streaming — Newcomer (1 hour)", tooltipRu: "Стриминг — Новичок (1 час)" },
            { level: 2, shortLabel: "5h", tierName: "Fledgling", tierNameRu: "Начинающий (5 ч.)", value: 5, rarity: 1, iconSrc: contentSvg("2e25ba794f6f371ea0f52eb2d3c8fb2b04094a56f388515e13a9bd6d7949a018"), tooltipEn: "Streaming — Fledgling (5 hours)", tooltipRu: "Стриминг — Начинающий (5 часов)" },
            { level: 3, shortLabel: "20h", tierName: "Breakout", tierNameRu: "Прорыв (20 ч.)", value: 20, rarity: 1, iconSrc: contentSvg("4e847b4dca20fbf1c56d3a47cac3c9204f02113c9d5a270ebebdf12909c75848"), tooltipEn: "Streaming — Breakout (20 hours)", tooltipRu: "Стриминг — Прорыв (20 часов)" },
            { level: 4, shortLabel: "75h", tierName: "Standout", tierNameRu: "Заметный (75 ч.)", value: 75, rarity: 2, iconSrc: contentSvg("27d0e6939f13dcf113243fc9eac642b15e9764ad891e06c5ed78d45a17678582"), tooltipEn: "Streaming — Standout (75 hours)", tooltipRu: "Стриминг — Заметный (75 часов)" },
            { level: 5, shortLabel: "150h", tierName: "Trendsetter", tierNameRu: "Трендсеттер (150 ч.)", value: 150, rarity: 2, iconSrc: contentSvg("af681483be2035f14b0f2bfe2e25a8944c97149172938888ca1008edbe037aad"), tooltipEn: "Streaming — Trendsetter (150 hours)", tooltipRu: "Стриминг — Трендсеттер (150 часов)" },
            { level: 6, shortLabel: "300h", tierName: "Headliner", tierNameRu: "Хедлайнер (300 ч.)", value: 300, rarity: 2, iconSrc: contentSvg("e69a0c86a476c9782ea1d3e7b5ba308eec3d9d6a3eae6ab8af3180f67d16b468"), tooltipEn: "Streaming — Headliner (300 hours)", tooltipRu: "Стриминг — Хедлайнер (300 часов)" },
            { level: 7, shortLabel: "500h", tierName: "Star", tierNameRu: "Звезда (500 ч.)", value: 500, rarity: 3, iconSrc: contentSvg("06b6206db966635cf626651bdb94eacce5a23ab05dc7f600f7d31aa482b2058c"), tooltipEn: "Streaming — Star (500 hours)", tooltipRu: "Стриминг — Звезда (500 часов)" },
            { level: 8, shortLabel: "1k", tierName: "Sensation", tierNameRu: "Сенсация (1 000 ч.)", value: 1000, rarity: 3, iconSrc: contentSvg("1a3b9120ecd64c342083c37980b225d29ebf4544da6ab546c9268f87904c9dfe"), tooltipEn: "Streaming — Sensation (1,000 hours)", tooltipRu: "Стриминг — Сенсация (1 000 часов)" },
            { level: 9, shortLabel: "2k", tierName: "Visionary", tierNameRu: "Визионер (2 000 ч.)", value: 2000, rarity: 5, iconSrc: contentSvg("85f714b90ed3ceb1e00e1f2069bf3ebd564962fa940c92540061537a045e54ab"), tooltipEn: "Streaming — Visionary (2,000 hours)", tooltipRu: "Стриминг — Визионер (2 000 часов)" },
            { level: 10, shortLabel: "5k+", tierName: "Phenomenon", tierNameRu: "Феномен (5 000+ ч.)", value: 5000, rarity: 5, iconSrc: contentSvg("61331d04b7a9542b38bfa59583360c0b9b93c6496a04f99c0ab37fa1d83ec58a"), tooltipEn: "Streaming — Phenomenon (5,000+ hours)", tooltipRu: "Стриминг — Феномен (5 000+ часов)" }
        ]
    },
    {
        id: "game_variety",
        directoryBadgeId: 21,
        labelEn: "Game Variety",
        labelRu: "Разные игры",
        unitEn: "games",
        unitRu: "игр",
        tiers: [
            { level: 1, shortLabel: "2", tierName: "Sampler", tierNameRu: "Пробник (2 игры)", value: 2, rarity: 1, iconSrc: contentSvg("ed18d5976c01a4ea19f5a13af08f0547582405cbe48b098b0822e352b8e0a822"), tooltipEn: "Game Variety — Sampler (2 games)", tooltipRu: "Разные игры — 2 игры" },
            { level: 2, shortLabel: "5", tierName: "Dabbler", tierNameRu: "Любитель (5 игр)", value: 5, rarity: 1, iconSrc: contentSvg("e450d5279537db06ee47a104af520b884adaa7ffc3ef2627157526bf1c58e840"), tooltipEn: "Game Variety — Dabbler (5 games)", tooltipRu: "Разные игры — 5 игр" },
            { level: 3, shortLabel: "10", tierName: "Enthusiast", tierNameRu: "Энтузиаст (10 игр)", value: 10, rarity: 1, iconSrc: contentSvg("158a9d91b8ca9e96d4afeee38cd640fc51483a8196edb9af0c26e44727acafae"), tooltipEn: "Game Variety — Enthusiast (10 games)", tooltipRu: "Разные игры — 10 игр" },
            { level: 4, shortLabel: "15", tierName: "Ranger", tierNameRu: "Рейнджер (15 игр)", value: 15, rarity: 2, iconSrc: contentSvg("9e491942070007f64011ae4fc478926b96433698c07621fc43bafdd5efe83912"), tooltipEn: "Game Variety — Ranger (15 games)", tooltipRu: "Разные игры — 15 игр" },
            { level: 5, shortLabel: "20", tierName: "Explorer", tierNameRu: "Исследователь (20 игр)", value: 20, rarity: 2, iconSrc: contentSvg("e25fc55814262150e154ddb1a2b55fc5ed8ed5ba2ff1a22a33d4a41e651e370a"), tooltipEn: "Game Variety — Explorer (20 games)", tooltipRu: "Разные игры — 20 игр" },
            { level: 6, shortLabel: "30", tierName: "Adventurer", tierNameRu: "Искатель (30 игр)", value: 30, rarity: 2, iconSrc: contentSvg("542d5277e0001ea738d5eb57b247dcab9ce6e0c29493d5892203f6258fde55b9"), tooltipEn: "Game Variety — Adventurer (30 games)", tooltipRu: "Разные игры — 30 игр" },
            { level: 7, shortLabel: "40", tierName: "Voyager", tierNameRu: "Странник (40 игр)", value: 40, rarity: 3, iconSrc: contentSvg("082e693cb9ce98b81af618978d449409efc6522b061bc0eac6e88a949fd888c6"), tooltipEn: "Game Variety — Voyager (40 games)", tooltipRu: "Разные игры — 40 игр" },
            { level: 8, shortLabel: "60", tierName: "Maverick", tierNameRu: "Мастер (60 игр)", value: 60, rarity: 3, iconSrc: contentSvg("6fc242e9e8259c471a5e4599cd09af5476e622a572ff235883173913bf506103"), tooltipEn: "Game Variety — Maverick (60 games)", tooltipRu: "Разные игры — 60 игр" },
            { level: 9, shortLabel: "80", tierName: "Polymath", tierNameRu: "Эрудит (80 игр)", value: 80, rarity: 5, iconSrc: contentSvg("be9a4d119b8e0d7fc1df7e5a12081332637cb9c978a90377cb9c930500b2fbe6"), tooltipEn: "Game Variety — Polymath (80 games)", tooltipRu: "Разные игры — 80 игр" },
            { level: 10, shortLabel: "100+", tierName: "Universalist", tierNameRu: "Универсал (100+ игр)", value: 100, rarity: 5, iconSrc: contentSvg("fcc34d343451505c642f3397cec2669a2de3a4a410fb968f794b3a1a0dcd1728"), tooltipEn: "Game Variety — Universalist (100+ games)", tooltipRu: "Разные игры — 100+ игр" }
        ]
    },
    {
        id: "game_time",
        directoryBadgeId: 20,
        labelEn: "Game Time",
        labelRu: "Время игры",
        unitEn: "hours",
        unitRu: "ч.",
        tiers: [
            { level: 1, shortLabel: "1h", tierName: "Casual", tierNameRu: "Казуал (1 ч.)", value: 1, rarity: 1, iconSrc: contentSvg("b75fcc4dd1c65dfd4169a203e21023453fd6fe853c9b5c1fd839781fda98e80d"), tooltipEn: "Game Time — Casual (1 hour)", tooltipRu: "Время игры — 1 час" },
            { level: 2, shortLabel: "5h", tierName: "Recreational", tierNameRu: "Игрок (5 ч.)", value: 5, rarity: 1, iconSrc: contentSvg("f0f32cb2a0003475e443b76a7a2baf454356953ecb84195c7a08c3ce2fd95b70"), tooltipEn: "Game Time — Recreational (5 hours)", tooltipRu: "Время игры — 5 часов" },
            { level: 3, shortLabel: "20h", tierName: "Dedicated", tierNameRu: "Увлечённый (20 ч.)", value: 20, rarity: 1, iconSrc: contentSvg("e0c82f41bcad94a2a52713800fbef7687d0d2c6a6066b09d5e5876156d086e1a"), tooltipEn: "Game Time — Dedicated (20 hours)", tooltipRu: "Время игры — 20 часов" },
            { level: 4, shortLabel: "75h", tierName: "Committed", tierNameRu: "Преданный (75 ч.)", value: 75, rarity: 2, iconSrc: contentSvg("16f2aeb7465c99efce4d67d9333e3ddcf7435d6e60d2f5f93dc0c07bc7c5a69b"), tooltipEn: "Game Time — Committed (75 hours)", tooltipRu: "Время игры — 75 часов" },
            { level: 5, shortLabel: "150h", tierName: "Serious", tierNameRu: "Серьёзный (150 ч.)", value: 150, rarity: 2, iconSrc: contentSvg("ba26e83fa68189b41837184e38706f41c288dd29ffba266035d1a5ad9adbae22"), tooltipEn: "Game Time — Serious (150 hours)", tooltipRu: "Время игры — 150 часов" },
            { level: 6, shortLabel: "300h", tierName: "Devoted", tierNameRu: "Ветеран (300 ч.)", value: 300, rarity: 2, iconSrc: contentSvg("851b194288f1913ece6c8d99976519e48210580d6f42d994f21e37801611ad54"), tooltipEn: "Game Time — Devoted (300 hours)", tooltipRu: "Время игры — 300 часов" },
            { level: 7, shortLabel: "500h", tierName: "Seasoned", tierNameRu: "Закалённый (500 ч.)", value: 500, rarity: 3, iconSrc: contentSvg("8b10f5c0c30abbd521be5afc2e0dd4ec6da18bfbc689f06d93a51d06577cd84a"), tooltipEn: "Game Time — Seasoned (500 hours)", tooltipRu: "Время игры — 500 часов" },
            { level: 8, shortLabel: "1k", tierName: "Ironclad", tierNameRu: "Железный (1 000 ч.)", value: 1000, rarity: 3, iconSrc: contentSvg("d705628490898f2cc22d669cf8b415bc03fed1ddaf98a2a8cbd97442a509293c"), tooltipEn: "Game Time — Ironclad (1,000 hours)", tooltipRu: "Время игры — 1 000 часов" },
            { level: 9, shortLabel: "2k", tierName: "Unshakeable", tierNameRu: "Несокрушимый (2 000 ч.)", value: 2000, rarity: 5, iconSrc: contentSvg("2bddcbc9f9959dab805eb7196c8112ce9dc68b09766c8193ab499b1870e44ac7"), tooltipEn: "Game Time — Unshakeable (2,000 hours)", tooltipRu: "Время игры — 2 000 часов" },
            { level: 10, shortLabel: "5k+", tierName: "Eternal", tierNameRu: "Вечный (5 000+ ч.)", value: 5000, rarity: 5, iconSrc: contentSvg("457ce4e657f0ced23197891cc3d75b7de29cafa065cdb8cbb81060ac0e63b07f"), tooltipEn: "Game Time — Eternal (5,000+ hours)", tooltipRu: "Время игры — 5 000+ часов" }
        ]
    },
    {
        id: "gifting",
        directoryBadgeId: 17,
        labelEn: "Gifting",
        labelRu: "Подарки",
        unitEn: "gifts",
        unitRu: "подарков",
        tiers: [
            { level: 1, shortLabel: "1", tierName: "Patron", tierNameRu: "Меценат (1)", value: 1, rarity: 1, iconSrc: badgeCdn("ac305d1b9481f312ce4419e7f8296558"), tooltipEn: "Gifting — Patron (1 gift sent)", tooltipRu: "Подарки — Меценат (1 подарок)" },
            { level: 2, shortLabel: "2", tierName: "Champion", tierNameRu: "Чемпион (2)", value: 2, rarity: 1, iconSrc: badgeCdn("8b7792c4f65953d3ff564f23429cb79e"), tooltipEn: "Gifting — Champion (2 gifts sent)", tooltipRu: "Подарки — Чемпион (2 подарка)" },
            { level: 3, shortLabel: "3", tierName: "Luminary", tierNameRu: "Светоч (3)", value: 3, rarity: 2, iconSrc: badgeCdn("3119f5504b2cd09576a323908c7c3517"), tooltipEn: "Gifting — Luminary (3 gifts sent)", tooltipRu: "Подарки — Светоч (3 подарка)" },
            { level: 4, shortLabel: "6", tierName: "Icon", tierNameRu: "Икона (6)", value: 6, rarity: 2, iconSrc: badgeCdn("64f2413c9b9803661322aaad25826b62"), tooltipEn: "Gifting — Icon (6 gifts sent)", tooltipRu: "Подарки — Икона (6 подарков)" },
            { level: 5, shortLabel: "10", tierName: "Hero", tierNameRu: "Герой (10)", value: 10, rarity: 3, iconSrc: badgeCdn("77d65b1f210014a11eb1582ee06ab684"), tooltipEn: "Gifting — Hero (10 gifts sent)", tooltipRu: "Подарки — Герой (10 подарков)" },
            { level: 6, shortLabel: "20+", tierName: "Legend", tierNameRu: "Легенда (20+)", value: 20, rarity: 5, iconSrc: badgeCdn("7fe346cfc5da1340087d8759a9e7a395"), tooltipEn: "Gifting — Legend (20+ gifts sent)", tooltipRu: "Подарки — Легенда (20+ подарков)" }
        ]
    },
    {
        id: "quest_completed",
        directoryBadgeId: 14,
        labelEn: "Quests",
        labelRu: "Задания",
        unitEn: "quests",
        unitRu: "заданий",
        tiers: [
            { level: 1, shortLabel: "1", tierName: "1 Quest", tierNameRu: "1 задание", value: 1, rarity: 1, iconSrc: badgeCdn("7d9ae358c8c5e118768335dbe68b4fb8"), tooltipEn: "Completed 1 Quest", tooltipRu: "Выполнено заданий: 1" },
            { level: 2, shortLabel: "5", tierName: "5 Quests", tierNameRu: "5 заданий", value: 5, rarity: 1, iconSrc: badgeCdn("7d9ae358c8c5e118768335dbe68b4fb8"), tooltipEn: "Completed 5 Quests", tooltipRu: "Выполнено заданий: 5" },
            { level: 3, shortLabel: "10", tierName: "10 Quests", tierNameRu: "10 заданий", value: 10, rarity: 2, iconSrc: badgeCdn("7d9ae358c8c5e118768335dbe68b4fb8"), tooltipEn: "Completed 10 Quests", tooltipRu: "Выполнено заданий: 10" },
            { level: 4, shortLabel: "25", tierName: "25 Quests", tierNameRu: "25 заданий", value: 25, rarity: 2, iconSrc: badgeCdn("7d9ae358c8c5e118768335dbe68b4fb8"), tooltipEn: "Completed 25 Quests", tooltipRu: "Выполнено заданий: 25" },
            { level: 5, shortLabel: "50", tierName: "50 Quests", tierNameRu: "50 заданий", value: 50, rarity: 3, iconSrc: badgeCdn("7d9ae358c8c5e118768335dbe68b4fb8"), tooltipEn: "Completed 50 Quests", tooltipRu: "Выполнено заданий: 50" },
            { level: 6, shortLabel: "100+", tierName: "100+ Quests", tierNameRu: "100+ заданий", value: 100, rarity: 5, iconSrc: badgeCdn("7d9ae358c8c5e118768335dbe68b4fb8"), tooltipEn: "Completed 100+ Quests", tooltipRu: "Выполнено заданий: 100+" }
        ]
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
        id: "orb_profile_badge",
        label: "Orbs Apprentice",
        description: "Orbs Apprentice",
        icon: "orb_profile_badge",
        iconSrc: "https://cdn.discordapp.com/assets/content/7ec17eb0599fb95fce5411a3261bcbf6aaa81ce85ec91bcf1038f4cf36d35712.png",
        directoryBadgeId: 16,
        rarity: 2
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

const PROGRESSIVE_BADGE_MAP = new Map<ProgressiveEarnableId, ProgressiveBadgeDef>(
    PROGRESSIVE_EARNABLE_BADGES.map(b => [b.id, b])
);

const BOOST_BADGE_MAP = new Map<number, BoostBadgeDef>(
    BOOST_BADGES.map(b => [b.level, b])
);

const NITRO_BADGE_MAP = new Map<number, NitroTenureBadgeDef>(
    NITRO_TENURE_BADGES.map(b => [b.level, b])
);

const VOID_TIER_MAP = new Map<number, VoidTierDef>(
    VOID_EVOLUTION_TIERS.map(b => [b.level, b])
);

function isRussianLocale(): boolean {
    return typeof navigator !== "undefined" && /^ru/i.test(navigator.language || "");
}

function getMonthsAgoDate(months: number, extraDays = 10): Date {
    const now = new Date();
    const totalMonths = now.getFullYear() * 12 + now.getMonth() - Math.max(0, months);
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = ((totalMonths % 12) + 12) % 12;
    const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    const d = new Date(
        targetYear,
        targetMonth,
        Math.min(now.getDate(), maxDay),
        now.getHours(),
        now.getMinutes(),
        now.getSeconds()
    );
    d.setDate(d.getDate() - extraDays);
    return d;
}

function getYearsAgoDate(years: number): Date {
    return getMonthsAgoDate(Math.max(1, years) * 12, 10);
}

export function getNitroSinceIso(override?: BadgesOverride | null): string | undefined {
    const level = getEffectiveNitroLevel(override);
    if (level < 1) return undefined;
    const def = NITRO_BADGE_MAP.get(level);
    const months = def?.months ?? 0;
    return getMonthsAgoDate(months, 10).toISOString();
}

export function getBoostSinceIso(override?: BadgesOverride | null): string | undefined {
    const level = override?.boostLevel ?? 0;
    if (level < 1) return undefined;
    const def = BOOST_BADGE_MAP.get(level);
    return getMonthsAgoDate(def?.months ?? 1, 10).toISOString();
}

function formatSinceDate(months: number, extraDays = 10): string {
    const d = getMonthsAgoDate(months, extraDays);
    const locale = typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";
    try {
        return d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
    } catch {
        return d.toISOString().slice(0, 10);
    }
}

function formatNitroTooltip(def: NitroTenureBadgeDef): string {
    const dateStr = formatSinceDate(def.months, 10);
    if (isRussianLocale()) {
        return `Подписчик Nitro с ${dateStr}`;
    }
    return `Subscriber since ${dateStr}`;
}

function formatBoostTooltip(def: BoostBadgeDef): string {
    const dateStr = formatSinceDate(def.months, 10);
    if (isRussianLocale()) {
        return `Бустит сервер с ${dateStr}`;
    }
    return `Server boosting since ${dateStr}`;
}

function extractLiveDirectoryIcon(dirBadge: any, tierIdx?: number): string | undefined {
    if (!dirBadge || typeof dirBadge !== "object" || isThirdPartyOrbsBadge(dirBadge)) return undefined;
    if (Array.isArray(dirBadge.tiers) && dirBadge.tiers.length > 0) {
        const tier = typeof tierIdx === "number"
            ? dirBadge.tiers[Math.min(dirBadge.tiers.length - 1, Math.max(0, tierIdx))]
            : (dirBadge.tiers.find((t: any) => t?.key === dirBadge.current_tier) ?? dirBadge.tiers[0]);
        const tierUrl = tier?.simple_icon_url ?? tier?.simple_icon_raster_url ?? tier?.complex_icon_static_url;
        if (typeof tierUrl === "string" && tierUrl && !tierUrl.startsWith("data:")) return tierUrl;
    }
    const url = dirBadge.simple_icon_url ?? dirBadge.simple_icon_raster_url ?? dirBadge.complex_icon_static_url;
    return typeof url === "string" && url && !url.startsWith("data:") ? url : undefined;
}

function getTierThreshold(tier: any): number | undefined {
    if (!tier || typeof tier !== "object") return undefined;
    if (typeof tier.threshold === "number") return tier.threshold;
    if (Array.isArray(tier.requirements)) {
        for (const req of tier.requirements) {
            if (typeof req?.threshold === "number") return req.threshold;
        }
    }
    return undefined;
}

function findMatchingNitroTierIndex(tiers: any[], nitroLevel: number): number {
    if (!Array.isArray(tiers) || tiers.length === 0) return -1;
    const def = NITRO_BADGE_MAP.get(nitroLevel);
    if (def) {
        // 1. Exact tier key match (e.g. "premium" or "premium_tenure_72_month_v2")
        const byExactKey = tiers.findIndex(t => t?.key === def.id);
        if (byExactKey >= 0) return byExactKey;

        // 2. Exact requirement threshold match (0, 1, 3, 6, 12, 24, 36, 60, 72 months)
        if (def.months > 0) {
            const byThreshold = tiers.findIndex(t => getTierThreshold(t) === def.months);
            if (byThreshold >= 0) return byThreshold;
        } else {
            const byStarterThreshold = tiers.findIndex(t => {
                const th = getTierThreshold(t);
                return th === 0 || (th === undefined && (!Array.isArray(t?.requirements) || t.requirements.length === 0));
            });
            if (byStarterThreshold >= 0) return byStarterThreshold;
        }

        // 3. Key / localized tier name token match (e.g. "opal"/"опал", "ruby"/"рубин", "72_month")
        const byKeyOrName = tiers.findIndex(t => {
            const key = String(t?.key ?? "").toLowerCase();
            const name = String(t?.name ?? "").toLowerCase();
            if (def.months > 0 && (key.includes(`_${def.months}_month`) || key.includes(`${def.months}_month`) || key === `${def.months}m`)) {
                return true;
            }
            return def.matchTokens.some(tok => key.includes(tok) || name.includes(tok));
        });
        if (byKeyOrName >= 0) return byKeyOrName;
    }

    // 4. Length-aware positional fallback:
    //    - 9 tiers (Starter 0m + Bronze 1m .. Opal 72m): level 1..9 -> index 0..8
    //    - 8 tiers (Bronze 1m .. Opal 72m only):         level 1 -> -1, level 2..9 -> index 0..7
    if (tiers.length >= NITRO_TENURE_BADGES.length) {
        return Math.min(tiers.length - 1, Math.max(0, nitroLevel - 1));
    }
    if (nitroLevel <= 1) {
        return -1;
    }
    return Math.min(tiers.length - 1, Math.max(0, nitroLevel - 2));
}

function findMatchingBoostTierIndex(tiers: any[], boostLevel: number): number {
    if (!Array.isArray(tiers) || tiers.length === 0) return -1;
    const def = BOOST_BADGE_MAP.get(boostLevel);
    if (def) {
        const byExactKey = tiers.findIndex(t => t?.key === def.id);
        if (byExactKey >= 0) return byExactKey;
        const byThreshold = tiers.findIndex(t => getTierThreshold(t) === def.months);
        if (byThreshold >= 0) return byThreshold;
    }
    return Math.min(tiers.length - 1, Math.max(0, boostLevel - 1));
}

function findMatchingVoidTierIndex(tiers: any[], voidLevel: number): number {
    if (!Array.isArray(tiers) || tiers.length === 0) return -1;
    const def = VOID_TIER_MAP.get(voidLevel);
    if (def) {
        const byThreshold = tiers.findIndex(t => getTierThreshold(t) === def.orbs);
        if (byThreshold >= 0) return byThreshold;
        const byToken = tiers.findIndex(t => {
            const key = String(t?.key ?? "").toLowerCase();
            const name = String(t?.name ?? "").toLowerCase();
            return def.matchTokens.some(tok => key.includes(tok) || name.includes(tok));
        });
        if (byToken >= 0) return byToken;
    }
    return Math.min(tiers.length - 1, Math.max(0, voidLevel - 1));
}

function buildFallbackVoidTiers(): any[] {
    const ru = isRussianLocale();
    return VOID_EVOLUTION_TIERS.map(t => ({
        key: `orb_void_tier_${t.level}`,
        name: ru ? t.nameRu : t.nameEn,
        milestone_text: ru ? `${t.orbsLabel} Orbs в Бездне` : `${t.orbsLabel} Orbs burned`,
        requirements: [{ threshold: t.orbs, unit: "burnt_orbs" }],
        simple_icon_url: t.iconSrc,
        simple_icon_raster_url: t.iconSrc,
        complex_icon_static_url: t.iconSrc,
        rarity: t.rarity
    }));
}

function buildFallbackNitroTiers(): any[] {
    const ru = isRussianLocale();
    return NITRO_TENURE_BADGES.map(t => ({
        key: t.id,
        name: ru ? t.labelRu : t.tierName,
        milestone_text: t.months === 0
            ? (ru ? "Подписчик Nitro" : "Nitro Subscriber")
            : ru
                ? (t.months >= 12 ? `${t.months / 12} г. с Nitro` : `${t.months} мес. с Nitro`)
                : (t.months >= 12 ? `${t.months / 12} yr Nitro` : `${t.months} mo Nitro`),
        requirements: t.months > 0 ? [{ threshold: t.months }] : [],
        simple_icon_url: t.iconSrc,
        simple_icon_raster_url: t.iconSrc,
        complex_icon_static_url: t.iconSrc,
        rarity: t.rarity ?? 1
    }));
}

function buildFallbackProgressiveTiers(def: ProgressiveBadgeDef): any[] {
    const ru = isRussianLocale();
    return def.tiers.map(t => ({
        key: `${def.id}_tier_${t.level}`,
        name: ru ? t.tierNameRu : t.tierName,
        milestone_text: ru ? t.tooltipRu : t.tooltipEn,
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
    voidLevel?: number;
    progressiveId?: ProgressiveEarnableId;
    progressiveLevel?: number;
}

export function buildCustomBadgeEntries(
    override?: BadgesOverride | null,
    userId?: string
): DiscordProfileBadgeEntry[] {
    if (!hasCustomBadges(override)) {
        return [];
    }

    const ru = isRussianLocale();
    const entries: DiscordProfileBadgeEntry[] = [];
    const seen = new Set<string>();
    const rawCatalog = userId ? getRawDirectoryBadges(userId) : [];
    const rawByDirId = new Map<string, any>();
    for (const item of rawCatalog) {
        if (item && typeof item === "object" && item.badge_id != null) {
            rawByDirId.set(String(item.badge_id), item);
        }
    }

    // 1. Nitro Subscription Tenure
    const nitroLevel = getEffectiveNitroLevel(override);
    if (nitroLevel >= 1) {
        const nitro = NITRO_BADGE_MAP.get(nitroLevel);
        if (nitro) {
            const liveDir = rawByDirId.get("1");
            const tierIdx = liveDir?.tiers
                ? findMatchingNitroTierIndex(liveDir.tiers, nitroLevel)
                : -1;
            const liveIcon = tierIdx >= 0 ? extractLiveDirectoryIcon(liveDir, tierIdx) : undefined;

            seen.add(nitro.id);
            entries.push({
                id: nitro.id,
                name: ru ? nitro.labelRu : nitro.label,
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

    // 1.5. The Void Evolution ("Бездна", ORB_VOID badge_id: 23)
    const voidLevel = override?.voidLevel ?? 0;
    if (voidLevel >= 1 && voidLevel <= 10) {
        const voidDef = VOID_TIER_MAP.get(voidLevel);
        if (voidDef && !seen.has("orb_void")) {
            const liveDir = rawByDirId.get("23") ?? (userId ? getRawDirectoryBadgeById(23, userId) : undefined);
            const tierIdx = liveDir?.tiers
                ? findMatchingVoidTierIndex(liveDir.tiers, voidLevel)
                : -1;
            const liveIcon = tierIdx >= 0 ? extractLiveDirectoryIcon(liveDir, tierIdx) : undefined;
            const stageName = ru ? voidDef.nameRu : voidDef.nameEn;

            seen.add("orb_void");
            entries.push({
                id: "orb_void",
                name: ru ? "Бездна" : "The Void",
                description: ru
                    ? `Бездна — ${stageName} (${voidDef.orbsLabel} Orbs)`
                    : `The Void — ${stageName} (${voidDef.orbsLabel} Orbs)`,
                icon: "orb_void",
                iconSrc: liveIcon ?? voidDef.iconSrc,
                directoryBadgeId: 23,
                rarity: voidDef.rarity,
                obtainedAt: new Date().toISOString(),
                voidLevel
            });
        }
    }

    // 2. Progressive Earnable Badges (Account Age, Streaming, Game Variety, Game Time, Gifting, Quests)
    if (override?.earnableLevels) {
        for (const def of PROGRESSIVE_EARNABLE_BADGES) {
            const level = override.earnableLevels[def.id] ?? 0;
            if (level < 1) continue;
            const tier = def.tiers[Math.min(def.tiers.length - 1, level - 1)];
            if (!tier || seen.has(def.id)) continue;

            const liveDir = rawByDirId.get(String(def.directoryBadgeId));
            const liveIcon = extractLiveDirectoryIcon(liveDir, level - 1);
            const obtainedAt = def.id === "account_age"
                ? getYearsAgoDate(tier.value).toISOString()
                : new Date().toISOString();

            seen.add(def.id);
            entries.push({
                id: def.id,
                name: ru ? def.labelRu : def.labelEn,
                description: ru ? tier.tooltipRu : tier.tooltipEn,
                icon: def.id,
                iconSrc: liveIcon ?? tier.iconSrc,
                directoryBadgeId: def.directoryBadgeId,
                rarity: tier.rarity ?? 1,
                obtainedAt,
                progressiveId: def.id,
                progressiveLevel: level
            });
        }
    }

    // 3. Standard Discord Profile Badges (pure official Discord badges only)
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

    // 4. Server Boosting Level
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
    const hasCustomVoid = (override?.voidLevel ?? 0) >= 1;

    const filteredBase = base.filter(item => {
        if (!item || typeof item !== "object") return false;
        const id = String((item as any).id ?? "");
        if (!id) return true;
        if (customIds.has(id)) return false;
        if (hasCustomBoost && id.startsWith("guild_booster_lvl")) return false;
        if (hasCustomNitro && (id === "premium" || id.startsWith("premium_tenure_"))) return false;
        if (hasCustomVoid && (id === "orb_void" || id.startsWith("orb_void_"))) return false;
        if (override?.earnableLevels) {
            for (const [progId, lvl] of Object.entries(override.earnableLevels)) {
                if (typeof lvl === "number" && lvl >= 1 && (id === progId || id.startsWith(`${progId}_`))) {
                    return false;
                }
            }
        }
        return true;
    });

    return [...custom, ...filteredBase];
}

function toDirectoryBadgeEntry(
    entry: DiscordProfileBadgeEntry,
    userId: string,
    existingMatch?: Record<string, any>
): Record<string, any> {
    const cleanExisting = existingMatch && !isThirdPartyOrbsBadge(existingMatch) ? existingMatch : undefined;
    const hasExistingTiers = Array.isArray(cleanExisting?.tiers) && cleanExisting.tiers.length > 0;

    // 1. Nitro Subscription Tenure (badge_id === 1): preserve full tier progress grid!
    if (entry.directoryBadgeId === 1 && entry.nitroLevel && entry.nitroLevel >= 1) {
        const tiers = hasExistingTiers ? cleanExisting!.tiers : buildFallbackNitroTiers();
        const selectedIdx = findMatchingNitroTierIndex(tiers, entry.nitroLevel);
        const selectedTier = selectedIdx >= 0 ? tiers[selectedIdx] : undefined;
        const nextTier = selectedIdx >= 0
            ? (selectedIdx + 1 < tiers.length ? tiers[selectedIdx + 1] : null)
            : (tiers[0] ?? null);
        const nitroDef = NITRO_BADGE_MAP.get(entry.nitroLevel);
        const targetMonths = nitroDef?.months ?? 0;
        const obtainedIso = entry.obtainedAt ?? getMonthsAgoDate(targetMonths, 10).toISOString();

        // Populate ONLY tiers up to selectedIdx so higher tiers never stay spuriously unlocked.
        const tierObtainedAt: Record<string, string> = {};
        if (selectedIdx >= 0) {
            for (let i = 0; i <= selectedIdx; i++) {
                if (tiers[i]?.key) {
                    tierObtainedAt[tiers[i].key] = obtainedIso;
                }
            }
        }

        const selectedThreshold = getTierThreshold(selectedTier) ?? targetMonths;
        const nextThreshold = getTierThreshold(nextTier) ?? selectedThreshold;
        const nextProgress = Array.isArray(cleanExisting?.progress)
            ? cleanExisting!.progress.map((p: any) => ({
                ...p,
                current: selectedThreshold,
                threshold: nextThreshold,
                progress_helper_text: undefined
            }))
            : cleanExisting?.progress;

        const tierSimple = selectedTier?.simple_icon_url ?? entry.iconSrc;
        const tierRaster = selectedTier?.simple_icon_raster_url ?? tierSimple;
        const tierComplexStatic = selectedTier?.complex_icon_static_url ?? tierSimple;
        const tierComplexAnim = selectedTier?.complex_icon_animated_url;

        return {
            ...(cleanExisting ?? {}),
            badge_id: 1,
            name: cleanExisting?.name ?? "Nitro",
            description: cleanExisting?.description ?? entry.description,
            info_label: undefined,
            rarity: selectedTier?.rarity ?? entry.rarity ?? cleanExisting?.rarity ?? 1,
            simple_icon_url: tierSimple,
            simple_icon_raster_url: tierRaster,
            complex_icon_static_url: tierComplexStatic,
            complex_icon_animated_url: tierComplexAnim,
            obtained_at: obtainedIso,
            tier_obtained_at: tierObtainedAt,
            owned: true,
            hidden: false,
            is_earnable: cleanExisting?.is_earnable ?? true,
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
        const tiers = cleanExisting!.tiers;
        const selectedIdx = findMatchingBoostTierIndex(tiers, entry.boostLevel);
        const selectedTier = selectedIdx >= 0 ? tiers[selectedIdx] : tiers[0];
        const nextTier = selectedIdx >= 0 && selectedIdx + 1 < tiers.length ? tiers[selectedIdx + 1] : null;
        const obtainedIso = entry.obtainedAt ?? getMonthsAgoDate(1, 5).toISOString();

        const tierObtainedAt: Record<string, string> = {
            ...(cleanExisting?.tier_obtained_at ?? {})
        };
        for (let i = 0; i <= Math.max(0, selectedIdx); i++) {
            if (tiers[i]?.key) {
                tierObtainedAt[tiers[i].key] = obtainedIso;
            }
        }

        return {
            ...(cleanExisting ?? {}),
            badge_id: 12,
            info_label: undefined,
            rarity: selectedTier?.rarity ?? entry.rarity ?? cleanExisting?.rarity ?? 1,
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

    // 2.5. The Void Evolution ("Бездна", badge_id === 23): native burnt_orbs progress & stats!
    if (entry.directoryBadgeId === 23 && entry.voidLevel && entry.voidLevel >= 1) {
        const ru = isRussianLocale();
        const voidDef = VOID_TIER_MAP.get(entry.voidLevel);
        const tiers = hasExistingTiers ? cleanExisting!.tiers : buildFallbackVoidTiers();
        const selectedIdx = findMatchingVoidTierIndex(tiers, entry.voidLevel);
        const selectedTier = selectedIdx >= 0 ? tiers[selectedIdx] : tiers[0];
        const nextTier = selectedIdx >= 0 && selectedIdx + 1 < tiers.length ? tiers[selectedIdx + 1] : null;
        const obtainedIso = entry.obtainedAt ?? new Date().toISOString();

        const tierObtainedAt: Record<string, string> = {};
        if (selectedIdx >= 0) {
            for (let i = 0; i <= selectedIdx; i++) {
                if (tiers[i]?.key) {
                    tierObtainedAt[tiers[i].key] = obtainedIso;
                }
            }
        }

        const selectedOrbs = getTierThreshold(selectedTier) ?? voidDef?.orbs ?? 1;
        const nextThreshold = getTierThreshold(nextTier) ?? selectedOrbs;
        const baseStats = Array.isArray(cleanExisting?.stats)
            ? cleanExisting!.stats.filter((s: any) => s?.unit !== "burnt_orbs")
            : [];
        const nextStats = [...baseStats, { unit: "burnt_orbs", value: selectedOrbs }];
        const nextProgress = Array.isArray(cleanExisting?.progress) && cleanExisting!.progress.length > 0
            ? cleanExisting!.progress.map((p: any) => ({
                ...p,
                current: selectedOrbs,
                threshold: nextThreshold,
                progress_helper_text: undefined
            }))
            : [{
                current: selectedOrbs,
                threshold: nextThreshold,
                unit: "burnt_orbs"
            }];

        const iconUrl = selectedTier?.simple_icon_url ?? entry.iconSrc;
        const rasterUrl = selectedTier?.simple_icon_raster_url ?? iconUrl;
        const complexStatic = selectedTier?.complex_icon_static_url ?? iconUrl;
        const complexAnim = selectedTier?.complex_icon_animated_url;

        return {
            ...(cleanExisting ?? {}),
            badge_id: 23,
            name: cleanExisting?.name ?? (ru ? "Бездна" : "The Void"),
            description: cleanExisting?.description ?? (ru
                ? "Бросайте Orbs в Бездну, чтобы развивать этот значок."
                : "Throw Orbs into The Void to evolve this badge."),
            info_label: undefined,
            rarity: selectedTier?.rarity ?? voidDef?.rarity ?? cleanExisting?.rarity ?? 1,
            simple_icon_url: iconUrl,
            simple_icon_raster_url: rasterUrl,
            complex_icon_static_url: complexStatic,
            complex_icon_animated_url: complexAnim,
            obtained_at: obtainedIso,
            tier_obtained_at: tierObtainedAt,
            owned: true,
            hidden: false,
            is_earnable: cleanExisting?.is_earnable ?? true,
            tiers,
            current_tier: selectedTier?.key,
            next_tier: nextTier?.key ?? null,
            stats: nextStats,
            progress: nextProgress,
            userId,
            originalBadgeId: "orb_void"
        };
    }

    // 3. Progressive Earnable Badges (Account Age, Streaming, Game Variety, Game Time, Gifting, Quests)
    if (entry.progressiveId && entry.progressiveLevel && entry.progressiveLevel >= 1) {
        const progDef = PROGRESSIVE_BADGE_MAP.get(entry.progressiveId);
        const tierDef = progDef?.tiers[Math.min((progDef.tiers.length) - 1, entry.progressiveLevel - 1)];
        const tiers = hasExistingTiers
            ? cleanExisting!.tiers
            : (progDef ? buildFallbackProgressiveTiers(progDef) : []);
        const selectedIdx = tiers.length > 0
            ? Math.min(tiers.length - 1, Math.max(0, entry.progressiveLevel - 1))
            : -1;
        const selectedTier = selectedIdx >= 0 ? tiers[selectedIdx] : undefined;
        const nextTier = selectedIdx >= 0 && selectedIdx + 1 < tiers.length ? tiers[selectedIdx + 1] : null;
        const obtainedIso = entry.obtainedAt ?? new Date().toISOString();

        const tierObtainedAt: Record<string, string> = {
            ...(cleanExisting?.tier_obtained_at ?? {})
        };
        for (let i = 0; i <= Math.max(0, selectedIdx); i++) {
            if (tiers[i]?.key) {
                tierObtainedAt[tiers[i].key] = obtainedIso;
            }
        }

        const targetVal = tierDef?.value ?? entry.progressiveLevel;
        const nextProgress = Array.isArray(cleanExisting?.progress)
            ? cleanExisting!.progress.map((p: any) => ({
                ...p,
                current: typeof selectedTier?.threshold === "number" ? selectedTier.threshold : targetVal
            }))
            : cleanExisting?.progress;

        const iconUrl = selectedTier?.simple_icon_url ?? entry.iconSrc;
        const rasterUrl = selectedTier?.simple_icon_raster_url ?? iconUrl;
        const complexUrl = selectedTier?.complex_icon_static_url ?? iconUrl;

        return {
            ...(cleanExisting ?? {}),
            badge_id: entry.directoryBadgeId,
            name: cleanExisting?.name ?? entry.name,
            description: cleanExisting?.description ?? entry.description,
            info_label: hasExistingTiers ? undefined : entry.description,
            rarity: selectedTier?.rarity ?? tierDef?.rarity ?? cleanExisting?.rarity ?? 1,
            simple_icon_url: iconUrl,
            simple_icon_raster_url: rasterUrl,
            complex_icon_static_url: complexUrl,
            complex_icon_animated_url: selectedTier?.complex_icon_animated_url ?? cleanExisting?.complex_icon_animated_url,
            obtained_at: obtainedIso,
            tier_obtained_at: tierObtainedAt,
            owned: true,
            hidden: false,
            is_earnable: cleanExisting?.is_earnable ?? true,
            tiers,
            current_tier: selectedTier?.key,
            next_tier: nextTier?.key ?? null,
            ...(nextProgress ? { progress: nextProgress } : {}),
            userId,
            originalBadgeId: entry.id
        };
    }

    // 4. Standard non-tiered Discord badge
    return {
        ...(cleanExisting ?? {}),
        badge_id: entry.directoryBadgeId,
        name: cleanExisting?.name ?? entry.name,
        description: cleanExisting?.description ?? entry.description,
        info_label: cleanExisting?.info_label,
        rarity: cleanExisting?.rarity ?? entry.rarity ?? 1,
        simple_icon_url: cleanExisting?.simple_icon_url ?? entry.iconSrc,
        simple_icon_raster_url: cleanExisting?.simple_icon_raster_url ?? entry.iconSrc,
        complex_icon_static_url: cleanExisting?.complex_icon_static_url ?? entry.iconSrc,
        obtained_at: entry.obtainedAt ?? cleanExisting?.obtained_at,
        owned: true,
        hidden: false,
        is_earnable: cleanExisting?.is_earnable ?? false,
        tiers: cleanExisting?.tiers ?? [],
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
        if (item && typeof item === "object" && item.badge_id != null && !isThirdPartyOrbsBadge(item)) {
            existingByDirId.set(String(item.badge_id), item);
        }
    }

    const result: any[] = [];
    const emittedIds = new Set<string>();

    for (const entry of custom) {
        const key = String(entry.directoryBadgeId);
        if (emittedIds.has(key)) continue;
        emittedIds.add(key);
        result.push(toDirectoryBadgeEntry(entry, userId, existingByDirId.get(key)));
    }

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
    const currentUserId = UserStore?.getCurrentUser?.()?.id;
    const nitroLevel = getEffectiveNitroLevel(value);
    const current: BadgesOverride = {
        selected: (value?.selected ?? []).filter(id => id !== "premium" && !id.startsWith("dir:")),
        boostLevel: value?.boostLevel ?? 0,
        nitroLevel,
        voidLevel: value?.voidLevel ?? 0,
        earnableLevels: value?.earnableLevels ? { ...value.earnableLevels } : {},
        hideOriginal: Boolean(value?.hideOriginal)
    };
    const selectedSet = useMemo(() => new Set(current.selected), [current.selected]);

    // Trigger Discord's official /users/@me/badges/23 summary fetch once so all 10 live Void icons load automatically.
    useEffect(() => {
        if (currentUserId) {
            void ensureVoidBadgeCatalogLoaded(currentUserId);
        }
    }, [currentUserId]);

    // Read clean Discord catalog (automatically filtering out third-party OrbsBadgeUpgrader entries!)
    const rawCatalog = useStateFromStores(
        [BadgeDirectoryStore],
        () => getRawDirectoryBadges(currentUserId),
        [currentUserId]
    );
    const liveVoidDir = useStateFromStores(
        [BadgeDirectoryStore],
        () => getRawDirectoryBadgeById(23, currentUserId),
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
    const effectiveVoidDir = liveVoidDir ?? rawByDirId.get("23");

    const previewBadges = useMemo(
        () => buildCustomBadgeEntries(current, currentUserId),
        [current.selected, current.boostLevel, current.nitroLevel, current.voidLevel, current.earnableLevels, current.hideOriginal, currentUserId, rawCatalog, effectiveVoidDir]
    );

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

    function selectVoidLevel(level: number) {
        if (busy) return;
        update({
            ...current,
            voidLevel: (current.voidLevel ?? 0) === level ? 0 : level
        });
    }

    function selectEarnableLevel(id: ProgressiveEarnableId, level: number) {
        if (busy) return;
        const nextLevels = { ...(current.earnableLevels ?? {}) };
        const prev = nextLevels[id] ?? 0;
        const target = prev === level ? 0 : level;
        if (target <= 0) {
            delete nextLevels[id];
        } else {
            nextLevels[id] = target;
        }
        update({
            ...current,
            earnableLevels: nextLevels
        });
    }

    const totalSelected = previewBadges.length;
    const activeNitro = nitroLevel > 0 ? NITRO_BADGE_MAP.get(nitroLevel) : undefined;
    const activeVoidLevel = current.voidLevel ?? 0;
    const activeVoid = activeVoidLevel > 0 ? VOID_TIER_MAP.get(activeVoidLevel) : undefined;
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
                        const liveTierIdx = liveNitroDir?.tiers
                            ? findMatchingNitroTierIndex(liveNitroDir.tiers, nitro.level)
                            : -1;
                        const iconSrc = (liveTierIdx >= 0 ? extractLiveDirectoryIcon(liveNitroDir, liveTierIdx) : undefined)
                            ?? nitro.iconSrc;
                        const labelText = ru ? nitro.labelRu : nitro.label;
                        return (
                            <button
                                key={nitro.id}
                                type="button"
                                disabled={busy}
                                title={`${labelText} — ${formatNitroTooltip(nitro)}`}
                                className={cl("boostCard", active && "boostCardSelected")}
                                style={active && nitro.glowColor ? {
                                    borderColor: nitro.glowColor,
                                    boxShadow: `inset 0 0 0 1px ${nitro.glowColor}`
                                } : undefined}
                                onClick={() => selectNitroLevel(nitro.level)}
                            >
                                <img src={iconSrc} alt={labelText} className={cl("boostCardIcon")} />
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
                    <Heading>{ru ? "«Бездна» Evolution" : "The Void Evolution"}</Heading>
                    <Paragraph size="xs" className={cl("description")}>
                        {activeVoid
                            ? `${ru ? activeVoid.nameRu : activeVoid.nameEn} — ${activeVoid.orbsLabel}`
                            : (ru ? "Выключено" : "Off")}
                    </Paragraph>
                </Flex>
                <div className={cl("voidGrid")}>
                    <button
                        type="button"
                        disabled={busy}
                        className={cl("voidCard", activeVoidLevel === 0 && "voidCardSelected")}
                        onClick={() => update({ ...current, voidLevel: 0 })}
                    >
                        <Span size="xs" weight="semibold">Off</Span>
                        <span className={cl("voidCardSub")}>{ru ? "Выкл." : "Disabled"}</span>
                    </button>
                    {VOID_EVOLUTION_TIERS.map(tier => {
                        const active = activeVoidLevel === tier.level;
                        const liveTierIdx = effectiveVoidDir?.tiers
                            ? findMatchingVoidTierIndex(effectiveVoidDir.tiers, tier.level)
                            : -1;
                        const iconSrc = (liveTierIdx >= 0 ? extractLiveDirectoryIcon(effectiveVoidDir, liveTierIdx) : undefined)
                            ?? tier.iconSrc;
                        const nameText = ru ? tier.nameRu : tier.nameEn;
                        return (
                            <button
                                key={tier.level}
                                type="button"
                                disabled={busy}
                                title={`${nameText} — ${tier.orbsLabel} Orbs`}
                                className={cl("voidCard", active && "voidCardSelected")}
                                style={active ? {
                                    borderColor: tier.glowColor,
                                    boxShadow: `inset 0 0 0 1px ${tier.glowColor}`
                                } : undefined}
                                onClick={() => selectVoidLevel(tier.level)}
                            >
                                <img src={iconSrc} alt={nameText} className={cl("voidCardIcon")} />
                                <span className={cl("voidCardName")}>{nameText}</span>
                                <span className={cl("voidCardSub")}>{tier.orbsLabel}</span>
                            </button>
                        );
                    })}
                </div>
                {activeVoidLevel > 0 && (
                    <Paragraph size="xs" className={cl("description")}>
                        {ru
                            ? "Отображает значок «Бездна» в профиле и открывает родную карточку прогресса с выбранным уровнем и числом Orbs."
                            : "Displays The Void badge on your profile and opens Discord's native progress card with the chosen tier and burnt Orbs."}
                    </Paragraph>
                )}
            </section>

            <Divider />

            <section className={cl("section")}>
                <Flex style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Heading>Quests &amp; Earnable Badges</Heading>
                    <Paragraph size="xs" className={cl("description")}>
                        Select tier / evolution level for each badge
                    </Paragraph>
                </Flex>
                <div className={cl("progList")}>
                    {PROGRESSIVE_EARNABLE_BADGES.map(badge => {
                        const activeLevel = current.earnableLevels?.[badge.id] ?? 0;
                        const activeTier = activeLevel >= 1
                            ? badge.tiers[Math.min(badge.tiers.length - 1, activeLevel - 1)]
                            : undefined;
                        const liveDir = rawByDirId.get(String(badge.directoryBadgeId));
                        const headerIcon = (activeTier
                            ? (extractLiveDirectoryIcon(liveDir, activeLevel - 1) ?? activeTier.iconSrc)
                            : (extractLiveDirectoryIcon(liveDir, 0) ?? badge.tiers[0].iconSrc));
                        const titleText = ru ? badge.labelRu : badge.labelEn;
                        const stageText = activeTier
                            ? (ru ? activeTier.tierNameRu : activeTier.tierName)
                            : "Off";

                        return (
                            <div
                                key={badge.id}
                                className={cl("progCard", activeLevel > 0 && "progCardActive")}
                            >
                                <div className={cl("progCardHeader")}>
                                    <img
                                        src={headerIcon}
                                        alt={titleText}
                                        className={cl("progCardIcon", activeLevel === 0 && "progCardIconMuted")}
                                    />
                                    <div className={cl("progCardMeta")}>
                                        <Span size="sm" weight="semibold">{titleText}</Span>
                                        <Paragraph size="xs" className={cl("description")}>
                                            {activeTier ? (ru ? activeTier.tooltipRu : activeTier.tooltipEn) : stageText}
                                        </Paragraph>
                                    </div>
                                    <Span size="xs" weight="semibold" className={cl("progStagePill", activeLevel > 0 && "progStagePillActive")}>
                                        {activeTier ? activeTier.shortLabel : "Off"}
                                    </Span>
                                </div>
                                <div className={cl("progTierStrip")}>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        className={cl("progTierBtn", activeLevel === 0 && "progTierBtnSelected")}
                                        onClick={() => selectEarnableLevel(badge.id, 0)}
                                    >
                                        <span>Off</span>
                                    </button>
                                    {badge.tiers.map((tier, idx) => {
                                        const isSelected = activeLevel === tier.level;
                                        const tierIcon = extractLiveDirectoryIcon(liveDir, idx) ?? tier.iconSrc;
                                        return (
                                            <button
                                                key={tier.level}
                                                type="button"
                                                disabled={busy}
                                                title={ru ? tier.tooltipRu : tier.tooltipEn}
                                                className={cl("progTierBtn", isSelected && "progTierBtnSelected")}
                                                onClick={() => selectEarnableLevel(badge.id, tier.level)}
                                            >
                                                <img src={tierIcon} alt={tier.shortLabel} className={cl("progTierIcon")} />
                                                <span>{tier.shortLabel}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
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
