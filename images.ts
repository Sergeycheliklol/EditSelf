/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { User } from "@vencord/discord-types";
import { React, useCallback } from "@webpack/common";

import { bumpDataVersion, logger, useUserOverride } from "./data";

export type TypingImageKind = "typing0" | "typing1" | "typing2";
export type ImageKind = "avatar" | "banner" | "clanIcon" | "callBg" | TypingImageKind;
export type UserImages = Partial<Record<ImageKind, Blob>>;
export type ImageChanges = Partial<Record<ImageKind, Blob | null>>;

export const imageTypes = "image/png,image/apng,image/jpeg,image/gif,image/webp,image/avif";
export const clanIconTypes = "image/png,image/apng,image/jpeg,image/gif,image/webp,image/avif,image/svg+xml";
const maxImageSize = 10 * 1024 * 1024;
const dataUrlPattern = /^data:image\/(?:png|apng|jpeg|gif|webp|avif|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;
const imageKinds = ["avatar", "banner", "clanIcon", "callBg", "typing0", "typing1", "typing2"] as const;
const dataUrlPreferredKinds = new Set<ImageKind>(["clanIcon", "typing0", "typing1", "typing2"]);
const maxInlineDataUrlBytes = 2 * 1024 * 1024;
let store: DataStore.UseStore;
let loadingImages: Promise<void> | undefined;

export function getTypingImageKind(slot: 0 | 1 | 2): TypingImageKind {
    return slot === 0 ? "typing0" : slot === 1 ? "typing1" : "typing2";
}

interface SavedImage {
    blob: Blob;
    url?: string;
    dataUrl?: string;
}

function hasAnyImage(images?: Partial<Record<ImageKind, unknown>> | null) {
    return Boolean(images && imageKinds.some(kind => Boolean(images[kind])));
}

export function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(reader.error ?? new Error("Could not read image file."));
        reader.readAsDataURL(blob);
    });
}

const savedImages = new Map<string, Partial<Record<ImageKind, SavedImage>>>();
const imageListeners = new Map<string, Set<() => void>>();

function getStore() {
    return store ??= DataStore.createStore(
        IS_REPORTER ? "VencordEditSelfReporter" : "VencordEditSelf",
        "images"
    );
}

export function loadImages(force = false) {
    if (force) {
        loadingImages = undefined;
    }

    return loadingImages ??= DataStore.entries<string, UserImages>(getStore())
        .then(entries => {
            let loadedAny = false;
            for (const [userId, images] of entries) {
                if (hasAnyImage(images)) {
                    updateImages(userId, images, false);
                    loadedAny = true;
                }
            }
            if (loadedAny) {
                bumpDataVersion();
            }
        })
        .catch(error => {
            loadingImages = undefined;
            logger.error("Could not load user images", error);
        });
}

export function getImages(userId: string) {
    return DataStore.get<UserImages>(userId, getStore());
}

function updateImages(userId: string, changes: ImageChanges, notifyVersion = true) {
    const images = savedImages.get(userId) ?? {};
    for (const kind of imageKinds) {
        const blob = changes[kind];
        if (blob === undefined) {
            continue;
        }

        const previous = images[kind]?.url;
        if (previous) {
            URL.revokeObjectURL(previous);
        }
        if (blob) {
            const entry: SavedImage = { blob, url: URL.createObjectURL(blob) };
            images[kind] = entry;
            if (dataUrlPreferredKinds.has(kind) && blob.size <= maxInlineDataUrlBytes) {
                void blobToDataUrl(blob).then(dataUrl => {
                    if (images[kind] === entry && dataUrl) {
                        entry.dataUrl = dataUrl;
                        imageListeners.get(userId)?.forEach(listener => listener());
                        bumpDataVersion();
                    }
                }).catch(() => {});
            }
        } else {
            delete images[kind];
        }
    }

    if (hasAnyImage(images)) {
        savedImages.set(userId, images);
    } else {
        savedImages.delete(userId);
    }

    imageListeners.get(userId)?.forEach(listener => listener());
    if (notifyVersion) {
        bumpDataVersion();
    }
}

export function getLocalImage(userId: string | undefined, kind: ImageKind) {
    const image = userId && savedImages.get(userId)?.[kind];
    if (image) {
        if (dataUrlPreferredKinds.has(kind) && image.dataUrl) {
            return image.dataUrl;
        }
        return image.url ??= URL.createObjectURL(image.blob);
    }
}

export function useLocalImage(userId: string | undefined, kind: ImageKind) {
    const subscribe = useCallback((listener: () => void) => {
        if (!userId) {
            return () => {};
        }

        const listeners = imageListeners.get(userId) ?? new Set<() => void>();
        imageListeners.set(userId, listeners);
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
            if (listeners.size === 0) {
                imageListeners.delete(userId);
            }
        };
    }, [userId]);

    return React.useSyncExternalStore(subscribe, () => getLocalImage(userId, kind));
}

export function useUserAvatarURL(user: User | undefined, guildId?: string | null, size?: number, canAnimate?: boolean) {
    useUserOverride(user?.id);
    useLocalImage(user?.id, "avatar");
    return user?.getAvatarURL(guildId, size, canAnimate);
}

export async function saveImageChanges(changes: ReadonlyMap<string, ImageChanges>) {
    await loadImages();
    await getStore()("readwrite", objectStore => {
        for (const [userId, change] of changes) {
            const request = objectStore.get(userId);
            request.onsuccess = () => {
                const images: UserImages = request.result ?? {};
                for (const kind of imageKinds) {
                    const blob = change[kind];
                    if (blob === null) {
                        delete images[kind];
                    } else if (blob) {
                        images[kind] = blob;
                    }
                }

                if (hasAnyImage(images)) {
                    objectStore.put(images, userId);
                } else {
                    objectStore.delete(userId);
                }
            };
        }
        return DataStore.promisifyRequest(objectStore.transaction);
    });

    for (const [userId, change] of changes) {
        updateImages(userId, change, false);
    }
    bumpDataVersion();
}

export async function validateImage(blob: Blob, allowSvg = false) {
    const allowed = (allowSvg ? clanIconTypes : imageTypes).split(",");
    if (!allowed.includes(blob.type) || !blob.size) {
        throw new Error(
            allowSvg
                ? "Choose a PNG, APNG, JPEG, GIF, WebP, AVIF, or SVG image."
                : "Choose a PNG, APNG, JPEG, GIF, WebP, or AVIF image."
        );
    }
    if (blob.size > maxImageSize) {
        throw new Error("Images must be 10 MB or smaller.");
    }

    const src = URL.createObjectURL(blob);
    try {
        const image = new Image();
        image.src = src;
        await image.decode();
    } catch {
        throw new Error("The selected file could not be decoded as an image.");
    } finally {
        URL.revokeObjectURL(src);
    }
}

type BackupEntry = Partial<Record<ImageKind, string>>;

export async function exportImages() {
    const keys = await DataStore.keys<string>(getStore());
    const backup: Record<string, BackupEntry> = {};
    for (const userId of keys) {
        const images = await getImages(userId);
        const entry: BackupEntry = {};
        for (const kind of imageKinds) {
            const image = images?.[kind];
            if (!image) {
                continue;
            }

            entry[kind] = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(image);
            });
        }
        if (hasAnyImage(entry)) {
            backup[userId] = entry;
        }
    }

    return new File([JSON.stringify(backup)], "edit-self-images.json", { type: "application/json" });
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value != null && typeof value === "object" && !Array.isArray(value);
}

async function readBackupImage(data: unknown) {
    if (typeof data !== "string" || !dataUrlPattern.test(data)) {
        throw new Error("The backup contains an invalid image URL.");
    }
    const encodedImageSize = data.length - data.indexOf(",") - 1;
    if (encodedImageSize > Math.ceil(maxImageSize / 3) * 4) {
        throw new Error("Images must be 10 MB or smaller.");
    }
    const response = await fetch(data);
    const image = await response.blob();
    await validateImage(image, data.startsWith("data:image/svg+xml;"));
    return image;
}

export async function importImages(file: File) {
    const backup: unknown = JSON.parse(await file.text());
    if (!isRecord(backup)) {
        throw new Error("The backup must be a JSON object mapping user IDs to images.");
    }

    const lowerName = file.name.toLowerCase();
    const legacyKind = lowerName.startsWith("edit-self-banners") || lowerName.startsWith("edit-users-banners")
        ? "banner"
        : "avatar";
    const changes = new Map<string, ImageChanges>();
    for (const [userId, data] of Object.entries(backup)) {
        if (!/^\d{17,20}$/.test(userId)) {
            throw new Error("The backup contains an invalid user ID.");
        }

        const entry = typeof data === "string" ? { [legacyKind]: data } : data;
        if (!isRecord(entry) || !imageKinds.some(kind => Object.hasOwn(entry, kind))) {
            throw new Error("Each backup entry must contain an avatar, banner, call background, clan icon, or typing image.");
        }

        const images: ImageChanges = {};
        for (const kind of imageKinds) {
            if (Object.hasOwn(entry, kind)) {
                images[kind] = await readBackupImage(entry[kind]);
            }
        }
        changes.set(userId, images);
    }

    await saveImageChanges(changes);
    return changes.size;
}
