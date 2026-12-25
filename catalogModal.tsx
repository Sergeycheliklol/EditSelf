/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button, ErrorBoundary, Flex, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { RenderModalProps } from "@vencord/discord-types";
import { Modal, openModal, showToast, TabBar, TextInput, useEffect, useMemo, useState } from "@webpack/common";

import { logger, ProfileFrameConfig } from "./data";
import {
    CatalogItem,
    CosmeticType,
    getCollectibleAssetUrl,
    hasValidFrameConfig,
    hydrateCatalogFrameConfig,
    loadShopCatalog,
    NativeProfileFrame,
    NativeProfileFramePreview,
    toNativeProfileFrameRecord
} from "./shop";

const cl = classNameFactory("vc-editSelf-");

const PAGE_SIZE = 60;

type FilterTab = "all" | "decoration" | "profileEffect" | "nameplate" | "profileFrame";

const filterTabs: Array<{ id: FilterTab; label: string; type?: CosmeticType; }> = [
    { id: "all", label: "All" },
    { id: "decoration", label: "Decorations", type: CosmeticType.AvatarDecoration },
    { id: "profileEffect", label: "Effects", type: CosmeticType.ProfileEffect },
    { id: "nameplate", label: "Nameplates", type: CosmeticType.Nameplate },
    { id: "profileFrame", label: "Frames", type: CosmeticType.ProfileFrame },
];

const typeBadgeLabels: Record<CosmeticType, string> = {
    [CosmeticType.AvatarDecoration]: "Decoration",
    [CosmeticType.ProfileEffect]: "Effect",
    [CosmeticType.Nameplate]: "Nameplate",
    [CosmeticType.ProfileFrame]: "Frame",
};

type SelectedByType = Partial<Record<CosmeticType, string>>;

interface ShopCatalogModalProps {
    modalProps: RenderModalProps;
    userAvatarUrl?: string;
    initialSelectedByType: SelectedByType;
    onPick(item: CatalogItem): void;
    onClear(type: CosmeticType): void;
}

function isCatalogItemApplied(item: CatalogItem, selectedByType: SelectedByType) {
    const active = selectedByType[item.type];
    if (!active) return false;
    return active === item.skuId
        || active === item.productSkuId
        || Boolean(item.asset && active === item.asset);
}

function DirectFrameLayersFallback({ frameConfig, name }: { frameConfig: ProfileFrameConfig; name: string; }) {
    const visibleLayers = useMemo(
        () => frameConfig.layers.filter(l => !l.responsive),
        [frameConfig]
    );
    const list = visibleLayers.length ? visibleLayers : frameConfig.layers;

    return (
        <div className={cl("cardFrameDirectStage")}>
            <div className={cl("cardFrameMockup")} />
            {list.map((layer, index) => {
                const src = layer.src ?? getCollectibleAssetUrl(frameConfig.skuId, "static", layer.id);
                if (!src) return null;
                return (
                    <img
                        key={`${layer.id}-${index}`}
                        src={src}
                        alt={name}
                        className={cl("cardFrameLayer")}
                        style={{ zIndex: layer.order === "back" ? 0 : 2 + index }}
                        loading="lazy"
                    />
                );
            })}
        </div>
    );
}

function FrameCatalogPreview({ item }: { item: CatalogItem; }) {
    const [frameConfig, setFrameConfig] = useState<ProfileFrameConfig | undefined>(() =>
        hasValidFrameConfig(item.frameConfig) ? item.frameConfig : undefined
    );
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        if (frameConfig || hydrated) return;
        let cancelled = false;
        setHydrated(true);
        void hydrateCatalogFrameConfig(item).then(cfg => {
            if (!cancelled && cfg) {
                setFrameConfig(cfg);
            }
        });
        return () => { cancelled = true; };
    }, [item, frameConfig, hydrated]);

    const nativeRecord = useMemo(
        () => frameConfig ? toNativeProfileFrameRecord(frameConfig) : null,
        [frameConfig]
    );

    const hasNativePreview = Boolean(NativeProfileFramePreview.$$vencordGetWrappedComponent?.());
    const hasNativeFrame = Boolean(NativeProfileFrame.$$vencordGetWrappedComponent?.());

    if (!frameConfig || !nativeRecord) {
        return <div className={cl("cardFrameStage")} />;
    }

    const directFallback = <DirectFrameLayersFallback frameConfig={frameConfig} name={item.name} />;

    return (
        <div className={cl("cardFrameStage")}>
            {hasNativePreview ? (
                <div className={cl("cardFrameNativeWrap")}>
                    <ErrorBoundary fallback={() => directFallback}>
                        <NativeProfileFramePreview frame={nativeRecord} fadeIn={false} />
                    </ErrorBoundary>
                </div>
            ) : hasNativeFrame ? (
                <div className={cl("cardFrameNativeWrap")}>
                    <ErrorBoundary fallback={() => directFallback}>
                        <div className={cl("cardFrameDirectStage")}>
                            <div className={cl("cardFrameMockup")} />
                            <NativeProfileFrame frame={nativeRecord} isPreview fadeIn={false} />
                        </div>
                    </ErrorBoundary>
                </div>
            ) : (
                directFallback
            )}
        </div>
    );
}

function CatalogCard({
    item,
    userAvatarUrl,
    isApplied,
    onPick
}: {
    item: CatalogItem;
    userAvatarUrl?: string;
    isApplied: boolean;
    onPick(item: CatalogItem): void;
}) {
    const [hovered, setHovered] = useState(false);
    const [imgFailed, setImgFailed] = useState(false);

    const displaySrc = hovered && item.animatedPreviewUrl
        ? item.animatedPreviewUrl
        : item.previewUrl;

    function renderPreview() {
        if (item.type === CosmeticType.AvatarDecoration) {
            return (
                <div className={cl("cardAvatarStage")}>
                    {userAvatarUrl ? (
                        <img
                            src={userAvatarUrl}
                            className={cl("cardBaseAvatar")}
                            alt=""
                            loading="lazy"
                        />
                    ) : (
                        <div className={cl("cardBaseAvatar", "cardBaseAvatarPlaceholder")} />
                    )}
                    {displaySrc && !imgFailed && (
                        <img
                            src={displaySrc}
                            className={cl("cardDecorationImg")}
                            alt={item.name}
                            loading="lazy"
                            onError={() => setImgFailed(true)}
                        />
                    )}
                </div>
            );
        }

        if (item.type === CosmeticType.Nameplate) {
            return (
                <div className={cl("cardNameplateStage")}>
                    {hovered && item.videoPreviewUrl ? (
                        <video
                            src={item.videoPreviewUrl}
                            className={cl("cardNameplateMedia")}
                            autoPlay
                            loop
                            muted
                            playsInline
                        />
                    ) : displaySrc && !imgFailed ? (
                        <img
                            src={displaySrc}
                            className={cl("cardNameplateMedia")}
                            alt={item.name}
                            loading="lazy"
                            onError={() => setImgFailed(true)}
                        />
                    ) : (
                        <Span size="xs" className={cl("description")}>Nameplate</Span>
                    )}
                </div>
            );
        }

        if (item.type === CosmeticType.ProfileFrame) {
            return <FrameCatalogPreview item={item} />;
        }

        if (displaySrc && !imgFailed) {
            return (
                <img
                    src={displaySrc}
                    className={cl("cardEffectImg")}
                    alt={item.name}
                    loading="lazy"
                    onError={() => setImgFailed(true)}
                />
            );
        }

        return (
            <div className={cl("cardFallback")}>
                <Span size="xs" weight="semibold">{typeBadgeLabels[item.type]}</Span>
            </div>
        );
    }

    return (
        <button
            type="button"
            className={cl("catalogCard", isApplied && "catalogCardApplied")}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={() => onPick(item)}
            title={`${item.name} (${item.categoryName}) — SKU ${item.skuId}`}
        >
            <div className={cl("catalogPreviewBox")}>
                {renderPreview()}
                <span className={cl("catalogBadge")}>{typeBadgeLabels[item.type]}</span>
                {isApplied && <span className={cl("catalogAppliedBadge")}>Applied</span>}
            </div>
            <div className={cl("catalogCardMeta")}>
                <Span size="sm" weight="medium" className={cl("catalogCardName")}>
                    {item.name}
                </Span>
                <Paragraph size="xs" className={cl("catalogCardCategory")}>
                    {item.categoryName}
                </Paragraph>
            </div>
        </button>
    );
}

function ShopCatalogModal({ modalProps, userAvatarUrl, initialSelectedByType, onPick, onClear }: ShopCatalogModalProps) {
    const [items, setItems] = useState<CatalogItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string>();
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<FilterTab>("all");
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
    const [selectedByType, setSelectedByType] = useState<SelectedByType>(() => ({ ...initialSelectedByType }));

    async function fetchCatalog(force = false) {
        setLoading(true);
        setError(undefined);
        try {
            const loaded = await loadShopCatalog(force);
            setItems(loaded);
            if (!loaded.length) {
                setError("No shop items were returned by Discord. Try opening the Discord Shop once and clicking Refresh.");
            }
        } catch (err) {
            logger.error("Could not load shop catalog", err);
            setError("Could not load Discord Shop catalog. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void fetchCatalog(false);
    }, []);

    useEffect(() => {
        setVisibleCount(PAGE_SIZE);
    }, [query, filter]);

    const counts = useMemo(() => {
        const result: Record<FilterTab, number> = {
            all: items.length,
            decoration: 0,
            profileEffect: 0,
            nameplate: 0,
            profileFrame: 0
        };
        for (const item of items) {
            if (item.type === CosmeticType.AvatarDecoration) result.decoration++;
            else if (item.type === CosmeticType.ProfileEffect) result.profileEffect++;
            else if (item.type === CosmeticType.Nameplate) result.nameplate++;
            else if (item.type === CosmeticType.ProfileFrame) result.profileFrame++;
        }
        return result;
    }, [items]);

    const filtered = useMemo(() => {
        const activeTab = filterTabs.find(t => t.id === filter);
        const q = query.trim().toLowerCase();

        return items.filter(item => {
            if (activeTab?.type !== undefined && item.type !== activeTab.type) {
                return false;
            }
            if (!q) {
                return true;
            }
            return item.name.toLowerCase().includes(q)
                || item.categoryName.toLowerCase().includes(q)
                || item.skuId.includes(q)
                || item.productSkuId.includes(q);
        });
    }, [items, filter, query]);

    const visibleItems = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
    const hasMore = visibleItems.length < filtered.length;

    function handlePick(item: CatalogItem) {
        if (isCatalogItemApplied(item, selectedByType)) {
            onClear(item.type);
            setSelectedByType(prev => {
                const next = { ...prev };
                delete next[item.type];
                return next;
            });
            showToast({ text: `Removed "${item.name}"`, variant: "default" });
            return;
        }

        onPick(item);
        setSelectedByType(prev => ({
            ...prev,
            [item.type]: item.skuId
        }));
        showToast({ text: `Applied "${item.name}"`, variant: "success" });
    }

    return (
        <Modal
            {...modalProps}
            title="Pick From Shop"
            subtitle="Click an item to apply it (one per category). Click an applied item again to remove it."
            size="xl"
            notice={error ? { message: error, type: "critical", role: "alert" } : undefined}
            input={
                <div className={cl("catalogControls")}>
                    <TextInput
                        aria-label="Search shop catalog"
                        placeholder="Search by name, category, or SKU ID..."
                        value={query}
                        onChange={setQuery}
                        autoFocus
                    />
                    <TabBar
                        type="top"
                        look="brand"
                        className={cl("tabBar", "catalogTabBar")}
                        selectedItem={filter}
                        onItemSelect={setFilter}
                    >
                        {filterTabs.map(({ id, label }) => (
                            <TabBar.Item id={id} key={id} className={cl("tab")}>
                                {label} ({counts[id]})
                            </TabBar.Item>
                        ))}
                    </TabBar>
                </div>
            }
            actions={[
                {
                    text: "Refresh",
                    variant: "secondary",
                    disabled: loading,
                    onClick: () => void fetchCatalog(true)
                },
                {
                    text: "Done",
                    variant: "primary",
                    onClick: modalProps.onClose
                }
            ]}
        >
            <div className={cl("catalog")}>
                {loading ? (
                    <div className={cl("catalogEmpty")}>
                        <Paragraph>Loading Discord Shop catalog...</Paragraph>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className={cl("catalogEmpty")}>
                        <Paragraph>No matching cosmetics found.</Paragraph>
                    </div>
                ) : (
                    <>
                        <div className={cl("catalogGrid")}>
                            {visibleItems.map(item => (
                                <CatalogCard
                                    key={item.key}
                                    item={item}
                                    userAvatarUrl={userAvatarUrl}
                                    isApplied={isCatalogItemApplied(item, selectedByType)}
                                    onPick={handlePick}
                                />
                            ))}
                        </div>
                        {hasMore && (
                            <Flex justifyContent="center" className={cl("catalogLoadMore")}>
                                <Button
                                    variant="secondary"
                                    onClick={() => setVisibleCount(count => count + PAGE_SIZE)}
                                >
                                    Load More ({filtered.length - visibleItems.length} remaining)
                                </Button>
                            </Flex>
                        )}
                    </>
                )}
            </div>
        </Modal>
    );
}

const SafeShopCatalogModal = ErrorBoundary.wrap(ShopCatalogModal, { noop: false });

export function openShopCatalogModal(options: {
    userAvatarUrl?: string;
    selectedByType: SelectedByType;
    onPick(item: CatalogItem): void;
    onClear(type: CosmeticType): void;
}) {
    const initialSelectedByType = { ...options.selectedByType };
    openModal(modalProps => (
        <SafeShopCatalogModal
            modalProps={modalProps}
            userAvatarUrl={options.userAvatarUrl}
            initialSelectedByType={initialSelectedByType}
            onPick={options.onPick}
            onClear={options.onClear}
        />
    ));
}
