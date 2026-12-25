/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Button, Divider, ErrorBoundary, Flex, FormSwitch, Paragraph, Span } from "@components/index";
import { classNameFactory } from "@utils/css";
import { find, filters, findComponentByCodeLazy } from "@webpack";
import { ColorPicker, React, useMemo, useState } from "@webpack/common";

import { DiscordDisplayNameStyles, DisplayNameStyleOverride, toDiscordDisplayNameStyles } from "./data";

const cl = classNameFactory("vc-editSelf-");

export interface UserNameWithEffectsProps {
    userName: string;
    displayNameStyles: DiscordDisplayNameStyles;
    effectDisplayType: number;
    textClassName?: string;
    loop?: boolean;
    shouldWrap?: boolean;
    inProfile?: boolean;
}

export const UserNameWithEffects = findComponentByCodeLazy<UserNameWithEffectsProps>(
    "UserNameWithEffects",
    "--custom-display-name-styles-prism-cycle"
);

interface EnumOption {
    key: string;
    label: string;
    id: number;
}

const DEFAULT_FONT_ID = 11;
const DEFAULT_EFFECT_ID = 1;

// Verified Discord Display Name Font numeric enum values (active fonts).
const FALLBACK_FONTS: readonly EnumOption[] = [
    { key: "DEFAULT", id: 11, label: "gg sans" },
    { key: "ZILLA_SLAB", id: 12, label: "Tempo" },
    { key: "CHERRY_BOMB", id: 3, label: "Sakura" },
    { key: "CHICLE", id: 4, label: "Jellybean" },
    { key: "MUSEO_MODERNO", id: 6, label: "Modern" },
    { key: "NEO_CASTEL", id: 7, label: "Medieval" },
    { key: "PIXELIFY", id: 8, label: "8Bit" },
    { key: "SINISTRE", id: 10, label: "Vampyre" },
    { key: "PLAYPEN_SANS", id: 13, label: "Monkey Bars" },
    { key: "ORBITRON", id: 14, label: "Mainframe" },
    { key: "NEW_ROCKER", id: 15, label: "Headbang" },
    { key: "KALAM", id: 16, label: "Journal" }
];

// Verified Discord Display Name Effect numeric enum values.
const FALLBACK_EFFECTS: readonly EnumOption[] = [
    { key: "SOLID", id: 1, label: "Solid" },
    { key: "GRADIENT", id: 2, label: "Gradient" },
    { key: "NEON", id: 3, label: "Neon" },
    { key: "TOON", id: 4, label: "Toon" },
    { key: "POP", id: 5, label: "Pop" },
    { key: "GLOW", id: 6, label: "Glow" },
    { key: "PRISM", id: 7, label: "Prism" },
    { key: "GUMMY", id: 8, label: "Gummy" }
];

const DEPRECATED_FONT_KEYS = new Set(["BANGERS", "BIO_RHYME", "COMPAGNON", "RIBES"]);
const IGNORED_INTERNAL_KEYS = new Set(["UNKNOWN", "UNSPECIFIED", "INVALID", "NONE"]);

function isExcludedEnumEntry(key: string, label: string) {
    return IGNORED_INTERNAL_KEYS.has(key)
        || /(?:^|_)TEST/i.test(key)
        || /(?:^|_)DEBUG/i.test(key)
        || /\btest/i.test(label);
}

function truncatePreviewName(name: string, maxChars = 7) {
    const IntlWithSegmenter = Intl as typeof Intl & {
        Segmenter?: new (
            locales?: string,
            options?: { granularity: "grapheme"; }
        ) => { segment(input: string): Iterable<{ segment: string; }>; };
    };
    const chars = IntlWithSegmenter.Segmenter
        ? Array.from(new IntlWithSegmenter.Segmenter(undefined, { granularity: "grapheme" }).segment(name), s => s.segment)
        : Array.from(name);
    return chars.length > maxChars ? `${chars.slice(0, maxChars).join("")}…` : name;
}

const FONT_SORT_ORDER = new Map<string, number>(
    FALLBACK_FONTS.map((font, index) => [font.key, index])
);

const EFFECT_SORT_ORDER = new Map<string, number>(
    FALLBACK_EFFECTS.map((effect, index) => [effect.key, index])
);

const MULTI_COLOR_EFFECT_KEYS = new Set(["GRADIENT", "GLOW", "PRISM"]);
const MULTI_COLOR_EFFECT_IDS = new Set([2, 6, 7]);

const FONT_LABELS: Record<string, string> = {
    DEFAULT: "gg sans",
    GG_SANS: "gg sans",
    ZILLA_SLAB: "Tempo",
    TEMPO: "Tempo",
    CHERRY_BOMB: "Sakura",
    SAKURA: "Sakura",
    CHICLE: "Jellybean",
    JELLYBEAN: "Jellybean",
    MUSEO_MODERNO: "Modern",
    MODERN: "Modern",
    NEO_CASTEL: "Medieval",
    MEDIEVAL: "Medieval",
    PIXELIFY: "8Bit",
    BIT8: "8Bit",
    "8BIT": "8Bit",
    SINISTRE: "Vampyre",
    VAMPIRE: "Vampyre",
    VAMPYRE: "Vampyre",
    PLAYPEN_SANS: "Monkey Bars",
    ORBITRON: "Mainframe",
    NEW_ROCKER: "Headbang",
    KALAM: "Journal",
    ZING: "Zing"
};

const EFFECT_LABELS: Record<string, string> = {
    SOLID: "Solid",
    GRADIENT: "Gradient",
    NEON: "Neon",
    TOON: "Toon",
    POP: "Pop",
    GLOW: "Glow",
    PRISM: "Prism",
    GUMMY: "Gummy"
};

const FALLBACK_FONT_FAMILIES: Record<number, string> = {
    11: "var(--font-primary, 'gg sans', sans-serif)",
    12: "'Zilla Slab', Georgia, serif",
    3: "'Cherry Bomb One', 'Comic Sans MS', cursive, sans-serif",
    4: "'Chicle', 'Trebuchet MS', cursive, sans-serif",
    6: "'MuseoModerno', 'Segoe UI', sans-serif",
    7: "'Neo Castel', 'Palatino Linotype', Georgia, serif",
    8: "'Pixelify Sans', 'Courier New', monospace",
    10: "'Sinistre', 'Times New Roman', serif",
    13: "'Playpen Sans', 'Comic Sans MS', cursive",
    14: "'Orbitron', 'Segoe UI', monospace",
    15: "'New Rocker', Georgia, serif",
    16: "'Kalam', cursive, sans-serif"
};

const COLOR_PRESETS: Array<{ label: string; colors: number[]; }> = [
    { label: "Blurple", colors: [0x5865f2, 0xeb459e] },
    { label: "Pink", colors: [0xeb459e, 0xff73fa] },
    { label: "Cyan", colors: [0x00b0f4, 0x57f287] },
    { label: "Emerald", colors: [0x23a55a, 0x00d4ff] },
    { label: "Sunset", colors: [0xff6b6b, 0xfee75c] },
    { label: "Gold", colors: [0xf0b232, 0xff8c42] },
    { label: "Violet", colors: [0x9b59b6, 0x3498db] },
    { label: "Crimson", colors: [0xed4245, 0xff7a59] },
    { label: "White", colors: [0xffffff, 0xb9bbbe] },
    { label: "Mint", colors: [0x43b581, 0x1abc9c] }
];

let fallbackNativeComponentSearched = false;
let fallbackNativeComponent: React.ComponentType<UserNameWithEffectsProps> | null = null;
let cachedDisplayTypes: { PLAIN: number; STATIC: number; ANIMATED: number; } | null = null;

function getNativeUserNameWithEffects(): React.ComponentType<UserNameWithEffectsProps> | null {
    if (fallbackNativeComponent) {
        return fallbackNativeComponent;
    }

    try {
        const direct = UserNameWithEffects.$$vencordGetWrappedComponent?.();
        if (direct) {
            fallbackNativeComponent = direct;
            return direct;
        }
    } catch {
        // Fall through to secondary lookup.
    }

    if (!fallbackNativeComponentSearched) {
        fallbackNativeComponentSearched = true;
        try {
            fallbackNativeComponent = (
                find(filters.componentByCode("UserNameWithEffects"), { isIndirect: true })
                ?? find(filters.componentByCode("data-username-with-effects"), { isIndirect: true })
                ?? null
            ) as React.ComponentType<UserNameWithEffectsProps> | null;
        } catch {
            fallbackNativeComponent = null;
        }
    }

    return fallbackNativeComponent;
}

function findFirstModule(propSets: string[][]): Record<string, number | string> | undefined {
    for (const props of propSets) {
        try {
            const mod = find(filters.byProps(...props), { isIndirect: true });
            if (mod && (typeof mod === "object" || typeof mod === "function")) {
                return mod as Record<string, number | string>;
            }
        } catch {
            // Try next signature.
        }
    }
    return undefined;
}

function getEffectDisplayTypes(): { PLAIN: number; STATIC: number; ANIMATED: number; } {
    if (cachedDisplayTypes) {
        return cachedDisplayTypes;
    }
    const mod = findFirstModule([["PLAIN", "STATIC", "ANIMATED"]]);
    if (mod) {
        cachedDisplayTypes = {
            PLAIN: typeof mod.PLAIN === "number" ? mod.PLAIN : 0,
            STATIC: typeof mod.STATIC === "number" ? mod.STATIC : 1,
            ANIMATED: typeof mod.ANIMATED === "number" ? mod.ANIMATED : 2
        };
        return cachedDisplayTypes;
    }
    return { PLAIN: 0, STATIC: 1, ANIMATED: 2 };
}

function formatEnumLabel(key: string, table: Record<string, string>) {
    if (table[key]) return table[key];
    return key
        .toLowerCase()
        .split("_")
        .filter(Boolean)
        .map(part => part[0].toUpperCase() + part.slice(1))
        .join(" ");
}

function extractNumericEnum(
    enumObj: Record<string, number | string> | undefined,
    labelTable: Record<string, string>,
    sortOrder: Map<string, number>,
    ignoredKeys?: Set<string>
): EnumOption[] {
    if (!enumObj || (typeof enumObj !== "object" && typeof enumObj !== "function")) {
        return [];
    }

    const seenIds = new Set<number>();
    const options: EnumOption[] = [];

    let entries: Array<[string, unknown]>;
    try {
        entries = Object.entries(enumObj);
    } catch {
        return [];
    }

    for (const [key, value] of entries) {
        if (typeof value !== "number" || Number.isNaN(value) || !Number.isNaN(Number(key))) {
            continue;
        }
        if (ignoredKeys?.has(key)) {
            continue;
        }
        const label = formatEnumLabel(key, labelTable);
        if (isExcludedEnumEntry(key, label)) {
            continue;
        }
        if (seenIds.has(value)) continue;
        seenIds.add(value);
        options.push({
            key,
            id: value,
            label
        });
    }

    options.sort((a, b) => {
        const orderA = sortOrder.get(a.key);
        const orderB = sortOrder.get(b.key);
        if (orderA !== undefined && orderB !== undefined) return orderA - orderB;
        if (orderA !== undefined) return -1;
        if (orderB !== undefined) return 1;
        return a.id - b.id;
    });

    return options;
}

function resolveFonts(): EnumOption[] {
    const mod = findFirstModule([
        ["DEFAULT", "CHERRY_BOMB", "CHICLE", "MUSEO_MODERNO"],
        ["DEFAULT", "ZILLA_SLAB", "CHERRY_BOMB"],
        ["CHERRY_BOMB", "PIXELIFY", "SINISTRE"]
    ]);
    const dynamic = extractNumericEnum(mod, FONT_LABELS, FONT_SORT_ORDER, DEPRECATED_FONT_KEYS);
    if (dynamic.length >= 2) {
        return dynamic;
    }
    return [...FALLBACK_FONTS];
}

function resolveEffects(): EnumOption[] {
    const mod = findFirstModule([
        ["SOLID", "GRADIENT", "NEON", "TOON", "POP", "GLOW", "PRISM", "GUMMY"],
        ["SOLID", "GRADIENT", "NEON", "TOON", "POP"],
        ["SOLID", "GRADIENT", "NEON"]
    ]);
    const dynamic = extractNumericEnum(mod, EFFECT_LABELS, EFFECT_SORT_ORDER);
    if (dynamic.length >= 2) {
        return dynamic;
    }
    return [...FALLBACK_EFFECTS];
}

function toHex(color: number) {
    return `#${(color & 0xffffff).toString(16).padStart(6, "0").toUpperCase()}`;
}

function getDefaultFontId(fonts: EnumOption[]) {
    const def = fonts.find(f => f.key === "DEFAULT" || f.key === "GG_SANS");
    return def?.id ?? fonts[0]?.id ?? DEFAULT_FONT_ID;
}

function getDefaultEffectId(effects: EnumOption[]) {
    const solid = effects.find(e => e.key === "SOLID");
    return solid?.id ?? effects[0]?.id ?? DEFAULT_EFFECT_ID;
}

function isMultiColorEffect(effectId: number, effects: EnumOption[]) {
    const match = effects.find(e => e.id === effectId);
    if (match) {
        return MULTI_COLOR_EFFECT_KEYS.has(match.key);
    }
    return MULTI_COLOR_EFFECT_IDS.has(effectId);
}

function getFallbackInlineStyle(
    styles: DiscordDisplayNameStyles,
    plainOnly: boolean
): React.CSSProperties {
    const fontFamily = FALLBACK_FONT_FAMILIES[styles.fontId];
    const base: React.CSSProperties = {
        fontFamily,
        fontWeight: 600
    };

    if (plainOnly) {
        return base;
    }

    const c1 = toHex(styles.colors[0] ?? 0x5865f2);
    const c2 = toHex(styles.colors[1] ?? 0xeb459e);

    switch (styles.effectId) {
        case 2: // GRADIENT
            return {
                ...base,
                backgroundImage: `linear-gradient(90deg, ${c1}, ${c2})`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                WebkitTextFillColor: "transparent",
                color: c1
            };
        case 3: // NEON
            return {
                ...base,
                color: "#ffffff",
                textShadow: `0 0 6px ${c1}, 0 0 12px ${c1}`
            };
        case 4: // TOON
            return {
                ...base,
                color: c1,
                WebkitTextStroke: "0.75px rgba(0, 0, 0, 0.85)",
                textShadow: "0 2px 0 rgba(0, 0, 0, 0.7)"
            };
        case 5: // POP
            return {
                ...base,
                color: "#ffffff",
                textShadow: `2px 2px 0 ${c1}`
            };
        case 6: // GLOW
            return {
                ...base,
                backgroundImage: `linear-gradient(90deg, ${c1}, ${c2})`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                WebkitTextFillColor: "transparent",
                filter: `drop-shadow(0 0 6px ${c1})`
            };
        case 7: // PRISM
            return {
                ...base,
                backgroundImage: `linear-gradient(90deg, ${c1}, #f0b232, #57f287, #00b0f4, ${c2})`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                WebkitTextFillColor: "transparent"
            };
        case 8: // GUMMY
            return {
                ...base,
                color: c1,
                textShadow: `0 2px 4px ${c1}66`
            };
        case 1: // SOLID
        default:
            return {
                ...base,
                color: c1
            };
    }
}

function StyledNameSample({
    name,
    styles,
    effectDisplayType,
    textClassName,
    loop = false,
    inProfile = false
}: {
    name: string;
    styles: DiscordDisplayNameStyles;
    effectDisplayType: number;
    textClassName?: string;
    loop?: boolean;
    inProfile?: boolean;
}) {
    const NativeComp = getNativeUserNameWithEffects();
    const displayTypes = getEffectDisplayTypes();
    const plainOnly = effectDisplayType === displayTypes.PLAIN;
    const fallbackStyle = useMemo(
        () => getFallbackInlineStyle(styles, plainOnly),
        [styles, plainOnly]
    );

    const fallbackElement = (
        <span className={cl("titleFallbackSample", textClassName && "messageEffectText")} style={fallbackStyle}>
            {name}
        </span>
    );

    if (!NativeComp) {
        return fallbackElement;
    }

    return (
        <ErrorBoundary fallback={() => fallbackElement}>
            <NativeComp
                userName={name}
                displayNameStyles={styles}
                effectDisplayType={effectDisplayType}
                textClassName={textClassName}
                inProfile={inProfile}
                loop={loop}
            />
        </ErrorBoundary>
    );
}

export const InteractiveStyledName = ErrorBoundary.wrap(function InteractiveStyledName({
    name,
    styles,
    alwaysAnimate = false,
    inProfile = false,
    useMessageLayout = false
}: {
    name: string;
    styles: DiscordDisplayNameStyles;
    alwaysAnimate?: boolean;
    inProfile?: boolean;
    useMessageLayout?: boolean;
}) {
    const [hovered, setHovered] = useState(false);
    const displayTypes = getEffectDisplayTypes();
    const effectDisplayType = (alwaysAnimate || hovered)
        ? displayTypes.ANIMATED
        : displayTypes.STATIC;

    return (
        <span
            className={cl(useMessageLayout ? "messageStyledNameWrap" : "styledNameWrap")}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
        >
            <StyledNameSample
                name={name}
                styles={styles}
                effectDisplayType={effectDisplayType}
                textClassName={useMessageLayout ? cl("messageEffectText") : undefined}
                inProfile={inProfile}
                loop
            />
        </span>
    );
}, { fallback: ({ wrappedProps }) => <>{wrappedProps.name}</> });

function EffectPreviewCard({
    effect,
    effects,
    previewName,
    fontId,
    colors,
    selected,
    disabled,
    onSelect
}: {
    effect: EnumOption;
    effects: EnumOption[];
    previewName: string;
    fontId: number;
    colors: number[];
    selected: boolean;
    disabled: boolean;
    onSelect(): void;
}) {
    const [hovered, setHovered] = useState(false);
    const displayTypes = getEffectDisplayTypes();
    const multiColor = isMultiColorEffect(effect.id, effects);
    const primary = colors[0] ?? 0x5865f2;
    const secondary = colors[1] ?? 0xeb459e;

    const previewStyle = useMemo(
        () => toDiscordDisplayNameStyles({
            fontId,
            effectId: effect.id,
            colors: multiColor ? [primary, secondary] : [primary]
        }),
        [fontId, effect.id, multiColor, primary, secondary]
    );

    const displayType = hovered || selected
        ? displayTypes.ANIMATED
        : displayTypes.STATIC;

    return (
        <button
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            className={cl("titleCard", selected && "titleCardSelected")}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={onSelect}
        >
            <div className={cl("titleCardSample")}>
                {previewStyle ? (
                    <StyledNameSample
                        name={previewName}
                        styles={previewStyle}
                        effectDisplayType={displayType}
                        loop
                    />
                ) : (
                    <Span size="md" weight="semibold">{previewName}</Span>
                )}
            </div>
            <Span size="xs" className={cl("titleCardLabel")}>{effect.label}</Span>
        </button>
    );
}

function FontPreviewCard({
    font,
    previewName,
    solidEffectId,
    selected,
    disabled,
    onSelect
}: {
    font: EnumOption;
    previewName: string;
    solidEffectId: number;
    selected: boolean;
    disabled: boolean;
    onSelect(): void;
}) {
    const displayTypes = getEffectDisplayTypes();
    const previewStyle = useMemo(
        () => toDiscordDisplayNameStyles({ fontId: font.id, effectId: solidEffectId, colors: [0xffffff] }),
        [font.id, solidEffectId]
    );

    return (
        <button
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            className={cl("titleCard", selected && "titleCardSelected")}
            onClick={onSelect}
        >
            <div className={cl("titleCardSample")}>
                {previewStyle ? (
                    <StyledNameSample
                        name={previewName}
                        styles={previewStyle}
                        effectDisplayType={displayTypes.PLAIN}
                    />
                ) : (
                    <Span size="md" weight="semibold">{previewName}</Span>
                )}
            </div>
            <Span size="xs" className={cl("titleCardLabel")}>{font.label}</Span>
        </button>
    );
}

export function TitleEditor({
    value,
    previewName,
    userAvatarUrl,
    busy,
    onChange
}: {
    value: DisplayNameStyleOverride | null;
    previewName: string;
    userAvatarUrl?: string;
    busy: boolean;
    onChange(next: DisplayNameStyleOverride | null): void;
}) {
    const fonts = useMemo(() => resolveFonts(), []);
    const effects = useMemo(() => resolveEffects(), []);
    const displayTypes = getEffectDisplayTypes();

    const defaultFontId = getDefaultFontId(fonts);
    const defaultEffectId = getDefaultEffectId(effects);

    const activeFontId = value?.fontId ?? defaultFontId;
    const activeEffectId = value?.effectId ?? defaultEffectId;
    const primaryColor = value?.colors?.[0] ?? 0x5865f2;
    const secondaryColor = value?.colors?.[1] ?? 0xeb459e;
    const showSecondaryColor = isMultiColorEffect(activeEffectId, effects);

    const activeColors = useMemo(
        () => showSecondaryColor ? [primaryColor, secondaryColor] : [primaryColor],
        [showSecondaryColor, primaryColor, secondaryColor]
    );

    const activeDiscordStyle = useMemo(
        () => value
            ? toDiscordDisplayNameStyles({
                fontId: activeFontId,
                effectId: activeEffectId,
                colors: activeColors,
                overrideRoleColor: value.overrideRoleColor
            })
            : null,
        [value, activeFontId, activeEffectId, activeColors]
    );

    function updateStyle(patch: Partial<DisplayNameStyleOverride>) {
        const nextEffectId = patch.effectId ?? activeEffectId;
        const nextFontId = patch.fontId ?? activeFontId;
        const rawColors = patch.colors ?? [primaryColor, secondaryColor];
        const nextColors = isMultiColorEffect(nextEffectId, effects)
            ? [rawColors[0] ?? primaryColor, rawColors[1] ?? secondaryColor]
            : [rawColors[0] ?? primaryColor];

        onChange({
            fontId: nextFontId,
            effectId: nextEffectId,
            colors: nextColors,
            overrideRoleColor: patch.overrideRoleColor ?? value?.overrideRoleColor ?? true
        });
    }

    const shortSample = useMemo(() => truncatePreviewName(previewName, 7), [previewName]);

    return (
        <div className={cl("titleEditor")}>
            <section className={cl("section")}>
                <Flex alignItems="center" justifyContent="space-between">
                    <Heading>Preview</Heading>
                    <Button
                        variant="secondary"
                        disabled={busy || !value}
                        onClick={() => onChange(null)}
                    >
                        Reset Style
                    </Button>
                </Flex>
                <div className={cl("titlePreviewBanner")}>
                    {userAvatarUrl && (
                        <img src={userAvatarUrl} className={cl("titlePreviewAvatar")} alt="" />
                    )}
                    <div className={cl("titlePreviewText")}>
                        {activeDiscordStyle ? (
                            <StyledNameSample
                                name={previewName}
                                styles={activeDiscordStyle}
                                effectDisplayType={displayTypes.ANIMATED}
                                inProfile
                                loop
                            />
                        ) : (
                            <Span size="lg" weight="semibold">{previewName}</Span>
                        )}
                        <Paragraph size="xs" className={cl("description")}>
                            {value
                                ? "Custom Display Name Style active locally across Discord."
                                : "Using Discord default style. Pick any font, effect, or color below to enable."}
                        </Paragraph>
                    </div>
                </div>
            </section>

            <Divider />

            <section className={cl("section")}>
                <Heading>Font</Heading>
                <div className={cl("titleGrid")}>
                    {fonts.map(font => (
                        <FontPreviewCard
                            key={`${font.key}-${font.id}`}
                            font={font}
                            previewName={shortSample}
                            solidEffectId={defaultEffectId}
                            selected={Boolean(value) && activeFontId === font.id}
                            disabled={busy}
                            onSelect={() => updateStyle({ fontId: font.id })}
                        />
                    ))}
                </div>
            </section>

            <Divider />

            <section className={cl("section")}>
                <Heading>Effect</Heading>
                <div className={cl("titleGrid")}>
                    {effects.map(effect => (
                        <EffectPreviewCard
                            key={`${effect.key}-${effect.id}`}
                            effect={effect}
                            effects={effects}
                            previewName={shortSample}
                            fontId={activeFontId}
                            colors={[primaryColor, secondaryColor]}
                            selected={Boolean(value) && activeEffectId === effect.id}
                            disabled={busy}
                            onSelect={() => updateStyle({ effectId: effect.id })}
                        />
                    ))}
                </div>
            </section>

            <Divider />

            <section className={cl("section")}>
                <Heading>Colour</Heading>
                <div className={cl("titleSwatches")}>
                    {COLOR_PRESETS.map(preset => {
                        const swatchBg = showSecondaryColor
                            ? `linear-gradient(135deg, ${toHex(preset.colors[0])}, ${toHex(preset.colors[1])})`
                            : toHex(preset.colors[0]);
                        const isSelected = Boolean(value)
                            && primaryColor === preset.colors[0]
                            && (!showSecondaryColor || secondaryColor === preset.colors[1]);
                        return (
                            <button
                                key={preset.label}
                                type="button"
                                disabled={busy}
                                title={preset.label}
                                className={cl("titleSwatch", isSelected && "titleSwatchSelected")}
                                style={{ background: swatchBg }}
                                onClick={() => updateStyle({ colors: preset.colors })}
                            />
                        );
                    })}
                </div>
                <div className={cl("titleColorPickers")}>
                    <div className={cl("colourRow")}>
                        <div className={cl("colourPicker", busy && "disabled")}>
                            <ErrorBoundary noop={false}>
                                <ColorPicker
                                    color={primaryColor}
                                    showEyeDropper
                                    onChange={next => {
                                        if (!busy && next != null) {
                                            updateStyle({ colors: [next, secondaryColor] });
                                        }
                                    }}
                                />
                            </ErrorBoundary>
                        </div>
                        <div className={cl("colourValue")}>
                            <Span size="sm" weight="medium">{showSecondaryColor ? "Primary Colour" : "Colour"}</Span>
                            <Paragraph size="xs" className={cl("description")}>{toHex(primaryColor)}</Paragraph>
                        </div>
                    </div>

                    {showSecondaryColor && (
                        <div className={cl("colourRow")}>
                            <div className={cl("colourPicker", busy && "disabled")}>
                                <ErrorBoundary noop={false}>
                                    <ColorPicker
                                        color={secondaryColor}
                                        showEyeDropper
                                        onChange={next => {
                                            if (!busy && next != null) {
                                                updateStyle({ colors: [primaryColor, next] });
                                            }
                                        }}
                                    />
                                </ErrorBoundary>
                            </div>
                            <div className={cl("colourValue")}>
                                <Span size="sm" weight="medium">Secondary Colour</Span>
                                <Paragraph size="xs" className={cl("description")}>{toHex(secondaryColor)}</Paragraph>
                            </div>
                            <Button
                                variant="secondary"
                                disabled={busy}
                                onClick={() => updateStyle({ colors: [secondaryColor, primaryColor] })}
                            >
                                Swap
                            </Button>
                        </div>
                    )}
                </div>
            </section>

            <FormSwitch
                title="Override server role colours"
                description="Use this display name style even in servers where the user has a coloured role."
                disabled={busy || !value}
                value={value?.overrideRoleColor ?? true}
                onChange={enabled => updateStyle({ overrideRoleColor: enabled })}
                hideBorder
            />
        </div>
    );
}
