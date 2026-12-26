/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isPluginEnabled } from "@api/PluginManager";
import { Heading } from "@components/Heading";
import { Button, Card, Divider, ErrorBoundary, Flex, FormSwitch, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalRoot, ModalSize } from "@utils/modal";
import { saveFile } from "@utils/web";
import { RenderModalProps, User } from "@vencord/discord-types";
import { ColorPicker, DisplayProfileUtils, IconUtils, loadUserSettingsModal, NavigationRouter, openModalLazy, Select, showToast, TabBar, TextInput, useEffect, useLayoutEffect, useRef, UserStore, useState } from "@webpack/common";

const TypedModalRoot = ModalRoot as unknown as React.ComponentType<RenderModalProps & {
    size?: ModalSize;
    className?: string;
    children?: React.ReactNode;
}>;
const TypedModalHeader = ModalHeader as unknown as React.ComponentType<{
    className?: string;
    separator?: boolean;
    children?: React.ReactNode;
}>;
const TypedModalContent = ModalContent as unknown as React.ComponentType<{
    className?: string;
    scrollbarType?: "thin" | "auto" | "none";
    children?: React.ReactNode;
}>;
const TypedModalFooter = ModalFooter as unknown as React.ComponentType<{
    className?: string;
    separator?: boolean;
    children?: React.ReactNode;
}>;
const TypedModalCloseButton = ModalCloseButton as unknown as React.ComponentType<{
    onClick(): void;
    className?: string;
}>;

import { ActivityEditor } from "./activityEditor";
import { BadgesEditor } from "./badges";
import { ClanTagEditor } from "./clanTag";
import { CosmeticsEditor } from "./cosmetics";
import { CallBackgroundOverride, emptyOverride, getDecorationUrl, getUserOverride, hasFlag, logger, OverrideFlags, ProfileThemeOverride, refreshDiscordUI, saveUserOverride, UserOverride, UserTag } from "./data";
import { exportImages, getImages, getTypingImageKind, ImageChanges, ImageKind, imageTypes, importImages, saveImageChanges, UserImages, validateImage } from "./images";
import { LiveProfilePreview } from "./livePreview";
import { PresetsEditor } from "./presets";
import { TitleEditor } from "./titleEditor";
import { TypingEditor } from "./typingEditor";

const cl = classNameFactory("vc-editSelf-");

const tabs = [
    { id: "name", label: "Display Name" },
    { id: "avatar", label: "Avatar" },
    { id: "banner", label: "Banner" },
    { id: "profile", label: "Profile" },
    { id: "clan", label: "Clan Tag" },
    { id: "title", label: "Title" },
    { id: "badges", label: "Badges" },
    { id: "activity", label: "Activity" },
    { id: "typing", label: "Typing" },
    { id: "presets", label: "Presets" },
] as const;

type Tab = typeof tabs[number]["id"];

const guildOptions = {
    name: [OverrideFlags.DisableNicks, OverrideFlags.PreferServerNicks, "nicknames"],
    avatar: [OverrideFlags.DisableServerAvatars, OverrideFlags.KeepServerAvatar, "avatars"],
    banner: [OverrideFlags.DisableServerBanners, OverrideFlags.KeepServerBanner, "banners"],
} as const;

const tagOptions = [
    { label: "Default", value: "" },
    { label: "App", value: "BOT" },
    { label: "Official", value: "OFFICIAL" },
    { label: "Server", value: "SERVER" },
    { label: "Original Poster", value: "ORIGINAL_POSTER" },
    { label: "Hide tag", value: "NONE" },
] satisfies { label: string; value: UserTag; }[];

const PROFILE_THEME_PRESETS: Array<{ name: string; primary: number; accent: number; }> = [
    { name: "Blurple", primary: 0x5865f2, accent: 0xeb459e },
    { name: "Cyberpunk", primary: 0x160b2e, accent: 0xff2a85 },
    { name: "Sunset", primary: 0xff6b35, accent: 0x6b1d57 },
    { name: "Midnight", primary: 0x0b132b, accent: 0x3a506b },
    { name: "Sakura", primary: 0xff9ebb, accent: 0x7b2cbf },
    { name: "Emerald", primary: 0x0b3d2e, accent: 0x2ecc71 },
    { name: "Crimson", primary: 0x2b0a12, accent: 0xe63946 },
    { name: "Gold", primary: 0x2c1b07, accent: 0xf4a261 },
];

function errorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

function intToHex(color: number): string {
    return `#${Math.max(0, Math.min(0xffffff, Math.floor(color))).toString(16).padStart(6, "0").toUpperCase()}`;
}

function detectImageFormatLabel(rawUrl: string): string | null {
    const trimmed = rawUrl.trim();
    if (!/^https?:\/\//i.test(trimmed)) return null;
    try {
        const parsed = new URL(trimmed);
        const pathLower = parsed.pathname.toLowerCase();
        const formatParam = (parsed.searchParams.get("format") || parsed.searchParams.get("fm") || "").toLowerCase();
        const check = formatParam ? `.${formatParam}` : pathLower;
        if (check.endsWith(".gif")) return "GIF (Animated)";
        if (check.endsWith(".apng")) return "APNG (Animated)";
        if (check.endsWith(".webp")) return "WEBP";
        if (check.endsWith(".png")) return "PNG";
        if (check.endsWith(".avif")) return "AVIF";
        if (check.endsWith(".jpg") || check.endsWith(".jpeg")) return "JPEG";
        return "Direct URL";
    } catch {
        return "Direct URL";
    }
}

function FileButton({ label, accept, disabled, onSelect }: {
    label: string;
    accept: string;
    disabled?: boolean;
    onSelect(file: File): void;
}) {
    const input = useRef<HTMLInputElement>(null);
    return (
        <>
            <Button variant="secondary" disabled={disabled} onClick={() => input.current?.click()}>
                {label}
            </Button>
            <input
                ref={input}
                type="file"
                accept={accept}
                hidden
                onChange={({ currentTarget }) => {
                    const file = currentTarget.files?.[0];
                    currentTarget.value = "";
                    if (file) {
                        onSelect(file);
                    }
                }}
            />
        </>
    );
}

function ColorField({ label, value, disabled, onChange }: {
    label: string;
    value: string;
    disabled: boolean;
    onChange(value: string): void;
}) {
    const parsed = value ? Number.parseInt(value, 16) : null;
    const color = parsed != null && !Number.isNaN(parsed) ? parsed : null;

    return (
        <section className={cl("section")}>
            <Heading>{label}</Heading>
            <div className={cl("colourRow")}>
                <div className={cl("colourPicker", disabled && "disabled")}>
                    <ErrorBoundary noop={false}>
                        <ColorPicker
                            color={color}
                            showEyeDropper
                            onChange={next => {
                                if (!disabled && next != null) {
                                    onChange(next.toString(16).padStart(6, "0"));
                                }
                            }}
                        />
                    </ErrorBoundary>
                </div>
                <Paragraph size="sm" className={cl("colourValue", !value && "description")}>
                    {value ? `#${value.toUpperCase()}` : "Default"}
                </Paragraph>
                <Button variant="secondary" disabled={disabled || !value} onClick={() => onChange("")}>
                    Reset Colour
                </Button>
            </div>
        </section>
    );
}

function ProfileThemeEditor({
    value,
    disabled,
    onChange
}: {
    value: ProfileThemeOverride | null;
    disabled: boolean;
    onChange(next: ProfileThemeOverride | null): void;
}) {
    const enabled = Boolean(value?.enabled);
    const primaryColor = value?.primaryColor ?? 0x5865f2;
    const accentColor = value?.accentColor ?? 0xeb459e;
    const primaryHex = intToHex(primaryColor);
    const accentHex = intToHex(accentColor);

    function setColors(primary: number, accent: number, nextEnabled = true) {
        if (!nextEnabled) {
            onChange(null);
            return;
        }
        onChange({
            enabled: true,
            primaryColor: primary,
            accentColor: accent
        });
    }

    return (
        <section className={cl("section", "themeEditor")}>
            <Heading>Profile Theme Colors (Nitro Gradient)</Heading>
            <FormSwitch
                title="Enable custom profile theme"
                description="Apply a custom 2-color gradient background to your profile card (works without Nitro)."
                disabled={disabled}
                value={enabled}
                onChange={next => setColors(primaryColor, accentColor, next)}
                hideBorder
            />

            {enabled && (
                <>
                    <div
                        className={cl("themePreviewBar")}
                        style={{ background: `linear-gradient(135deg, ${primaryHex} 0%, ${accentHex} 100%)` }}
                    >
                        <Span size="xs" weight="semibold">Primary {primaryHex}</Span>
                        <Span size="xs" weight="semibold">Accent {accentHex}</Span>
                    </div>

                    <div className={cl("themePickersGrid")}>
                        <div className={cl("themePickerCard")}>
                            <Span size="xs" weight="semibold">Primary Color</Span>
                            <div className={cl("colourRow")}>
                                <div className={cl("colourPicker", disabled && "disabled")}>
                                    <ErrorBoundary noop={false}>
                                        <ColorPicker
                                            color={primaryColor}
                                            showEyeDropper
                                            onChange={next => {
                                                if (!disabled && next != null) {
                                                    setColors(next, accentColor, true);
                                                }
                                            }}
                                        />
                                    </ErrorBoundary>
                                </div>
                                <Paragraph size="sm" className={cl("colourValue")}>
                                    {primaryHex}
                                </Paragraph>
                            </div>
                        </div>

                        <div className={cl("themePickerCard")}>
                            <Span size="xs" weight="semibold">Accent Color</Span>
                            <div className={cl("colourRow")}>
                                <div className={cl("colourPicker", disabled && "disabled")}>
                                    <ErrorBoundary noop={false}>
                                        <ColorPicker
                                            color={accentColor}
                                            showEyeDropper
                                            onChange={next => {
                                                if (!disabled && next != null) {
                                                    setColors(primaryColor, next, true);
                                                }
                                            }}
                                        />
                                    </ErrorBoundary>
                                </div>
                                <Paragraph size="sm" className={cl("colourValue")}>
                                    {accentHex}
                                </Paragraph>
                            </div>
                        </div>
                    </div>

                    <div className={cl("themePresetsRow")}>
                        {PROFILE_THEME_PRESETS.map(preset => (
                            <button
                                key={preset.name}
                                type="button"
                                disabled={disabled}
                                className={cl("themePresetChip")}
                                onClick={() => setColors(preset.primary, preset.accent, true)}
                            >
                                <span
                                    className={cl("themePresetSwatch")}
                                    style={{ background: `linear-gradient(135deg, ${intToHex(preset.primary)}, ${intToHex(preset.accent)})` }}
                                />
                                <span>{preset.name}</span>
                            </button>
                        ))}
                    </div>

                    <Flex gap="8px">
                        <Button
                            variant="secondary"
                            size="small"
                            disabled={disabled}
                            onClick={() => setColors(accentColor, primaryColor, true)}
                        >
                            Swap Colors
                        </Button>
                        <Button
                            variant="secondary"
                            size="small"
                            disabled={disabled}
                            onClick={() => onChange(null)}
                        >
                            Reset Theme
                        </Button>
                    </Flex>
                </>
            )}
        </section>
    );
}

function isRussianLocale(): boolean {
    return typeof navigator !== "undefined" && /^ru/i.test(navigator.language || "");
}

function CallBackgroundEditor({
    value,
    callBgBlob,
    bannerBlob,
    bannerUrl,
    discordBannerUrl,
    avatarUrl,
    decorationUrl,
    displayName,
    disabled,
    onFile,
    onUrl,
    onResetFile,
    onChange
}: {
    value: CallBackgroundOverride | null;
    callBgBlob?: Blob;
    bannerBlob?: Blob;
    bannerUrl: string;
    discordBannerUrl?: string;
    avatarUrl: string;
    decorationUrl?: string;
    displayName: string;
    disabled: boolean;
    onFile(file: File): void;
    onUrl(url: string): void;
    onResetFile(): void;
    onChange(next: CallBackgroundOverride | null): void;
}) {
    const ru = isRussianLocale();
    const enabled = Boolean(value?.enabled);
    const useProfileBanner = value ? value.useProfileBanner : true;
    const imageUrl = value?.imageUrl ?? "";
    const dim = value?.dim ?? 35;
    const blur = value?.blur ?? 0;

    const [callBgPreview, setCallBgPreview] = useState<{ blob: Blob; src: string; }>();
    const [bannerPreview, setBannerPreview] = useState<{ blob: Blob; src: string; }>();
    const [urlLoadError, setUrlLoadError] = useState(false);

    useLayoutEffect(() => {
        if (!callBgBlob) {
            setCallBgPreview(undefined);
            return;
        }
        const src = URL.createObjectURL(callBgBlob);
        setCallBgPreview({ blob: callBgBlob, src });
        return () => URL.revokeObjectURL(src);
    }, [callBgBlob]);

    useLayoutEffect(() => {
        if (!bannerBlob) {
            setBannerPreview(undefined);
            return;
        }
        const src = URL.createObjectURL(bannerBlob);
        setBannerPreview({ blob: bannerBlob, src });
        return () => URL.revokeObjectURL(src);
    }, [bannerBlob]);

    const trimmedCustomUrl = imageUrl.trim();
    useEffect(() => {
        setUrlLoadError(false);
    }, [trimmedCustomUrl]);

    const trimmedBannerUrl = bannerUrl.trim();
    const safeBannerUrl = /^https?:\/\//i.test(trimmedBannerUrl) ? trimmedBannerUrl : undefined;
    const safeCustomUrl = /^https?:\/\//i.test(trimmedCustomUrl) ? trimmedCustomUrl : undefined;

    const profileBannerSrc = (bannerBlob && bannerPreview?.blob === bannerBlob ? bannerPreview.src : undefined)
        || safeBannerUrl
        || discordBannerUrl;
    const customCallBgSrc = (callBgBlob && callBgPreview?.blob === callBgBlob ? callBgPreview.src : undefined)
        || safeCustomUrl;
    const resolvedBgSrc = useProfileBanner
        ? (profileBannerSrc || customCallBgSrc)
        : customCallBgSrc;

    const formatLabel = callBgBlob
        ? (ru ? "Файл с ПК" : "Local File")
        : detectImageFormatLabel(trimmedCustomUrl);

    function patch(partial: Partial<CallBackgroundOverride>) {
        onChange({
            enabled,
            useProfileBanner,
            imageUrl,
            dim,
            blur,
            ...partial
        });
    }

    return (
        <section className={cl("section", "callBgSection")}>
            <div className={cl("urlMetaRow")}>
                <Heading>
                    {ru ? "Фон плитки в звонке (Voice / Call Tile)" : "Voice / Call Tile Background"}
                </Heading>
                {enabled && (
                    <span className={cl("formatChip")}>
                        {useProfileBanner
                            ? (ru ? "Из баннера" : "Profile Banner")
                            : (formatLabel || (ru ? "Свой фон" : "Custom"))}
                    </span>
                )}
            </div>

            <FormSwitch
                title={ru ? "Включить фон плитки в звонке" : "Enable voice / call tile background"}
                description={ru
                    ? "Показывает вашу картинку или GIF-анимацию на всю плитку участника позади аватара в голосовых каналах и личных звонках (автоматически скрывается при включении камеры или демонстрации экрана)."
                    : "Display your custom image or animated GIF behind your avatar on your participant tile in voice channels and DM calls (automatically hidden while camera or screen share is active)."}
                disabled={disabled}
                value={enabled}
                onChange={nextEnabled => patch({ enabled: nextEnabled })}
                hideBorder
            />

            {enabled && (
                <div className={cl("callBgBody")}>
                    {/* Live miniature Voice Call Tile Preview */}
                    <div className={cl("callBgPreviewTile")}>
                        <div className={cl("callBgPreviewLayer")} aria-hidden="true">
                            {resolvedBgSrc && (
                                <div
                                    className={cl("callBgPreviewImg")}
                                    style={{
                                        backgroundImage: `url("${resolvedBgSrc.replace(/["\\]/g, "\\$&")}")`,
                                        filter: blur > 0 ? `blur(${blur}px)` : undefined,
                                        inset: blur > 0 ? `${-blur * 2}px` : "0"
                                    }}
                                />
                            )}
                            {dim > 0 && (
                                <div
                                    className={cl("callBgPreviewDim")}
                                    style={{ opacity: Math.min(0.85, Math.max(0, dim / 100)) }}
                                />
                            )}
                        </div>

                        <div className={cl("callBgPreviewSpeakingRing")} aria-hidden="true" />

                        <div className={cl("callBgPreviewCenter")}>
                            <div className={cl("callBgPreviewAvatarWrap")}>
                                <img src={avatarUrl} alt="" className={cl("callBgPreviewAvatar")} />
                                {decorationUrl && (
                                    <img src={decorationUrl} alt="" className={cl("callBgPreviewDeco")} />
                                )}
                            </div>
                        </div>

                        <div className={cl("callBgPreviewNamePill")}>
                            <span className={cl("callBgPreviewVoiceDot")} />
                            <span className={cl("callBgPreviewNameText")}>{displayName}</span>
                        </div>

                        {!resolvedBgSrc && (
                            <div className={cl("callBgPreviewEmptyBadge")}>
                                {ru ? "Фон не выбран" : "No background set"}
                            </div>
                        )}
                    </div>

                    <FormSwitch
                        title={ru ? "Использовать мой баннер профиля" : "Use my profile banner"}
                        description={ru
                            ? "Быстрое включение в 1 клик: автоматически берёт ваш текущий баннер из вкладки Banner или профиля Discord."
                            : "1-click setup: automatically reuses your current EditSelf or Discord profile banner."}
                        disabled={disabled}
                        value={useProfileBanner}
                        onChange={nextUseBanner => patch({ useProfileBanner: nextUseBanner })}
                        hideBorder
                    />

                    {useProfileBanner && !profileBannerSrc && (
                        <Paragraph size="xs" className={cl("callBgHint")}>
                            {ru
                                ? "Баннер профиля сейчас не задан. Загрузите баннер выше (или вставьте URL) либо выключите этот переключатель, чтобы выбрать отдельную картинку для звонка."
                                : "No profile banner is currently set. Upload or paste a banner above, or disable this toggle to pick a dedicated call tile background."}
                        </Paragraph>
                    )}

                    {!useProfileBanner && (
                        <div className={cl("callBgCustomSource")}>
                            <div className={cl("urlMetaRow")}>
                                <Span size="xs" weight="semibold">
                                    {ru ? "Отдельное изображение / GIF для звонка" : "Dedicated Call Tile Image / GIF"}
                                </Span>
                                {formatLabel && <span className={cl("formatChip")}>{formatLabel}</span>}
                            </div>

                            <Flex gap="8px">
                                <FileButton
                                    label={ru ? "Загрузить с ПК" : "Choose Image"}
                                    accept={imageTypes}
                                    disabled={disabled}
                                    onSelect={onFile}
                                />
                                <Button
                                    variant="secondary"
                                    disabled={disabled || (!callBgBlob && !imageUrl)}
                                    onClick={onResetFile}
                                >
                                    {ru ? "Сбросить фон" : "Reset Image"}
                                </Button>
                            </Flex>

                            <div className={cl("urlFieldWrap")}>
                                <TextInput
                                    aria-label="Call tile background image URL"
                                    placeholder={ru
                                        ? "Прямая ссылка URL (.gif, .webp, .png, .apng) — без скачивания"
                                        : "Direct call background URL (.gif, .webp, .png, .apng)"}
                                    value={imageUrl}
                                    disabled={disabled}
                                    onChange={onUrl}
                                />
                                {!callBgBlob && safeCustomUrl && (
                                    <img
                                        key={safeCustomUrl}
                                        src={safeCustomUrl}
                                        alt=""
                                        hidden
                                        onError={() => setUrlLoadError(true)}
                                    />
                                )}
                                {urlLoadError && !callBgBlob && trimmedCustomUrl && (
                                    <Paragraph size="xs" className={cl("urlErrorText")}>
                                        {ru
                                            ? "Не удалось загрузить превью по этой ссылке. Убедитесь, что она ведёт напрямую на картинку или GIF."
                                            : "Could not preview this URL. Check that it points directly to an image or GIF."}
                                    </Paragraph>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Dim & Blur sliders */}
                    <div className={cl("callBgSliders")}>
                        <div className={cl("callBgSliderRow")}>
                            <div className={cl("callBgSliderHeader")}>
                                <Span size="xs" weight="semibold">
                                    {ru ? "Затемнение фона" : "Background Dim"}
                                </Span>
                                <span className={cl("callBgSliderValue")}>{dim}%</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={85}
                                step={5}
                                value={dim}
                                disabled={disabled}
                                className={cl("rangeSlider")}
                                aria-label="Call tile background dim percentage"
                                onChange={e => patch({ dim: Number(e.currentTarget.value) })}
                            />
                            <Paragraph size="xs" className={cl("description")}>
                                {ru
                                    ? "Затемняет только фон, чтобы аватар, ник и зелёная рамка речи оставались чёткими."
                                    : "Dims only the background layer so your avatar, name pill, and green speaking ring stay crisp."}
                            </Paragraph>
                        </div>

                        <div className={cl("callBgSliderRow")}>
                            <div className={cl("callBgSliderHeader")}>
                                <Span size="xs" weight="semibold">
                                    {ru ? "Размытие фона" : "Background Blur"}
                                </Span>
                                <span className={cl("callBgSliderValue")}>{blur}px</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={16}
                                step={1}
                                value={blur}
                                disabled={disabled}
                                className={cl("rangeSlider")}
                                aria-label="Call tile background blur pixels"
                                onChange={e => patch({ blur: Number(e.currentTarget.value) })}
                            />
                        </div>

                        {(dim !== 35 || blur !== 0) && (
                            <Flex gap="8px">
                                <Button
                                    variant="secondary"
                                    size="small"
                                    disabled={disabled}
                                    onClick={() => patch({ dim: 35, blur: 0 })}
                                >
                                    {ru ? "Сбросить затемнение и размытие" : "Reset Dim & Blur"}
                                </Button>
                            </Flex>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}

function ImageEditor({ kind, image, url, placeholder, fallbackColor, onFile, onUrl, onReset, disabled }: {
    kind: ImageKind;
    image?: Blob;
    url: string;
    placeholder?: string;
    fallbackColor?: string;
    onFile(file: File): void;
    onUrl(url: string): void;
    onReset(): void;
    disabled: boolean;
}) {
    const [preview, setPreview] = useState<{ blob: Blob; src: string; }>();
    const [urlLoadError, setUrlLoadError] = useState(false);

    useLayoutEffect(() => {
        if (!image) {
            setPreview(undefined);
            return;
        }
        const src = URL.createObjectURL(image);
        setPreview({ blob: image, src });
        return () => URL.revokeObjectURL(src);
    }, [image]);

    const trimmedUrl = url.trim();
    useEffect(() => {
        setUrlLoadError(false);
    }, [trimmedUrl]);

    const formatLabel = !image ? detectImageFormatLabel(trimmedUrl) : "Local File";
    const src = image
        ? (preview?.blob === image ? preview.src : undefined)
        : (trimmedUrl || placeholder);

    const buttons = (
        <Flex gap="8px">
            <FileButton label="Choose Image" accept={imageTypes} disabled={disabled} onSelect={onFile} />
            <Button variant="secondary" disabled={disabled || (!image && !url)} onClick={onReset}>
                Reset Image
            </Button>
        </Flex>
    );

    return (
        <section className={cl("section")}>
            <div className={cl("urlMetaRow")}>
                <Heading>{kind === "avatar" ? "Avatar Image" : "Banner Image"}</Heading>
                {formatLabel && <span className={cl("formatChip")}>{formatLabel}</span>}
            </div>
            {kind === "avatar" ? (
                <div className={cl("avatarRow")}>
                    {src && (
                        <img
                            key={src}
                            src={src}
                            className={cl("preview", "avatar")}
                            alt="avatar preview"
                            onError={() => { if (!image && trimmedUrl) setUrlLoadError(true); }}
                        />
                    )}
                    {buttons}
                </div>
            ) : (
                <>
                    {src ? (
                        <img
                            key={src}
                            src={src}
                            className={cl("preview", "banner")}
                            alt="banner preview"
                            onError={() => { if (!image && trimmedUrl) setUrlLoadError(true); }}
                        />
                    ) : fallbackColor ? (
                        <div className={cl("preview", "banner")} style={{ backgroundColor: `#${fallbackColor}` }} />
                    ) : null}
                    {buttons}
                </>
            )}
            <div className={cl("urlFieldWrap")}>
                <TextInput
                    aria-label={`${kind} image URL`}
                    placeholder={`Direct ${kind} URL (.gif, .webp, .png, .apng) — no download required`}
                    value={url}
                    disabled={disabled}
                    onChange={onUrl}
                />
                <Paragraph size="xs" className={cl("description")}>
                    Paste a direct link to an animated .gif, .webp, .apng, or static .png image. Pasting a URL switches from a local file automatically.
                </Paragraph>
                {urlLoadError && !image && trimmedUrl && (
                    <Paragraph size="xs" className={cl("urlErrorText")}>
                        Could not preview this URL. Check that it points directly to an image file.
                    </Paragraph>
                )}
            </div>
        </section>
    );
}

function EditModal({ user, modalProps }: { user: User; modalProps: RenderModalProps; }) {
    const original = useRef(getUserOverride(user.id));
    const [override, setOverride] = useState(() => ({ ...emptyOverride, ...original.current }));
    const [tab, setTab] = useState<Tab>("name");
    const [images, setImages] = useState<UserImages>({});
    const [changes, setChanges] = useState<ImageChanges>({});
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState<{ tab?: Tab; message: string; }>();

    useEffect(() => {
        let closed = false;
        getImages(user.id)
            .then(saved => {
                if (!closed) {
                    setImages(saved ?? {});
                }
            })
            .catch(error => {
                logger.error("Could not load user images", error);
                if (!closed) {
                    setError({ message: errorMessage(error) });
                }
            })
            .finally(() => {
                if (!closed) {
                    setBusy(false);
                }
            });

        return () => { closed = true; };
    }, [user.id]);

    const setField = <K extends keyof UserOverride,>(key: K, value: UserOverride[K]) =>
        setOverride(override => ({ ...override, [key]: value }));

    function toggleFlag(flag: OverrideFlags, enabled: boolean) {
        setOverride(override => ({
            ...override,
            flags: enabled ? override.flags | flag : override.flags & ~flag
        }));
    }

    async function selectImage(kind: ImageKind, file: File) {
        setBusy(true);
        setError(undefined);
        try {
            await validateImage(file, kind === "clanIcon" || kind.startsWith("typing"));
            setChanges(changes => ({ ...changes, [kind]: file }));
            if (kind === "avatar" || kind === "banner") {
                setField(kind === "avatar" ? "avatarUrl" : "bannerUrl", "");
            } else if (kind === "callBg") {
                setOverride(prev => ({
                    ...prev,
                    callBackground: {
                        enabled: true,
                        useProfileBanner: false,
                        dim: prev.callBackground?.dim ?? 35,
                        blur: prev.callBackground?.blur ?? 0,
                        imageUrl: ""
                    }
                }));
            }
            return true;
        } catch (error) {
            const errTab: Tab = kind === "clanIcon"
                ? "clan"
                : kind === "callBg"
                    ? "banner"
                    : kind.startsWith("typing")
                        ? "typing"
                        : kind as "avatar" | "banner";
            setError({ tab: errTab, message: errorMessage(error) });
            return false;
        } finally {
            setBusy(false);
        }
    }

    async function save() {
        const next = { ...override };
        for (const key of ["username", "pronouns", "avatarUrl", "bannerUrl"] as const) {
            next[key] = next[key].trim();
        }

        for (const kind of ["avatar", "banner"] as const) {
            const key = kind === "avatar" ? "avatarUrl" : "bannerUrl";
            const url = next[key];
            if (url && url !== original.current[key] && !/^https?:\/\//i.test(url)) {
                setError({ tab: kind, message: "Image URLs must start with http:// or https://." });
                setTab(kind);
                return false;
            }
        }

        if (next.clanTag && next.clanTag.iconMode === "url") {
            const clanUrl = next.clanTag.iconUrl?.trim();
            if (clanUrl && !/^https?:\/\//i.test(clanUrl)) {
                setError({ tab: "clan", message: "Clan Tag icon URL must start with http:// or https://." });
                setTab("clan");
                return false;
            }
        }

        if (next.activity) {
            const largeImg = next.activity.largeImage.trim();
            if (largeImg && !/^https?:\/\//i.test(largeImg)) {
                setError({ tab: "activity", message: "Activity Large Image URL must start with http:// or https://." });
                setTab("activity");
                return false;
            }
            const streamUrl = next.activity.streamUrl?.trim();
            if (streamUrl && !/^https?:\/\//i.test(streamUrl)) {
                setError({ tab: "activity", message: "Stream URL must start with http:// or https://." });
                setTab("activity");
                return false;
            }
        }

        if (next.typingIndicator && Array.isArray(next.typingIndicator.emojis)) {
            for (const slot of next.typingIndicator.emojis) {
                const slotUrl = slot?.imageUrl?.trim();
                if (slotUrl && !/^https?:\/\//i.test(slotUrl)) {
                    setError({ tab: "typing", message: "Typing slot image URL must start with http:// or https://." });
                    setTab("typing");
                    return false;
                }
            }
        }

        if (next.callBackground && !next.callBackground.useProfileBanner) {
            const callBgUrl = next.callBackground.imageUrl?.trim();
            if (callBgUrl && !/^https?:\/\//i.test(callBgUrl)) {
                setError({ tab: "banner", message: "Call tile background URL must start with http:// or https://." });
                setTab("banner");
                return false;
            }
        }

        setBusy(true);
        setError(undefined);
        try {
            if (Object.keys(changes).length) {
                await saveImageChanges(new Map([[user.id, changes]]));
            }

            await saveUserOverride(user.id, next);
            refreshDiscordUI();
            modalProps.onClose();
            showToast({ text: "User edits saved.", variant: "success" });
            return true;
        } catch (error) {
            logger.error("Could not save user edits", error);
            setError({ message: errorMessage(error) });
            return false;
        } finally {
            setBusy(false);
        }
    }

    const activeAvatarBlob = changes.avatar === null ? undefined : (changes.avatar ?? images.avatar);
    const activeBannerBlob = changes.banner === null ? undefined : (changes.banner ?? images.banner);
    const activeCallBgBlob = changes.callBg === null ? undefined : (changes.callBg ?? images.callBg);
    const activeClanIconBlob = changes.clanIcon === null ? undefined : (changes.clanIcon ?? images.clanIcon);
    const activeTyping0Blob = changes.typing0 === null ? undefined : (changes.typing0 ?? images.typing0);
    const activeTyping1Blob = changes.typing1 === null ? undefined : (changes.typing1 ?? images.typing1);
    const activeTyping2Blob = changes.typing2 === null ? undefined : (changes.typing2 ?? images.typing2);
    const activeTypingBlobs: [Blob | undefined, Blob | undefined, Blob | undefined] = [
        activeTyping0Blob,
        activeTyping1Blob,
        activeTyping2Blob
    ];
    const activeAvatarPreview = override.avatarUrl.trim() || user.getAvatarURL();

    function renderTab() {
        switch (tab) {
            case "name":
                return (
                    <>
                        <section className={cl("section")}>
                            <Heading>Display Name</Heading>
                            <TextInput
                                aria-label="Display name"
                                placeholder={user.globalName || user.username}
                                value={override.username}
                                onChange={value => setField("username", value)}
                            />
                        </section>
                        <ColorField
                            label="Username Colour"
                            value={override.usernameColor}
                            disabled={busy}
                            onChange={value => setField("usernameColor", value)}
                        />
                        <FormSwitch
                            title="Override server role colours"
                            description="Use the custom username colour even when the user has a coloured role."
                            disabled={!override.usernameColor}
                            value={hasFlag(override.flags, OverrideFlags.OverrideRoleColor)}
                            onChange={value => toggleFlag(OverrideFlags.OverrideRoleColor, value)}
                            hideBorder
                        />
                    </>
                );
            case "avatar":
            case "banner": {
                const urlKey = tab === "avatar" ? "avatarUrl" : "bannerUrl";
                const useDefault = tab === "avatar" && hasFlag(override.flags, OverrideFlags.UseDefaultAvatar);
                const image = changes[tab] === null ? undefined : changes[tab] ?? images[tab];
                let placeholder: string | null | undefined;
                if (!original.current[urlKey]) {
                    placeholder = tab === "avatar"
                        ? user.getAvatarURL()
                        : DisplayProfileUtils.getDisplayProfile(user.id)?.getBannerURL({ canAnimate: true, size: 480 });
                }
                return (
                    <>
                        {useDefault ? (
                            <section className={cl("section")}>
                                <Heading>Avatar Image</Heading>
                                <div className={cl("avatarRow")}>
                                    <img
                                        className={cl("preview", "avatar")}
                                        src={IconUtils.getDefaultAvatarURL(user.id, user.discriminator)}
                                        alt="Default avatar preview"
                                    />
                                    <Paragraph size="sm" className={cl("description")}>
                                        Using Discord's default avatar.
                                    </Paragraph>
                                </div>
                            </section>
                        ) : (
                            <ImageEditor
                                key={tab}
                                kind={tab}
                                image={image}
                                url={override[urlKey]}
                                placeholder={placeholder ?? undefined}
                                fallbackColor={tab === "banner" ? override.bannerColor : undefined}
                                disabled={busy}
                                onFile={file => selectImage(tab, file)}
                                onUrl={value => {
                                    // Direct URL takes precedence over a previously uploaded local blob without downloading.
                                    if (value.trim() && (images[tab] || changes[tab])) {
                                        setChanges(prev => ({ ...prev, [tab]: null }));
                                    }
                                    setField(urlKey, value);
                                    setError(undefined);
                                }}
                                onReset={() => {
                                    setChanges(changes => ({ ...changes, [tab]: null }));
                                    setField(urlKey, "");
                                    setError(undefined);
                                }}
                            />
                        )}
                        {tab === "avatar" ? (
                            <FormSwitch
                                title="Use Discord’s default avatar"
                                description="Show the default Discord avatar for this user in every server and DM."
                                disabled={busy}
                                value={useDefault}
                                onChange={value => {
                                    toggleFlag(OverrideFlags.UseDefaultAvatar, value);
                                    setError(undefined);
                                }}
                                hideBorder
                            />
                        ) : (
                            <>
                                <ColorField
                                    label="Banner Colour"
                                    value={override.bannerColor}
                                    disabled={busy}
                                    onChange={value => setField("bannerColor", value)}
                                />
                                <Divider />
                                <ErrorBoundary noop={false}>
                                    <CallBackgroundEditor
                                        value={override.callBackground}
                                        callBgBlob={activeCallBgBlob}
                                        bannerBlob={activeBannerBlob}
                                        bannerUrl={override.bannerUrl}
                                        discordBannerUrl={placeholder ?? undefined}
                                        avatarUrl={activeAvatarPreview}
                                        decorationUrl={getDecorationUrl(override.decoration, 80, true)}
                                        displayName={override.username.trim() || user.globalName || user.username}
                                        disabled={busy}
                                        onFile={file => void selectImage("callBg", file)}
                                        onUrl={value => {
                                            if (value.trim() && (images.callBg || changes.callBg)) {
                                                setChanges(prev => ({ ...prev, callBg: null }));
                                            }
                                            setOverride(prev => ({
                                                ...prev,
                                                callBackground: {
                                                    enabled: prev.callBackground?.enabled ?? true,
                                                    useProfileBanner: false,
                                                    dim: prev.callBackground?.dim ?? 35,
                                                    blur: prev.callBackground?.blur ?? 0,
                                                    imageUrl: value
                                                }
                                            }));
                                            setError(undefined);
                                        }}
                                        onResetFile={() => {
                                            setChanges(prev => ({ ...prev, callBg: null }));
                                            setOverride(prev => ({
                                                ...prev,
                                                callBackground: prev.callBackground
                                                    ? { ...prev.callBackground, imageUrl: "" }
                                                    : null
                                            }));
                                            setError(undefined);
                                        }}
                                        onChange={next => setField("callBackground", next)}
                                    />
                                </ErrorBoundary>
                            </>
                        )}
                    </>
                );
            }
            case "profile":
                return (
                    <>
                        <section className={cl("section")}>
                            <Heading>Pronouns</Heading>
                            <TextInput
                                aria-label="Pronouns"
                                placeholder="Enter pronouns"
                                value={override.pronouns}
                                onChange={value => setField("pronouns", value)}
                            />
                        </section>
                        <Divider />
                        <ErrorBoundary noop={false}>
                            <ProfileThemeEditor
                                value={override.profileTheme}
                                disabled={busy}
                                onChange={next => setField("profileTheme", next)}
                            />
                        </ErrorBoundary>
                        <Divider />
                        <ErrorBoundary noop={false}>
                            <CosmeticsEditor
                                cosmetics={override}
                                userAvatarUrl={activeAvatarPreview}
                                onSelect={setField}
                                onError={message => setError(message ? { tab: "profile", message } : undefined)}
                                onOpenShop={async () => {
                                    if (await save()) {
                                        NavigationRouter.transitionTo("/shop");
                                    }
                                }}
                                busy={busy}
                                onBusy={setBusy}
                            />
                        </ErrorBoundary>
                        <Divider />
                        <section className={cl("section")}>
                            <Heading>Message Tag</Heading>
                            <Select
                                options={tagOptions}
                                serialize={String}
                                select={tag => setField("tag", tag)}
                                isSelected={tag => tag === override.tag}
                                placeholder="Message tag"
                                closeOnSelect
                            />
                        </section>
                    </>
                );
            case "clan":
                return (
                    <ErrorBoundary noop={false}>
                        <ClanTagEditor
                            userId={user.id}
                            value={override.clanTag}
                            previewName={override.username.trim() || user.globalName || user.username}
                            clanIconBlob={activeClanIconBlob}
                            busy={busy}
                            onSelectFile={file => void selectImage("clanIcon", file)}
                            onClearFile={() => {
                                setChanges(prev => ({ ...prev, clanIcon: null }));
                                setError(undefined);
                            }}
                            onChange={next => setField("clanTag", next)}
                        />
                    </ErrorBoundary>
                );
            case "title":
                return (
                    <ErrorBoundary noop={false}>
                        <TitleEditor
                            value={override.displayNameStyles}
                            previewName={override.username.trim() || user.globalName || user.username}
                            userAvatarUrl={activeAvatarPreview}
                            busy={busy}
                            onChange={next => setField("displayNameStyles", next)}
                        />
                    </ErrorBoundary>
                );
            case "badges":
                return (
                    <ErrorBoundary noop={false}>
                        <BadgesEditor
                            value={override.badges}
                            previewName={override.username.trim() || user.globalName || user.username}
                            userAvatarUrl={activeAvatarPreview}
                            busy={busy}
                            onChange={next => setField("badges", next)}
                        />
                    </ErrorBoundary>
                );
            case "activity":
                return (
                    <ErrorBoundary noop={false}>
                        <ActivityEditor
                            userId={user.id}
                            value={override.activity}
                            busy={busy}
                            onChange={next => setField("activity", next)}
                        />
                    </ErrorBoundary>
                );
            case "typing":
                return (
                    <ErrorBoundary noop={false}>
                        <TypingEditor
                            userId={user.id}
                            value={override.typingIndicator}
                            previewName={override.username.trim() || user.globalName || user.username}
                            typingBlobs={activeTypingBlobs}
                            busy={busy}
                            onSelectSlotFile={(slot, file) => selectImage(getTypingImageKind(slot), file)}
                            onClearSlotFile={slot => {
                                const kind = getTypingImageKind(slot);
                                setChanges(prev => ({ ...prev, [kind]: null }));
                                setError(undefined);
                            }}
                            onClearAllSlotFiles={() => {
                                setChanges(prev => ({ ...prev, typing0: null, typing1: null, typing2: null }));
                                setError(undefined);
                            }}
                            onDuplicateSlotFileToAll={fromSlot => {
                                const srcBlob = activeTypingBlobs[fromSlot];
                                if (!srcBlob) return;
                                setChanges(prev => ({
                                    ...prev,
                                    typing0: srcBlob,
                                    typing1: srcBlob,
                                    typing2: srcBlob
                                }));
                            }}
                            onChange={next => setField("typingIndicator", next)}
                        />
                    </ErrorBoundary>
                );
            case "presets":
                return (
                    <ErrorBoundary noop={false}>
                        <PresetsEditor
                            currentOverride={override}
                            busy={busy}
                            onError={message => setError(message ? { tab: "presets", message } : undefined)}
                            onApplyLook={async (nextOverride, sourceLabel) => {
                                setBusy(true);
                                try {
                                    const imgUpdates: ImageChanges = {};
                                    if (nextOverride.avatarUrl && (images.avatar || changes.avatar)) {
                                        imgUpdates.avatar = null;
                                    }
                                    if (nextOverride.bannerUrl && (images.banner || changes.banner)) {
                                        imgUpdates.banner = null;
                                    }
                                    if (nextOverride.callBackground?.imageUrl && !nextOverride.callBackground.useProfileBanner && (images.callBg || changes.callBg)) {
                                        imgUpdates.callBg = null;
                                    }
                                    if (Object.keys(imgUpdates).length) {
                                        await saveImageChanges(new Map([[user.id, imgUpdates]]));
                                        setImages(prev => {
                                            const copy = { ...prev };
                                            if (imgUpdates.avatar === null) delete copy.avatar;
                                            if (imgUpdates.banner === null) delete copy.banner;
                                            if (imgUpdates.callBg === null) delete copy.callBg;
                                            return copy;
                                        });
                                        setChanges(prev => ({ ...prev, ...imgUpdates }));
                                    }
                                    setOverride(nextOverride);
                                    await saveUserOverride(user.id, nextOverride);
                                    refreshDiscordUI();
                                    showToast({ text: `${sourceLabel} applied!`, variant: "success" });
                                } finally {
                                    setBusy(false);
                                }
                            }}
                        />
                    </ErrorBoundary>
                );
        }
    }

    const guildOption = tab === "name" || tab === "avatar" || tab === "banner" ? guildOptions[tab] : undefined;
    const disableGuildOptions = tab === "avatar" && hasFlag(override.flags, OverrideFlags.UseDefaultAvatar);
    const notice = error && (!error.tab || error.tab === tab)
        ? { message: error.message, type: "critical", role: "alert" }
        : undefined;

    return (
        <TypedModalRoot {...modalProps} size={ModalSize.LARGE} className={cl("modalRoot")}>
            <TypedModalHeader separator={false} className={cl("modalHeader")}>
                <div className={cl("modalHeaderInner")}>
                    <div className={cl("modalTitleRow")}>
                        <Heading tag="h2" className={cl("modalTitle")}>
                            {`Edit User ${user.username}`}
                        </Heading>
                        <TypedModalCloseButton onClick={modalProps.onClose} />
                    </div>
                    <TabBar
                        type="top"
                        look="brand"
                        className={cl("tabBar")}
                        selectedItem={tab}
                        onItemSelect={setTab}
                    >
                        {tabs.map(({ id, label }) => (
                            <TabBar.Item id={id} key={id} className={cl("tab")}>
                                {label}
                            </TabBar.Item>
                        ))}
                    </TabBar>
                </div>
            </TypedModalHeader>

            <TypedModalContent scrollbarType="none" className={cl("modalContent")}>
                {notice && (
                    <Card variant="danger" className={cl("errorNotice")}>
                        <Paragraph size="sm">{notice.message}</Paragraph>
                    </Card>
                )}

                <div className={cl("editorLayout")}>
                    <div className={cl("editorMain", "modal")}>
                        {renderTab()}
                        {guildOption && (
                            <>
                                <Divider />
                                <div className={cl("switches")}>
                                    <FormSwitch
                                        title={`Hide server ${guildOption[2]}`}
                                        disabled={disableGuildOptions}
                                        value={hasFlag(override.flags, guildOption[0])}
                                        onChange={value => toggleFlag(guildOption[0], value)}
                                    />
                                    <FormSwitch
                                        title={`Prefer server ${guildOption[2]} over the override`}
                                        disabled={disableGuildOptions || hasFlag(override.flags, guildOption[0])}
                                        value={hasFlag(override.flags, guildOption[1])}
                                        onChange={value => toggleFlag(guildOption[1], value)}
                                        hideBorder
                                    />
                                </div>
                            </>
                        )}
                    </div>

                    <ErrorBoundary noop={false}>
                        <LiveProfilePreview
                            user={user}
                            override={override}
                            avatarBlob={activeAvatarBlob}
                            bannerBlob={activeBannerBlob}
                            callBgBlob={activeCallBgBlob}
                            clanIconBlob={activeClanIconBlob}
                            typingBlobs={activeTypingBlobs}
                        />
                    </ErrorBoundary>
                </div>
            </TypedModalContent>

            <TypedModalFooter className={cl("modalFooter")}>
                <Flex gap="10px" style={{ justifyContent: "space-between", width: "100%" }}>
                    <Button
                        variant="dangerPrimary"
                        disabled={busy}
                        onClick={() => {
                            setOverride({ ...emptyOverride });
                            setChanges({ avatar: null, banner: null, callBg: null, clanIcon: null, typing0: null, typing1: null, typing2: null });
                            setError(undefined);
                        }}
                    >
                        Reset All
                    </Button>
                    <Button
                        variant="primary"
                        disabled={busy}
                        onClick={save}
                    >
                        Save
                    </Button>
                </Flex>
            </TypedModalFooter>
        </TypedModalRoot>
    );
}

const SafeEditModal = ErrorBoundary.wrap(EditModal, { noop: false });

export function openUserEditModal(user: User) {
    try {
        openModalLazy(async () => {
            await loadUserSettingsModal().catch(error => logger.error("Could not load colour picker", error));
            return modalProps => <SafeEditModal user={user} modalProps={modalProps} />;
        });
    } catch (error) {
        logger.error("Could not open edit modal", error);
    }
}

export function SettingsAbout() {
    const [busy, setBusy] = useState(false);
    const currentUser = UserStore.getCurrentUser();
    const editUsersEnabled = isPluginEnabled("EditUsers");

    async function run(action: () => Promise<void>) {
        setBusy(true);
        try {
            await action();
        } catch (error) {
            logger.error("Image backup failed", error);
            showToast({ text: errorMessage(error), variant: "critical" });
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className={cl("backup")}>
            {editUsersEnabled && (
                <Card variant="warning">
                    <Paragraph>
                        The built-in EditUsers plugin is currently enabled and patches the same Discord modules. Disable EditUsers and restart Discord to avoid conflicts with EditSelf.
                    </Paragraph>
                </Card>
            )}
            <section className={cl("section")}>
                <Heading>Your Account</Heading>
                <Paragraph>
                    Customize your own display name, styles, avatar, banner, voice/call tile background, profile theme colors, badges, rich presence activity, typing indicator, clan tag, pronouns, message tag, and shop cosmetics locally. Right-click your account panel in the bottom-left corner or yourself in chat/member list.
                </Paragraph>
                <Flex>
                    <Button
                        variant="primary"
                        disabled={!currentUser}
                        onClick={() => {
                            if (currentUser) {
                                openUserEditModal(currentUser);
                            }
                        }}
                    >
                        Edit My Profile
                    </Button>
                </Flex>
            </section>
            <Divider />
            <Paragraph>Back up local avatars and banners. Import replaces matching images by user ID.</Paragraph>
            <Flex>
                <FileButton
                    label="Import Images"
                    accept=".json,application/json"
                    disabled={busy}
                    onSelect={file => run(async () => {
                        const count = await importImages(file);
                        refreshDiscordUI();
                        showToast({ text: `Imported images for ${count} ${count === 1 ? "user" : "users"}.`, variant: "success" });
                    })}
                />
                <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => run(async () => saveFile(await exportImages()))}
                >
                    Export Images
                </Button>
            </Flex>
        </div>
    );
}
