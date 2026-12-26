/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Button, Divider, Flex, FormSwitch, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { React, Select, TextInput, useEffect, useState } from "@webpack/common";

import { CustomActivityOverride, CustomActivityType } from "./data";

const cl = classNameFactory("vc-editSelf-");

export const ACTIVITY_IMAGE_PREFIX = "editself:";
export const LOCAL_ACTIVITY_ID = "editself_custom_activity";
export const LOCAL_ACTIVITY_APP_ID = "1337000000000000000";

const sessionStartTimestamps = new Map<string, number>();

export const ACTIVITY_TYPE_OPTIONS: Array<{
    value: CustomActivityType;
    label: string;
    headerPrefix: string;
}> = [
    { value: 0, label: "Playing", headerPrefix: "Playing" },
    { value: 1, label: "Streaming", headerPrefix: "Streaming" },
    { value: 2, label: "Listening", headerPrefix: "Listening to" },
    { value: 3, label: "Watching", headerPrefix: "Watching" },
    { value: 5, label: "Competing", headerPrefix: "Competing in" },
];

export const defaultActivityOverride: CustomActivityOverride = {
    enabled: false,
    type: 0,
    name: "",
    details: "",
    state: "",
    largeImage: "",
    largeText: "",
    streamUrl: "",
    showTimestamp: true
};

export function getActivityStartTime(userId: string, override?: CustomActivityOverride | null): number {
    if (override?.startTimestamp && override.startTimestamp > 0) {
        return override.startTimestamp;
    }
    let start = sessionStartTimestamps.get(userId);
    if (!start) {
        start = Date.now();
        sessionStartTimestamps.set(userId, start);
    }
    return start;
}

export function resetActivitySessionStart(userId: string) {
    sessionStartTimestamps.set(userId, Date.now());
}

export function buildLocalActivity(userId: string, override?: CustomActivityOverride | null): Record<string, any> | null {
    if (!override?.enabled) {
        return null;
    }

    const name = override.name.trim() || "Custom Activity";
    const details = override.details.trim();
    const state = override.state.trim();
    const largeImage = override.largeImage.trim();
    const largeText = override.largeText?.trim();
    const streamUrl = override.streamUrl?.trim();
    const startTime = getActivityStartTime(userId, override);

    const activity: Record<string, any> = {
        id: LOCAL_ACTIVITY_ID,
        application_id: LOCAL_ACTIVITY_APP_ID,
        name,
        type: override.type ?? 0,
        created_at: startTime,
        flags: 1 << 0
    };

    if (details) {
        activity.details = details;
    }
    if (state) {
        activity.state = state;
    }
    if (override.type === 1) {
        activity.url = /^https?:\/\//i.test(streamUrl || "") ? streamUrl : "https://twitch.tv/discord";
    }
    if (largeImage && /^https?:\/\//i.test(largeImage)) {
        activity.assets = {
            large_image: `${ACTIVITY_IMAGE_PREFIX}${largeImage}`,
            large_text: largeText || name
        };
    }
    if (override.showTimestamp) {
        activity.timestamps = {
            start: startTime
        };
    }

    return activity;
}

function formatElapsed(startMs: number, nowMs: number): string {
    const diffSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const hours = Math.floor(diffSec / 3600);
    const minutes = Math.floor((diffSec % 3600) / 60);
    const seconds = diffSec % 60;
    const mm = String(minutes).padStart(2, "0");
    const ss = String(seconds).padStart(2, "0");
    if (hours > 0) {
        return `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
    }
    return `${mm}:${ss}`;
}

export function ActivityEditor({
    userId,
    value,
    busy,
    onChange
}: {
    userId: string;
    value: CustomActivityOverride | null;
    busy: boolean;
    onChange(next: CustomActivityOverride | null): void;
}) {
    const current: CustomActivityOverride = value
        ? { ...defaultActivityOverride, ...value }
        : { ...defaultActivityOverride };

    const [now, setNow] = useState(() => Date.now());
    const [imageError, setImageError] = useState(false);

    useEffect(() => {
        setImageError(false);
    }, [current.largeImage]);

    useEffect(() => {
        if (!current.showTimestamp) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [current.showTimestamp]);

    function update(patch: Partial<CustomActivityOverride>) {
        const next: CustomActivityOverride = {
            ...current,
            ...patch
        };
        if (
            !next.enabled
            && !next.name.trim()
            && !next.details.trim()
            && !next.state.trim()
            && !next.largeImage.trim()
            && !next.largeText?.trim()
            && !next.streamUrl?.trim()
        ) {
            onChange(null);
            return;
        }
        onChange(next);
    }

    const typeMeta = ACTIVITY_TYPE_OPTIONS.find(opt => opt.value === current.type) ?? ACTIVITY_TYPE_OPTIONS[0];
    const startMs = getActivityStartTime(userId, current);
    const validImageUrl = /^https?:\/\//i.test(current.largeImage.trim()) ? current.largeImage.trim() : "";

    return (
        <div className={cl("activityEditor")}>
            <FormSwitch
                title="Enable Local Custom Rich Presence"
                description="Show a custom activity status on your own Discord profile card locally (visible only to you)."
                disabled={busy}
                value={current.enabled}
                onChange={enabled => update({
                    enabled,
                    startTimestamp: enabled && !current.startTimestamp ? Date.now() : current.startTimestamp
                })}
                hideBorder
            />

            <div className={cl("activityPreviewCard", !current.enabled && "activityPreviewMuted")}>
                <div className={cl("activityPreviewHeader")}>
                    <Span size="xs" weight="semibold" className={cl("activityPreviewType")}>
                        {typeMeta.headerPrefix}
                    </Span>
                    {!current.enabled && (
                        <Span size="xs" className={cl("description")}>Disabled</Span>
                    )}
                </div>
                <div className={cl("activityPreviewBody")}>
                    {validImageUrl && !imageError ? (
                        <img
                            src={validImageUrl}
                            alt={current.largeText || current.name || "Activity"}
                            className={cl("activityPreviewImage")}
                            onError={() => setImageError(true)}
                        />
                    ) : (
                        <div className={cl("activityPreviewImage", "activityPreviewPlaceholder")}>
                            <Span size="xs" className={cl("description")}>
                                {imageError ? "Err" : "RPC"}
                            </Span>
                        </div>
                    )}
                    <div className={cl("activityPreviewLines")}>
                        <Span size="sm" weight="semibold" className={cl("activityPreviewLine")}>
                            {current.name.trim() || "Custom Activity"}
                        </Span>
                        {current.details.trim() && (
                            <Paragraph size="xs" className={cl("activityPreviewLine")}>
                                {current.details.trim()}
                            </Paragraph>
                        )}
                        {current.state.trim() && (
                            <Paragraph size="xs" className={cl("activityPreviewLine")}>
                                {current.state.trim()}
                            </Paragraph>
                        )}
                        {current.showTimestamp && (
                            <Paragraph size="xs" className={cl("activityPreviewTimer")}>
                                {formatElapsed(startMs, now)} elapsed
                            </Paragraph>
                        )}
                    </div>
                </div>
            </div>

            <section className={cl("section")}>
                <Heading>Activity Type</Heading>
                <Select
                    options={ACTIVITY_TYPE_OPTIONS.map(o => ({ label: o.label, value: o.value }))}
                    serialize={String}
                    select={(nextType: CustomActivityType) => update({ type: nextType })}
                    isSelected={(opt: CustomActivityType) => opt === current.type}
                    placeholder="Select activity type"
                    closeOnSelect
                />
            </section>

            <section className={cl("section")}>
                <Heading>Activity Name</Heading>
                <TextInput
                    aria-label="Activity name"
                    placeholder="e.g. Cyberpunk 2077, Spotify, Visual Studio Code"
                    value={current.name}
                    disabled={busy}
                    onChange={name => update({ name })}
                />
            </section>

            <section className={cl("section")}>
                <Heading>Details (Top Line)</Heading>
                <TextInput
                    aria-label="Activity details"
                    placeholder="e.g. Exploring Night City"
                    value={current.details}
                    disabled={busy}
                    onChange={details => update({ details })}
                />
            </section>

            <section className={cl("section")}>
                <Heading>State (Bottom Line)</Heading>
                <TextInput
                    aria-label="Activity state"
                    placeholder="e.g. Solo Queue • Level 50"
                    value={current.state}
                    disabled={busy}
                    onChange={state => update({ state })}
                />
            </section>

            <section className={cl("section")}>
                <Heading>Large Image URL</Heading>
                <TextInput
                    aria-label="Large image URL"
                    placeholder="https://example.com/cover.png (PNG, JPG, GIF, WebP)"
                    value={current.largeImage}
                    disabled={busy}
                    onChange={largeImage => update({ largeImage })}
                />
                {imageError && validImageUrl && (
                    <Paragraph size="xs" className={cl("urlErrorText")}>
                        Could not preview this image URL. Make sure it is a direct image link.
                    </Paragraph>
                )}
            </section>

            {current.type === 1 && (
                <section className={cl("section")}>
                    <Heading>Stream URL (Optional)</Heading>
                    <TextInput
                        aria-label="Stream URL"
                        placeholder="https://twitch.tv/yourchannel"
                        value={current.streamUrl ?? ""}
                        disabled={busy}
                        onChange={streamUrl => update({ streamUrl })}
                    />
                </section>
            )}

            <Divider />

            <FormSwitch
                title="Show elapsed time timer"
                description="Display a live ticking elapsed time counter on your activity card."
                disabled={busy}
                value={current.showTimestamp}
                onChange={showTimestamp => update({
                    showTimestamp,
                    startTimestamp: showTimestamp ? (current.startTimestamp ?? Date.now()) : current.startTimestamp
                })}
                hideBorder
            />

            <Flex gap="8px">
                <Button
                    variant="secondary"
                    size="small"
                    disabled={busy || !current.showTimestamp}
                    onClick={() => {
                        const fresh = Date.now();
                        resetActivitySessionStart(userId);
                        update({ startTimestamp: fresh });
                        setNow(fresh);
                    }}
                >
                    Reset Timer
                </Button>
                <Button
                    variant="secondary"
                    size="small"
                    disabled={busy || !value}
                    onClick={() => onChange(null)}
                >
                    Clear Activity
                </Button>
            </Flex>
        </div>
    );
}
