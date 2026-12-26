/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { isPluginEnabled } from "@api/PluginManager";
import { ErrorBoundary, PencilIcon } from "@components/index";
import { customColorOverride } from "@plugins/editUsers";
import { Devs } from "@utils/constants";
import definePlugin, { StartAt } from "@utils/types";
import {
    AvatarDecorationData,
    Channel,
    DisplayProfile,
    Message,
    ReferencedMessage,
    User
} from "@vencord/discord-types";
import { onceReady } from "@webpack";
import {
    ChannelRTCStore,
    ChannelStore,
    ContextMenuApi,
    DisplayProfileUtils,
    DraftStore,
    GuildMemberStore,
    IconUtils,
    Menu,
    React,
    useEffect,
    useMemo,
    UserProfileStore,
    UserStore,
    useStateFromStores
} from "@webpack/common";

import {
    ACTIVITY_IMAGE_PREFIX,
    buildLocalActivity,
    LOCAL_ACTIVITY_APP_ID,
    LOCAL_ACTIVITY_ID
} from "./activityEditor";
import {
    computePublicFlags,
    ensureVoidBadgeCatalogLoaded,
    getBoostSinceIso,
    getNitroSinceIso,
    mergeDirectoryBadges,
    mergeProfileBadges,
    resolveDirectoryBadgeById,
    setRawDirectoryBadgeReaders
} from "./badges";
import {
    buildDiscordPrimaryGuild,
    isCustomClanGuildId,
    resolveCustomClanBadgeUrl
} from "./clanTag";
import {
    BadgeDirectoryStore,
    CosmeticOverride,
    emptyOverride,
    getDataVersion,
    getDecorationData,
    getDecorationUrl,
    getName,
    getNameColor,
    getUserOverride,
    hasCustomActivity,
    hasCustomBadges,
    hasCustomCallBackground,
    hasCustomClanTag,
    hasCustomNitro,
    hasCustomProfileTheme,
    hasCustomTypingIndicator,
    hasFlag,
    loadPresets,
    loadUserOverrides,
    logger,
    ORIG_PRIMARY_GUILD,
    OverrideFlags,
    PresenceStore,
    refreshDiscordUI,
    saveUserOverride,
    SelfPresenceStore,
    settings,
    SortedVoiceStateStore,
    SpeakingStore,
    toDiscordDisplayNameStyles,
    TypingStore,
    UserOverride,
    UserTag,
    useUserOverride
} from "./data";
import { getLocalImage, getTypingImageKind, loadImages, useLocalImage, useUserAvatarURL } from "./images";
import { openUserEditModal, SettingsAbout } from "./modal";
import {
    CosmeticType,
    ensureProfileFrameLoaded,
    resolveFrameProductForStore,
    ShopStore
} from "./shop";
import { startShopIntegration, stopShopIntegration } from "./shopIntegration";
import { InteractiveStyledName } from "./titleEditor";
import {
    buildDiscordTypingConfig,
    DiscordTypingEmojiEntry,
    DiscordTypingIndicatorConfig,
    fromDiscordTypingConfig,
    getChatTypingAnimationClass
} from "./typingEditor";

export { customColorOverride };

const addEditUser: NavContextMenuPatchCallback = (children, { user }: { user?: User; }) => {
    if (!user) {
        return;
    }

    children.push(
        <Menu.MenuItem
            id="vc-edit-self"
            label="Edit User"
            action={() => openUserEditModal(user)}
            icon={PencilIcon}
            leadingAccessory={{ type: "icon", icon: PencilIcon }}
        />
    );
};

const addEditSelf: NavContextMenuPatchCallback = children => {
    const currentUser = UserStore.getCurrentUser();
    if (!currentUser) {
        return;
    }

    children.push(
        <Menu.MenuSeparator />,
        <Menu.MenuItem
            id="vc-edit-self-current"
            label="Edit Self"
            action={() => openUserEditModal(currentUser)}
            icon={PencilIcon}
            leadingAccessory={{ type: "icon", icon: PencilIcon }}
        />
    );
};

const addEditSelfFromAvatarContext: NavContextMenuPatchCallback = (
    children,
    { avatarEditContextProps }: { avatarEditContextProps?: { user?: User; }; } = {}
) => {
    const targetUser = avatarEditContextProps?.user ?? UserStore.getCurrentUser();
    if (!targetUser) {
        return;
    }

    children.push(
        <Menu.MenuGroup>
            <Menu.MenuItem
                id="vc-edit-self-avatar-context"
                label="Edit Self"
                action={() => openUserEditModal(targetUser)}
                icon={PencilIcon}
                leadingAccessory={{ type: "icon", icon: PencilIcon }}
            />
        </Menu.MenuGroup>
    );
};

const AccountPanelEditSelfMenu = ErrorBoundary.wrap(() => {
    const currentUser = UserStore.getCurrentUser();
    if (!currentUser) {
        return null;
    }

    return (
        <Menu.Menu
            navId="vc-edit-self-account-panel"
            onClose={ContextMenuApi.closeContextMenu}
        >
            <Menu.MenuItem
                id="vc-edit-self-account-item"
                label="Edit Self"
                action={() => openUserEditModal(currentUser)}
                icon={PencilIcon}
                leadingAccessory={{ type: "icon", icon: PencilIcon }}
            />
        </Menu.Menu>
    );
}, { noop: true });

interface NameColors {
    colorString?: string | null;
    colorStrings?: { primaryColor?: string | null; } | null;
}

interface MessageNameContext {
    author: NameColors & { guildId?: string; nick?: string; };
    message?: Message;
    userOverride?: User;
    channel?: Channel;
}

function getMessageDisplayNameStyle(context?: MessageNameContext) {
    if (!context) {
        return null;
    }
    const { author, channel, message, userOverride } = context;
    const userId = userOverride?.id ?? message?.author?.id;
    if (!userId) {
        return null;
    }
    const override = getUserOverride(userId);
    const customStyle = toDiscordDisplayNameStyles(override.displayNameStyles);
    if (!customStyle) {
        return null;
    }
    const guildId = channel?.guild_id ?? author?.guildId;
    const hasRoleColor = Boolean(guildId && (author?.colorString || author?.colorStrings?.primaryColor));
    const applyStyle = !hasRoleColor || override.displayNameStyles?.overrideRoleColor !== false;
    return applyStyle ? { userId, customStyle } : null;
}

function isShowMeYourNameElement(node: React.ReactNode): boolean {
    if (!React.isValidElement(node)) {
        return false;
    }
    const className = (node.props as { className?: unknown; })?.className;
    return typeof className === "string" && className.includes("smyn-");
}

function extractTextFromReactNode(node: React.ReactNode): string {
    if (typeof node === "string") {
        return node;
    }
    if (typeof node === "number") {
        return String(node);
    }
    if (Array.isArray(node)) {
        return node.map(extractTextFromReactNode).join("");
    }
    if (React.isValidElement(node)) {
        const props = node.props as { userName?: unknown; name?: unknown; children?: React.ReactNode; };
        if (typeof props.userName === "string" && props.userName) {
            return props.userName;
        }
        if (typeof props.name === "string" && props.name) {
            return props.name;
        }
        if (props.children !== undefined) {
            return extractTextFromReactNode(props.children);
        }
    }
    return "";
}

function useNameColor(userId: string | undefined, guildId: string | undefined, original: NameColors) {
    useUserOverride(userId);
    const roleColor = guildId && (original.colorString || original.colorStrings?.primaryColor);
    return getNameColor(userId, roleColor);
}

function getCosmeticOverride(value?: CosmeticOverride | string) {
    if (!value) {
        return;
    }
    return typeof value === "string" ? { skuId: value } : value;
}

const VOICE_DECORATION_META = Symbol("EditSelf.voiceDecoration");

interface VoiceDecorationData extends AvatarDecorationData {
    [VOICE_DECORATION_META]?: {
        userId: string;
        channelId?: string | null;
        speaking: boolean;
    };
}

function getLiveSpeaking(userId: string, fallback = false) {
    try {
        if (SpeakingStore?.isSpeaking) {
            return Boolean(SpeakingStore.isSpeaking(userId));
        }
    } catch {
        // Fallback to participant's speaking flag if SpeakingStore is not ready.
    }
    return Boolean(fallback);
}

function useDecorationUrl(
    userId: string | undefined,
    size: number,
    canAnimate = false,
    override?: unknown
) {
    try {
        const voiceMeta = (override as VoiceDecorationData | null | undefined)?.[VOICE_DECORATION_META];
        const targetUserId = voiceMeta?.userId ?? userId;
        const { decoration } = useUserOverride(targetUserId);
        const isVoiceSpeaking = useStateFromStores(
            [SpeakingStore],
            () => voiceMeta ? getLiveSpeaking(voiceMeta.userId, voiceMeta.speaking) : false,
            [voiceMeta?.userId, voiceMeta?.speaking]
        );

        return useMemo(() => {
            if (voiceMeta) {
                return getDecorationUrl(decoration, size, Boolean(isVoiceSpeaking));
            }
            if (override !== undefined) {
                return;
            }
            return getDecorationUrl(decoration, size, canAnimate);
        }, [decoration, size, canAnimate, override, voiceMeta, isVoiceSpeaking]);
    } catch (error) {
        logger.error("Could not get decoration URL", error);
        return;
    }
}

interface EditableProfile extends DisplayProfile {
    profileFrame?: CosmeticOverride;
    getPreviewPronouns(pending?: string | null): string | undefined;
    getPreviewProfileFrame?(pending?: unknown): unknown;
    getPreviewProfileEffect?(pending?: unknown): unknown;
}

const CUSTOM_BANNER_SENTINEL = "a_editself_custom_banner";
const ORIG_DISPLAY_NAME_STYLES = Symbol("EditSelf.origDisplayNameStyles");
const ORIG_PUBLIC_FLAGS = Symbol("EditSelf.origPublicFlags");
const ORIG_PREMIUM_TYPE = Symbol("EditSelf.origPremiumType");
const ORIG_TYPING_INDICATOR_STYLE = Symbol("EditSelf.origTypingIndicatorStyle");
const patchedDisplayNameUsers = new WeakSet<object>();
const patchedPublicFlagsUsers = new WeakSet<object>();
const patchedPremiumTypeUsers = new WeakSet<object>();
const patchedPrimaryGuildUsers = new WeakSet<object>();
const patchedTypingStyleUsers = new WeakSet<object>();

const userDisplayNameFallbackCache = new WeakMap<object, {
    version: number;
    value: any;
}>();

const memberDisplayNameCache = new WeakMap<object, {
    version: number;
    value: any;
}>();

const profileCache = new WeakMap<DisplayProfile, {
    version: number;
    override: Partial<UserOverride>;
    localBanner?: string;
    profile: DisplayProfile;
}>();

const rawProfileCache = new WeakMap<object, {
    version: number;
    isGuild: boolean;
    value: any;
}>();

const presenceActivitiesCache = new WeakMap<object, Map<string, {
    version: number;
    value: any[];
}>>();

const presenceFallbackActivitiesCache = new Map<string, {
    version: number;
    value: any[];
}>();

const directoryBadgesCache = new WeakMap<object, Map<string, {
    version: number;
    value: any[];
}>>();

const directoryBadgesFallbackCache = new Map<string, {
    version: number;
    value: any[];
}>();

interface VoiceParticipant {
    user?: User;
    userNick?: string;
    userAvatarDecoration?: AvatarDecorationData | null;
    speaking?: boolean;
    latched?: boolean;
    lastSpoke?: number;
    ringing?: boolean;
    soundsharing?: boolean;
    userVideo?: boolean;
    localVideoDisabled?: boolean;
    streamId?: string | null;
    voiceDb?: number;
    voiceState?: {
        guildId?: string | null;
        channelId?: string | null;
        selfMute?: boolean;
        selfDeaf?: boolean;
        mute?: boolean;
        deaf?: boolean;
        selfVideo?: boolean;
        selfStream?: boolean;
        suppress?: boolean;
    } | null;
    [key: string]: any;
}

interface VoiceStateListEntry {
    user?: User;
    nick?: string;
    member?: { nick?: string | null; } | null;
    voiceState?: {
        guildId?: string | null;
        channelId?: string | null;
        selfMute?: boolean;
        selfDeaf?: boolean;
        mute?: boolean;
        deaf?: boolean;
        selfVideo?: boolean;
        selfStream?: boolean;
        suppress?: boolean;
    } | null;
    [key: string]: any;
}

const participantCache = new WeakMap<VoiceParticipant, {
    key: string;
    value: VoiceParticipant;
}>();

const participantListCache = new WeakMap<readonly VoiceParticipant[], {
    value: VoiceParticipant[];
}>();

const voiceEntryCache = new WeakMap<VoiceStateListEntry, {
    key: string;
    value: VoiceStateListEntry;
}>();

const voiceEntryListCache = new WeakMap<readonly VoiceStateListEntry[], {
    value: VoiceStateListEntry[];
}>();

const voiceStatesMapCache = new WeakMap<Record<string, VoiceStateListEntry[]>, {
    value: Record<string, VoiceStateListEntry[]>;
}>();

const unpatchVoiceStores: Array<() => void> = [];
let getOriginalParticipantsVersion: ((channelId: string) => number) | undefined;
let getOriginalVoiceStateVersion: ((guildId?: string | null) => number) | undefined;

function hasAvatarOverrideForUser(userId: string) {
    const { avatarUrl, flags } = getUserOverride(userId);
    return Boolean(
        avatarUrl
        || getLocalImage(userId, "avatar")
        || hasFlag(flags, OverrideFlags.UseDefaultAvatar)
        || hasFlag(flags, OverrideFlags.DisableServerAvatars)
    );
}

function getVoiceDisplayName(userId: string, channelId?: string | null, fallbackNick?: string | null) {
    const guildId = channelId ? ChannelStore?.getChannel?.(channelId)?.guild_id : undefined;
    const serverNick = guildId ? GuildMemberStore?.getMember?.(guildId, userId)?.nick : undefined;
    const resolved = getName(userId, serverNick);
    if (resolved) {
        return resolved;
    }

    const { flags } = getUserOverride(userId);
    if (guildId && hasFlag(flags, OverrideFlags.DisableNicks)) {
        const user = UserStore?.getUser?.(userId);
        return user?.globalName || user?.username || fallbackNick || undefined;
    }
    return fallbackNick ?? undefined;
}

function getParticipantStateKey(participant: VoiceParticipant, channelId?: string | null) {
    const dataVer = getDataVersion();
    const rtcVer = channelId && getOriginalParticipantsVersion
        ? getOriginalParticipantsVersion(channelId)
        : 0;

    if ("speaking" in participant && participant.user) {
        const vs = participant.voiceState;
        const speakingNow = getLiveSpeaking(participant.user.id, Boolean(participant.speaking));
        return [
            dataVer,
            rtcVer,
            channelId ?? "",
            participant.userNick ?? "",
            participant.speaking ? 1 : 0,
            speakingNow ? 1 : 0,
            participant.latched ? 1 : 0,
            participant.lastSpoke ?? 0,
            participant.ringing ? 1 : 0,
            participant.soundsharing ? 1 : 0,
            participant.userVideo ? 1 : 0,
            participant.localVideoDisabled ? 1 : 0,
            participant.streamId ?? "",
            participant.voiceDb ?? 0,
            vs?.selfMute ? 1 : 0,
            vs?.selfDeaf ? 1 : 0,
            vs?.mute ? 1 : 0,
            vs?.deaf ? 1 : 0,
            vs?.selfVideo ? 1 : 0,
            vs?.selfStream ? 1 : 0
        ].join("|");
    }

    return [
        dataVer,
        rtcVer,
        channelId ?? "",
        "userNick" in participant ? (participant.userNick ?? "") : "",
        "userVideo" in participant && participant.userVideo ? 1 : 0,
        "streamId" in participant ? (participant.streamId ?? "") : ""
    ].join("|");
}

function applyParticipant<T extends VoiceParticipant | null | undefined>(participant: T, channelId?: string | null): T {
    if (!participant || !("user" in participant) || !participant.user) {
        return participant;
    }

    try {
        const userId = participant.user.id;
        const override = getUserOverride(userId);
        const nextNick = getVoiceDisplayName(userId, channelId, participant.userNick);
        const baseDecoration = "userAvatarDecoration" in participant
            ? getDecorationData(override.decoration)
            : undefined;
        const hasNickChange = Boolean(nextNick && nextNick !== participant.userNick);
        const hasDecorationChange = Boolean(baseDecoration);
        const hasAvatarOverride = hasAvatarOverrideForUser(userId);

        if (!hasNickChange && !hasDecorationChange && !hasAvatarOverride) {
            return participant;
        }

        const key = getParticipantStateKey(participant, channelId);
        const cached = participantCache.get(participant);
        if (cached?.key === key) {
            return cached.value as T;
        }

        const liveSpeaking = "speaking" in participant
            ? Boolean(participant.speaking)
            : false;

        const nextDecoration: VoiceDecorationData | undefined = baseDecoration
            ? {
                ...baseDecoration,
                [VOICE_DECORATION_META]: {
                    userId,
                    channelId,
                    speaking: liveSpeaking
                }
            }
            : undefined;

        const next: VoiceParticipant = Object.assign(
            Object.create(Object.getPrototypeOf(participant)),
            participant,
            hasNickChange ? { userNick: nextNick! } : null,
            hasDecorationChange ? { userAvatarDecoration: nextDecoration! } : null
        );
        participantCache.set(participant, { key, value: next });
        return next as T;
    } catch (error) {
        logger.error("Could not apply voice participant override", error);
        return participant;
    }
}

function applyParticipantList<T extends VoiceParticipant>(list: T[], channelId?: string | null): T[] {
    if (!Array.isArray(list) || !list.length) {
        return list;
    }

    try {
        let changed = false;
        const mapped = list.map(item => {
            const next = applyParticipant(item, channelId);
            if (next !== item) {
                changed = true;
            }
            return next;
        });
        if (!changed) {
            return list;
        }

        const cached = participantListCache.get(list);
        if (
            cached
            && cached.value.length === mapped.length
            && mapped.every((item, index) => cached.value[index] === item)
        ) {
            return cached.value as T[];
        }

        participantListCache.set(list, { value: mapped });
        return mapped;
    } catch (error) {
        logger.error("Could not apply voice participant list overrides", error);
        return list;
    }
}

function getVoiceEntryStateKey(entry: VoiceStateListEntry) {
    const dataVer = getDataVersion();
    const vs = entry.voiceState;
    const vsVer = getOriginalVoiceStateVersion
        ? getOriginalVoiceStateVersion(vs?.guildId)
        : 0;
    return [
        dataVer,
        vsVer,
        entry.nick ?? "",
        entry.member?.nick ?? "",
        vs?.channelId ?? "",
        vs?.selfMute ? 1 : 0,
        vs?.selfDeaf ? 1 : 0,
        vs?.mute ? 1 : 0,
        vs?.deaf ? 1 : 0,
        vs?.selfVideo ? 1 : 0,
        vs?.selfStream ? 1 : 0,
        vs?.suppress ? 1 : 0
    ].join("|");
}

function applyVoiceEntry(entry: VoiceStateListEntry): VoiceStateListEntry {
    if (!entry?.user) {
        return entry;
    }

    try {
        const userId = entry.user.id;
        const serverNick = entry.member?.nick ?? entry.nick;
        const nextNick = getName(userId, serverNick);
        const { flags } = getUserOverride(userId);
        const hideNick = hasFlag(flags, OverrideFlags.DisableNicks) && !nextNick;
        const targetNick = hideNick ? undefined : (nextNick ?? entry.nick);
        const hasNickChange = targetNick !== entry.nick;
        const hasAvatarOverride = hasAvatarOverrideForUser(userId);

        if (!hasNickChange && !hasAvatarOverride) {
            return entry;
        }

        const key = getVoiceEntryStateKey(entry);
        const cached = voiceEntryCache.get(entry);
        if (cached?.key === key) {
            return cached.value;
        }

        const next: VoiceStateListEntry = Object.assign(
            Object.create(Object.getPrototypeOf(entry)),
            entry,
            { nick: targetNick }
        );
        voiceEntryCache.set(entry, { key, value: next });
        return next;
    } catch (error) {
        logger.error("Could not apply sorted voice entry override", error);
        return entry;
    }
}

function applyVoiceEntryList(list: VoiceStateListEntry[]): VoiceStateListEntry[] {
    if (!Array.isArray(list) || !list.length) {
        return list;
    }

    try {
        let changed = false;
        const mapped = list.map(entry => {
            const next = applyVoiceEntry(entry);
            if (next !== entry) {
                changed = true;
            }
            return next;
        });
        if (!changed) {
            return list;
        }

        const cached = voiceEntryListCache.get(list);
        if (
            cached
            && cached.value.length === mapped.length
            && mapped.every((entry, index) => cached.value[index] === entry)
        ) {
            return cached.value;
        }

        voiceEntryListCache.set(list, { value: mapped });
        return mapped;
    } catch (error) {
        logger.error("Could not apply sorted voice entry list overrides", error);
        return list;
    }
}

function applyVoiceStatesRecord(states: Record<string, VoiceStateListEntry[]>): Record<string, VoiceStateListEntry[]> {
    if (!states || typeof states !== "object") {
        return states;
    }

    try {
        let changed = false;
        const next: Record<string, VoiceStateListEntry[]> = {};
        const keys = Object.keys(states);
        for (const channelId of keys) {
            const entries = states[channelId];
            const mapped = applyVoiceEntryList(entries);
            if (mapped !== entries) {
                changed = true;
            }
            next[channelId] = mapped;
        }
        if (!changed) {
            return states;
        }

        const cached = voiceStatesMapCache.get(states);
        if (
            cached
            && Object.keys(cached.value).length === keys.length
            && keys.every(channelId => cached.value[channelId] === next[channelId])
        ) {
            return cached.value;
        }

        voiceStatesMapCache.set(states, { value: next });
        return next;
    } catch (error) {
        logger.error("Could not apply sorted voice states map overrides", error);
        return states;
    }
}

function patchStoreMethod<T extends object, K extends keyof T>(
    store: T | undefined,
    method: K,
    wrapper: (original: T[K]) => T[K]
) {
    if (!store || typeof store[method] !== "function") {
        return;
    }

    const original = store[method];
    const bound = (original as (...args: any[]) => any).bind(store) as T[K];
    const hadOwn = Object.prototype.hasOwnProperty.call(store, method);
    store[method] = wrapper(bound);
    unpatchVoiceStores.push(() => {
        if (hadOwn) {
            store[method] = original;
        } else {
            delete store[method];
        }
    });
}

function restoreVoiceStores() {
    getOriginalParticipantsVersion = undefined;
    getOriginalVoiceStateVersion = undefined;
    setRawDirectoryBadgeReaders(undefined, undefined);
    while (unpatchVoiceStores.length) {
        try {
            unpatchVoiceStores.pop()?.();
        } catch (error) {
            logger.error("Could not restore voice store method", error);
        }
    }
}

function getUserDisplayNameStyles(userId: string | undefined, fallback: any) {
    if (!isPluginEnabled("EditSelf") || !userId) {
        return fallback;
    }
    const custom = toDiscordDisplayNameStyles(getUserOverride(userId).displayNameStyles);
    return custom ?? fallback;
}

function getUserPublicFlags(userId: string | undefined, fallback: number | undefined): number {
    const base = typeof fallback === "number" ? fallback : 0;
    if (!isPluginEnabled("EditSelf") || !userId) {
        return base;
    }
    const { badges } = getUserOverride(userId);
    if (!hasCustomBadges(badges)) {
        return base;
    }
    return computePublicFlags(badges?.hideOriginal ? 0 : base, badges);
}

function attachPublicFlagsGetter(user: any): void {
    if (!user || typeof user !== "object" || patchedPublicFlagsUsers.has(user)) {
        return;
    }
    const existing = Object.getOwnPropertyDescriptor(user, "publicFlags");
    if (existing?.get) {
        patchedPublicFlagsUsers.add(user);
        return;
    }
    try {
        user[ORIG_PUBLIC_FLAGS] = user.publicFlags;
        Object.defineProperty(user, "publicFlags", {
            configurable: true,
            enumerable: true,
            get() {
                return getUserPublicFlags(this.id, this[ORIG_PUBLIC_FLAGS]);
            },
            set(value) {
                this[ORIG_PUBLIC_FLAGS] = value;
            }
        });
        patchedPublicFlagsUsers.add(user);
    } catch {
        // Ignore frozen/sealed user records.
    }
}

function getUserPremiumType(userId: string | undefined, fallback: number | null | undefined): number | null | undefined {
    if (!isPluginEnabled("EditSelf") || !userId) {
        return fallback;
    }
    const { badges } = getUserOverride(userId);
    if (hasCustomNitro(badges)) {
        return 2;
    }
    return fallback;
}

function attachPremiumTypeGetter(user: any): void {
    if (!user || typeof user !== "object" || patchedPremiumTypeUsers.has(user)) {
        return;
    }
    const existing = Object.getOwnPropertyDescriptor(user, "premiumType");
    if (existing?.get) {
        patchedPremiumTypeUsers.add(user);
        return;
    }
    try {
        user[ORIG_PREMIUM_TYPE] = user.premiumType;
        Object.defineProperty(user, "premiumType", {
            configurable: true,
            enumerable: true,
            get() {
                return getUserPremiumType(this.id, this[ORIG_PREMIUM_TYPE]);
            },
            set(value) {
                this[ORIG_PREMIUM_TYPE] = value;
            }
        });
        patchedPremiumTypeUsers.add(user);
    } catch {
        // Ignore frozen/sealed user records.
    }
}

function getUserPrimaryGuild(userId: string | undefined, fallback: any) {
    if (!isPluginEnabled("EditSelf") || !userId) {
        return fallback;
    }
    const custom = buildDiscordPrimaryGuild(getUserOverride(userId).clanTag, userId);
    return custom ?? fallback;
}

function attachPrimaryGuildGetter(user: any, initialValue?: any): void {
    if (!user || typeof user !== "object") {
        return;
    }
    if (patchedPrimaryGuildUsers.has(user)) {
        if (arguments.length > 1) {
            user[ORIG_PRIMARY_GUILD] = initialValue;
        }
        return;
    }
    const existing = Object.getOwnPropertyDescriptor(user, "primaryGuild");
    if (existing?.get) {
        patchedPrimaryGuildUsers.add(user);
        if (arguments.length > 1) {
            user[ORIG_PRIMARY_GUILD] = initialValue;
        }
        return;
    }
    const baseValue = arguments.length > 1 ? initialValue : user.primaryGuild;
    try {
        user[ORIG_PRIMARY_GUILD] = baseValue;
        Object.defineProperty(user, "primaryGuild", {
            configurable: true,
            enumerable: true,
            get() {
                return getUserPrimaryGuild(this.id, this[ORIG_PRIMARY_GUILD]);
            },
            set(value) {
                this[ORIG_PRIMARY_GUILD] = value;
            }
        });
        patchedPrimaryGuildUsers.add(user);
    } catch {
        if (arguments.length > 1) {
            try {
                user.primaryGuild = initialValue;
            } catch {
                // Ignore if frozen.
            }
        }
    }
}

const LOCAL_TYPING_TIMEOUT_MS = 6000;
const LOCAL_TYPING_FADEOUT_MS = 220;

const localTypingTimers = new Map<string, ReturnType<typeof setTimeout>>();
const localTypingFadeTimers = new Map<string, ReturnType<typeof setTimeout>>();
const lastDraftByChannel = new Map<string, string>();
const localTypingListeners = new Set<() => void>();
let localTypingVersion = 0;

function notifyLocalTypingChange() {
    localTypingVersion++;
    localTypingListeners.forEach(listener => listener());
    try {
        (TypingStore as any)?.emitChange?.();
    } catch (error) {
        logger.error("Could not emit TypingStore change", error);
    }
}

function subscribeLocalTyping(listener: () => void) {
    localTypingListeners.add(listener);
    return () => {
        localTypingListeners.delete(listener);
    };
}

function getLocalTypingVersion() {
    return localTypingVersion;
}

function clearLocalSelfTyping(channelId?: string, fadeOut = false) {
    if (!channelId) {
        let changed = false;
        for (const timer of localTypingTimers.values()) {
            clearTimeout(timer);
            changed = true;
        }
        localTypingTimers.clear();
        for (const timer of localTypingFadeTimers.values()) {
            clearTimeout(timer);
            changed = true;
        }
        localTypingFadeTimers.clear();
        if (changed) {
            notifyLocalTypingChange();
        }
        return;
    }

    const activeTimer = localTypingTimers.get(channelId);
    if (activeTimer) {
        clearTimeout(activeTimer);
        localTypingTimers.delete(channelId);
    }

    const existingFade = localTypingFadeTimers.get(channelId);
    if (existingFade) {
        clearTimeout(existingFade);
        localTypingFadeTimers.delete(channelId);
    }

    if (fadeOut && activeTimer) {
        const fadeTimer = setTimeout(() => {
            localTypingFadeTimers.delete(channelId);
            notifyLocalTypingChange();
        }, LOCAL_TYPING_FADEOUT_MS);
        localTypingFadeTimers.set(channelId, fadeTimer);
        notifyLocalTypingChange();
    } else if (activeTimer || existingFade) {
        notifyLocalTypingChange();
    }
}

function markLocalSelfTyping(channelId?: string) {
    if (!channelId || channelId === "131" || !isPluginEnabled("EditSelf")) {
        return;
    }
    const currentId = UserStore?.getCurrentUser?.()?.id;
    if (!currentId || !hasCustomTypingIndicator(getUserOverride(currentId).typingIndicator)) {
        clearLocalSelfTyping(channelId, false);
        return;
    }

    let changed = false;

    // Clear timers on any other channels so switching never leaves a stale indicator behind.
    for (const [otherId, timer] of localTypingTimers.entries()) {
        if (otherId !== channelId) {
            clearTimeout(timer);
            localTypingTimers.delete(otherId);
            changed = true;
        }
    }
    for (const [otherId, timer] of localTypingFadeTimers.entries()) {
        clearTimeout(timer);
        localTypingFadeTimers.delete(otherId);
        changed = true;
    }

    const prevTimer = localTypingTimers.get(channelId);
    if (prevTimer) {
        clearTimeout(prevTimer);
    } else {
        changed = true;
    }

    const nextTimer = setTimeout(() => {
        clearLocalSelfTyping(channelId, true);
    }, LOCAL_TYPING_TIMEOUT_MS);
    localTypingTimers.set(channelId, nextTimer);

    if (changed) {
        notifyLocalTypingChange();
    }
}

function isLocalSelfTypingActive(channelId?: string, userId?: string): boolean {
    if (!isPluginEnabled("EditSelf") || !channelId || !userId) {
        return false;
    }
    const currentId = UserStore?.getCurrentUser?.()?.id;
    if (!currentId || userId !== currentId) {
        return false;
    }
    if (!hasCustomTypingIndicator(getUserOverride(userId).typingIndicator)) {
        return false;
    }
    return localTypingTimers.has(channelId) || localTypingFadeTimers.has(channelId);
}

const ChatTypingCustomImage = ErrorBoundary.wrap(function ChatTypingCustomImage({
    userId,
    localSlot,
    imageUrl,
    alt,
    className
}: {
    userId?: string;
    localSlot?: 0 | 1 | 2;
    imageUrl?: string;
    alt?: string;
    className: string;
}) {
    const localKind = localSlot !== undefined ? getTypingImageKind(localSlot) : undefined;
    const localSrc = useLocalImage(localKind ? userId : undefined, localKind ?? "typing0");
    const src = localKind ? localSrc : imageUrl;
    if (!src) {
        return null;
    }
    return (
        <img
            src={src}
            alt={alt || "typing"}
            className={`${className} vc-editSelf-chatTypingImg`}
            draggable={false}
        />
    );
}, { noop: true });

function resolveCallTileBackgroundUrl(
    userId: string | undefined,
    guildId: string | null | undefined,
    override: Partial<UserOverride>,
    localCallBg?: string,
    localBanner?: string
): string | null {
    if (!userId || !hasCustomCallBackground(override.callBackground)) {
        return null;
    }
    const cfg = override.callBackground!;
    const safeCustomUrl = cfg.imageUrl?.trim() && /^https?:\/\//i.test(cfg.imageUrl.trim())
        ? cfg.imageUrl.trim()
        : undefined;
    const safeBannerUrl = override.bannerUrl?.trim() && /^https?:\/\//i.test(override.bannerUrl.trim())
        ? override.bannerUrl.trim()
        : undefined;

    if (cfg.useProfileBanner) {
        if (localBanner) return localBanner;
        if (safeBannerUrl) return safeBannerUrl;
        try {
            const nativeBanner = DisplayProfileUtils?.getDisplayProfile?.(userId, guildId ?? undefined)?.getBannerURL?.({
                canAnimate: true,
                size: 1024
            });
            if (nativeBanner) return nativeBanner;
        } catch {
            // Ignore if DisplayProfileUtils is not ready yet.
        }
        return localCallBg ?? safeCustomUrl ?? null;
    }

    return localCallBg ?? safeCustomUrl ?? null;
}

const CallTileContentWrapper = ErrorBoundary.wrap(function CallTileContentWrapper({
    userId,
    guildId,
    children
}: {
    userId?: string;
    guildId?: string | null;
    children: React.ReactNode;
}) {
    const override = useUserOverride(userId);
    const localCallBg = useLocalImage(userId, "callBg");
    const localBanner = useLocalImage(userId, "banner");
    const profileBannerKey = useStateFromStores(
        [UserProfileStore],
        () => {
            if (!userId || !override.callBackground?.enabled || !override.callBackground.useProfileBanner) {
                return null;
            }
            const up = UserProfileStore?.getUserProfile?.(userId);
            const gp = guildId ? UserProfileStore?.getGuildMemberProfile?.(userId, guildId) : null;
            return `${gp?.banner ?? ""}|${up?.banner ?? ""}`;
        },
        [userId, guildId, override.callBackground?.enabled, override.callBackground?.useProfileBanner]
    );

    const bgUrl = useMemo(
        () => resolveCallTileBackgroundUrl(userId, guildId, override, localCallBg, localBanner),
        [userId, guildId, override, localCallBg, localBanner, profileBannerKey]
    );

    if (!bgUrl || !override.callBackground) {
        return <>{children}</>;
    }

    const dim = Math.max(0, Math.min(85, override.callBackground.dim ?? 35));
    const blur = Math.max(0, Math.min(16, override.callBackground.blur ?? 0));
    const safeCssUrl = bgUrl.replace(/["\\]/g, "\\$&");

    return (
        <>
            <div className="vc-editSelf-callTileBgLayer" aria-hidden="true">
                <div
                    className="vc-editSelf-callTileBgImg"
                    style={{
                        backgroundImage: `url("${safeCssUrl}")`,
                        filter: blur > 0 ? `blur(${blur}px)` : undefined,
                        inset: blur > 0 ? `${-blur * 2}px` : "0"
                    }}
                />
                {dim > 0 && (
                    <div
                        className="vc-editSelf-callTileBgDim"
                        style={{ opacity: dim / 100 }}
                    />
                )}
            </div>
            {children}
        </>
    );
}, { fallback: ({ wrappedProps }) => wrappedProps.children });

function getUserTypingIndicatorStyle(userId: string | undefined, fallback: any) {
    if (!isPluginEnabled("EditSelf") || !userId) {
        return fallback;
    }
    const custom = buildDiscordTypingConfig(getUserOverride(userId).typingIndicator, userId);
    return custom ?? fallback;
}

function attachTypingIndicatorStyleGetter(user: any, initialValue?: any): void {
    if (!user || typeof user !== "object") {
        return;
    }
    if (patchedTypingStyleUsers.has(user)) {
        if (arguments.length > 1) {
            user[ORIG_TYPING_INDICATOR_STYLE] = initialValue;
        }
        return;
    }
    const existing = Object.getOwnPropertyDescriptor(user, "typingIndicatorStyle");
    if (existing?.get) {
        patchedTypingStyleUsers.add(user);
        if (arguments.length > 1) {
            user[ORIG_TYPING_INDICATOR_STYLE] = initialValue;
        }
        return;
    }
    const baseValue = arguments.length > 1 ? initialValue : user.typingIndicatorStyle;
    try {
        user[ORIG_TYPING_INDICATOR_STYLE] = baseValue;
        Object.defineProperty(user, "typingIndicatorStyle", {
            configurable: true,
            enumerable: true,
            get() {
                return getUserTypingIndicatorStyle(this.id, this[ORIG_TYPING_INDICATOR_STYLE]);
            },
            set(value) {
                this[ORIG_TYPING_INDICATOR_STYLE] = value;
            }
        });
        patchedTypingStyleUsers.add(user);
    } catch {
        if (arguments.length > 1) {
            try {
                user.typingIndicatorStyle = initialValue;
            } catch {
                // Ignore if frozen.
            }
        }
    }
}

function attachDisplayNameStylesGetter(user: any, initialValue?: any): boolean {
    if (!user || typeof user !== "object") {
        return false;
    }
    attachPublicFlagsGetter(user);
    attachPremiumTypeGetter(user);
    attachPrimaryGuildGetter(user);
    attachTypingIndicatorStyleGetter(user);
    if (patchedDisplayNameUsers.has(user)) {
        if (arguments.length > 1) {
            user[ORIG_DISPLAY_NAME_STYLES] = initialValue;
        }
        return true;
    }
    const existing = Object.getOwnPropertyDescriptor(user, "displayNameStyles");
    if (existing?.get) {
        patchedDisplayNameUsers.add(user);
        if (arguments.length > 1) {
            user[ORIG_DISPLAY_NAME_STYLES] = initialValue;
        }
        return true;
    }
    const baseValue = arguments.length > 1 ? initialValue : user.displayNameStyles;
    try {
        user[ORIG_DISPLAY_NAME_STYLES] = baseValue;
        Object.defineProperty(user, "displayNameStyles", {
            configurable: true,
            enumerable: true,
            get() {
                return getUserDisplayNameStyles(this.id, this[ORIG_DISPLAY_NAME_STYLES]);
            },
            set(value) {
                this[ORIG_DISPLAY_NAME_STYLES] = value;
            }
        });
        patchedDisplayNameUsers.add(user);
        return true;
    } catch (error) {
        logger.error("Could not attach displayNameStyles getter", error);
        if (arguments.length > 1) {
            try {
                user.displayNameStyles = initialValue;
            } catch {
                // Ignore if frozen.
            }
        }
        return false;
    }
}

function applyUserDisplayNameStyles<T extends User | undefined | null>(user: T): T {
    if (!user || typeof user !== "object") {
        return user;
    }
    if (attachDisplayNameStylesGetter(user)) {
        return user;
    }

    const custom = toDiscordDisplayNameStyles(getUserOverride(user.id).displayNameStyles);
    if (!custom) {
        return user;
    }

    const version = getDataVersion();
    const cached = userDisplayNameFallbackCache.get(user);
    if (cached?.version === version) {
        return cached.value as T;
    }

    try {
        const next = Object.assign(
            Object.create(Object.getPrototypeOf(user)),
            user
        );
        Object.defineProperty(next, "displayNameStyles", {
            value: custom,
            configurable: true,
            enumerable: true,
            writable: true
        });
        userDisplayNameFallbackCache.set(user, { version, value: next });
        return next as T;
    } catch {
        return user;
    }
}

function applyGuildMemberDisplayNameStyles<T extends Record<string, any> | undefined | null>(
    member: T,
    userId?: string
): T {
    if (!member || typeof member !== "object") {
        return member;
    }
    const targetUserId = userId ?? member.userId;
    if (!targetUserId) {
        return member;
    }

    const custom = toDiscordDisplayNameStyles(getUserOverride(targetUserId).displayNameStyles);
    if (!custom || member.displayNameStyles === custom) {
        return member;
    }

    const version = getDataVersion();
    const cached = memberDisplayNameCache.get(member);
    if (cached?.version === version) {
        return cached.value as T;
    }

    try {
        const next = Object.assign(
            Object.create(Object.getPrototypeOf(member)),
            member
        );
        Object.defineProperty(next, "displayNameStyles", {
            value: custom,
            configurable: true,
            enumerable: true,
            writable: true
        });
        memberDisplayNameCache.set(member, { version, value: next });
        return next as T;
    } catch {
        return member;
    }
}

function patchExistingUsersDisplayNameStyles() {
    try {
        const current = UserStore?.getCurrentUser?.();
        if (current) {
            attachDisplayNameStylesGetter(current);
        }
        const users = UserStore?.getUsers?.();
        if (users) {
            for (const user of Object.values(users)) {
                if (user) {
                    attachDisplayNameStylesGetter(user);
                }
            }
        }
    } catch (error) {
        logger.error("Could not patch existing users displayNameStyles", error);
    }
}

function buildDiscordProfileFrame(rawFrame?: CosmeticOverride | string) {
    const frame = getCosmeticOverride(rawFrame);
    if (!frame?.skuId) {
        return undefined;
    }
    return {
        skuId: frame.skuId,
        sku_id: frame.skuId,
        type: CosmeticType.ProfileFrame,
        expiresAt: undefined
    };
}

function upsertProfileCollectibles(
    existing: unknown,
    frame: ReturnType<typeof buildDiscordProfileFrame>,
    effect: CosmeticOverride | undefined
) {
    const list = Array.isArray(existing) ? [...existing] : [];
    if (frame) {
        const idx = list.findIndex(item => item && Number(item.type) === CosmeticType.ProfileFrame);
        if (idx >= 0) list[idx] = frame;
        else list.push(frame);
    }
    if (effect?.skuId) {
        const effectEntry = {
            ...effect,
            type: CosmeticType.ProfileEffect,
            sku_id: effect.skuId,
            expiresAt: null,
            expires_at: null
        };
        const idx = list.findIndex(item => item && Number(item.type) === CosmeticType.ProfileEffect);
        if (idx >= 0) list[idx] = effectEntry;
        else list.push(effectEntry);
    }
    return list;
}

function preloadSavedProfileFrames() {
    try {
        const users = settings.pluginName ? settings.plain?.users : undefined;
        if (users) {
            for (const override of Object.values(users)) {
                if (override?.profileFrame) {
                    void ensureProfileFrameLoaded(override.profileFrame);
                }
            }
        }
        const currentId = UserStore?.getCurrentUser?.()?.id;
        if (currentId) {
            const currentOverride = getUserOverride(currentId);
            if (currentOverride?.profileFrame) {
                void ensureProfileFrameLoaded(currentOverride.profileFrame);
            }
        }
    } catch (error) {
        logger.error("Could not preload saved profile frames", error);
    }
}

function applyRawUserProfile<T extends Record<string, any> | null | undefined>(
    profile: T,
    userId?: string,
    isGuildProfile = false
): T {
    if (!profile || typeof profile !== "object") {
        return profile;
    }
    const targetUserId = userId ?? profile.userId;
    if (!targetUserId) {
        return profile;
    }

    try {
        const override = getUserOverride(targetUserId);
        const frame = buildDiscordProfileFrame(override.profileFrame);
        const effect = getCosmeticOverride(override.profileEffect);
        const customTheme = hasCustomProfileTheme(override.profileTheme)
            ? ([override.profileTheme!.primaryColor, override.profileTheme!.accentColor] as [number, number])
            : undefined;
        const customBadges = hasCustomBadges(override.badges);
        const customNitro = hasCustomNitro(override.badges);

        if (!frame && !effect && !customTheme && !customBadges) {
            return profile;
        }

        const version = getDataVersion();
        const cached = rawProfileCache.get(profile);
        if (cached?.version === version && cached.isGuild === isGuildProfile) {
            return cached.value as T;
        }

        const next = Object.assign(
            Object.create(Object.getPrototypeOf(profile)),
            profile
        );
        if (effect) {
            Object.defineProperty(next, "profileEffect", {
                value: effect,
                configurable: true,
                enumerable: true,
                writable: true
            });
        }
        if (frame) {
            Object.defineProperty(next, "profileFrame", {
                value: frame,
                configurable: true,
                enumerable: true,
                writable: true
            });
        }
        if (Array.isArray(profile.collectibles) || frame) {
            Object.defineProperty(next, "collectibles", {
                value: upsertProfileCollectibles(profile.collectibles, frame, effect),
                configurable: true,
                enumerable: true,
                writable: true
            });
        }
        if (customTheme) {
            Object.defineProperty(next, "themeColors", {
                value: customTheme,
                configurable: true,
                enumerable: true,
                writable: true
            });
        }
        if (customBadges) {
            if (!isGuildProfile) {
                Object.defineProperty(next, "badges", {
                    value: mergeProfileBadges(profile.badges, override.badges, targetUserId),
                    configurable: true,
                    enumerable: true,
                    writable: true
                });
                if (customNitro) {
                    const nitroSince = getNitroSinceIso(override.badges);
                    Object.defineProperty(next, "premiumType", {
                        value: 2,
                        configurable: true,
                        enumerable: true,
                        writable: true
                    });
                    if (nitroSince) {
                        Object.defineProperty(next, "premiumSince", {
                            value: nitroSince,
                            configurable: true,
                            enumerable: true,
                            writable: true
                        });
                    }
                }
                const boostSince = getBoostSinceIso(override.badges);
                if (boostSince) {
                    Object.defineProperty(next, "premiumGuildSince", {
                        value: boostSince,
                        configurable: true,
                        enumerable: true,
                        writable: true
                    });
                }
            } else if (override.badges?.hideOriginal) {
                Object.defineProperty(next, "badges", {
                    value: [],
                    configurable: true,
                    enumerable: true,
                    writable: true
                });
            }
        }

        rawProfileCache.set(profile, { version, isGuild: isGuildProfile, value: next });
        return next as T;
    } catch (error) {
        logger.error("Could not apply raw user profile override", error);
        return profile;
    }
}

function applyDirectoryBadgesForUser(userId: string | undefined, original: any[] | undefined): any[] {
    const list = Array.isArray(original) ? original : [];
    const targetUserId = userId ?? UserStore?.getCurrentUser?.()?.id;
    if (!isPluginEnabled("EditSelf") || !targetUserId) {
        return list;
    }

    const { badges } = getUserOverride(targetUserId);
    if (!hasCustomBadges(badges)) {
        return list;
    }

    const version = getDataVersion();
    if (original && typeof original === "object") {
        const byUser = directoryBadgesCache.get(original);
        const cached = byUser?.get(targetUserId);
        if (cached?.version === version) {
            return cached.value;
        }
    } else {
        const cached = directoryBadgesFallbackCache.get(targetUserId);
        if (cached?.version === version) {
            return cached.value;
        }
    }

    const merged = mergeDirectoryBadges(list, badges, targetUserId);
    if (original && typeof original === "object") {
        let byUser = directoryBadgesCache.get(original);
        if (!byUser) {
            byUser = new Map();
            directoryBadgesCache.set(original, byUser);
        }
        byUser.set(targetUserId, { version, value: merged });
    } else {
        directoryBadgesFallbackCache.set(targetUserId, { version, value: merged });
    }
    return merged;
}

function applyActivitiesForUser(userId: string | undefined, original: any[] | undefined): any[] {
    const list = Array.isArray(original) ? original : [];
    if (!isPluginEnabled("EditSelf") || !userId) {
        return list;
    }

    const override = getUserOverride(userId);
    if (!hasCustomActivity(override.activity)) {
        return list;
    }

    const version = getDataVersion();
    if (original && typeof original === "object") {
        const byUser = presenceActivitiesCache.get(original);
        const cached = byUser?.get(userId);
        if (cached?.version === version) {
            return cached.value;
        }
    } else {
        const cached = presenceFallbackActivitiesCache.get(userId);
        if (cached?.version === version) {
            return cached.value;
        }
    }

    const customActivity = buildLocalActivity(userId, override.activity);
    if (!customActivity) {
        return list;
    }

    const filtered = list.filter(item => item && item.id !== LOCAL_ACTIVITY_ID);
    const customStatusIndex = filtered.findIndex(item => item?.type === 4);
    const merged = customStatusIndex >= 0
        ? [
            ...filtered.slice(0, customStatusIndex + 1),
            customActivity,
            ...filtered.slice(customStatusIndex + 1)
        ]
        : [customActivity, ...filtered];

    if (original && typeof original === "object") {
        let byUser = presenceActivitiesCache.get(original);
        if (!byUser) {
            byUser = new Map();
            presenceActivitiesCache.set(original, byUser);
        }
        byUser.set(userId, { version, value: merged });
    } else {
        presenceFallbackActivitiesCache.set(userId, { version, value: merged });
    }

    return merged;
}

function getPrimaryActivityWithCustom(userId: string | undefined, fallback: any) {
    if (!isPluginEnabled("EditSelf") || !userId) {
        return fallback;
    }
    const override = getUserOverride(userId);
    if (!hasCustomActivity(override.activity)) {
        return fallback;
    }
    return buildLocalActivity(userId, override.activity) ?? fallback;
}

function patchVoiceStores() {
    restoreVoiceStores();

    patchStoreMethod(ShopStore, "getProduct", original => skuId => {
        if (!isPluginEnabled("EditSelf") || !skuId) {
            return original(skuId);
        }
        const overrides = (settings.pluginName ? settings.plain?.users : undefined) ?? {};
        const currentId = UserStore?.getCurrentUser?.()?.id;
        const combined = currentId
            ? { ...overrides, [currentId]: getUserOverride(currentId) }
            : overrides;
        return resolveFrameProductForStore(skuId, original, combined);
    });

    patchStoreMethod(UserStore, "getCurrentUser", original => () =>
        applyUserDisplayNameStyles(original())
    );
    patchStoreMethod(UserStore, "getUser", original => userId =>
        applyUserDisplayNameStyles(original(userId))
    );
    patchStoreMethod(GuildMemberStore, "getMember", original => (guildId, userId) =>
        applyGuildMemberDisplayNameStyles(original(guildId, userId), userId)
    );

    patchStoreMethod(UserProfileStore, "getUserProfile", original => userId =>
        applyRawUserProfile(original(userId), userId, false)
    );
    patchStoreMethod(UserProfileStore, "getGuildMemberProfile", original => (userId, guildId) =>
        applyRawUserProfile(original(userId, guildId), userId, true)
    );

    patchStoreMethod(TypingStore as any, "getCustomTypingIndicatorConfig", (original: any) => (userId: string) => {
        if (isPluginEnabled("EditSelf") && userId) {
            const custom = buildDiscordTypingConfig(getUserOverride(userId).typingIndicator, userId);
            if (custom) {
                return custom;
            }
        }
        return original(userId);
    });

    let rawDirGetBadges: ((userId?: string) => any[]) | undefined;
    let rawDirGetBadgeById: ((badgeId: unknown, userId?: string) => any) | undefined;

    patchStoreMethod(BadgeDirectoryStore, "getBadges", original => {
        rawDirGetBadges = original;
        return userId => applyDirectoryBadgesForUser(userId, original(userId));
    });
    patchStoreMethod(BadgeDirectoryStore, "getBadgeById", original => {
        rawDirGetBadgeById = original;
        return (badgeId, userId) => {
            const targetUserId = userId ?? UserStore?.getCurrentUser?.()?.id;
            const res = original(badgeId, userId);
            if (!isPluginEnabled("EditSelf") || !targetUserId) {
                return res;
            }
            const { badges } = getUserOverride(targetUserId);
            return resolveDirectoryBadgeById(badgeId, res, badges, targetUserId);
        };
    });
    setRawDirectoryBadgeReaders(rawDirGetBadges, rawDirGetBadgeById);

    patchStoreMethod(PresenceStore, "getActivities", original => (userId, guildId) =>
        applyActivitiesForUser(userId, original(userId, guildId))
    );
    patchStoreMethod(PresenceStore, "getUnfilteredActivities", original => (userId, guildId) =>
        applyActivitiesForUser(userId, original(userId, guildId))
    );
    patchStoreMethod(PresenceStore, "getPrimaryActivity", original => (userId, guildId) =>
        getPrimaryActivityWithCustom(userId, original(userId, guildId))
    );
    patchStoreMethod(PresenceStore, "findActivity", original => (userId, predicate, guildId) => {
        const res = original(userId, predicate, guildId);
        if (res || !userId || typeof predicate !== "function") {
            return res;
        }
        const override = getUserOverride(userId);
        if (!hasCustomActivity(override.activity)) {
            return res;
        }
        const custom = buildLocalActivity(userId, override.activity);
        return custom && predicate(custom) ? custom : res;
    });
    patchStoreMethod(PresenceStore, "getApplicationActivity", original => (userId, appId, guildId) => {
        if (appId === LOCAL_ACTIVITY_APP_ID && userId) {
            const override = getUserOverride(userId);
            if (hasCustomActivity(override.activity)) {
                return buildLocalActivity(userId, override.activity);
            }
        }
        return original(userId, appId, guildId);
    });

    patchStoreMethod(SelfPresenceStore, "getActivities", original => filtered =>
        applyActivitiesForUser(UserStore?.getCurrentUser?.()?.id, original(filtered))
    );
    patchStoreMethod(SelfPresenceStore, "getUnfilteredActivities", original => filtered =>
        applyActivitiesForUser(UserStore?.getCurrentUser?.()?.id, original(filtered))
    );
    patchStoreMethod(SelfPresenceStore, "getPrimaryActivity", original => filtered =>
        getPrimaryActivityWithCustom(UserStore?.getCurrentUser?.()?.id, original(filtered))
    );
    patchStoreMethod(SelfPresenceStore, "findActivity", original => (predicate, filtered) => {
        const res = original(predicate, filtered);
        const currentId = UserStore?.getCurrentUser?.()?.id;
        if (res || !currentId || typeof predicate !== "function") {
            return res;
        }
        const override = getUserOverride(currentId);
        if (!hasCustomActivity(override.activity)) {
            return res;
        }
        const custom = buildLocalActivity(currentId, override.activity);
        return custom && predicate(custom) ? custom : res;
    });
    patchStoreMethod(SelfPresenceStore, "getApplicationActivity", original => (appId, filtered) => {
        const currentId = UserStore?.getCurrentUser?.()?.id;
        if (appId === LOCAL_ACTIVITY_APP_ID && currentId) {
            const override = getUserOverride(currentId);
            if (hasCustomActivity(override.activity)) {
                return buildLocalActivity(currentId, override.activity);
            }
        }
        return original(appId, filtered);
    });

    patchStoreMethod(ChannelRTCStore, "getParticipants", original => channelId =>
        applyParticipantList(original(channelId), channelId)
    );
    patchStoreMethod(ChannelRTCStore, "getFilteredParticipants", original => channelId =>
        applyParticipantList(original(channelId), channelId)
    );
    patchStoreMethod(ChannelRTCStore, "getSpeakingParticipants", original => channelId =>
        applyParticipantList(original(channelId), channelId)
    );
    patchStoreMethod(ChannelRTCStore, "getVideoParticipants", original => channelId =>
        applyParticipantList(original(channelId), channelId)
    );
    patchStoreMethod(ChannelRTCStore, "getStreamParticipants", original => channelId =>
        applyParticipantList(original(channelId), channelId)
    );
    patchStoreMethod(ChannelRTCStore as any, "getStageSpeakerParticipants", (original: any) => (channelId: string) =>
        applyParticipantList(original(channelId), channelId)
    );
    patchStoreMethod(ChannelRTCStore, "getParticipant", original => (channelId, participantId) =>
        applyParticipant(original(channelId, participantId), channelId)
    );
    patchStoreMethod(ChannelRTCStore, "getSelectedParticipant", original => channelId =>
        applyParticipant(original(channelId), channelId)
    );
    patchStoreMethod(ChannelRTCStore, "getParticipantsVersion", original => {
        getOriginalParticipantsVersion = original;
        return channelId => original(channelId) + getDataVersion();
    });

    patchStoreMethod(SortedVoiceStateStore, "getVoiceStatesForChannel", original => channel =>
        applyVoiceEntryList(original(channel))
    );
    patchStoreMethod(SortedVoiceStateStore, "getVoiceStatesForChannelAlt", original => (channelId, guildId) =>
        applyVoiceEntryList(original(channelId, guildId))
    );
    patchStoreMethod(SortedVoiceStateStore, "getVoiceStates", original => guildId =>
        applyVoiceStatesRecord(original(guildId))
    );
    patchStoreMethod(SortedVoiceStateStore, "getVoiceStateVersion", original => {
        getOriginalVoiceStateVersion = original;
        return guildId => original(guildId) + getDataVersion();
    });
}

export default definePlugin({
    name: "EditSelf",
    description: "Customize how you (and other users) appear locally in your Discord client.",
    authors: [Devs.Ven],
    tags: ["Appearance", "Customisation"],

    settings,
    settingsAboutComponent: ErrorBoundary.wrap(SettingsAbout, { noop: false }),
    startAt: StartAt.Init,
    async start() {
        const loadTask = Promise.all([loadUserOverrides(), loadPresets(), loadImages()]);
        await onceReady;
        patchVoiceStores();
        patchExistingUsersDisplayNameStyles();
        startShopIntegration();
        await loadTask;
        patchExistingUsersDisplayNameStyles();
        preloadSavedProfileFrames();
        const currentId = UserStore?.getCurrentUser?.()?.id;
        if (currentId && (getUserOverride(currentId).badges?.voidLevel ?? 0) >= 1) {
            void ensureVoidBadgeCatalogLoaded(currentId);
        }
        refreshDiscordUI();
    },

    stop() {
        clearLocalSelfTyping(undefined, false);
        lastDraftByChannel.clear();
        stopShopIntegration();
        restoreVoiceStores();
        refreshDiscordUI();
    },

    flux: {
        CONNECTION_OPEN() {
            clearLocalSelfTyping(undefined, false);
            lastDraftByChannel.clear();
            void Promise.all([loadUserOverrides(), loadPresets(), loadImages()]).then(() => {
                patchVoiceStores();
                patchExistingUsersDisplayNameStyles();
                preloadSavedProfileFrames();
                const currentId = UserStore?.getCurrentUser?.()?.id;
                if (currentId && (getUserOverride(currentId).badges?.voidLevel ?? 0) >= 1) {
                    void ensureVoidBadgeCatalogLoaded(currentId);
                }
                refreshDiscordUI();
            });
        },
        LOGOUT() {
            clearLocalSelfTyping(undefined, false);
            lastDraftByChannel.clear();
        },
        CHANNEL_SELECT({ channelId }: { channelId?: string | null; }) {
            clearLocalSelfTyping(undefined, false);
            if (channelId) {
                try {
                    const existingDraft = DraftStore?.getDraft?.(channelId, 0) ?? "";
                    lastDraftByChannel.set(channelId, typeof existingDraft === "string" ? existingDraft : "");
                } catch {
                    lastDraftByChannel.set(channelId, "");
                }
            }
        },
        TYPING_START_LOCAL({ channelId }: { channelId?: string; }) {
            markLocalSelfTyping(channelId);
        },
        TYPING_STOP_LOCAL({ channelId }: { channelId?: string; }) {
            clearLocalSelfTyping(channelId, true);
        },
        DRAFT_CHANGE({ channelId, draft, draftType }: { channelId?: string; draft?: string; draftType?: number; }) {
            if (!channelId || (draftType != null && draftType !== 0) || typeof draft !== "string") {
                return;
            }
            const prev = lastDraftByChannel.get(channelId) ?? "";
            lastDraftByChannel.set(channelId, draft);

            if (draft.trim().length === 0) {
                clearLocalSelfTyping(channelId, true);
                return;
            }
            if (draft !== prev && !draft.startsWith("/")) {
                markLocalSelfTyping(channelId);
            }
        },
        DRAFT_CLEAR({ channelId, draftType }: { channelId?: string; draftType?: number; }) {
            if (!channelId || (draftType != null && draftType !== 0)) {
                return;
            }
            lastDraftByChannel.set(channelId, "");
            clearLocalSelfTyping(channelId, false);
        },
        MESSAGE_CREATE({ channelId, message }: { channelId?: string; message?: { author?: { id?: string; }; }; }) {
            const currentId = UserStore?.getCurrentUser?.()?.id;
            if (channelId && currentId && message?.author?.id === currentId) {
                lastDraftByChannel.set(channelId, "");
                clearLocalSelfTyping(channelId, false);
            }
        },
        CURRENT_USER_UPDATE() {
            patchExistingUsersDisplayNameStyles();
        },
        USER_UPDATE({ user }: { user?: { id?: string; }; }) {
            if (user?.id) {
                const cached = UserStore?.getUser?.(user.id);
                if (cached) {
                    attachDisplayNameStylesGetter(cached);
                }
            }
        }
    },

    contextMenus: {
        "user-context": addEditUser,
        "user-profile-overflow-menu": addEditUser,
        "user-profile-actions": addEditUser,
        "avatar-edit-context": addEditSelfFromAvatarContext,
        "vc-ap-server-profile": addEditSelf
    },

    patches: [
        {
            find: "getUserTag:",
            replacement: [
                {
                    match: /(?<=function \i\((\i)\)\{)(?=return \i\(\1\.global_name\))/,
                    replace: "const vcEditSelfName=$self.getUsername($1?.id);if(vcEditSelfName)return vcEditSelfName;"
                },
                {
                    match: /(?<=function \i\((\i)\)\{)(?=if\(null!=\1\)if\(\i\(\1\.globalName\)\))/,
                    replace: "const vcEditSelfName=$self.getUsername($1?.id);if(vcEditSelfName)return vcEditSelfName;"
                },
                {
                    match: /(?<=hidePersonalInformation\);)if\(null==(\i)\)return;let (\i)=(\i\(\1\))/,
                    replace: "const vcEditSelfName=$self.useUsername($1?.id);if(null==$1)return;let $2=vcEditSelfName??$3"
                }
            ]
        },
        {
            find: '"GuildMemberStore"',
            replacement: {
                match: /(?<=getNick\(\i,(\i)\)\{.{0,150})return null!=\i\?(\i)\.nick:null/,
                replace: "return $self.getName($1,$2?.nick)??null"
            }
        },
        {
            find: '"Result cannot be null because the message is not null"',
            replacement: {
                match: /(?<=\bnick:)(\i\.nick)\b/,
                replace: "$self.getName(arguments[0]?.user?.id,$1)"
            }
        },
        {
            find: '"data-username-has-gradient"',
            replacement: [
                {
                    match: /(?<=function \i\((\i)\)\{)(?=let\{author:\i,message:\i,channel:\i,userOverride:)/,
                    replace: "$1=$self.useMessageNameProps($1);"
                },
                {
                    match: /style:(.{1,120}?)(?=,onClick:\i,onContextMenu:\i,children:)/,
                    replace: "style:$self.wrapMessageNameStyle(arguments[0],($1))",
                    noWarn: true
                },
                {
                    match: /(onClick:\i,onContextMenu:\i,children:)(.{1,350}?)(?=,"data-text":)/,
                    replace: "$1$self.wrapMessageName(arguments[0],($2))",
                    noWarn: true
                }
            ]
        },
        {
            find: ".MEMBER_LIST_ITEM_AVATAR_DECORATION_PADDING)",
            replacement: [
                {
                    match: /name:(\i)\?\?(\i)(?=,(?:quest|colorStrings):)/g,
                    replace: "name:$self.getName(arguments[0]?.user?.id,$1)??$2"
                },
                {
                    match: /(?<=children:\[)(\i\?.{0,80}?userName:.{0,200}?\}\)):(.{0,50}?roleName:[^}]*?animateRoleGradient:\i\}\))/,
                    replace: "$self.MemberName({member:arguments[0],styledName:$1:null,roleName:$2})"
                }
            ]
        },
        {
            find: "this.guildMemberAvatars[",
            replacement: [
                {
                    match: /this\.guildMemberAvatars\[\i\](?=.{0,150}?\.getGuildMemberAvatarURLSimple)/g,
                    replace: "($self.shouldUseGuildAvatar(this.id)?$&:null)"
                },
                {
                    match: /this\.displayNameStyles=(.{1,200}?)(?=,this\.|;|\})/,
                    replace: "$self.initDisplayNameStyles(this,$1)",
                    noWarn: true
                },
                {
                    match: /this\.primaryGuild=(.{1,160}?)(?=,this\.|;|\})/,
                    replace: "$self.initPrimaryGuild(this,$1)",
                    noWarn: true
                },
                {
                    match: /this\.typingIndicatorStyle=(.{1,160}?)(?=,this\.|;|\})/,
                    replace: "$self.initTypingIndicatorStyle(this,$1)",
                    noWarn: true
                }
            ]
        },
        {
            find: '"2026-12-custom-typing-indicator-desktop"',
            all: true,
            noWarn: true,
            replacement: {
                match: /DQ:function\((\i)\)\{return \i\.useConfig\(\{location:\1\}\)\.canView\},GZ:function\((\i)\)\{return \i\.useConfig\(\{location:\2\}\)\.canSet\}/,
                replace: "DQ:function($1){return!0},GZ:function($2){return!0}"
            }
        },
        {
            find: "ProductCatalog.tsx",
            noWarn: true,
            replacement: {
                match: /function (\i)\((\i)\)\{return (\i)\((\i\.\i\.CUSTOM_TYPING_INDICATOR),\2\)\}/,
                replace: "function $1($2){return $self.canUseCustomTypingIndicator($2)||$3($4,$2)}"
            }
        },
        {
            find: '"2026-11-cti-new-presets"',
            noWarn: true,
            replacement: [
                {
                    match: /name:"2026-11-cti-new-presets",defaultConfig:\{enabled:!1\}/,
                    replace: 'name:"2026-11-cti-new-presets",defaultConfig:{enabled:!0}'
                },
                {
                    match: /\{body:(\i)\}=await (\i)\.Bo\.patch\(\{url:(\i)\.Rsh\.ME,body:\{typing_indicator_style:null!=(\i)\?\(0,(\i)\.El\)\(\4\):null\},headers:\{authorization:(\i)\},failImmediatelyWhenRateLimited:!0,rejectWithError:\(0,\2\.fT\)\(\)\}\)/,
                    replace: "{body:$1}=await $self.saveNativeTypingIndicator($4,$5.El,()=>$2.Bo.patch({url:$3.Rsh.ME,body:{typing_indicator_style:null!=$4?(0,$5.El)($4):null},headers:{authorization:$6},failImmediatelyWhenRateLimited:!0,rejectWithError:(0,$2.fT)()}))"
                }
            ]
        },
        {
            find: "this.handleDismissInviteEducation",
            noWarn: true,
            replacement: [
                {
                    match: /(\i\(\)\(\i\)\.keys\(\)\.filter\(\i=>\i!==(\i)\?\.id\)\.reject\(.{0,180}?\.map\(\i=>(\i\.\i)\.getName\((\i)\.guild_id,\4\.id,\i\)\)\.value\(\))/,
                    replace: "$self.appendLocalSelfTypingName($4,$2,$3,$1)"
                },
                {
                    match: /className:(\i)\(\)\((\i\.\i),(\{"stop-animation":!\i,\[\i\.\i\]:\i\}),(\i)\),"data-mtctest-ignore":"true"/,
                    replace: 'className:$1()($2,$3,$4,$self.getLocalTypingBarClass(arguments[0]?.channel?.id,arguments[0]?.typingUsers?.length)),"data-mtctest-ignore":"true"'
                },
                {
                    match: /1===(\i)\.length\?null!=(\i)\?(\i)\.intl\.format\(\(0,(\i)\.wS\)\(\2\.typingSuggestion\),\{name:(\i)\}\)/,
                    replace: "1===$1.length?null!=$2?($self.formatCustomTypingText($2,$5)??$3.intl.format((0,$4.wS)($2.typingSuggestion),{name:$5}))"
                },
                {
                    match: /null!=(\i)&&\(0,(\i)\.zM\)\(\1\.emojis\)\?\(0,(\i)\.jsx\)\((\i)\.A,\{config:\1,className:(\i)\.n6\}\)/,
                    replace: "null!=$1&&((0,$2.zM)($1.emojis)||$self.hasCustomTypingEmojis($1))?(0,$3.jsx)($4.A,{config:$1,className:$5.n6})"
                },
                {
                    match: /return\(0,(\i)\.z7\)\((\i),(\i),(\i),(\i)\)/,
                    replace: "return $2?.editSelfOverride?$2:(0,$1.z7)($2,$3,$4,$5)"
                },
                {
                    match: /(?<=function \i\((\i)\)\{)(?=let \i,\i,\i,\i,\i,\i,\i,\i,\{channel:\i,isThreadCreation:\i=!1,\.\.\.\i\}=\1,)/,
                    replace: "$self.useTypingSync();"
                }
            ]
        },
        {
            find: /Number\.MAX_SAFE_INTEGER.{0,220}getTypingUsers/,
            noWarn: true,
            replacement: {
                match: /(let (\i)=\i\.default\.getCurrentUser\(\)\?\.id,\i=\i\.A\.getTypingUsers\((\i)\),(\i)=\[\];for\(let \i in \i\)\{if\(\4\.length>=(\i)\)break;.{0,120}?\})return \4/,
                replace: "$1if($4.length<$5&&$self.isLocalSelfTyping($3,$2))$4.push($2);return $4"
            }
        },
        {
            find: 'canSelect:!1,size:"reaction"',
            noWarn: true,
            replacement: [
                {
                    match: /let\{config:(\i),className:(\i)\}=(\i),(\i)=(\i)\[\(0,(\i)\.Zc\)\(\1\)\]/,
                    replace: "let{config:$1,className:$2}=$3,$4=$self.getChatTypingAnimationClass($1,$5[(0,$6.Zc)($1)])"
                },
                {
                    match: /(\i)\.emojis\.map\(\((\i),(\i)\)=>(?=\(0,\i\.jsx\)\(\i\.A,\{className:(\i\(\)\(\i\.\i,\i\)),emojiId:\2\.id,.{0,160}?size:"reaction"\},\3\)\))/,
                    replace: "$1.emojis.map(($2,$3)=>$self.renderChatTypingSlot($2,$4,$3)??"
                }
            ]
        },
        {
            find: '"CustomTypingIndicatorRow"',
            noWarn: true,
            replacement: [
                {
                    match: /children:(\i)\.intl\.format\(\(0,(\i)\.wS\)\((\i)\.typingSuggestion\),\{name:(\i)\}\)/,
                    replace: "children:$self.formatCustomTypingText($3,$4)??$1.intl.format((0,$2.wS)($3.typingSuggestion),{name:$4})"
                },
                {
                    match: /\(0,(\i)\.zM\)\((\i)\.emojis\)\?\(0,(\i)\.jsx\)\((\i)\.A,\{config:\2,className:(\i)\.glyph\}\)/,
                    replace: "((0,$1.zM)($2.emojis)||$self.hasCustomTypingEmojis($2))?(0,$3.jsx)($4.A,{config:$2,className:$5.glyph})"
                }
            ]
        },
        {
            find: "#{intl::REPLY_QUOTE_MESSAGE_NOT_LOADED}",
            replacement: {
                match: /(?<=isReplyAuthorBlocked:\i,repliedAuthor:\i,.{0,150}?onPopoutRequestClose:\i\}=)\i/,
                replace: "$self.useReplyAvatarProps($&)"
            }
        },
        {
            find: "if(!this.props.showDefaultAvatarsForNullUsers)",
            replacement: {
                match: /"img",\{src:(\i)\.getAvatarURL\((\i),(\i)\)(?=,alt:\1\.username)/,
                replace: "$self.SummaryAvatar,{user:$1,guildId:$2,size:$3"
            }
        },
        {
            find: "getUserAvatarURL:",
            replacement: [
                {
                    match: /\i\((\i)(?:,\i)+\)(?=\?\?\i\(\1\.id,\1\.discriminator)/,
                    replace: "$self.getAvatarUrl($1,$&)"
                },
                {
                    match: /(getGuildMemberAvatarURLSimple:)([^,}]+)/,
                    replace: "$1$self.wrapGuildMemberAvatarUrl($2)",
                    noWarn: true
                },
                {
                    match: /(getGuildMemberAvatarURL:)([^,}]+)/,
                    replace: "$1$self.wrapGuildMemberAvatar($2)",
                    noWarn: true
                },
                {
                    match: /(getUserBannerURL:)([^,}]+)/,
                    replace: "$1$self.wrapUserBannerUrl($2)",
                    noWarn: true
                }
            ]
        },
        {
            find: "getAssetImage: size must === [",
            noWarn: true,
            replacement: {
                match: /(?<=function \i\(\i,(\i),\i\)\{)(?=.{0,420}getAssetImage: size must === \[)/,
                replace: "const vcEditSelfImg=$self.resolveCustomActivityAsset($1);if(vcEditSelfImg)return vcEditSelfImg;"
            }
        },
        {
            find: "/clan-badges/",
            noWarn: true,
            replacement: {
                match: /(?<=function\((\i),(\i)\)\{)(?=.{0,260}\/clan-badges\/)/,
                replace: "const vcEditSelfClan=$self.resolveCustomClanBadge($1,$2);if(vcEditSelfClan!==undefined)return vcEditSelfClan;"
            }
        },
        {
            find: /primaryGuild:\i,userId:\i,contextGuildId:/,
            noWarn: true,
            replacement: [
                {
                    match: /(?<=let\{primaryGuild:\i,userId:(\i),.{0,260}Component:\i=\i\}=\i,)/,
                    replace: "_vcEditSelfClan=$self.useClanTag($1),"
                },
                {
                    match: /(?<=\(0,\i\.\i\)\(\i,\i,\i\)&&null!=(\i)\?)(\i)(?=\?)/,
                    replace: "($2||$self.isCustomClanGuild($1))"
                },
                {
                    match: /(?<=guildId:(\i),guildTag:\i,guildBadge:\i,className:)(\i)\(\)\((\i\.\i),(\i),(\i)\)/,
                    replace: "$2()($3,$4,$5,$self.getCustomClanClassName(arguments[0]?.userId,$1))"
                },
                {
                    match: /(?<=guildId:(\i),guildTag:\i,guildBadge:\i,className:)(\i)(?=,textVariant:\i,textColor:\i,badgeSize:\i,inline:\i,innerRef:)/,
                    replace: "($2?`${$2} `:\"\")+($self.getCustomClanClassName(arguments[0]?.userId,$1)??\"\")"
                }
            ]
        },
        {
            find: /avatarOverride:\i\}=.{0,50}?shouldAnimate:/,
            replacement: {
                match: /(?<=avatarSrc:)(?=.{0,80}?\((\i),(\i),(\i),\{).{1,200}?(?=,isAvatarAnimating:)/,
                replace: "$self.useAvatar($3,$2,$1,$&)"
            }
        },
        {
            find: "\"data-selenium-video-tile\":",
            noWarn: true,
            replacement: {
                // Keep voice/video call tiles reactive to EditSelf overrides and async IndexedDB image loads.
                match: /(?<=function(?: \i)?\((\i)\)\{(?:Object\.assign\([^;]+;\s*)*)(?=let\s*\{[^}]{0,120},style:)/,
                replace: "$self.useVoiceTileSync($1?.participantUserId);"
            }
        },
        {
            find: ".VIDEO_TILE_BACKGROUND,primaryColor:",
            noWarn: true,
            replacement: {
                // Render custom Voice / Call Tile background (GIF / image + dim + blur) behind the avatar when video & screen share are off.
                match: /(className:\i\(\)\(\i\.\i,\{\[\i\]:\i\})(\),children:)(\i\?\(0,\i\.jsx\)\(\i,\{shouldAnimate:\i,children:\i\}\):\i)(?=\}\))/,
                replace: "$1,$self.getCallTileBgClass(arguments[0]?.userId,arguments[0]?.guildId)$2$self.wrapCallTileContent(arguments[0]?.userId,arguments[0]?.guildId,$3)"
            }
        },
        {
            find: 'type:"account_popout"',
            replacement: {
                // The account panel renders its avatar inside a popout callback.
                match: /(\i),\{(size:\i\.\i\.SIZE_32),src:(\i)\.getAvatarURL(?=\(.{0,40}?\),avatarDecoration:)/,
                replace: "$self.AccountAvatar,{Component:$1,$2,user:$3,getSrc:()=>$3.getAvatarURL"
            }
        },
        {
            find: "handleOpenSettingsContextMenu=",
            predicate: () => !isPluginEnabled("AccountPanelServerProfile"),
            noWarn: true,
            replacement: {
                // Allow right-clicking the bottom-left account panel to open Edit Self.
                match: /ref:\i,style:(?:\{\.\.\.\i,minWidth:0\}|\i)(?!,onContextMenu:)(?=.{0,250}#{intl::USER_PROFILE_ACCOUNT_POPOUT_BUTTON_A11Y_LABEL})/,
                replace: "$&,onContextMenu:$self.openAccountPanelContextMenu"
            }
        },
        {
            find: "showPending:!0,avatarDecorationOverride:",
            predicate: () => !isPluginEnabled("Decor"),
            noWarn: true,
            replacement: {
                // Always preview what the tile has, so EditSelf decorations never leak into the profile editor tile.
                match: /(avatarDecorationOverride:\i\?\i:)\i\?(\i):void 0/,
                replace: "$1$2"
            }
        },
        {
            find: "getAvatarDecorationURL:",
            noWarn: true,
            replacement: {
                match: /(getAvatarDecorationURL:)([^,}]+)/,
                replace: "$1$self.wrapAvatarDecorationUrl($2)"
            }
        },
        {
            find: "isAvatarDecorationAnimating:",
            replacement: {
                match: /(?<=avatarDecorationSrc:)(\i)(?=,isAvatarDecorationAnimating:(\i))/,
                replace: "$self.useDecorationUrl(arguments[0]?.user?.id,arguments[0]?.size,$2,arguments[0]?.avatarDecorationOverride)??$1"
            }
        },
        {
            find: "this.isUsingGuildMemberBanner()",
            replacement: [
                {
                    // Recompute the Flux selector when this user's profile overrides change.
                    match: /(?<=\(\)=>.{0,50}?\(\i,\i,\[\i\.\i,\i\.\i\]\))(?=\))/,
                    replace: ",[$self.useProfileOverride(arguments[0])]"
                },
                {
                    match: /(?<=\.getGuildMemberProfile\(\i,\i\);return .{0,60}?null:)\i\(\i,\i\)/,
                    replace: "$self.applyProfile($&)"
                }
            ]
        },
        {
            find: ".collectibles?.nameplate)??",
            replacement: {
                match: /(?<=return )\i\.useMemo\(.{0,160}?\.collectibles\?\.nameplate.{0,100}?\]\)/,
                replace: "$self.useNameplate(arguments[0],$&)"
            }
        },
        {
            find: '"SHOULD_LOAD"',
            replacement: {
                match: /(\i)\?\.getPreviewBanner\((\i),\i,\i\)(?=,\[)/,
                replace: "$self.useBanner($1,$2,()=>$&)"
            }
        },
        {
            find: ".Types.ORIGINAL_POSTER",
            replacement: {
                match: /(?<=(\i\.\i\.Types)\.ORIGINAL_POSTER\),)\i/,
                replace: "$self.getTag(arguments[0]?.user?.id,$1,$&)"
            }
        }
    ],

    openAccountPanelContextMenu(event: React.UIEvent) {
        ContextMenuApi.openContextMenu(event, AccountPanelEditSelfMenu);
    },

    useVoiceTileSync(userId?: string) {
        useUserOverride(userId);
        useLocalImage(userId, "avatar");
        useLocalImage(userId, "banner");
        useLocalImage(userId, "callBg");
    },

    getCallTileBgClass(userId?: string, guildId?: string | null): string | undefined {
        if (!isPluginEnabled("EditSelf") || !userId) {
            return undefined;
        }
        const override = getUserOverride(userId);
        const bgUrl = resolveCallTileBackgroundUrl(
            userId,
            guildId,
            override,
            getLocalImage(userId, "callBg"),
            getLocalImage(userId, "banner")
        );
        return bgUrl ? "vc-editSelf-callTileBgHost" : undefined;
    },

    wrapCallTileContent(
        userId: string | undefined,
        guildId: string | null | undefined,
        children: React.ReactNode
    ): React.ReactNode {
        if (!isPluginEnabled("EditSelf") || !userId) {
            return children;
        }
        return (
            <CallTileContentWrapper userId={userId} guildId={guildId}>
                {children}
            </CallTileContentWrapper>
        );
    },

    initDisplayNameStyles(user: any, originalValue: any) {
        attachDisplayNameStylesGetter(user, originalValue);
    },

    initPrimaryGuild(user: any, originalValue: any) {
        attachPrimaryGuildGetter(user, originalValue);
    },

    initTypingIndicatorStyle(user: any, originalValue: any) {
        attachTypingIndicatorStyleGetter(user, originalValue);
    },

    canUseCustomTypingIndicator(user: any): boolean {
        if (!isPluginEnabled("EditSelf") || !user?.id) {
            return false;
        }
        return user.id === UserStore?.getCurrentUser?.()?.id;
    },

    isLocalSelfTyping(channelId?: string, userId?: string): boolean {
        return isLocalSelfTypingActive(channelId, userId);
    },

    appendLocalSelfTypingName(
        channel: Channel | undefined,
        currentUser: User | undefined,
        nameHelper: { getName(guildId?: string, channelId?: string, user?: User): string; } | undefined,
        names: string[]
    ): string[] {
        if (!channel?.id || !currentUser?.id || !isLocalSelfTypingActive(channel.id, currentUser.id)) {
            return names;
        }
        const ownName = nameHelper?.getName?.(channel.guild_id, channel.id, currentUser)
            || getName(currentUser.id)
            || currentUser.globalName
            || currentUser.username;
        if (!ownName) {
            return names;
        }
        return [...names, ownName];
    },

    getLocalTypingBarClass(channelId?: string, typingCount?: number): string | undefined {
        if (!channelId) {
            return undefined;
        }
        if (localTypingFadeTimers.has(channelId) && (typingCount == null || typingCount <= 1)) {
            return "vc-editSelf-typingFading";
        }
        if (localTypingTimers.has(channelId)) {
            return "vc-editSelf-typingActive";
        }
        return undefined;
    },

    useTypingSync() {
        const currentId = UserStore?.getCurrentUser?.()?.id;
        useUserOverride(currentId);
        useLocalImage(currentId, "typing0");
        useLocalImage(currentId, "typing1");
        useLocalImage(currentId, "typing2");
        React.useSyncExternalStore(subscribeLocalTyping, getLocalTypingVersion);
    },

    hasCustomTypingEmojis(config?: DiscordTypingIndicatorConfig | null): boolean {
        return Boolean(config?.editSelfOverride && Array.isArray(config.emojis) && config.emojis.length > 0);
    },

    getChatTypingAnimationClass(
        config: DiscordTypingIndicatorConfig | null | undefined,
        nativeClass: string | undefined
    ): string | undefined {
        return getChatTypingAnimationClass(config, nativeClass);
    },

    renderChatTypingSlot(
        emoji: DiscordTypingEmojiEntry | null | undefined,
        className: string,
        index: number
    ): React.ReactNode | null {
        if (!emoji) {
            return null;
        }
        if (emoji.editSelfLocalSlot !== undefined || emoji.editSelfImageUrl) {
            return (
                <ChatTypingCustomImage
                    key={index}
                    userId={emoji.editSelfUserId ?? UserStore?.getCurrentUser?.()?.id}
                    localSlot={emoji.editSelfLocalSlot}
                    imageUrl={emoji.editSelfImageUrl}
                    alt={emoji.name}
                    className={className}
                />
            );
        }
        return null;
    },

    formatCustomTypingText(
        config: DiscordTypingIndicatorConfig | null | undefined,
        displayName: string
    ): React.ReactNode | null {
        const custom = config?.editSelfCustomText?.trim();
        if (!custom) {
            return null;
        }
        return [
            React.createElement("strong", { key: "editself-typing-name" }, displayName),
            ` ${custom}`
        ];
    },

    async saveNativeTypingIndicator(
        rawStyle: any,
        toWire: (style: any) => any,
        originalPatch: () => Promise<any>
    ): Promise<{ body: { typing_indicator_style: any; }; }> {
        const currentUser = UserStore?.getCurrentUser?.();
        const wireStyle = rawStyle != null ? toWire(rawStyle) : null;
        if (currentUser?.id) {
            try {
                const existing = getUserOverride(currentUser.id);
                const nextTyping = fromDiscordTypingConfig(rawStyle, existing.typingIndicator?.customText ?? "");
                await saveUserOverride(currentUser.id, {
                    ...emptyOverride,
                    ...existing,
                    typingIndicator: nextTyping
                });
                refreshDiscordUI();
            } catch (error) {
                logger.error("Could not save native typing indicator to EditSelf", error);
            }

            const hasRealNitro = (currentUser as any)?.[ORIG_PREMIUM_TYPE] === 2;
            const hasCustomImages = Array.isArray(rawStyle?.emojis)
                && rawStyle.emojis.some((e: any) => e?.editSelfLocalSlot !== undefined || Boolean(e?.editSelfImageUrl));
            if (hasRealNitro && !hasCustomImages) {
                try {
                    return await originalPatch();
                } catch {
                    // Fall back cleanly to local-only EditSelf result.
                }
            }
        }
        return {
            body: {
                typing_indicator_style: wireStyle
            }
        };
    },

    resolveCustomClanBadge(guildId: unknown, badge: unknown) {
        return resolveCustomClanBadgeUrl(guildId, badge);
    },

    isCustomClanGuild(guildId: unknown) {
        return isCustomClanGuildId(guildId);
    },

    getCustomClanClassName(userId: unknown, guildId: unknown) {
        if (isCustomClanGuildId(guildId)) {
            return "vc-editSelf-nativeClanTag";
        }
        if (typeof userId === "string" && hasCustomClanTag(getUserOverride(userId).clanTag)) {
            return "vc-editSelf-nativeClanTag";
        }
        return undefined;
    },

    useClanTag(userId?: string) {
        useLocalImage(userId, "clanIcon");
        return useUserOverride(userId).clanTag;
    },

    getName,
    useProfileOverride(userId?: string) {
        try {
            const override = useUserOverride(userId);
            useLocalImage(userId, "banner");
            const frame = getCosmeticOverride(override.profileFrame);
            useEffect(() => {
                if (!frame?.skuId) return;
                void ensureProfileFrameLoaded(frame);
            }, [frame?.skuId, frame?.productSkuId]);
            return override;
        } catch (error) {
            logger.error("Could not read profile override", error);
            return;
        }
    },

    resolveCustomActivityAsset(assetKey: unknown) {
        if (typeof assetKey === "string" && assetKey.startsWith(ACTIVITY_IMAGE_PREFIX)) {
            return assetKey.slice(ACTIVITY_IMAGE_PREFIX.length);
        }
    },

    applyProfile(original: EditableProfile) {
        try {
            const override = getUserOverride(original.userId);
            const { pronouns, profileEffect, profileFrame, profileTheme, badges, bannerColor, bannerUrl, flags } = override;
            const localBanner = getLocalImage(original.userId, "banner");
            const disableGuildBanner = hasFlag(flags, OverrideFlags.DisableServerBanners);
            const customTheme = hasCustomProfileTheme(profileTheme)
                ? ([profileTheme!.primaryColor, profileTheme!.accentColor] as [number, number])
                : undefined;
            const customBadges = hasCustomBadges(badges);

            if (!(pronouns || profileEffect || profileFrame || customTheme || customBadges || bannerColor || bannerUrl || localBanner || disableGuildBanner)) {
                return original;
            }

            const version = getDataVersion();
            const cached = profileCache.get(original);
            if (cached?.version === version && cached?.override === override && cached?.localBanner === localBanner) {
                return cached.profile;
            }

            const profile: EditableProfile = Object.assign(
                Object.create(Object.getPrototypeOf(original)),
                original
            );
            let nextUserProfile = original._userProfile ? { ...original._userProfile } : original._userProfile;
            let nextGuildProfile = original._guildMemberProfile ? { ...original._guildMemberProfile } : original._guildMemberProfile;
            let touchedUserProfile = false;
            let touchedGuildProfile = false;

            if (pronouns) {
                profile.pronouns = pronouns;
                profile.getPreviewPronouns = pending => {
                    try {
                        return pending === undefined ? pronouns : original.getPreviewPronouns(pending);
                    } catch (error) {
                        logger.error("Could not get preview pronouns", error);
                        return pending ?? undefined;
                    }
                };
            }
            const effectOverride = profileEffect ? getCosmeticOverride(profileEffect) : undefined;
            const frameOverride = profileFrame ? buildDiscordProfileFrame(profileFrame) : undefined;

            if (effectOverride) {
                Object.defineProperty(profile, "profileEffect", {
                    value: effectOverride,
                    configurable: true,
                    enumerable: true,
                    writable: true
                });
                if (typeof original.getPreviewProfileEffect === "function") {
                    profile.getPreviewProfileEffect = pending =>
                        pending === undefined ? effectOverride : original.getPreviewProfileEffect!(pending);
                }
            }
            if (frameOverride) {
                Object.defineProperty(profile, "profileFrame", {
                    value: frameOverride,
                    configurable: true,
                    enumerable: true,
                    writable: true
                });
                if (nextUserProfile) {
                    nextUserProfile = {
                        ...nextUserProfile,
                        profileFrame: frameOverride,
                        collectibles: upsertProfileCollectibles(nextUserProfile.collectibles, frameOverride, effectOverride)
                    };
                    touchedUserProfile = true;
                }
                if (nextGuildProfile) {
                    nextGuildProfile = {
                        ...nextGuildProfile,
                        profileFrame: frameOverride,
                        collectibles: upsertProfileCollectibles(nextGuildProfile.collectibles, frameOverride, effectOverride)
                    };
                    touchedGuildProfile = true;
                }
                if (Array.isArray((original as any).collectibles)) {
                    Object.defineProperty(profile, "collectibles", {
                        value: upsertProfileCollectibles((original as any).collectibles, frameOverride, effectOverride),
                        configurable: true,
                        enumerable: true,
                        writable: true
                    });
                }
                if (typeof original.getPreviewProfileFrame === "function") {
                    profile.getPreviewProfileFrame = pending =>
                        pending === undefined ? frameOverride : original.getPreviewProfileFrame!(pending);
                }
            }

            if (customTheme) {
                Object.defineProperty(profile, "themeColors", {
                    value: customTheme,
                    configurable: true,
                    enumerable: true,
                    writable: true
                });
                Object.defineProperty(profile, "canEditThemes", {
                    get: () => true,
                    configurable: true,
                    enumerable: true
                });
                Object.defineProperty(profile, "canUsePremiumProfileCustomization", {
                    get: () => true,
                    configurable: true,
                    enumerable: true
                });
                profile.hasThemeColors = () => true;
                profile.hasPremiumCustomization = () => true;
                profile.getPreviewThemeColors = pending =>
                    pending?.[0] != null && pending?.[1] != null ? pending : customTheme;

                if (nextUserProfile) {
                    nextUserProfile = { ...nextUserProfile, themeColors: customTheme };
                    touchedUserProfile = true;
                }
                if (nextGuildProfile) {
                    nextGuildProfile = { ...nextGuildProfile, themeColors: customTheme };
                    touchedGuildProfile = true;
                }
            }

            if (customBadges) {
                if (nextUserProfile) {
                    const nitroSince = getNitroSinceIso(badges);
                    const boostSince = getBoostSinceIso(badges);
                    nextUserProfile = {
                        ...nextUserProfile,
                        badges: mergeProfileBadges(original._userProfile?.badges, badges, original.userId),
                        ...(hasCustomNitro(badges) ? { premiumType: 2 } : {}),
                        ...(nitroSince ? { premiumSince: nitroSince } : {}),
                        ...(boostSince ? { premiumGuildSince: boostSince } : {})
                    };
                    touchedUserProfile = true;
                }
                if (badges?.hideOriginal && nextGuildProfile) {
                    nextGuildProfile = {
                        ...nextGuildProfile,
                        badges: []
                    };
                    touchedGuildProfile = true;
                }
            }

            if (bannerColor) {
                Object.defineProperty(profile, "primaryColor", {
                    value: Number.parseInt(bannerColor, 16),
                    configurable: true,
                    enumerable: true
                });
            }
            if (disableGuildBanner && nextGuildProfile) {
                nextGuildProfile = { ...nextGuildProfile, banner: null };
                touchedGuildProfile = true;
                profile.banner = original._userProfile.banner;
            }
            const keepGuildBanner = nextGuildProfile?.banner && hasFlag(flags, OverrideFlags.KeepServerBanner);
            const effectiveBannerUrl = !keepGuildBanner ? (localBanner || bannerUrl || undefined) : undefined;
            if (effectiveBannerUrl) {
                if (!profile.banner) {
                    profile.banner = CUSTOM_BANNER_SENTINEL;
                }
                profile.getBannerURL = () => effectiveBannerUrl;
                profile.getPreviewBanner = (pending, canAnimate, size) =>
                    pending === undefined ? effectiveBannerUrl : original.getPreviewBanner(pending, canAnimate, size);
                profile.hasPremiumCustomization = () => true;
            }

            if (touchedUserProfile) {
                profile._userProfile = nextUserProfile;
            }
            if (touchedGuildProfile) {
                profile._guildMemberProfile = nextGuildProfile;
            }

            profileCache.set(original, { version, override, localBanner, profile });
            return profile;
        } catch (error) {
            logger.error("Could not apply profile override", error);
            return original;
        }
    },

    useNameplate(
        props: {
            user?: User;
            pendingNameplate?: unknown;
            nameplateOverride?: unknown;
            nameplate?: unknown;
        } | undefined,
        fallback: unknown
    ) {
        const { nameplate } = useUserOverride(props?.user?.id);
        if (
            props?.pendingNameplate !== undefined
            || props?.nameplateOverride !== undefined
            || props?.nameplate !== undefined
        ) {
            return fallback;
        }
        return typeof nameplate === "object" && nameplate?.asset ? nameplate : fallback;
    },

    getUsername: (userId?: string) => getUserOverride(userId).username || undefined,
    useUsername: (userId?: string) => useUserOverride(userId).username || undefined,
    getTag(userId: string | undefined, types: Record<Exclude<UserTag, "" | "NONE">, number>, fallback?: number) {
        const { tag } = getUserOverride(userId);
        if (tag === "NONE") {
            return;
        }
        return tag ? types?.[tag] ?? fallback : fallback;
    },

    shouldUseGuildAvatar(userId: string) {
        const { flags, avatarUrl } = getUserOverride(userId);
        return !hasFlag(flags, OverrideFlags.DisableServerAvatars)
            && !hasFlag(flags, OverrideFlags.UseDefaultAvatar)
            && (hasFlag(flags, OverrideFlags.KeepServerAvatar) || !(avatarUrl || getLocalImage(userId, "avatar")));
    },

    useReplyAvatarProps(props: {
        referencedMessage: ReferencedMessage;
        repliedAuthor: { guildMemberAvatar?: string | null; } | null;
    }) {
        try {
            const userId = props.referencedMessage.message?.author.id;
            useUserOverride(userId);
            useLocalImage(userId, "avatar");
            if (userId && props.repliedAuthor?.guildMemberAvatar && !this.shouldUseGuildAvatar(userId)) {
                return {
                    ...props,
                    repliedAuthor: { ...props.repliedAuthor, guildMemberAvatar: null }
                };
            }
        } catch (error) {
            logger.error("Could not apply reply avatar", error);
        }
        return props;
    },

    getAvatarUrl(user: User, fallback?: string) {
        const { avatarUrl, flags } = getUserOverride(user?.id);
        if (!hasFlag(flags, OverrideFlags.UseDefaultAvatar)) {
            return getLocalImage(user?.id, "avatar") ?? (avatarUrl || fallback);
        }
    },

    wrapGuildMemberAvatarUrl(
        original: (config: { guildId: string; userId: string; avatar: string; canAnimate?: boolean; size?: number; }) => string
    ) {
        return (config: { guildId: string; userId: string; avatar: string; canAnimate?: boolean; size?: number; }) => {
            try {
                const userId = config?.userId;
                if (userId && !this.shouldUseGuildAvatar(userId)) {
                    const { avatarUrl, flags } = getUserOverride(userId);
                    if (hasFlag(flags, OverrideFlags.UseDefaultAvatar)) {
                        const user = UserStore.getUser(userId);
                        return IconUtils.getDefaultAvatarURL(userId, user?.discriminator);
                    }
                    const local = getLocalImage(userId, "avatar");
                    if (local) {
                        return local;
                    }
                    if (avatarUrl) {
                        return avatarUrl;
                    }
                    const user = UserStore.getUser(userId);
                    if (user) {
                        return IconUtils.getUserAvatarURL(user, config.canAnimate, config.size);
                    }
                }
            } catch (error) {
                logger.error("Could not override guild member avatar URL", error);
            }
            return original(config);
        };
    },

    wrapUserBannerUrl(
        original: (config: { id?: string; banner?: string | null; canAnimate?: boolean; size?: number; }) => string | undefined
    ) {
        return (config: { id?: string; banner?: string | null; canAnimate?: boolean; size?: number; }) => {
            try {
                const userId = config?.id;
                if (userId) {
                    const { bannerUrl } = getUserOverride(userId);
                    const local = getLocalImage(userId, "banner");
                    if (local) {
                        return local;
                    }
                    if (bannerUrl) {
                        return bannerUrl;
                    }
                    if (config?.banner === CUSTOM_BANNER_SENTINEL) {
                        return undefined;
                    }
                }
            } catch (error) {
                logger.error("Could not override user banner URL", error);
            }
            return original(config);
        };
    },

    wrapGuildMemberAvatar(
        original: (member: { userId?: string; guildId?: string; avatar?: string | null; }, canAnimate?: boolean | string) => string | null
    ) {
        return (member: { userId?: string; guildId?: string; avatar?: string | null; }, canAnimate?: boolean | string) => {
            try {
                const userId = member?.userId;
                if (userId && !this.shouldUseGuildAvatar(userId)) {
                    const { avatarUrl, flags } = getUserOverride(userId);
                    if (hasFlag(flags, OverrideFlags.UseDefaultAvatar)) {
                        const user = UserStore.getUser(userId);
                        return IconUtils.getDefaultAvatarURL(userId, user?.discriminator);
                    }
                    const local = getLocalImage(userId, "avatar");
                    if (local) {
                        return local;
                    }
                    if (avatarUrl) {
                        return avatarUrl;
                    }
                    return null;
                }
            } catch (error) {
                logger.error("Could not override guild member avatar", error);
            }
            return original(member, canAnimate);
        };
    },

    useMessageNameProps(context: MessageNameContext) {
        try {
            const { author, channel, message, userOverride } = context;
            const userId = userOverride?.id ?? message?.author?.id;
            const guildId = channel?.guild_id ?? author.guildId;
            useUserOverride(userId);
            const styled = getMessageDisplayNameStyle(context);
            const color = useNameColor(userId, guildId, author);

            if (styled) {
                return {
                    ...context,
                    author: {
                        ...author,
                        colorString: null,
                        colorStrings: null,
                        [customColorOverride]: true,
                        displayNameStyles: styled.customStyle
                    }
                };
            }

            if (color) {
                return {
                    ...context,
                    author: {
                        ...author,
                        colorString: color,
                        colorStrings: null,
                        [customColorOverride]: true,
                        ...channel?.isPrivate() && { displayNameStyles: null }
                    }
                };
            }
        } catch (error) {
            logger.error("Could not apply message author colour", error);
        }
        return context;
    },

    wrapMessageNameStyle(context: MessageNameContext | undefined, style: React.CSSProperties | undefined) {
        try {
            if (getMessageDisplayNameStyle(context)) {
                return undefined;
            }
        } catch (error) {
            logger.error("Could not adjust message display name style", error);
        }
        return style;
    },

    wrapMessageName(context: MessageNameContext | undefined, children: React.ReactNode) {
        try {
            if (!context || isShowMeYourNameElement(children)) {
                return children;
            }
            const styled = getMessageDisplayNameStyle(context);
            if (!styled) {
                return children;
            }
            if (React.isValidElement(children) && children.type === InteractiveStyledName) {
                return children;
            }
            const { author, message, userOverride } = context;
            const extracted = extractTextFromReactNode(children);
            const resolvedName = extracted
                || getName(styled.userId, author?.nick)
                || author?.nick
                || userOverride?.globalName
                || userOverride?.username
                || message?.author?.globalName
                || message?.author?.username
                || "";
            if (!resolvedName) {
                return children;
            }
            return (
                <InteractiveStyledName
                    name={resolvedName}
                    styles={styled.customStyle}
                    useMessageLayout
                />
            );
        } catch (error) {
            logger.error("Could not wrap message display name style", error);
            return children;
        }
    },

    MemberName: ErrorBoundary.wrap(function MemberName({ member, styledName, roleName }: {
        member: NameColors & { user?: User; guildId?: string; nick?: string | null; };
        styledName: React.ReactElement | null;
        roleName: React.ReactElement<NameColors>;
    }) {
        const userId = member.user?.id;
        const override = useUserOverride(userId);
        const customStyle = toDiscordDisplayNameStyles(override.displayNameStyles);
        const color = useNameColor(userId, member.guildId, member);
        const hasRoleColor = Boolean(member.guildId && (member.colorString || member.colorStrings?.primaryColor));
        const applyStyle = Boolean(customStyle && (!hasRoleColor || override.displayNameStyles?.overrideRoleColor !== false));

        if (applyStyle && customStyle) {
            const displayName = getName(userId, member.nick)
                || member.user?.globalName
                || member.user?.username
                || "";
            if (displayName) {
                return <InteractiveStyledName name={displayName} styles={customStyle} />;
            }
        }
        if (color) {
            return React.cloneElement(roleName, { colorString: color, colorStrings: null });
        }
        return styledName ?? roleName;
    }, { fallback: ({ wrappedProps }) => wrappedProps.styledName ?? wrappedProps.roleName }),

    useAvatar(
        user: User | undefined,
        member: { avatar?: string | null; } | null,
        preview: unknown,
        fallback: string | undefined
    ) {
        try {
            const userId = user?.id;
            const { flags, avatarUrl } = useUserOverride(userId);
            const keepGuildAvatar = member?.avatar
                && !hasFlag(flags, OverrideFlags.DisableServerAvatars)
                && hasFlag(flags, OverrideFlags.KeepServerAvatar);
            const useLocal = preview === undefined && !keepGuildAvatar && !hasFlag(flags, OverrideFlags.UseDefaultAvatar);
            return useLocalImage(useLocal ? userId : undefined, "avatar")
                ?? (useLocal && avatarUrl ? avatarUrl : undefined)
                ?? fallback;
        } catch (error) {
            logger.error("Could not get avatar", error);
            return fallback;
        }
    },

    SummaryAvatar: ErrorBoundary.wrap(function SummaryAvatar({ user, guildId, size, ...props }: {
        user: User;
        guildId?: string;
        size: number;
        alt: string;
        className: string;
    }) {
        const src = useUserAvatarURL(user, guildId, size);
        return <img {...props} src={src} />;
    }, { noop: true }),

    AccountAvatar: ErrorBoundary.wrap(function AccountAvatar({ Component, user, getSrc, ...props }: {
        Component: React.ComponentType<{ src?: string; avatarDecoration?: string; }>;
        user: User;
        getSrc(): string;
        avatarDecoration?: string;
    }) {
        const { flags, avatarUrl } = useUserOverride(user.id);
        const useDefault = hasFlag(flags, OverrideFlags.UseDefaultAvatar);
        const local = useLocalImage(useDefault ? undefined : user.id, "avatar");
        const customSrc = useDefault ? undefined : (local ?? (avatarUrl || undefined));
        const decoration = useDecorationUrl(user.id, 40);
        return (
            <Component
                {...props}
                src={customSrc ?? getSrc()}
                avatarDecoration={decoration ?? props.avatarDecoration}
            />
        );
    }, { noop: true }),

    useBanner(profile: DisplayProfile | undefined, preview: unknown, getSrc: () => string | undefined) {
        try {
            const userId = profile?.userId;
            const { flags, bannerUrl } = useUserOverride(userId);
            const keepGuildBanner = profile?._guildMemberProfile?.banner != null
                && !hasFlag(flags, OverrideFlags.DisableServerBanners)
                && hasFlag(flags, OverrideFlags.KeepServerBanner);
            const useLocal = preview === undefined && !keepGuildBanner;
            return useLocalImage(useLocal ? userId : undefined, "banner")
                ?? (useLocal && bannerUrl ? bannerUrl : undefined)
                ?? getSrc();
        } catch (error) {
            logger.error("Could not get banner", error);
            return;
        }
    },

    wrapAvatarDecorationUrl(
        original: (data: { avatarDecoration?: VoiceDecorationData | null; size: number; canAnimate?: boolean; }) => string | undefined
    ) {
        return (data: { avatarDecoration?: VoiceDecorationData | null; size: number; canAnimate?: boolean; }) => {
            try {
                const voiceMeta = data?.avatarDecoration?.[VOICE_DECORATION_META];
                if (voiceMeta) {
                    const speaking = getLiveSpeaking(voiceMeta.userId, voiceMeta.speaking);
                    return original({
                        ...data,
                        canAnimate: Boolean(speaking)
                    });
                }
            } catch (error) {
                logger.error("Could not adjust voice avatar decoration animation", error);
            }
            return original(data);
        };
    },

    useDecorationUrl
});
