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
    CosmeticOverride,
    getDataVersion,
    getDecorationData,
    getDecorationUrl,
    getName,
    getNameColor,
    getUserOverride,
    hasFlag,
    loadUserOverrides,
    logger,
    OverrideFlags,
    refreshDiscordUI,
    settings,
    SortedVoiceStateStore,
    SpeakingStore,
    toDiscordDisplayNameStyles,
    UserOverride,
    UserTag,
    useUserOverride
} from "./data";
import { getLocalImage, loadImages, useLocalImage, useUserAvatarURL } from "./images";
import { openUserEditModal, SettingsAbout } from "./modal";
import {
    CosmeticType,
    ensureProfileFrameLoaded,
    resolveFrameProductForStore,
    ShopStore
} from "./shop";
import { startShopIntegration, stopShopIntegration } from "./shopIntegration";
import { InteractiveStyledName } from "./titleEditor";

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

const ORIG_DISPLAY_NAME_STYLES = Symbol("EditSelf.origDisplayNameStyles");
const patchedDisplayNameUsers = new WeakSet<object>();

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
    profile: DisplayProfile;
}>();

const rawProfileCache = new WeakMap<object, {
    version: number;
    value: any;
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

function attachDisplayNameStylesGetter(user: any, initialValue?: any): boolean {
    if (!user || typeof user !== "object") {
        return false;
    }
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

function applyRawUserProfile<T extends Record<string, any> | null | undefined>(profile: T, userId?: string): T {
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
        if (!frame && !effect) {
            return profile;
        }

        const version = getDataVersion();
        const cached = rawProfileCache.get(profile);
        if (cached?.version === version) {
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

        rawProfileCache.set(profile, { version, value: next });
        return next as T;
    } catch (error) {
        logger.error("Could not apply raw user profile override", error);
        return profile;
    }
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
        applyRawUserProfile(original(userId), userId)
    );
    patchStoreMethod(UserProfileStore, "getGuildMemberProfile", original => (userId, guildId) =>
        applyRawUserProfile(original(userId, guildId), userId)
    );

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
        const loadTask = Promise.all([loadUserOverrides(), loadImages()]);
        await onceReady;
        patchVoiceStores();
        patchExistingUsersDisplayNameStyles();
        startShopIntegration();
        await loadTask;
        patchExistingUsersDisplayNameStyles();
        preloadSavedProfileFrames();
        refreshDiscordUI();
    },

    stop() {
        stopShopIntegration();
        restoreVoiceStores();
        refreshDiscordUI();
    },

    flux: {
        CONNECTION_OPEN() {
            void Promise.all([loadUserOverrides(), loadImages()]).then(() => {
                patchVoiceStores();
                patchExistingUsersDisplayNameStyles();
                preloadSavedProfileFrames();
                refreshDiscordUI();
            });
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
    },

    initDisplayNameStyles(user: any, originalValue: any) {
        attachDisplayNameStylesGetter(user, originalValue);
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

    applyProfile(original: EditableProfile) {
        try {
            const override = getUserOverride(original.userId);
            const { pronouns, profileEffect, profileFrame, bannerColor, bannerUrl, flags } = override;
            const disableGuildBanner = hasFlag(flags, OverrideFlags.DisableServerBanners);
            if (!(pronouns || profileEffect || profileFrame || bannerColor || bannerUrl || disableGuildBanner)) {
                return original;
            }

            const version = getDataVersion();
            const cached = profileCache.get(original);
            if (cached?.version === version && cached?.override === override) {
                return cached.profile;
            }

            const profile: EditableProfile = Object.assign(
                Object.create(Object.getPrototypeOf(original)),
                original
            );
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
                if (original._userProfile) {
                    profile._userProfile = {
                        ...original._userProfile,
                        profileFrame: frameOverride,
                        collectibles: upsertProfileCollectibles(original._userProfile.collectibles, frameOverride, effectOverride)
                    };
                }
                if (original._guildMemberProfile) {
                    profile._guildMemberProfile = {
                        ...original._guildMemberProfile,
                        profileFrame: frameOverride,
                        collectibles: upsertProfileCollectibles(original._guildMemberProfile.collectibles, frameOverride, effectOverride)
                    };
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
            if (bannerColor) {
                Object.defineProperty(profile, "primaryColor", {
                    value: Number.parseInt(bannerColor, 16),
                    configurable: true,
                    enumerable: true
                });
            }
            if (disableGuildBanner && original._guildMemberProfile) {
                profile._guildMemberProfile = { ...profile._guildMemberProfile ?? original._guildMemberProfile, banner: null };
                profile.banner = original._userProfile.banner;
            }
            const keepGuildBanner = profile._guildMemberProfile?.banner && hasFlag(flags, OverrideFlags.KeepServerBanner);
            if (bannerUrl && !keepGuildBanner) {
                profile.getBannerURL = () => bannerUrl;
            }

            profileCache.set(original, { version, override, profile });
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
            const { flags } = useUserOverride(userId);
            const keepGuildAvatar = member?.avatar
                && !hasFlag(flags, OverrideFlags.DisableServerAvatars)
                && hasFlag(flags, OverrideFlags.KeepServerAvatar);
            const useLocal = preview === undefined && !keepGuildAvatar && !hasFlag(flags, OverrideFlags.UseDefaultAvatar);
            return useLocalImage(useLocal ? userId : undefined, "avatar") ?? fallback;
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
        const { flags } = useUserOverride(user.id);
        const useDefault = hasFlag(flags, OverrideFlags.UseDefaultAvatar);
        const local = useLocalImage(useDefault ? undefined : user.id, "avatar");
        const decoration = useDecorationUrl(user.id, 40);
        return (
            <Component
                {...props}
                src={local ?? getSrc()}
                avatarDecoration={decoration ?? props.avatarDecoration}
            />
        );
    }, { noop: true }),

    useBanner(profile: DisplayProfile | undefined, preview: unknown, getSrc: () => string | undefined) {
        try {
            const userId = profile?.userId;
            const { flags } = useUserOverride(userId);
            const keepGuildBanner = profile?._guildMemberProfile?.banner != null
                && !hasFlag(flags, OverrideFlags.DisableServerBanners)
                && hasFlag(flags, OverrideFlags.KeepServerBanner);
            const useLocal = preview === undefined && !keepGuildBanner;
            return useLocalImage(useLocal ? userId : undefined, "banner") ?? getSrc();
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
