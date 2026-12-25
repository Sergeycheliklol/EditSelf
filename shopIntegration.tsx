/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ErrorBoundary, PencilIcon } from "@components/index";
import { ContextMenuApi, Menu, showToast, UserStore } from "@webpack/common";

import { logger } from "./data";
import { openUserEditModal } from "./modal";
import { applyShopProductToUser, CosmeticType, getShopStoreProduct } from "./shop";

const SNOWFLAKE_RE = /^\d{17,20}$/;
const BUTTON_ATTR = "data-vc-editself-shop-btn";
const SUPPORTED_COSMETIC_TYPES = new Set<number>([
    CosmeticType.AvatarDecoration,
    CosmeticType.ProfileEffect,
    CosmeticType.Nameplate,
    CosmeticType.ProfileFrame
]);

type RawRecord = Record<string, any>;

let dialogObserver: MutationObserver | null = null;
let contextMenuListener: ((event: MouseEvent) => void) | null = null;
const injectedButtons = new Set<HTMLElement>();

function getReactFiber(el: Element | null): any {
    if (!el) return null;
    for (const key of Object.keys(el)) {
        if (key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$")) {
            return (el as any)[key];
        }
    }
    return null;
}

function isShopProductLike(obj: unknown): obj is RawRecord {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
    const record = obj as RawRecord;
    const skuId = String(record.skuId ?? record.sku_id ?? "");
    if (!SNOWFLAKE_RE.test(skuId)) return false;
    if (typeof record.name !== "string" || !record.name.trim()) return false;

    const hasShopMeta = "categorySkuId" in record
        || "category_sku_id" in record
        || "storeListingId" in record
        || "store_listing_id" in record
        || "prices" in record
        || "bundledProducts" in record
        || "bundled_products" in record
        || "variants" in record;

    const hasSupportedItems = Array.isArray(record.items)
        && record.items.some((i: any) => i && SUPPORTED_COSMETIC_TYPES.has(Number(i.type)));

    return hasSupportedItems || (hasShopMeta && (Array.isArray(record.items) || Array.isArray(record.bundledProducts) || Array.isArray(record.bundled_products) || Array.isArray(record.variants)));
}

function resolveActiveVariantProduct(props: RawRecord, product: RawRecord): RawRecord {
    const variants: RawRecord[] = Array.isArray(product.variants) ? product.variants : [];
    const selectedIndex = typeof props.selectedVariantIndex === "number"
        ? props.selectedVariantIndex
        : typeof props.variantIndex === "number"
            ? props.variantIndex
            : undefined;

    if (selectedIndex !== undefined && variants[selectedIndex]) {
        return variants[selectedIndex];
    }
    return product;
}

function extractProductFromProps(props: unknown): RawRecord | null {
    if (!props || typeof props !== "object") return null;
    const record = props as RawRecord;

    if (isShopProductLike(record.product)) {
        return resolveActiveVariantProduct(record, record.product);
    }

    if (isShopProductLike(record.selectedProduct)) {
        return record.selectedProduct;
    }

    if (isShopProductLike(record.sku)) {
        return record.sku;
    }

    const skuCandidate = record.productSkuId ?? record.itemSkuId;
    if (typeof skuCandidate === "string" && SNOWFLAKE_RE.test(skuCandidate)) {
        const stored = getShopStoreProduct(skuCandidate);
        if (stored) {
            return stored;
        }
    }

    return null;
}

function findShopProductFromElement(startEl: Element | null, maxDepth = 30): RawRecord | null {
    if (!startEl) return null;
    if (startEl.closest(".vc-editSelf-modal, .vc-editSelf-catalog")) {
        return null;
    }

    let fiber = getReactFiber(startEl);
    let depth = 0;
    while (fiber && depth < maxDepth) {
        const found = extractProductFromProps(fiber.memoizedProps);
        if (found) {
            return found;
        }
        fiber = fiber.return;
        depth++;
    }
    return null;
}

function findShopProductInDialog(dialog: Element): RawRecord | null {
    if (dialog.querySelector(".vc-editSelf-modal, .vc-editSelf-catalog")) {
        return null;
    }

    // 1. Check ancestors of the dialog element.
    const fromAncestors = findShopProductFromElement(dialog, 25);
    if (fromAncestors) {
        return fromAncestors;
    }

    // 2. Breadth-first scan down the dialog's React fiber subtree (bounded to avoid slow walks).
    const rootFiber = getReactFiber(dialog);
    if (!rootFiber) return null;

    const queue: any[] = [rootFiber];
    let visited = 0;
    const MAX_VISITED = 250;

    while (queue.length && visited < MAX_VISITED) {
        const node = queue.shift();
        if (!node) continue;
        visited++;

        const found = extractProductFromProps(node.memoizedProps);
        if (found) {
            return found;
        }

        if (node.child) queue.push(node.child);
        if (node !== rootFiber && node.sibling) queue.push(node.sibling);
    }

    return null;
}

async function applyProductToCurrentUser(product: RawRecord) {
    const currentUser = UserStore.getCurrentUser();
    if (!currentUser) {
        showToast({ text: "Could not find current user.", variant: "critical" });
        return false;
    }

    try {
        const { name } = await applyShopProductToUser(currentUser.id, product);
        showToast({ text: `Applied "${name}" in EditSelf!`, variant: "success" });
        return true;
    } catch (error) {
        logger.error("Could not apply shop item in EditSelf", error);
        showToast({
            text: error instanceof Error ? error.message : "Could not apply shop item.",
            variant: "critical"
        });
        return false;
    }
}

function injectShopModalButton(dialog: HTMLElement) {
    if (dialog.querySelector(`[${BUTTON_ATTR}]`)) {
        return;
    }

    const initialProduct = findShopProductInDialog(dialog);
    if (!initialProduct) {
        return;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vc-editSelf-shopApplyBtn";
    btn.setAttribute(BUTTON_ATTR, "1");
    btn.title = "Apply this shop item locally to your profile with EditSelf";

    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("width", "16");
    icon.setAttribute("height", "16");
    icon.setAttribute("fill", "currentColor");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "m13.96 5.46 4.58 4.58a1 1 0 0 0 1.42 0l1.38-1.38a2 2 0 0 0 0-2.82l-3.18-3.18a2 2 0 0 0-2.82 0l-1.38 1.38a1 1 0 0 0 0 1.42ZM2.11 20.16l.73-4.22a3 3 0 0 1 .83-1.61l7.87-7.87a1 1 0 0 1 1.42 0l4.58 4.58a1 1 0 0 1 0 1.42l-7.87 7.87a3 3 0 0 1-1.6.83l-4.23.73a1.5 1.5 0 0 1-1.73-1.73Z");
    icon.appendChild(path);

    const label = document.createElement("span");
    label.textContent = "Apply in EditSelf";

    btn.appendChild(icon);
    btn.appendChild(label);

    btn.addEventListener("click", async event => {
        event.preventDefault();
        event.stopPropagation();
        if (btn.disabled) return;

        btn.disabled = true;
        label.textContent = "Applying...";
        try {
            // Re-read the active product/variant from the modal fiber in case the user changed color swatches.
            const activeProduct = findShopProductInDialog(dialog) ?? initialProduct;
            const ok = await applyProductToCurrentUser(activeProduct);
            label.textContent = ok ? "Applied!" : "Apply in EditSelf";
            if (ok) {
                window.setTimeout(() => {
                    if (btn.isConnected) {
                        label.textContent = "Apply in EditSelf";
                    }
                }, 2000);
            }
        } finally {
            btn.disabled = false;
        }
    });

    const computedPosition = window.getComputedStyle(dialog).position;
    if (computedPosition === "static") {
        dialog.style.position = "relative";
    }

    dialog.appendChild(btn);
    injectedButtons.add(btn);
}

function scanDialogs(root: ParentNode) {
    if (root instanceof HTMLElement && root.getAttribute("role") === "dialog") {
        injectShopModalButton(root);
    }
    const dialogs = root.querySelectorAll?.('[role="dialog"]');
    if (!dialogs) return;
    dialogs.forEach(dialog => {
        if (dialog instanceof HTMLElement) {
            injectShopModalButton(dialog);
        }
    });
}

const ShopCardContextMenu = ErrorBoundary.wrap(({ product }: { product: RawRecord; }) => {
    const currentUser = UserStore.getCurrentUser();
    const productName = typeof product?.name === "string" ? product.name : "Shop Item";

    return (
        <Menu.Menu
            navId="vc-edit-self-shop-context"
            onClose={ContextMenuApi.closeContextMenu}
        >
            <Menu.MenuItem
                id="vc-edit-self-shop-apply"
                label={`Apply "${productName}" in EditSelf`}
                action={() => void applyProductToCurrentUser(product)}
                icon={PencilIcon}
                leadingAccessory={{ type: "icon", icon: PencilIcon }}
            />
            {currentUser && (
                <Menu.MenuItem
                    id="vc-edit-self-shop-open-modal"
                    label="Open EditSelf Modal"
                    action={() => openUserEditModal(currentUser)}
                />
            )}
        </Menu.Menu>
    );
}, { noop: true });

export function startShopIntegration() {
    stopShopIntegration();

    if (typeof document === "undefined") return;

    dialogObserver = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node instanceof HTMLElement) {
                    // Defer one frame so React finishes committing child fibers inside the dialog.
                    requestAnimationFrame(() => {
                        if (node.isConnected) {
                            scanDialogs(node);
                        }
                    });
                }
            }
        }
    });

    dialogObserver.observe(document.body, { childList: true, subtree: true });

    contextMenuListener = (event: MouseEvent) => {
        if (event.defaultPrevented) return;
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;

        // Only attach right-click menu on Shop pages or Shop dialogs.
        const inShop = window.location.pathname.startsWith("/shop") || Boolean(target.closest('[role="dialog"]'));
        if (!inShop) return;

        const product = findShopProductFromElement(target);
        if (!product) return;

        ContextMenuApi.openContextMenu(event as any, () => <ShopCardContextMenu product={product} />);
    };

    document.addEventListener("contextmenu", contextMenuListener, false);
}

export function stopShopIntegration() {
    if (dialogObserver) {
        dialogObserver.disconnect();
        dialogObserver = null;
    }

    if (contextMenuListener) {
        document.removeEventListener("contextmenu", contextMenuListener, false);
        contextMenuListener = null;
    }

    for (const btn of injectedButtons) {
        btn.remove();
    }
    injectedButtons.clear();
}
