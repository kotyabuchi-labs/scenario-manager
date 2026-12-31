import type { Database } from '@/db/types';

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
  'user_id' | 'discord_account_id'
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

/** 作成先候補のサーバー */
type ManageableGuild = { guildId: string; guildName: string };

/** チャンネル作成の結果 */
type CreatedSessionChannels = {
  guildId: string;
  categoryId: string;
  templateName: string;
  /** 最初のテキストチャンネルへのリンク（カテゴリ自体はリンクできない） */
  channelUrl: string;
  /** 作成した PC 別チャンネルの数（上限で切り詰めた場合は募集人数より少ない） */
  playerChannelCount: number;
  /** Discord 未連携・サーバー未参加などで権限を付けられなかった参加者の数 */
  skippedMemberCount: number;
};

export type {
  ChannelAccess,
  ChannelState,
  CreateSessionChannelsInput,
  Grant,
  StoredChannel,
  SyncState,
} from './schema';
export type {
  ChannelError,
  ChannelErrorCode,
  CreatedSessionChannels,
  ManageableGuild,
  ChannelParticipantRow,
  ChannelRecordRow,
  ChannelSessionRow,
  ChannelUserRow,
  SessionChannelsRow,
  SessionParticipantRow,
};
