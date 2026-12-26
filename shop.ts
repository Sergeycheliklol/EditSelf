/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { FluxStore } from "@vencord/discord-types";
import { filters, find, findByCodeLazy, findByPropsLazy, findComponentByCodeLazy, findStoreLazy } from "@webpack";
import { IconUtils, RestAPI } from "@webpack/common";

import {
    CosmeticOverride,
    emptyOverride,
    getUserOverride,
    logger,
    ProfileFrameConfig,
    ProfileFrameLayer,
    refreshDiscordUI,
    saveUserOverride,
    UserOverride
} from "./data";

export const enum CosmeticType {
    AvatarDecoration = 0,
    ProfileEffect = 1,
    Nameplate = 2,
    ProfileFrame = 3,
}

export interface ShopItem {
    type: CosmeticType;
    skuId: string;
    sku_id?: string;
    asset?: string;
    label?: string;
    palette?: string;
    id?: string;
    thumbnailPreviewSrc?: string;
    staticFrameSrc?: string;
    reducedMotionSrc?: string;
    effects?: Array<{ src?: string; }>;
    layers?: Array<Record<string, any>>;
    innerWidth?: number;
    inner_width?: number;
    overflowTop?: number;
    overflow_top?: number;
    overflowBottom?: number;
    overflow_bottom?: number;
    overflowHorizontal?: number;
    overflow_horizontal?: number;
}

export interface ShopProduct {
    skuId?: string;
    sku_id?: string;
    name: string;
    type?: number;
    items: ShopItem[];
    bundledProducts?: ShopProduct[];
    bundled_products?: ShopProduct[];
    previewAssets?: Record<string, any>;
    preview_assets?: Record<string, any>;
    variants?: Array<{
        skuId?: string;
        sku_id?: string;
        variantLabel?: string;
        variant_label?: string;
        name?: string;
        items?: ShopItem[];
        previewAssets?: Record<string, any>;
        preview_assets?: Record<string, any>;
    }>;
}

export interface CatalogItem {
    key: string;
    type: CosmeticType;
    skuId: string;
    productSkuId: string;
    name: string;
    categoryName: string;
    asset?: string;
    label?: string;
    palette?: string;
    previewUrl?: string;
    animatedPreviewUrl?: string;
    videoPreviewUrl?: string;
    frameConfig?: ProfileFrameConfig;
}

interface ProfileEffectConfig {
    id?: string;
    skuId?: string;
    title?: string;
    thumbnailPreviewSrc?: string;
    staticFrameSrc?: string;
    reducedMotionSrc?: string;
    animatedSrc?: string;
}

interface ProfileFrameRecordCtor {
    new (data: Record<string, any>): ShopItem;
    fromServer?(data: Record<string, any>): ShopItem;
}

type RawRecord = Record<string, any>;

export const ShopStore = findStoreLazy("CollectiblesCategoryStore") as FluxStore & {
    getProduct(skuId: string): ShopProduct | undefined;
    categories?: Map<string, RawRecord> | Record<string, RawRecord> | RawRecord[];
    products?: Map<string, RawRecord> | Record<string, RawRecord> | RawRecord[];
    getCategories?(): Map<string, RawRecord> | Record<string, RawRecord> | RawRecord[];
    getProducts?(): Map<string, RawRecord> | Record<string, RawRecord> | RawRecord[];
};

const CollectiblesAssetUtils = findByPropsLazy("getCollectiblesItemAssetUrl", "CollectiblesItemAssetFormat") as {
    CollectiblesItemAssetFormat?: { ANIMATED: "animated"; STATIC: "static"; VIDEO: "video"; };
    getCollectiblesItemAssetUrl?(args: { skuId: string; assetFormat: string; assetId?: string; }): string | null;
};

export const NativeProfileFramePreview = findComponentByCodeLazy<{
    frame: ShopItem;
    transparentBackground?: boolean;
    fadeIn?: boolean;
    className?: string;
}>("transparentBackground", "isPreview:!0", "profileFrameStyle");

export const NativeProfileFrame = findComponentByCodeLazy<{
    frame: ShopItem;
    className?: string;
    fadeIn?: boolean;
    isPreview?: boolean;
}>("skuId,layers:null!=", "profileFrameStyle");

const fetchProduct = findByCodeLazy('"COLLECTIBLES_PRODUCT_FETCH_SUCCESS"', "include_bundles") as (skuId: string) => Promise<void>;
const pendingProducts = new Map<string, Promise<ShopProduct | undefined>>();
const resolvedFrameProducts = new Map<string, ShopProduct>();
const syntheticFrameProducts = new Map<string, { sig: string; product: ShopProduct; }>();
const loadingFrames = new Map<string, Promise<void>>();

let cachedProfileFrameRecordCtor: ProfileFrameRecordCtor | null | undefined;
let cachedCatalog: CatalogItem[] | null = null;
let loadingCatalog: Promise<CatalogItem[]> | undefined;
let cachedEffectConfigs: Map<string, ProfileEffectConfig> | null = null;
let loadingEffectConfigs: Promise<Map<string, ProfileEffectConfig>> | undefined;

const SUPPORTED_TYPES = new Set<number>([
    CosmeticType.AvatarDecoration,
    CosmeticType.ProfileEffect,
    CosmeticType.Nameplate,
    CosmeticType.ProfileFrame
]);

const COSMETIC_KEY_BY_TYPE: Record<CosmeticType, "decoration" | "profileEffect" | "nameplate" | "profileFrame"> = {
    [CosmeticType.AvatarDecoration]: "decoration",
    [CosmeticType.ProfileEffect]: "profileEffect",
    [CosmeticType.Nameplate]: "nameplate",
    [CosmeticType.ProfileFrame]: "profileFrame",
};

const VALID_FRAME_LAYER_TYPES = new Set(["staple", "rail", "border"]);

export function getCosmeticKeyForType(type: CosmeticType) {
    return COSMETIC_KEY_BY_TYPE[type];
}

function getCdnHost() {
    return window.GLOBAL_ENV?.CDN_HOST || "cdn.discordapp.com";
}

function iterateCollection(collection: unknown): RawRecord[] {
    if (!collection) return [];
    if (Array.isArray(collection)) return collection.filter(v => v && typeof v === "object");
    if (collection instanceof Map) return Array.from(collection.values()).filter(v => v && typeof v === "object");
    if (typeof collection === "object") return Object.values(collection).filter(v => v && typeof v === "object");
    return [];
}

/**
 * Uses Discord's official getCollectiblesItemAssetUrl (module 746002):
 * https://cdn.discordapp.com/media/v1/collectibles-shop/{skuId}/{assetId}/{assetFormat}
 */
export function getCollectibleAssetUrl(
    skuId: string | undefined,
    assetFormat: "static" | "animated" | "video" = "static",
    assetId?: string
): string | undefined {
    if (!skuId) return undefined;
    try {
        const url = CollectiblesAssetUtils?.getCollectiblesItemAssetUrl?.({
            skuId,
            assetFormat,
            assetId
        });
        if (typeof url === "string" && url) {
            return url;
        }
    } catch {
        // Fallback to Discord's exact CDN template.
    }
    const cdn = getCdnHost();
    return `https://${cdn}/media/v1/collectibles-shop/${skuId}/${assetId ? `${assetId}/` : ""}${assetFormat}`;
}

export function getProfileFrameRecordCtor(): ProfileFrameRecordCtor | null {
    if (cachedProfileFrameRecordCtor !== undefined) {
        return cachedProfileFrameRecordCtor;
    }
    try {
        const found = find(
            filters.byCode("overflow_top", "overflow_bottom", "overflow_horizontal", "fromServer"),
            { isIndirect: true }
        ) as ProfileFrameRecordCtor | undefined;
        cachedProfileFrameRecordCtor = found && typeof found === "function" ? found : null;
    } catch {
        cachedProfileFrameRecordCtor = null;
    }
    return cachedProfileFrameRecordCtor;
}

export function isNativeProfileFrameRecord(item: unknown): item is ShopItem {
    const Ctor = getProfileFrameRecordCtor();
    return Boolean(Ctor && item instanceof Ctor);
}

export function hasValidFrameConfig(cfg?: ProfileFrameConfig | null): cfg is ProfileFrameConfig {
    if (!cfg || !cfg.skuId || !Array.isArray(cfg.layers) || cfg.layers.length === 0) {
        return false;
    }
    return cfg.layers.some(l => typeof l.type === "string" && VALID_FRAME_LAYER_TYPES.has(l.type));
}

export function extractFrameLayers(rawItem?: RawRecord | null): ProfileFrameLayer[] {
    if (!rawItem || !Array.isArray(rawItem.layers)) return [];

    const layers: ProfileFrameLayer[] = [];
    for (const raw of rawItem.layers) {
        if (!raw || typeof raw !== "object") continue;
        const id = raw.id != null ? String(raw.id).trim() : "";
        const src = typeof raw.src === "string" ? raw.src.trim() : undefined;
        if (!id && !src) continue;

        layers.push({
            id: id || src || "",
            type: typeof raw.type === "string" || typeof raw.type === "number" ? raw.type : undefined,
            order: typeof raw.order === "string" || typeof raw.order === "number" ? raw.order : undefined,
            anchor: typeof raw.anchor === "string" || typeof raw.anchor === "number" ? raw.anchor : undefined,
            responsive: typeof raw.responsive === "boolean" ? raw.responsive : undefined,
            ...(src ? { src } : {})
        });
    }

    return layers;
}

export function extractFrameConfig(
    rawItem?: RawRecord | null,
    skuId?: string,
    productSkuId?: string
): ProfileFrameConfig | undefined {
    if (!rawItem || typeof rawItem !== "object") return undefined;
    const layers = extractFrameLayers(rawItem);
    if (!layers.length) return undefined;

    const resolvedSkuId = String(rawItem.skuId ?? rawItem.sku_id ?? skuId ?? "");
    if (!resolvedSkuId) return undefined;

    const innerWidth = rawItem.innerWidth ?? rawItem.inner_width;
    const overflowTop = rawItem.overflowTop ?? rawItem.overflow_top;
    const overflowBottom = rawItem.overflowBottom ?? rawItem.overflow_bottom;
    const overflowHorizontal = rawItem.overflowHorizontal ?? rawItem.overflow_horizontal;

    const cfg: ProfileFrameConfig = {
        skuId: resolvedSkuId,
        ...(productSkuId ? { productSkuId } : {}),
        ...(typeof rawItem.label === "string" && rawItem.label ? { label: rawItem.label } : {}),
        innerWidth: typeof innerWidth === "number" ? innerWidth : 1200,
        overflowTop: typeof overflowTop === "number" ? overflowTop : 304,
        overflowBottom: typeof overflowBottom === "number" ? overflowBottom : 212,
        overflowHorizontal: typeof overflowHorizontal === "number" ? overflowHorizontal : 56,
        layers
    };

    return hasValidFrameConfig(cfg) ? cfg : undefined;
}

export function toNativeProfileFrameRecord(cfg: ProfileFrameConfig): ShopItem {
    const Ctor = getProfileFrameRecordCtor();
    const innerWidth = cfg.innerWidth ?? 1200;
    const overflowTop = cfg.overflowTop ?? 304;
    const overflowBottom = cfg.overflowBottom ?? 212;
    const overflowHorizontal = cfg.overflowHorizontal ?? 56;
    const layers = cfg.layers.map(layer => ({
        id: layer.id,
        type: typeof layer.type === "string" ? layer.type : "staple",
        order: typeof layer.order === "string" ? layer.order : "front",
        anchor: typeof layer.anchor === "string" ? layer.anchor : "top",
        responsive: Boolean(layer.responsive),
        ...(layer.src ? { src: layer.src } : {})
    }));

    if (Ctor) {
        try {
            if (typeof Ctor.fromServer === "function") {
                return Ctor.fromServer({
                    sku_id: cfg.skuId,
                    type: CosmeticType.ProfileFrame,
                    label: cfg.label ?? "",
                    layers,
                    inner_width: innerWidth,
                    overflow_top: overflowTop,
                    overflow_bottom: overflowBottom,
                    overflow_horizontal: overflowHorizontal
                });
            }
            return new Ctor({
                skuId: cfg.skuId,
                type: CosmeticType.ProfileFrame,
                label: cfg.label ?? "",
                layers,
                innerWidth,
                overflowTop,
                overflowBottom,
                overflowHorizontal
            });
        } catch (error) {
            logger.warn("Could not instantiate native ProfileFrameRecord", error);
        }
    }

    return {
        skuId: cfg.skuId,
        type: CosmeticType.ProfileFrame,
        label: cfg.label ?? "",
        layers,
        innerWidth,
        overflowTop,
        overflowBottom,
        overflowHorizontal
    };
}

export function getFrameThumbnailUrl(frameConfig?: ProfileFrameConfig | null, skuId?: string): string | undefined {
    const resolvedSku = frameConfig?.skuId ?? skuId;
    if (!resolvedSku) return undefined;
    const layers = frameConfig?.layers ?? [];
    const primary = layers.find(l => !l.responsive && l.order === "front" && l.anchor === "top")
        ?? layers.find(l => !l.responsive && l.order === "front")
        ?? layers.find(l => !l.responsive)
        ?? layers[0];
    if (primary?.src) return primary.src;
    if (primary?.id) {
        return getCollectibleAssetUrl(resolvedSku, "static", primary.id);
    }
    return undefined;
}

function findMatchingFrameItemInProduct(product: RawRecord | undefined, skuId: string): RawRecord | undefined {
    if (!product || typeof product !== "object") return undefined;

    if (Array.isArray(product.items)) {
        const exact = product.items.find((i: any) =>
            i && Number(i.type) === CosmeticType.ProfileFrame && String(i.skuId ?? i.sku_id ?? "") === skuId
        );
        if (exact) return exact;
        const anyFrame = product.items.find((i: any) => i && Number(i.type) === CosmeticType.ProfileFrame);
        if (anyFrame) return anyFrame;
    }

    const children: RawRecord[] = [
        ...(Array.isArray(product.variants) ? product.variants : []),
        ...(Array.isArray(product.bundledProducts) ? product.bundledProducts : []),
        ...(Array.isArray(product.bundled_products) ? product.bundled_products : [])
    ];
    for (const child of children) {
        const found = findMatchingFrameItemInProduct(child, skuId);
        if (found) return found;
    }

    return undefined;
}

function findProductContainingSkuInCollection(collection: unknown, targetSkuId: string): ShopProduct | undefined {
    for (const entry of iterateCollection(collection)) {
        const entrySku = String(entry.skuId ?? entry.sku_id ?? "");
        if (entrySku === targetSkuId && Array.isArray(entry.items) && entry.items.length > 0) {
            return entry as ShopProduct;
        }
        if (Array.isArray(entry.items)) {
            const hasItem = entry.items.some((i: any) => i && String(i.skuId ?? i.sku_id ?? "") === targetSkuId);
            if (hasItem) {
                return entry as ShopProduct;
            }
        }
        const variants = Array.isArray(entry.variants) ? entry.variants : [];
        for (const variant of variants) {
            const found = findProductContainingSkuInCollection([variant], targetSkuId);
            if (found) return found;
        }
        const bundled = [
            ...(Array.isArray(entry.bundledProducts) ? entry.bundledProducts : []),
            ...(Array.isArray(entry.bundled_products) ? entry.bundled_products : [])
        ];
        if (bundled.length) {
            const found = findProductContainingSkuInCollection(bundled, targetSkuId);
            if (found) return found;
        }
        if (entry.products) {
            const found = findProductContainingSkuInCollection(entry.products, targetSkuId);
            if (found) return found;
        }
    }
    return undefined;
}

export function getShopStoreProduct(skuId: string, fallbackProductSkuId?: string): ShopProduct | undefined {
    try {
        const direct = ShopStore.getProduct?.(skuId);
        if (direct) return direct;

        if (fallbackProductSkuId && fallbackProductSkuId !== skuId) {
            const byParent = ShopStore.getProduct?.(fallbackProductSkuId);
            if (byParent) return byParent;
        }

        const cached = resolvedFrameProducts.get(skuId)
            ?? (fallbackProductSkuId ? resolvedFrameProducts.get(fallbackProductSkuId) : undefined);
        if (cached) return cached;

        const fromProducts = findProductContainingSkuInCollection(
            ShopStore.getProducts?.() ?? ShopStore.products,
            skuId
        );
        if (fromProducts) return fromProducts;

        const fromCategories = findProductContainingSkuInCollection(
            ShopStore.getCategories?.() ?? ShopStore.categories,
            skuId
        );
        if (fromCategories) return fromCategories;

        return undefined;
    } catch {
        return undefined;
    }
}

export async function getShopProduct(skuId: string, fallbackProductSkuId?: string) {
    const existing = getShopStoreProduct(skuId, fallbackProductSkuId);
    if (existing) {
        return existing;
    }

    const key = fallbackProductSkuId && fallbackProductSkuId !== skuId
        ? `${skuId}|${fallbackProductSkuId}`
        : skuId;

    let pending = pendingProducts.get(key);
    if (!pending) {
        pending = (async () => {
            const skusToTry = Array.from(new Set([skuId, fallbackProductSkuId].filter(Boolean) as string[]));
            for (const candidateSku of skusToTry) {
                try {
                    await fetchProduct(candidateSku);
                } catch {
                    // Try next SKU candidate.
                }
                const loaded = getShopStoreProduct(skuId, fallbackProductSkuId)
                    ?? ShopStore.getProduct?.(candidateSku);
                if (loaded) {
                    resolvedFrameProducts.set(skuId, loaded);
                    if (fallbackProductSkuId) {
                        resolvedFrameProducts.set(fallbackProductSkuId, loaded);
                    }
                    return loaded;
                }
            }
            return getShopStoreProduct(skuId, fallbackProductSkuId);
        })().finally(() => pendingProducts.delete(key));
        pendingProducts.set(key, pending);
    }
    return pending;
}

export function buildNativeFrameProduct(
    frame: CosmeticOverride,
    frameConfig?: ProfileFrameConfig
): ShopProduct | undefined {
    const cfg = hasValidFrameConfig(frameConfig)
        ? frameConfig
        : hasValidFrameConfig(frame.frameConfig)
            ? frame.frameConfig
            : undefined;
    if (!cfg) return undefined;

    const hasCtor = Boolean(getProfileFrameRecordCtor());
    const sig = `${hasCtor ? 1 : 0}:${cfg.skuId}:${cfg.layers.map(l => `${l.id}:${l.type}:${l.order}:${l.anchor}`).join(",")}:${cfg.innerWidth ?? ""}`;
    const existing = syntheticFrameProducts.get(cfg.skuId);
    if (existing?.sig === sig) {
        return existing.product;
    }

    const nativeItem = toNativeProfileFrameRecord(cfg);
    const product: ShopProduct = {
        skuId: cfg.skuId,
        sku_id: cfg.skuId,
        name: frame.name || cfg.label || "Profile Frame",
        type: CosmeticType.ProfileFrame,
        items: [nativeItem]
    };

    syntheticFrameProducts.set(cfg.skuId, { sig, product });
    return product;
}

export function resolveFrameProductForStore(
    skuId: string,
    originalGetProduct: (skuId: string) => ShopProduct | undefined,
    overridesByUser: Record<string, Partial<UserOverride>>
): ShopProduct | undefined {
    const original = originalGetProduct(skuId);
    if (original && isNativeProfileFrameRecord(original.items?.[0]) && original.items[0].layers?.length) {
        return original;
    }

    const cached = resolvedFrameProducts.get(skuId);
    if (cached && isNativeProfileFrameRecord(cached.items?.[0]) && cached.items[0].layers?.length) {
        return cached;
    }

    // If original product exists (e.g. a bundle or variant group containing our frame), extract the real ProfileFrameRecord as items[0].
    if (original) {
        const matched = findMatchingFrameItemInProduct(original, skuId);
        if (matched) {
            if (isNativeProfileFrameRecord(matched) && matched.layers?.length) {
                const wrapped: ShopProduct = { ...original, items: [matched] };
                resolvedFrameProducts.set(skuId, wrapped);
                return wrapped;
            }
            const cfg = extractFrameConfig(matched, skuId, original.skuId);
            if (cfg) {
                const built = buildNativeFrameProduct({ skuId, name: original.name }, cfg);
                if (built) return built;
            }
        }
    }

    for (const override of Object.values(overridesByUser)) {
        const rawFrame = override?.profileFrame;
        if (!rawFrame) continue;
        const frame: CosmeticOverride = typeof rawFrame === "string" ? { skuId: rawFrame } : rawFrame;
        if (frame.skuId !== skuId && frame.productSkuId !== skuId) continue;

        if (frame.productSkuId && frame.productSkuId !== skuId) {
            const byProductSku = originalGetProduct(frame.productSkuId);
            if (byProductSku) {
                const matched = findMatchingFrameItemInProduct(byProductSku, skuId);
                if (matched && isNativeProfileFrameRecord(matched) && matched.layers?.length) {
                    const wrapped: ShopProduct = { ...byProductSku, items: [matched] };
                    resolvedFrameProducts.set(skuId, wrapped);
                    return wrapped;
                }
                const cfg = extractFrameConfig(matched, skuId, frame.productSkuId);
                if (cfg) {
                    const built = buildNativeFrameProduct(frame, cfg);
                    if (built) return built;
                }
            }
        }

        const fromCatalog = cachedCatalog?.find(
            item => item.type === CosmeticType.ProfileFrame
                && (item.skuId === skuId || item.productSkuId === skuId)
        );
        const built = buildNativeFrameProduct(frame, fromCatalog?.frameConfig);
        if (built) {
            return built;
        }
    }

    return original;
}

export function ensureProfileFrameLoaded(rawFrame: UserOverride["profileFrame"] | undefined) {
    if (!rawFrame) return Promise.resolve();
    const frame: CosmeticOverride = typeof rawFrame === "string" ? { skuId: rawFrame } : rawFrame;
    if (!frame.skuId) return Promise.resolve();

    const existingTask = loadingFrames.get(frame.skuId);
    if (existingTask) return existingTask;

    const task = (async () => {
        try {
            const already = ShopStore.getProduct?.(frame.skuId);
            if (already && isNativeProfileFrameRecord(already.items?.[0]) && already.items[0].layers?.length) {
                resolvedFrameProducts.set(frame.skuId, already);
                return;
            }

            const product = await getShopProduct(frame.skuId, frame.productSkuId);
            const matched = findMatchingFrameItemInProduct(product, frame.skuId);
            if (matched) {
                const normalized = isNativeProfileFrameRecord(matched)
                    ? { ...(product ?? { name: frame.name || "Profile Frame" }), items: [matched] }
                    : buildNativeFrameProduct(frame, extractFrameConfig(matched, frame.skuId, frame.productSkuId));
                if (normalized) {
                    resolvedFrameProducts.set(frame.skuId, normalized);
                    refreshDiscordUI();
                    return;
                }
            }

            // Self-heal frames saved without valid frameConfig (or with stale pre-fix layers) from the catalog.
            if (!hasValidFrameConfig(frame.frameConfig)) {
                const catalog = await loadShopCatalog(false).catch(() => []);
                const match = catalog.find(
                    item => item.type === CosmeticType.ProfileFrame
                        && (item.skuId === frame.skuId || item.productSkuId === frame.skuId)
                );
                if (match) {
                    if (match.productSkuId && match.productSkuId !== frame.skuId) {
                        const variantProduct = await getShopProduct(match.skuId, match.productSkuId).catch(() => undefined);
                        const variantItem = findMatchingFrameItemInProduct(variantProduct, frame.skuId);
                        if (variantItem && isNativeProfileFrameRecord(variantItem)) {
                            resolvedFrameProducts.set(frame.skuId, { ...(variantProduct as ShopProduct), items: [variantItem] });
                        }
                    }
                    if (!resolvedFrameProducts.has(frame.skuId) && match.frameConfig) {
                        const built = buildNativeFrameProduct(frame, match.frameConfig);
                        if (built) {
                            resolvedFrameProducts.set(frame.skuId, built);
                        }
                    }
                    refreshDiscordUI();
                }
            } else {
                const built = buildNativeFrameProduct(frame, frame.frameConfig);
                if (built) {
                    resolvedFrameProducts.set(frame.skuId, built);
                    refreshDiscordUI();
                }
            }
        } catch (error) {
            logger.error("Could not load profile frame product", error);
        } finally {
            loadingFrames.delete(frame.skuId);
        }
    })();

    loadingFrames.set(frame.skuId, task);
    return task;
}

export async function hydrateCatalogFrameConfig(item: CatalogItem): Promise<ProfileFrameConfig | undefined> {
    if (hasValidFrameConfig(item.frameConfig)) {
        return item.frameConfig;
    }

    const skusToFetch = Array.from(new Set([item.skuId, item.productSkuId].filter(Boolean)));
    for (const sku of skusToFetch) {
        try {
            const product = await getShopProduct(sku, item.productSkuId);
            const matched = findMatchingFrameItemInProduct(product, item.skuId);
            const cfg = extractFrameConfig(matched, item.skuId, item.productSkuId);
            if (cfg) {
                item.frameConfig = cfg;
                item.previewUrl ??= getFrameThumbnailUrl(cfg, item.skuId);
                return cfg;
            }
        } catch (error) {
            logger.warn(`Could not hydrate profile frame SKU ${sku}`, error);
        }
    }
    return undefined;
}

function resolvePreviewUrls(
    type: CosmeticType,
    skuId: string,
    productSkuId: string | undefined,
    rawItem: RawRecord,
    effectConfigs: Map<string, ProfileEffectConfig>
): Partial<CatalogItem> {
    const cdn = getCdnHost();
    const asset: string | undefined = typeof rawItem.asset === "string" ? rawItem.asset : undefined;

    switch (type) {
        case CosmeticType.AvatarDecoration: {
            if (!asset) return {};
            const staticUrl = IconUtils?.getAvatarDecorationURL?.({
                avatarDecoration: { asset, skuId, expires_at: null },
                size: 96,
                canAnimate: false
            }) || `https://${cdn}/avatar-decoration-presets/${encodeURIComponent(asset)}.png?size=96&passthrough=false`;

            const animatedUrl = IconUtils?.getAvatarDecorationURL?.({
                avatarDecoration: { asset, skuId, expires_at: null },
                size: 96,
                canAnimate: true
            }) || `https://${cdn}/avatar-decoration-presets/${encodeURIComponent(asset)}.png?size=96&passthrough=true`;

            return { previewUrl: staticUrl, animatedPreviewUrl: animatedUrl };
        }
        case CosmeticType.ProfileEffect: {
            const itemId = typeof rawItem.id === "string" ? rawItem.id : undefined;
            const cfg = effectConfigs.get(skuId) ?? (itemId ? effectConfigs.get(itemId) : undefined);
            const thumb = rawItem.thumbnailPreviewSrc ?? rawItem.thumbnail_preview_src ?? cfg?.thumbnailPreviewSrc;
            const staticFrame = rawItem.staticFrameSrc ?? rawItem.static_frame_src ?? cfg?.staticFrameSrc;
            const reduced = rawItem.reducedMotionSrc ?? rawItem.reduced_motion_src ?? cfg?.reducedMotionSrc;
            const firstEffect = Array.isArray(rawItem.effects) ? rawItem.effects[0]?.src : undefined;
            const animated = firstEffect ?? cfg?.animatedSrc ?? thumb;
            return {
                previewUrl: thumb || staticFrame || reduced || animated,
                animatedPreviewUrl: animated || thumb || staticFrame
            };
        }
        case CosmeticType.Nameplate: {
            if (!asset) return {};
            if (/^https?:\/\//i.test(asset)) {
                return { previewUrl: asset };
            }
            const clean = asset.replace(/^\/+/, "");
            const dir = clean.endsWith("/") ? clean : `${clean}/`;
            return {
                previewUrl: `https://${cdn}/assets/collectibles/${dir}static.png`,
                videoPreviewUrl: `https://${cdn}/assets/collectibles/${dir}asset.webm`
            };
        }
        case CosmeticType.ProfileFrame: {
            const storedProduct = getShopStoreProduct(skuId, productSkuId);
            const storedItem = findMatchingFrameItemInProduct(storedProduct, skuId);
            const frameConfig = extractFrameConfig(rawItem, skuId, productSkuId)
                ?? extractFrameConfig(storedItem, skuId, productSkuId);
            return {
                frameConfig,
                previewUrl: getFrameThumbnailUrl(frameConfig, skuId)
            };
        }
        default:
            return {};
    }
}

async function fetchProfileEffectConfigs(): Promise<Map<string, ProfileEffectConfig>> {
    if (cachedEffectConfigs && cachedEffectConfigs.size > 0) {
        return cachedEffectConfigs;
    }
    if (loadingEffectConfigs) {
        return loadingEffectConfigs;
    }
    loadingEffectConfigs = (async () => {
        const map = new Map<string, ProfileEffectConfig>();
        try {
            const res = await RestAPI.get({ url: "/user-profile-effects" });
            const body = res?.body;
            const configs: RawRecord[] = Array.isArray(body?.profile_effect_configs)
                ? body.profile_effect_configs
                : Array.isArray(body) ? body : [];

            for (const raw of configs) {
                const skuId = String(raw.sku_id ?? raw.skuId ?? "");
                const id = typeof raw.id === "string" ? raw.id : undefined;
                const animatedSrc = Array.isArray(raw.effects)
                    ? raw.effects.find((e: any) => typeof e?.src === "string")?.src
                    : undefined;

                const cfg: ProfileEffectConfig = {
                    id,
                    skuId: skuId || undefined,
                    title: typeof raw.title === "string" ? raw.title : undefined,
                    thumbnailPreviewSrc: raw.thumbnailPreviewSrc ?? raw.thumbnail_preview_src,
                    staticFrameSrc: raw.staticFrameSrc ?? raw.static_frame_src,
                    reducedMotionSrc: raw.reducedMotionSrc ?? raw.reduced_motion_src,
                    animatedSrc
                };
                if (skuId) map.set(skuId, cfg);
                if (id) map.set(id, cfg);
            }
        } catch (error) {
            logger.warn("Could not load /user-profile-effects configs", error);
        }
        if (map.size > 0) {
            cachedEffectConfigs = map;
        }
        return map;
    })().finally(() => {
        loadingEffectConfigs = undefined;
    });
    return loadingEffectConfigs;
}

export async function resolveProfileEffectPreviewUrl(
    rawEffect: UserOverride["profileEffect"] | undefined
): Promise<string | undefined> {
    if (!rawEffect) return undefined;
    const effect: CosmeticOverride = typeof rawEffect === "string" ? { skuId: rawEffect } : rawEffect;
    if (effect.previewUrl && /^https?:\/\//i.test(effect.previewUrl)) {
        return effect.previewUrl;
    }
    if (!effect.skuId) return undefined;

    const configs = await fetchProfileEffectConfigs();
    const cfg = configs.get(effect.skuId) ?? (effect.asset ? configs.get(effect.asset) : undefined);
    if (cfg) {
        return cfg.animatedSrc ?? cfg.thumbnailPreviewSrc ?? cfg.staticFrameSrc ?? cfg.reducedMotionSrc;
    }
    return undefined;
}

export function getNameplatePreviewUrl(rawNameplate: UserOverride["nameplate"] | undefined): {
    staticUrl?: string;
    videoUrl?: string;
} {
    if (!rawNameplate || typeof rawNameplate !== "object" || !rawNameplate.asset) {
        return {};
    }
    const cdn = getCdnHost();
    const asset = rawNameplate.asset.replace(/^\/+/, "");
    const base = asset.endsWith("/") ? asset : `${asset}/`;
    return {
        staticUrl: `https://${cdn}/assets/collectibles/${base}static.png`,
        videoUrl: `https://${cdn}/assets/collectibles/${base}asset.webm`
    };
}

async function fetchRawCategories(): Promise<RawRecord[]> {
    const endpoints: Array<{ url: string; query?: Record<string, any>; }> = [
        { url: "/collectibles-categories", query: { include_bundles: true } },
        { url: "/collectibles-categories" },
        { url: "/collectibles-categories-v2", query: { include_bundles: true } }
    ];

    for (const req of endpoints) {
        try {
            const res = await RestAPI.get(req);
            const body = res?.body;
            const list = Array.isArray(body)
                ? body
                : Array.isArray(body?.categories)
                    ? body.categories
                    : [];
            if (list.length > 0) {
                return list;
            }
        } catch (error) {
            logger.warn(`Could not fetch ${req.url}`, error);
        }
    }
    return [];
}

function collectProductItems(
    product: RawRecord,
    categoryName: string,
    effectConfigs: Map<string, ProfileEffectConfig>,
    out: Map<string, CatalogItem>,
    namePrefix?: string
) {
    if (!product || typeof product !== "object") return;

    const productSkuId = String(product.skuId ?? product.sku_id ?? "");
    const rawName = typeof product.name === "string" ? product.name.trim() : "";
    const variantLabel = typeof product.variantLabel === "string"
        ? product.variantLabel.trim()
        : typeof product.variant_label === "string"
            ? product.variant_label.trim()
            : "";

    let displayName = rawName || namePrefix || "";
    if (variantLabel && displayName && !displayName.toLowerCase().includes(variantLabel.toLowerCase())) {
        displayName = `${displayName} (${variantLabel})`;
    }

    const items: RawRecord[] = Array.isArray(product.items) ? product.items : [];
    for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const type = Number(item.type) as CosmeticType;
        if (!SUPPORTED_TYPES.has(type)) continue;

        const skuId = String(item.skuId ?? item.sku_id ?? productSkuId);
        if (!skuId) continue;

        const itemTitle = typeof item.title === "string" ? item.title.trim()
            : typeof item.label === "string" && type !== CosmeticType.Nameplate ? item.label.trim() : "";
        const effectCfg = type === CosmeticType.ProfileEffect
            ? effectConfigs.get(skuId) ?? (typeof item.id === "string" ? effectConfigs.get(item.id) : undefined)
            : undefined;
        const finalName = displayName || itemTitle || effectCfg?.title || `SKU ${skuId}`;

        const previews = resolvePreviewUrls(type, skuId, productSkuId || skuId, item, effectConfigs);
        const key = `${type}:${skuId}`;
        const existing = out.get(key);

        const candidate: CatalogItem = {
            key,
            type,
            skuId,
            productSkuId: productSkuId || existing?.productSkuId || skuId,
            name: finalName,
            categoryName: categoryName || existing?.categoryName || "Shop",
            asset: typeof item.asset === "string" ? item.asset : existing?.asset,
            label: typeof item.label === "string" ? item.label : existing?.label,
            palette: typeof item.palette === "string" ? item.palette : existing?.palette,
            previewUrl: previews.previewUrl ?? existing?.previewUrl,
            animatedPreviewUrl: previews.animatedPreviewUrl ?? existing?.animatedPreviewUrl,
            videoPreviewUrl: previews.videoPreviewUrl ?? existing?.videoPreviewUrl,
            frameConfig: previews.frameConfig ?? existing?.frameConfig
        };

        const existingScore = (hasValidFrameConfig(existing?.frameConfig) ? 3 : 0)
            + (existing?.previewUrl ? 2 : 0)
            + (existing?.asset ? 1 : 0)
            + (existing && !existing.name.startsWith("SKU ") ? 1 : 0);
        const candidateScore = (hasValidFrameConfig(candidate.frameConfig) ? 3 : 0)
            + (candidate.previewUrl ? 2 : 0)
            + (candidate.asset ? 1 : 0)
            + (!candidate.name.startsWith("SKU ") ? 1 : 0);
        if (!existing || candidateScore >= existingScore) {
            out.set(key, candidate);
        }
    }

    const bundled: RawRecord[] = Array.isArray(product.bundledProducts)
        ? product.bundledProducts
        : Array.isArray(product.bundled_products)
            ? product.bundled_products
            : [];
    for (const child of bundled) {
        collectProductItems(child, categoryName, effectConfigs, out, displayName);
    }

    const variants: RawRecord[] = Array.isArray(product.variants) ? product.variants : [];
    for (const variant of variants) {
        collectProductItems(variant, categoryName, effectConfigs, out, displayName);
    }
}

export async function loadShopCatalog(force = false): Promise<CatalogItem[]> {
    if (!force && cachedCatalog && cachedCatalog.length > 0) {
        return cachedCatalog;
    }

    if (force) {
        loadingCatalog = undefined;
    }

    return loadingCatalog ??= (async () => {
        try {
            const [rawCategories, effectConfigs] = await Promise.all([
                fetchRawCategories(),
                fetchProfileEffectConfigs()
            ]);

            const catalogMap = new Map<string, CatalogItem>();

            // 1. Collect from live CollectiblesCategoryStore (already hydrated if user visited Shop).
            try {
                const storeCategories = iterateCollection(ShopStore.getCategories?.() ?? ShopStore.categories);
                for (const cat of storeCategories) {
                    const catName = typeof cat.name === "string" ? cat.name : "Shop";
                    for (const product of iterateCollection(cat.products)) {
                        collectProductItems(product, catName, effectConfigs, catalogMap);
                    }
                }
                const storeProducts = iterateCollection(ShopStore.getProducts?.() ?? ShopStore.products);
                for (const product of storeProducts) {
                    collectProductItems(product, "Shop", effectConfigs, catalogMap);
                }
            } catch (error) {
                logger.warn("Could not read CollectiblesCategoryStore", error);
            }

            // 2. Collect from REST /collectibles-categories.
            for (const cat of rawCategories) {
                const catName = typeof cat.name === "string" ? cat.name : "Shop";
                for (const product of iterateCollection(cat.products)) {
                    collectProductItems(product, catName, effectConfigs, catalogMap);
                }
            }

            // 3. Supplement with any Profile Effects from /user-profile-effects that have a SKU ID.
            for (const cfg of effectConfigs.values()) {
                if (!cfg.skuId) continue;
                const key = `${CosmeticType.ProfileEffect}:${cfg.skuId}`;
                if (catalogMap.has(key)) continue;
                catalogMap.set(key, {
                    key,
                    type: CosmeticType.ProfileEffect,
                    skuId: cfg.skuId,
                    productSkuId: cfg.skuId,
                    name: cfg.title || `Profile Effect ${cfg.skuId}`,
                    categoryName: "Profile Effects",
                    previewUrl: cfg.thumbnailPreviewSrc || cfg.staticFrameSrc || cfg.reducedMotionSrc || cfg.animatedSrc,
                    animatedPreviewUrl: cfg.animatedSrc || cfg.thumbnailPreviewSrc || cfg.staticFrameSrc
                });
            }

            const result = Array.from(catalogMap.values());
            if (result.length > 0) {
                cachedCatalog = result;
            }
            return result;
        } catch (error) {
            loadingCatalog = undefined;
            throw error;
        } finally {
            loadingCatalog = undefined;
        }
    })();
}

export function extractCosmeticOverridesFromProduct(
    product: RawRecord,
    targetSkuId?: string
): { name: string; overrides: Partial<Pick<UserOverride, "decoration" | "profileEffect" | "nameplate" | "profileFrame">>; } {
    const overrides: Partial<Pick<UserOverride, "decoration" | "profileEffect" | "nameplate" | "profileFrame">> = {};
    const productName = typeof product?.name === "string" && product.name.trim() ? product.name.trim() : "Shop Item";
    const rootProductSkuId = String(product?.skuId ?? product?.sku_id ?? targetSkuId ?? "") || undefined;

    const allEntries: Array<{ item: RawRecord; ownerProduct: RawRecord; }> = [];
    const visit = (node: RawRecord) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node.items)) {
            for (const item of node.items) {
                if (item && typeof item === "object") {
                    allEntries.push({ item, ownerProduct: node });
                }
            }
        }
        const bundled = Array.isArray(node.bundledProducts)
            ? node.bundledProducts
            : Array.isArray(node.bundled_products)
                ? node.bundled_products
                : [];
        for (const child of bundled) visit(child);
    };

    visit(product);

    const matchingEntries = targetSkuId
        ? allEntries.filter(({ item }) => String(item?.skuId ?? item?.sku_id ?? "") === targetSkuId)
        : [];
    const source = matchingEntries.length ? matchingEntries : allEntries;

    for (const { item, ownerProduct } of source) {
        const type = Number(item?.type) as CosmeticType;
        if (!SUPPORTED_TYPES.has(type)) continue;
        const ownerSkuId = String(ownerProduct?.skuId ?? ownerProduct?.sku_id ?? rootProductSkuId ?? "") || undefined;
        const skuId = String(item.skuId ?? item.sku_id ?? ownerSkuId ?? targetSkuId ?? "");
        if (!skuId) continue;

        const key = COSMETIC_KEY_BY_TYPE[type];
        if (overrides[key]) continue;

        const frameConfig = type === CosmeticType.ProfileFrame
            ? extractFrameConfig(item, skuId, ownerSkuId)
            : undefined;
        const previewUrl = frameConfig ? getFrameThumbnailUrl(frameConfig, skuId) : undefined;

        const value: CosmeticOverride = {
            skuId,
            ...(ownerSkuId && ownerSkuId !== skuId ? { productSkuId: ownerSkuId } : {}),
            name: productName,
            asset: typeof item.asset === "string" ? item.asset : undefined,
            label: typeof item.label === "string" ? item.label : undefined,
            palette: typeof item.palette === "string" ? item.palette : undefined,
            ...(previewUrl ? { previewUrl } : {}),
            ...(frameConfig ? { frameConfig } : {})
        };
        overrides[key] = value;
    }

    return { name: productName, overrides };
}

export async function applyShopProductToUser(userId: string, productOrSku: RawRecord | string): Promise<{ name: string; count: number; }> {
    let product: RawRecord | undefined;
    let targetSkuId: string | undefined;

    if (typeof productOrSku === "string") {
        targetSkuId = productOrSku;
        product = await getShopProduct(productOrSku);
    } else {
        targetSkuId = String(productOrSku.skuId ?? productOrSku.sku_id ?? "") || undefined;
        product = productOrSku;
        const hasItems = Array.isArray(product.items) && product.items.length > 0;
        const hasBundled = Array.isArray(product.bundledProducts) || Array.isArray(product.bundled_products);
        if (!hasItems && !hasBundled && targetSkuId) {
            product = (await getShopProduct(targetSkuId)) ?? product;
        }
    }

    if (!product) {
        throw new Error("Could not load that shop item.");
    }

    let { name, overrides } = extractCosmeticOverridesFromProduct(product, targetSkuId);

    if (!Object.keys(overrides).length && targetSkuId) {
        const fetched = await getShopProduct(targetSkuId);
        if (fetched) {
            ({ name, overrides } = extractCosmeticOverridesFromProduct(fetched, targetSkuId));
        }
    }

    const keys = Object.keys(overrides);
    if (!keys.length) {
        throw new Error("That shop item has no supported cosmetics.");
    }

    if (overrides.profileFrame) {
        void ensureProfileFrameLoaded(overrides.profileFrame);
    }

    const current = getUserOverride(userId);
    const next: UserOverride = {
        ...emptyOverride,
        ...current,
        ...overrides
    };

    await saveUserOverride(userId, next);
    refreshDiscordUI();
    return { name, count: keys.length };
}
