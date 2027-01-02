import type { Database } from '@/db/types';
import type { BotInvite } from '@/lib/discordUrls';

type Tables = Database['public']['Tables'];

type ChannelSessionRow = Pick<
  Tables['game_sessions']['Row'],
  | 'game_session_id'
  | 'session_name'
  | 'session_phase'
  | 'schedule_phase'
  | 'manager_ids'
  | 'created_by_id'
  | 'max_participant_count'
  | 'remaining_seat_count'
>;
type ChannelParticipantRow = Pick<
  Tables['session_participants']['Row'],
  'user_id' | 'participant_type' | 'approved_at' | 'created_at'
> & {
  /** 進行役が割り当てた PC 番号。未割り当てなら null */
  session_player_slots: Pick<
    Tables['session_player_slots']['Row'],
    'slot'
  > | null;
};
type ChannelUserRow = Pick<
  Tables['users']['Row'],
  'user_id' | 'discord_account_id' | 'nickname'
>;
type SessionChannelsRow = Pick<
  Tables['session_discord_channels']['Row'],
  | 'session_id'
  | 'guild_id'
  | 'is_ready'
  | 'created_at'
  | 'category_id'
  | 'category_name'
  | 'channels'
  | 'deletion_requested_at'
>;

/** 定期メンテナンスで扱う作成記録 */
type ChannelRecordRow = Pick<
  Tables['session_discord_channels']['Row'],
  | 'session_id'
  | 'guild_id'
  | 'category_id'
  | 'category_name'
  | 'channels'
  | 'synced_members'
  | 'delete_after'
  | 'created_at'
  | 'deletion_requested_at'
>;
/** 複数セッション分をまとめて取得するときの参加者 */
type SessionParticipantRow = ChannelParticipantRow &
  Pick<Tables['session_participants']['Row'], 'session_id'>;

/** アプリへ返す失敗の種類。message はそのまま画面に出せる文言にする */
type ChannelErrorCode =
  | 'INVALID_INPUT'
  | 'RATE_LIMITED'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'DISCORD_NOT_LINKED'
  | 'GUILD_NOT_SETUP'
  | 'TEMPLATE_NOT_FOUND'
  | 'TEMPLATE_INVALID'
  | 'ALREADY_EXISTS'
  | 'IN_PROGRESS'
  | 'BOT_MISSING_PERMISSIONS'
  | 'UNAVAILABLE';

/**
 * RPC で返す失敗。Error は RPC 越しに型情報が落ちるため、プレーンな値にする
 */
type ChannelError = { code: ChannelErrorCode; message: string };

/** 作成先の候補。頼んだ人が参加しているサーバーだけを入れる */
type GuildChoice = {
  guildId: string;
  guildName: string;
  /** 頼んだ人が「チャンネルの管理」を持っているか */
  canManage: boolean;
};

/** 作成先の候補の1ページ分 */
type GuildChoicesPage = {
  guilds: GuildChoice[];
  /**
   * 続きを取るときに渡す位置。最後のページなら null。
   * 頼んだ人が参加していないサーバーの ID のこともあるので、画面には返さない
   */
  nextCursor: string | null;
  /** Bot をほかのサーバーに追加するときに使うもの */
  botInvite: BotInvite;
};

/** サーバーで Bot に足りない権限 */
type BotPermissionCheck = {
  /** 足りない権限の、Discord の画面での名前。足りていれば空 */
  missing: string[];
  /** そのサーバーで、Bot に権限を足すときに使うもの */
  botInvite: BotInvite;
};

/** まだチャンネルに入れない人の名前 */
type PendingMembers = {
  notInGuild: string[];
  notLinked: string[];
  /** 1回の処理で呼べる回数に収まらず、サーバーに参加しているかを確かめていない人 */
  unchecked: string[];
};

/** 作る前に確かめた、まだチャンネルに入れない人の名前 */
type MissingMembers = Pick<PendingMembers, 'notInGuild' | 'notLinked'> & {
  /** 1回で確かめきれなければ、続きを確かめるときに渡す位置。終わりなら null */
  nextOffset: number | null;
};

/** チャンネル作成の結果 */
type CreatedSessionChannels = {
  guildId: string;
  categoryId: string;
  templateName: string;
  /** 最初のテキストチャンネルへのリンク（カテゴリ自体はリンクできない） */
  channelUrl: string;
  /** 作成した PC 別チャンネルの数（上限で切り詰めた場合は募集人数より少ない） */
  playerChannelCount: number;
  pendingMembers: PendingMembers;
};

/** 作成できたか、入れない人がいて（または多くて1回で作れず）、作らずに確認を待つか */
type ChannelCreation =
  | { status: 'CREATED'; created: CreatedSessionChannels }
  | {
      status: 'UNCONFIRMED';
      sessionName: string;
      scheduleDate: string | null;
      pendingMembers: PendingMembers;
    };

export type {
  ChannelState,
  CreateSessionChannelsInput,
  Grant,
  GrantAccess,
  StoredChannel,
  SyncState,
} from './schema';
export type {
  BotPermissionCheck,
  ChannelCreation,
  ChannelError,
  ChannelErrorCode,
  CreatedSessionChannels,
  GuildChoice,
  GuildChoicesPage,
  MissingMembers,
  PendingMembers,
  ChannelParticipantRow,
  ChannelRecordRow,
  ChannelSessionRow,
  ChannelUserRow,
  SessionChannelsRow,
  SessionParticipantRow,
};
