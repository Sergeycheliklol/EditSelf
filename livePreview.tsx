/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ErrorBoundary, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { User } from "@vencord/discord-types";
import { DisplayProfileUtils, IconUtils, React, useEffect, useLayoutEffect, useMemo, UserProfileStore, useState, useStateFromStores } from "@webpack/common";

import { ACTIVITY_TYPE_OPTIONS, getActivityStartTime } from "./activityEditor";
import { mergeProfileBadges } from "./badges";
import { clampClanTagText, getClanTagPreviewIconSrc } from "./clanTag";
import {
    BadgeDirectoryStore,
    CosmeticOverride,
    getDecorationUrl,
    getOriginalPrimaryGuild,
    hasCustomActivity,
    hasCustomCallBackground,
    hasCustomClanTag,
    hasCustomProfileTheme,
    hasCustomTypingIndicator,
    hasFlag,
    OverrideFlags,
    ProfileFrameConfig,
    toDiscordDisplayNameStyles,
    UserOverride
} from "./data";
import {
    getCollectibleAssetUrl,
    getNameplatePreviewUrl,
    hasValidFrameConfig,
    NativeProfileFrame,
    resolveProfileEffectPreviewUrl,
    toNativeProfileFrameRecord
} from "./shop";
import { InteractiveStyledName } from "./titleEditor";
import { TypingIndicatorPreviewBar, useTypingBlobUrls } from "./typingEditor";

const cl = classNameFactory("vc-editSelf-");

const MESSAGE_TAG_LABELS: Record<string, string> = {
    BOT: "APP",
    OFFICIAL: "OFFICIAL",
    SERVER: "SERVER",
    ORIGINAL_POSTER: "OP"
};

function intToHex(color: number): string {
    return `#${Math.max(0, Math.min(0xffffff, Math.floor(color))).toString(16).padStart(6, "0")}`;
}

function formatElapsed(startMs: number, nowMs: number): string {
    const totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function isRussianLocale(): boolean {
    return typeof navigator !== "undefined" && /^ru/i.test(navigator.language || "");
}

function FrameOverlay({ frameConfig }: { frameConfig: ProfileFrameConfig; }) {
    const nativeRecord = useMemo(() => toNativeProfileFrameRecord(frameConfig), [frameConfig]);
    const hasNativeFrame = Boolean(NativeProfileFrame.$$vencordGetWrappedComponent?.());

    const fallback = (
        <div className={cl("liveFrameLayers")}>
            {frameConfig.layers.filter(l => !l.responsive).map((layer, idx) => {
                const src = layer.src ?? getCollectibleAssetUrl(frameConfig.skuId, "static", layer.id);
                if (!src) return null;
                return (
                    <img
                        key={`${layer.id}-${idx}`}
                        src={src}
                        alt=""
                        className={cl("liveFrameLayerImg")}
                    />
                );
            })}
        </div>
    );

    if (hasNativeFrame) {
        return (
            <div className={cl("liveFrameOverlay")}>
                <ErrorBoundary fallback={() => fallback}>
                    <NativeProfileFrame frame={nativeRecord} isPreview fadeIn={false} />
                </ErrorBoundary>
            </div>
        );
    }

    return <div className={cl("liveFrameOverlay")}>{fallback}</div>;
}

export function LiveProfilePreview({
    user,
    override,
    avatarBlob,
    bannerBlob,
    callBgBlob,
    clanIconBlob,
    typingBlobs
}: {
    user: User;
    override: UserOverride;
    avatarBlob?: Blob;
    bannerBlob?: Blob;
    callBgBlob?: Blob;
    clanIconBlob?: Blob;
    typingBlobs?: [Blob | undefined, Blob | undefined, Blob | undefined];
}) {
    const ru = isRussianLocale();
    const [avatarBlobUrl, setAvatarBlobUrl] = useState<string>();
    const [bannerBlobUrl, setBannerBlobUrl] = useState<string>();
    const [callBgBlobUrl, setCallBgBlobUrl] = useState<string>();
    const [clanIconBlobUrl, setClanIconBlobUrl] = useState<string>();
    const typingSlotUrls = useTypingBlobUrls(typingBlobs);
    const [effectUrl, setEffectUrl] = useState<string>();
    const [now, setNow] = useState(() => Date.now());

    useLayoutEffect(() => {
        if (!avatarBlob) {
            setAvatarBlobUrl(undefined);
            return;
        }
        const url = URL.createObjectURL(avatarBlob);
        setAvatarBlobUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [avatarBlob]);

    useLayoutEffect(() => {
        if (!bannerBlob) {
            setBannerBlobUrl(undefined);
            return;
        }
        const url = URL.createObjectURL(bannerBlob);
        setBannerBlobUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [bannerBlob]);

    useLayoutEffect(() => {
        if (!callBgBlob) {
            setCallBgBlobUrl(undefined);
            return;
        }
        const url = URL.createObjectURL(callBgBlob);
        setCallBgBlobUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [callBgBlob]);

    useLayoutEffect(() => {
        if (!clanIconBlob) {
            setClanIconBlobUrl(undefined);
            return;
        }
        const url = URL.createObjectURL(clanIconBlob);
        setClanIconBlobUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [clanIconBlob]);

    const effectKey = typeof override.profileEffect === "object"
        ? `${override.profileEffect.skuId}|${override.profileEffect.previewUrl ?? ""}`
        : override.profileEffect || "";

    useEffect(() => {
        let cancelled = false;
        if (!override.profileEffect) {
            setEffectUrl(undefined);
            return;
        }
        void resolveProfileEffectPreviewUrl(override.profileEffect).then(url => {
            if (!cancelled) {
                setEffectUrl(url);
            }
        });
        return () => { cancelled = true; };
    }, [effectKey]);

    const showActivityTimer = Boolean(override.activity?.enabled && override.activity.showTimestamp);
    useEffect(() => {
        if (!showActivityTimer) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [showActivityTimer]);

    // Subscribe to BadgeDirectoryStore & UserProfileStore so badge icons stay 100% live!
    const rawUserProfile = useStateFromStores(
        [UserProfileStore],
        () => UserProfileStore.getUserProfile(user.id),
        [user.id]
    );
    const dirVersion = useStateFromStores(
        [BadgeDirectoryStore],
        () => BadgeDirectoryStore?.getBadges?.(user.id)?.length ?? 0,
        [user.id]
    );

    const displayName = override.username.trim() || user.globalName || user.username;
    const customNameStyle = useMemo(
        () => toDiscordDisplayNameStyles(override.displayNameStyles),
        [override.displayNameStyles]
    );

    const useDefaultAvatar = hasFlag(override.flags, OverrideFlags.UseDefaultAvatar);
    const avatarSrc = useDefaultAvatar
        ? IconUtils.getDefaultAvatarURL(user.id, user.discriminator)
        : (avatarBlobUrl
            || (override.avatarUrl.trim() && /^https?:\/\//i.test(override.avatarUrl.trim()) ? override.avatarUrl.trim() : "")
            || user.getAvatarURL());

    const decorationSrc = useMemo(
        () => getDecorationUrl(override.decoration, 96, true),
        [override.decoration]
    );

    const fallbackDiscordBanner = useMemo(
        () => DisplayProfileUtils.getDisplayProfile(user.id)?.getBannerURL({ canAnimate: true, size: 480 }) ?? undefined,
        [user.id]
    );
    const bannerSrc = bannerBlobUrl
        || (override.bannerUrl.trim() && /^https?:\/\//i.test(override.bannerUrl.trim()) ? override.bannerUrl.trim() : undefined)
        || fallbackDiscordBanner;

    const callBgEnabled = hasCustomCallBackground(override.callBackground);
    const callBgCustomUrl = override.callBackground?.imageUrl?.trim();
    const safeCallBgCustomUrl = callBgCustomUrl && /^https?:\/\//i.test(callBgCustomUrl) ? callBgCustomUrl : undefined;
    const callBgSrc = callBgEnabled
        ? (override.callBackground!.useProfileBanner
            ? (bannerSrc || callBgBlobUrl || safeCallBgCustomUrl)
            : (callBgBlobUrl || safeCallBgCustomUrl))
        : undefined;
    const callBgDim = override.callBackground?.dim ?? 35;
    const callBgBlur = override.callBackground?.blur ?? 0;

    const themeEnabled = hasCustomProfileTheme(override.profileTheme);
    const primaryHex = themeEnabled ? intToHex(override.profileTheme!.primaryColor) : undefined;
    const accentHex = themeEnabled ? intToHex(override.profileTheme!.accentColor) : undefined;

    const bannerBgColor = override.bannerColor
        ? `#${override.bannerColor}`
        : (primaryHex ?? "#5865f2");

    const badges = useMemo(
        () => mergeProfileBadges(rawUserProfile?.badges, override.badges, user.id),
        [rawUserProfile?.badges, override.badges, user.id, dirVersion]
    );

    const frameOverride = typeof override.profileFrame === "object"
        ? (override.profileFrame as CosmeticOverride)
        : undefined;
    const validFrameCfg = hasValidFrameConfig(frameOverride?.frameConfig) ? frameOverride.frameConfig : undefined;

    const nameplateMedia = useMemo(
        () => getNameplatePreviewUrl(override.nameplate),
        [override.nameplate]
    );

    const clanInfo = useMemo(() => {
        // Strictly reflect live form state when clanTag is present in the form!
        if (override.clanTag) {
            if (!hasCustomClanTag(override.clanTag)) {
                return null;
            }
            return {
                tag: clampClanTagText(override.clanTag.tag),
                iconSrc: getClanTagPreviewIconSrc(override.clanTag, clanIconBlobUrl, user.id)
            };
        }
        // Only fall back to the user's real unpatched Discord primaryGuild (never stale EditSelf state).
        const orig = getOriginalPrimaryGuild(user);
        if (orig?.identityEnabled && orig?.tag) {
            const cdn = window.GLOBAL_ENV?.CDN_HOST || "cdn.discordapp.com";
            return {
                tag: String(orig.tag),
                iconSrc: orig.badge && orig.identityGuildId
                    ? `https://${cdn}/clan-badges/${orig.identityGuildId}/${orig.badge}.png?size=32`
                    : undefined
            };
        }
        return null;
    }, [override.clanTag, clanIconBlobUrl, user]);

    const messageTagText = override.tag && override.tag !== "NONE" ? MESSAGE_TAG_LABELS[override.tag] : undefined;
    const pronouns = override.pronouns.trim();

    const activity = hasCustomActivity(override.activity) ? override.activity! : null;
    const activityPrefix = activity
        ? (ACTIVITY_TYPE_OPTIONS.find(o => o.value === activity.type)?.headerPrefix ?? "Playing")
        : "";
    const activityStart = activity ? getActivityStartTime(user.id, activity) : now;
    const activityLargeImg = activity?.largeImage?.trim() && /^https?:\/\//i.test(activity.largeImage.trim())
        ? activity.largeImage.trim()
        : undefined;

    const cardOuterStyle: React.CSSProperties | undefined = themeEnabled
        ? {
            background: `linear-gradient(180deg, ${primaryHex} 0%, ${accentHex} 100%)`,
            padding: "3px"
        }
        : undefined;

    const cardInnerStyle: React.CSSProperties | undefined = themeEnabled
        ? {
            background: `linear-gradient(180deg, color-mix(in srgb, ${primaryHex} 24%, #111214) 0%, color-mix(in srgb, ${accentHex} 28%, #111214) 100%)`
        }
        : undefined;

    const nameColorStyle: React.CSSProperties | undefined = !customNameStyle && override.usernameColor
        ? { color: `#${override.usernameColor}` }
        : undefined;

    return (
        <aside className={cl("livePreviewPane")} aria-label="Live profile preview">
            <div className={cl("livePreviewHeader")}>
                <Span size="xs" weight="semibold" className={cl("livePreviewHeading")}>
                    {ru ? "ЖИВОЙ ПРЕДПРОСМОТР" : "LIVE PREVIEW"}
                </Span>
                <span className={cl("livePulseDot")} title={ru ? "Обновляется в реальном времени" : "Updates in real time"} />
            </div>

            <div className={cl("liveCardFrameHost")}>
                <div className={cl("liveCardOuter", themeEnabled && "liveCardThemed")} style={cardOuterStyle}>
                    <div className={cl("liveCardInner")} style={cardInnerStyle}>
                        {effectUrl && (
                            <img
                                src={effectUrl}
                                alt=""
                                className={cl("liveEffectOverlay")}
                            />
                        )}

                        <div className={cl("liveBanner")} style={{ backgroundColor: bannerBgColor }}>
                            {bannerSrc && (
                                <img src={bannerSrc} alt="" className={cl("liveBannerImg")} />
                            )}
                        </div>

                        <div className={cl("liveTopRow")}>
                            <div className={cl("liveAvatarWrap")}>
                                <img src={avatarSrc} alt="" className={cl("liveAvatarImg")} />
                                {decorationSrc && (
                                    <img src={decorationSrc} alt="" className={cl("liveAvatarDeco")} />
                                )}
                                <span className={cl("liveStatusDot")} />
                            </div>

                            {badges.length > 0 && (
                                <div className={cl("liveBadgesPill")}>
                                    {badges.map(badge => (
                                        <img
                                            key={badge.id}
                                            src={badge.iconSrc}
                                            alt={badge.description}
                                            title={badge.description}
                                            className={cl("liveBadgeIcon")}
                                        />
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className={cl("liveBody")}>
                            <div className={cl("liveNameLine")}>
                                {customNameStyle ? (
                                    <span className={cl("liveStyledNameWrap")}>
                                        <InteractiveStyledName name={displayName} styles={customNameStyle} />
                                    </span>
                                ) : (
                                    <span className={cl("liveDisplayName")} style={nameColorStyle}>
                                        {displayName}
                                    </span>
                                )}
                                {messageTagText && (
                                    <span className={cl("liveMsgTag")}>{messageTagText}</span>
                                )}
                            </div>

                            <div className={cl("liveHandleRow")}>
                                <span className={cl("liveUsername")}>@{user.username}</span>
                                {clanInfo && (
                                    <span className={cl("clanChip", "clanChipCompact")}>
                                        {clanInfo.iconSrc && (
                                            <img src={clanInfo.iconSrc} alt="" className={cl("clanChipIcon")} />
                                        )}
                                        <span className={cl("clanChipText")}>{clanInfo.tag}</span>
                                    </span>
                                )}
                            </div>

                            {pronouns && (
                                <Paragraph size="xs" className={cl("livePronouns")}>
                                    {pronouns}
                                </Paragraph>
                            )}

                            {activity && (
                                <div className={cl("liveActivityBox")}>
                                    <Span size="xs" weight="semibold" className={cl("liveActivityHeader")}>
                                        {activityPrefix}
                                    </Span>
                                    <div className={cl("liveActivityRow")}>
                                        {activityLargeImg && (
                                            <img src={activityLargeImg} alt="" className={cl("liveActivityImg")} />
                                        )}
                                        <div className={cl("liveActivityMeta")}>
                                            <span className={cl("liveActivityTitle")}>
                                                {activity.name.trim() || "Custom Activity"}
                                            </span>
                                            {activity.details.trim() && (
                                                <span className={cl("liveActivityLine")}>{activity.details.trim()}</span>
                                            )}
                                            {activity.state.trim() && (
                                                <span className={cl("liveActivityLine")}>{activity.state.trim()}</span>
                                            )}
                                            {activity.showTimestamp && (
                                                <span className={cl("liveActivityTimer")}>
                                                    {formatElapsed(activityStart, now)} {ru ? "прошло" : "elapsed"}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {(nameplateMedia.staticUrl || nameplateMedia.videoUrl) && (
                                <div className={cl("liveNameplateBar")}>
                                    {nameplateMedia.videoUrl ? (
                                        <video
                                            src={nameplateMedia.videoUrl}
                                            poster={nameplateMedia.staticUrl}
                                            className={cl("liveNameplateMedia")}
                                            autoPlay
                                            loop
                                            muted
                                            playsInline
                                        />
                                    ) : nameplateMedia.staticUrl ? (
                                        <img src={nameplateMedia.staticUrl} alt="" className={cl("liveNameplateMedia")} />
                                    ) : null}
                                    <div className={cl("liveNameplateContent")}>
                                        <div className={cl("liveMiniAvatarWrap")}>
                                            <img src={avatarSrc} alt="" className={cl("liveMiniAvatar")} />
                                            {decorationSrc && (
                                                <img src={decorationSrc} alt="" className={cl("liveMiniDeco")} />
                                            )}
                                        </div>
                                        <span className={cl("liveNameplateUser")}>{displayName}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {validFrameCfg && <FrameOverlay frameConfig={validFrameCfg} />}
            </div>

            <div className={cl("liveChatPreview")}>
                <Span size="xs" weight="semibold" className={cl("livePreviewHeading")}>
                    {ru ? "В ЧАТЕ" : "IN CHAT"}
                </Span>
                <div className={cl("liveChatRow")}>
                    <div className={cl("liveChatAvatarWrap")}>
                        <img src={avatarSrc} alt="" className={cl("liveChatAvatar")} />
                        {decorationSrc && (
                            <img src={decorationSrc} alt="" className={cl("liveChatDeco")} />
                        )}
                    </div>
                    <div className={cl("liveChatContent")}>
                        <div className={cl("liveChatHeader")}>
                            {customNameStyle ? (
                                <InteractiveStyledName name={displayName} styles={customNameStyle} useMessageLayout />
                            ) : (
                                <span className={cl("liveChatAuthor")} style={nameColorStyle}>
                                    {displayName}
                                </span>
                            )}
                            {clanInfo && (
                                <span className={cl("clanChip", "clanChipCompact")}>
                                    {clanInfo.iconSrc && (
                                        <img src={clanInfo.iconSrc} alt="" className={cl("clanChipIcon")} />
                                    )}
                                    <span className={cl("clanChipText")}>{clanInfo.tag}</span>
                                </span>
                            )}
                            {messageTagText && (
                                <span className={cl("liveMsgTag")}>{messageTagText}</span>
                            )}
                            <span className={cl("liveChatTime")}>
                                {new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                        </div>
                        <span className={cl("liveChatText")}>
                            {ru ? "Так выглядит мой профиль и ник в чате!" : "Preview of how my name looks in chat!"}
                        </span>
                    </div>
                </div>
                {hasCustomTypingIndicator(override.typingIndicator) && (
                    <div className={cl("liveChatTypingRow")}>
                        <TypingIndicatorPreviewBar
                            displayName={displayName}
                            typing={override.typingIndicator}
                            localSlotUrls={typingSlotUrls}
                            userId={user.id}
                            compact
                        />
                    </div>
                )}
            </div>

            {callBgEnabled && (
                <div className={cl("liveCallPreviewWrap")}>
                    <Span size="xs" weight="semibold" className={cl("livePreviewHeading")}>
                        {ru ? "В ЗВОНКЕ" : "IN VOICE CALL"}
                    </Span>
                    <div className={cl("callBgPreviewTile", "callBgPreviewTileCompact")}>
                        <div className={cl("callBgPreviewLayer")} aria-hidden="true">
                            {callBgSrc && (
                                <div
                                    className={cl("callBgPreviewImg")}
                                    style={{
                                        backgroundImage: `url("${callBgSrc.replace(/["\\]/g, "\\$&")}")`,
                                        filter: callBgBlur > 0 ? `blur(${callBgBlur}px)` : undefined,
                                        inset: callBgBlur > 0 ? `${-callBgBlur * 2}px` : "0"
                                    }}
                                />
                            )}
                            {callBgDim > 0 && (
                                <div
                                    className={cl("callBgPreviewDim")}
                                    style={{ opacity: Math.min(0.85, Math.max(0, callBgDim / 100)) }}
                                />
                            )}
                        </div>
                        <div className={cl("callBgPreviewSpeakingRing")} aria-hidden="true" />
                        <div className={cl("callBgPreviewCenter")}>
                            <div className={cl("callBgPreviewAvatarWrap", "callBgPreviewAvatarWrapCompact")}>
                                <img src={avatarSrc} alt="" className={cl("callBgPreviewAvatar")} />
                                {decorationSrc && (
                                    <img src={decorationSrc} alt="" className={cl("callBgPreviewDeco")} />
                                )}
                            </div>
                        </div>
                        <div className={cl("callBgPreviewNamePill")}>
                            <span className={cl("callBgPreviewVoiceDot")} />
                            <span className={cl("callBgPreviewNameText")}>{displayName}</span>
                        </div>
                    </div>
                </div>
            )}
        </aside>
    );
}
