/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Button, Divider, Flex, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { React, showToast, TextInput, useState } from "@webpack/common";

import {
    deletePreset,
    EditSelfPreset,
    emptyOverride,
    getEffectiveNitroLevel,
    hasCustomActivity,
    hasCustomBadges,
    hasCustomCallBackground,
    hasCustomClanTag,
    hasCustomProfileTheme,
    hasCustomTypingIndicator,
    logger,
    OverrideFlags,
    sanitizeOverride,
    savePreset,
    usePresets,
    UserOverride
} from "./data";

const cl = classNameFactory("vc-editSelf-");

const PRESET_CODE_PREFIX = "ES1:";

function bytesToBase64(bytes: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function compactOverrideForCode(override: Partial<UserOverride>): Record<string, unknown> {
    const sanitized = sanitizeOverride(override);
    if (!sanitized) {
        return {};
    }
    const compact: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(sanitized)) {
        if (value == null || value === "" || (key === "flags" && value === OverrideFlags.None)) {
            continue;
        }
        compact[key] = value;
    }
    return compact;
}

export function encodePresetCode(override: Partial<UserOverride>): string {
    const compact = compactOverrideForCode(override);
    if (Object.keys(compact).length === 0) {
        throw new Error("Current look is empty. Customize at least one setting first.");
    }
    const json = JSON.stringify({ v: 1, d: compact });
    const bytes = new TextEncoder().encode(json);
    return `${PRESET_CODE_PREFIX}${bytesToBase64(bytes)}`;
}

function isSafeHttpUrl(value: unknown): boolean {
    return typeof value === "string" && /^https?:\/\//i.test(value.trim());
}

export function decodePresetCode(rawCode: string): UserOverride {
    const trimmed = rawCode.trim();
    if (!trimmed) {
        throw new Error("Paste a preset code first.");
    }

    let jsonText: string;
    if (trimmed.startsWith("{")) {
        jsonText = trimmed;
    } else {
        const b64 = trimmed.startsWith(PRESET_CODE_PREFIX)
            ? trimmed.slice(PRESET_CODE_PREFIX.length).trim()
            : trimmed;
        try {
            const bytes = base64ToBytes(b64.replace(/\s+/g, ""));
            jsonText = new TextDecoder().decode(bytes);
        } catch {
            throw new Error("Invalid Base64 preset code.");
        }
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(jsonText);
    } catch {
        throw new Error("Preset code does not contain valid data.");
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid preset structure.");
    }

    const container = parsed as Record<string, unknown>;
    const rawData = (container.d && typeof container.d === "object" && !Array.isArray(container.d))
        ? (container.d as Partial<UserOverride>)
        : (container as Partial<UserOverride>);

    const candidate: Partial<UserOverride> = {
        username: typeof rawData.username === "string" ? rawData.username : "",
        usernameColor: typeof rawData.usernameColor === "string" ? rawData.usernameColor : "",
        avatarUrl: isSafeHttpUrl(rawData.avatarUrl) ? rawData.avatarUrl!.trim() : "",
        bannerUrl: isSafeHttpUrl(rawData.bannerUrl) ? rawData.bannerUrl!.trim() : "",
        bannerColor: typeof rawData.bannerColor === "string" ? rawData.bannerColor : "",
        pronouns: typeof rawData.pronouns === "string" ? rawData.pronouns : "",
        decoration: rawData.decoration ?? "",
        profileEffect: rawData.profileEffect ?? "",
        nameplate: rawData.nameplate ?? "",
        profileFrame: rawData.profileFrame ?? "",
        displayNameStyles: rawData.displayNameStyles ?? null,
        profileTheme: rawData.profileTheme ?? null,
        badges: rawData.badges ?? null,
        activity: rawData.activity ?? null,
        clanTag: rawData.clanTag ?? null,
        typingIndicator: rawData.typingIndicator ?? null,
        callBackground: rawData.callBackground ?? null,
        tag: typeof rawData.tag === "string" ? rawData.tag : "",
        flags: typeof rawData.flags === "number" && Number.isFinite(rawData.flags) ? rawData.flags : OverrideFlags.None
    };

    if (candidate.activity) {
        candidate.activity = {
            ...candidate.activity,
            largeImage: isSafeHttpUrl(candidate.activity.largeImage) ? candidate.activity.largeImage.trim() : "",
            streamUrl: isSafeHttpUrl(candidate.activity.streamUrl) ? candidate.activity.streamUrl!.trim() : undefined
        };
    }

    if (candidate.clanTag) {
        candidate.clanTag = {
            ...candidate.clanTag,
            iconUrl: isSafeHttpUrl(candidate.clanTag.iconUrl) ? candidate.clanTag.iconUrl!.trim() : undefined,
            guildIconUrl: isSafeHttpUrl(candidate.clanTag.guildIconUrl) ? candidate.clanTag.guildIconUrl!.trim() : undefined
        };
    }

    if (candidate.typingIndicator && Array.isArray(candidate.typingIndicator.emojis)) {
        const sanitizedSlots = candidate.typingIndicator.emojis.slice(0, 3).map(slot => {
            if (!slot || typeof slot !== "object") return null;
            if (slot.imageUrl !== undefined) {
                return isSafeHttpUrl(slot.imageUrl)
                    ? { name: typeof slot.name === "string" ? slot.name : "image", imageUrl: slot.imageUrl.trim() }
                    : null;
            }
            if (slot.localSlot !== undefined) {
                return null;
            }
            return slot;
        });
        candidate.typingIndicator = {
            ...candidate.typingIndicator,
            emojis: [sanitizedSlots[0] ?? null, sanitizedSlots[1] ?? null, sanitizedSlots[2] ?? null]
        };
    }

    if (candidate.callBackground) {
        candidate.callBackground = {
            ...candidate.callBackground,
            imageUrl: isSafeHttpUrl(candidate.callBackground.imageUrl) ? candidate.callBackground.imageUrl.trim() : ""
        };
    }

    const sanitized = sanitizeOverride(candidate);
    if (!sanitized) {
        throw new Error("Preset code contains no usable EditSelf settings.");
    }

    return {
        ...emptyOverride,
        ...sanitized
    };
}

async function copyToClipboard(text: string): Promise<void> {
    if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
}

function intToHex(color: number): string {
    return `#${Math.max(0, Math.min(0xffffff, Math.floor(color))).toString(16).padStart(6, "0").toUpperCase()}`;
}

function summarizePreset(override: Partial<UserOverride>): string[] {
    const tags: string[] = [];
    if (override.username) tags.push(`Name: ${override.username}`);
    if (override.displayNameStyles) tags.push("Title Style");
    if (override.avatarUrl) tags.push("Avatar URL");
    if (override.bannerUrl) tags.push("Banner URL");
    if (hasCustomProfileTheme(override.profileTheme)) tags.push("Theme");
    if (override.decoration || override.profileEffect || override.nameplate || override.profileFrame) {
        tags.push("Cosmetics");
    }
    if (hasCustomBadges(override.badges)) {
        const earnableCount = Object.values(override.badges?.earnableLevels ?? {})
            .filter(v => typeof v === "number" && v >= 1)
            .length;
        const count = (override.badges?.selected?.length ?? 0)
            + earnableCount
            + ((override.badges?.boostLevel ?? 0) > 0 ? 1 : 0)
            + (getEffectiveNitroLevel(override.badges) > 0 ? 1 : 0)
            + ((override.badges?.voidLevel ?? 0) > 0 ? 1 : 0);
        tags.push(count > 0 ? `Badges (${count})` : "Badges (Hidden)");
    }
    if (hasCustomClanTag(override.clanTag)) {
        tags.push(`Clan: ${override.clanTag!.tag}`);
    }
    if (hasCustomTypingIndicator(override.typingIndicator)) {
        const ti = override.typingIndicator!;
        const uni = ti.emojis.filter(e => e && !e.id && !e.imageUrl && e.localSlot == null).map(e => e!.name).join("");
        const imgCount = ti.emojis.filter(e => e && (e.imageUrl || e.localSlot != null)).length;
        if (uni) {
            tags.push(`Typing ${uni}`);
        } else if (imgCount > 0) {
            tags.push(`Typing (${imgCount} img)`);
        } else {
            tags.push("Typing");
        }
    }
    if (hasCustomActivity(override.activity)) {
        tags.push(`RPC: ${override.activity?.name || "Activity"}`);
    }
    if (hasCustomCallBackground(override.callBackground)) {
        tags.push("Call BG");
    }
    return tags;
}

export function PresetsEditor({
    currentOverride,
    busy,
    onApplyLook,
    onError
}: {
    currentOverride: UserOverride;
    busy: boolean;
    onApplyLook(next: UserOverride, sourceLabel: string): Promise<void>;
    onError(message?: string): void;
}) {
    const presets = usePresets();
    const [presetName, setPresetName] = useState("");
    const [showImport, setShowImport] = useState(false);
    const [importCode, setImportCode] = useState("");
    const [working, setWorking] = useState(false);

    const disabled = busy || working;

    async function handleSavePreset() {
        onError(undefined);
        setWorking(true);
        try {
            const saved = await savePreset(presetName, currentOverride);
            setPresetName("");
            showToast({ text: `Saved preset "${saved.name}".`, variant: "success" });
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            onError(msg);
        } finally {
            setWorking(false);
        }
    }

    async function handleCopyCode(target: Partial<UserOverride>, label?: string) {
        onError(undefined);
        try {
            const code = encodePresetCode(target);
            await copyToClipboard(code);
            showToast({
                text: label ? `Copied code for "${label}".` : "Preset code copied to clipboard!",
                variant: "success"
            });
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            onError(msg);
        }
    }

    async function handleImportCode() {
        onError(undefined);
        setWorking(true);
        try {
            const decoded = decodePresetCode(importCode);
            await onApplyLook(decoded, "Imported preset");
            setImportCode("");
            setShowImport(false);
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            onError(msg);
        } finally {
            setWorking(false);
        }
    }

    async function handleApplySaved(preset: EditSelfPreset) {
        onError(undefined);
        setWorking(true);
        try {
            const merged: UserOverride = {
                ...emptyOverride,
                ...preset.override
            };
            await onApplyLook(merged, `Preset "${preset.name}"`);
        } catch (error) {
            logger.error("Could not apply preset", error);
            onError(error instanceof Error ? error.message : String(error));
        } finally {
            setWorking(false);
        }
    }

    async function handleDeleteSaved(preset: EditSelfPreset) {
        onError(undefined);
        setWorking(true);
        try {
            await deletePreset(preset.id);
            showToast({ text: `Deleted preset "${preset.name}".`, variant: "success" });
        } catch (error) {
            logger.error("Could not delete preset", error);
            onError(error instanceof Error ? error.message : String(error));
        } finally {
            setWorking(false);
        }
    }

    return (
        <div className={cl("presetsEditor")}>
            <section className={cl("section")}>
                <Heading>Save Current Look</Heading>
                <Paragraph size="xs" className={cl("description")}>
                    Save your current display name, theme colors, title style, badges, activity, cosmetics, and image URLs as a reusable preset.
                </Paragraph>
                <div className={cl("inputRow")}>
                    <TextInput
                        aria-label="Preset name"
                        placeholder="Preset name (e.g. Cyberpunk, Dark Minimal, Gaming)"
                        value={presetName}
                        disabled={disabled}
                        onChange={setPresetName}
                    />
                    <Button
                        variant="primary"
                        disabled={disabled || !presetName.trim()}
                        onClick={handleSavePreset}
                    >
                        Save Current Look
                    </Button>
                </div>
            </section>

            <Divider />

            <section className={cl("section")}>
                <Heading>Share &amp; Exchange Codes</Heading>
                <Paragraph size="xs" className={cl("description")}>
                    Export your current profile look as a compact Base64 code or import a code from a friend.
                </Paragraph>
                <Flex gap="8px" className={cl("shopActions")}>
                    <Button
                        variant="secondary"
                        disabled={disabled}
                        onClick={() => handleCopyCode(currentOverride)}
                    >
                        Copy Preset Code
                    </Button>
                    <Button
                        variant={showImport ? "primary" : "secondary"}
                        disabled={disabled}
                        onClick={() => {
                            setShowImport(prev => !prev);
                            onError(undefined);
                        }}
                    >
                        Import from Code
                    </Button>
                </Flex>

                {showImport && (
                    <div className={cl("presetImportBox")}>
                        <TextInput
                            aria-label="Preset code"
                            placeholder="Paste ES1:... Base64 code here"
                            value={importCode}
                            disabled={disabled}
                            onChange={setImportCode}
                        />
                        <Flex gap="8px">
                            <Button
                                variant="primary"
                                size="small"
                                disabled={disabled || !importCode.trim()}
                                onClick={handleImportCode}
                            >
                                Apply Code
                            </Button>
                            <Button
                                variant="secondary"
                                size="small"
                                disabled={disabled}
                                onClick={() => {
                                    setImportCode("");
                                    setShowImport(false);
                                }}
                            >
                                Cancel
                            </Button>
                        </Flex>
                    </div>
                )}
            </section>

            <Divider />

            <section className={cl("section")}>
                <Flex style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Heading>Saved Presets ({presets.length})</Heading>
                </Flex>
                {presets.length === 0 ? (
                    <div className={cl("presetEmpty")}>
                        <Paragraph size="sm" className={cl("description")}>
                            No saved presets yet. Enter a name above and click "Save Current Look" to create your first preset.
                        </Paragraph>
                    </div>
                ) : (
                    <div className={cl("presetList")}>
                        {presets.map(preset => {
                            const tags = summarizePreset(preset.override);
                            const theme = hasCustomProfileTheme(preset.override.profileTheme)
                                ? preset.override.profileTheme!
                                : undefined;
                            return (
                                <div key={preset.id} className={cl("presetCard")}>
                                    <div className={cl("presetCardMain")}>
                                        <div className={cl("presetCardHeader")}>
                                            {theme && (
                                                <span
                                                    className={cl("themePresetSwatch")}
                                                    style={{
                                                        background: `linear-gradient(135deg, ${intToHex(theme.primaryColor)}, ${intToHex(theme.accentColor)})`
                                                    }}
                                                />
                                            )}
                                            <Span size="sm" weight="semibold" className={cl("presetCardName")}>
                                                {preset.name}
                                            </Span>
                                        </div>
                                        {tags.length > 0 && (
                                            <div className={cl("presetTagRow")}>
                                                {tags.map(tag => (
                                                    <span key={tag} className={cl("presetTagChip")}>
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <Flex gap="6px" className={cl("presetCardActions")}>
                                        <Button
                                            variant="primary"
                                            size="small"
                                            disabled={disabled}
                                            onClick={() => handleApplySaved(preset)}
                                        >
                                            Apply
                                        </Button>
                                        <Button
                                            variant="secondary"
                                            size="small"
                                            disabled={disabled}
                                            onClick={() => handleCopyCode(preset.override, preset.name)}
                                        >
                                            Copy Code
                                        </Button>
                                        <Button
                                            variant="dangerPrimary"
                                            size="small"
                                            disabled={disabled}
                                            onClick={() => handleDeleteSaved(preset)}
                                        >
                                            Delete
                                        </Button>
                                    </Flex>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
}
