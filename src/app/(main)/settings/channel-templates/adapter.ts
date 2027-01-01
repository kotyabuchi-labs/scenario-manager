import { isNil } from 'ramda';

import {
  SHARED_TEMPLATE_READ_FAILED_MESSAGE,
  TEMPLATE_DELETE_FAILED_MESSAGE,
  TEMPLATE_LIMIT_MESSAGE,
  TEMPLATE_SAVE_FAILED_MESSAGE,
  TEMPLATE_SHARE_FAILED_MESSAGE,
  TEMPLATE_UNSHARE_FAILED_MESSAGE,
} from './messages';

import { isUniqueViolation } from '@/db/helpers';
import { idTakenError, userFacingError } from '@/lib/actionFailure';
import {
  channelTemplateSchema,
  templateChannelsSchema,
} from '@/lib/channelTemplates/schema';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { SavedChannelTemplate, SharedChannelTemplate } from './interface';

type Tables = Database['public']['Tables'];
type TemplateRow = Pick<
  Tables['discord_channel_templates']['Row'],
  'template_id' | 'name' | 'channels' | 'updated_at'
> & {
  share: Pick<
    Tables['discord_channel_template_shares']['Row'],
    'share_id'
  > | null;
};

const COLUMNS =
  'template_id, name, channels, updated_at, share:discord_channel_template_shares(share_id)';
/** 上限の件数に達しているときに、DB が返すエラーコード */
const LIMIT_REACHED = 'PT429';
const TEMPLATE_ID_CONSTRAINT = 'discord_channel_templates_pkey';

const logger = getAppLogger(['app', 'settings']);

const toSavedTemplate = (row: TemplateRow): SavedChannelTemplate => ({
  templateId: row.template_id,
  name: row.name,
  channels: templateChannelsSchema.parse(row.channels),
  updatedAt: row.updated_at,
  shareId: row.share?.share_id ?? null,
});

/** 自分のテンプレートを、更新の新しい順に返す */
export const getOwnChannelTemplates = async (
  userId: string,
): Promise<Result<SavedChannelTemplate[]>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('discord_channel_templates')
      .select(COLUMNS)
      .eq('owner_user_id', userId)
      .order('updated_at', { ascending: false })
      .order('template_id', { ascending: false });

    if (!isNil(error) || isNil(data)) throw error;
    return ok(data.map(toSavedTemplate));
  } catch (error) {
    logger.error`チャンネル構成のテンプレートの取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('チャンネル構成のテンプレートを取得できませんでした'));
  }
};

/** 自分のテンプレートの数を返す */
export const countOwnChannelTemplates = async (
  userId: string,
): Promise<Result<number>> => {
  try {
    const supabase = await createDbClient();
    const { count, error } = await supabase
      .from('discord_channel_templates')
      .select('template_id', { count: 'exact' })
      .eq('owner_user_id', userId)
      .limit(0);

    if (!isNil(error) || isNil(count)) throw error;
    return ok(count);
  } catch (error) {
    logger.error`チャンネル構成のテンプレートの数の取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(
      new Error('チャンネル構成のテンプレートの数を取得できませんでした'),
    );
  }
};

/** 自分のテンプレートの ID ごとに、これからチャンネルを作るときに使うセッションの数を返す。0件のものは含まない */
export const countTemplateSessions = async (): Promise<
  Result<Map<string, number>>
> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc(
      'count_channel_template_sessions',
    );

    if (!isNil(error) || isNil(data)) throw error;
    return ok(
      new Map(
        data.map(({ template_id, session_count }) => [
          template_id,
          session_count,
        ]),
      ),
    );
  } catch (error) {
    logger.error`チャンネル構成のテンプレートを使うセッションの数の取得に失敗しました: ${error}`;
    return err(
      new Error('テンプレートを使うセッションの数を取得できませんでした'),
    );
  }
};

/** 自分のテンプレートを1件返す。消えたものと他人のものは、どちらも null を返す */
export const getOwnChannelTemplate = async (
  userId: string,
  templateId: string,
): Promise<Result<SavedChannelTemplate | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('discord_channel_templates')
      .select(COLUMNS)
      .eq('owner_user_id', userId)
      .eq('template_id', templateId)
      .maybeSingle();

    if (!isNil(error)) throw error;
    return ok(isNil(data) ? null : toSavedTemplate(data));
  } catch (error) {
    logger.error`チャンネル構成のテンプレートの取得に失敗しました（templateId: ${templateId}）: ${error}`;
    return err(new Error('チャンネル構成のテンプレートを取得できませんでした'));
  }
};

/** 新しいテンプレートを保存し、その版を返す。同じ ID の自分のものが既にあれば null を返す */
export const insertChannelTemplate = async (
  userId: string,
  templateId: string,
  { name, channels }: ChannelTemplate,
): Promise<Result<string | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('discord_channel_templates')
      .insert({
        template_id: templateId,
        owner_user_id: userId,
        name,
        channels,
      })
      .select('updated_at')
      .single();

    const isIdTaken =
      !isNil(error) && isUniqueViolation(error, TEMPLATE_ID_CONSTRAINT);
    // 件数は ID の重複より先に調べられるので、上限ちょうどの1件を送り直したときは上限として断られる
    if (isIdTaken || error?.code === LIMIT_REACHED) {
      const sent = await getOwnChannelTemplate(userId, templateId);
      if (!sent.success) return err(new Error(TEMPLATE_SAVE_FAILED_MESSAGE));
      if (!isNil(sent.data)) return ok(null);
      return err(
        isIdTaken ? idTakenError() : userFacingError(TEMPLATE_LIMIT_MESSAGE),
      );
    }
    if (!isNil(error) || isNil(data)) throw error;
    return ok(data.updated_at);
  } catch (error) {
    logger.error`チャンネル構成のテンプレートの作成に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error(TEMPLATE_SAVE_FAILED_MESSAGE));
  }
};

/** 読み込んだときの版のままなら書き換え、新しい版を返す。先に変わったか消えていれば null を返す */
export const updateChannelTemplate = async (
  userId: string,
  { templateId, updatedAt }: { templateId: string; updatedAt: string },
  { name, channels }: ChannelTemplate,
): Promise<Result<string | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('discord_channel_templates')
      .update({ name, channels })
      .eq('owner_user_id', userId)
      .eq('template_id', templateId)
      .eq('updated_at', updatedAt)
      .select('updated_at')
      .maybeSingle();

    if (!isNil(error)) throw error;
    return ok(data?.updated_at ?? null);
  } catch (error) {
    logger.error`チャンネル構成のテンプレートの更新に失敗しました（templateId: ${templateId}）: ${error}`;
    return err(new Error(TEMPLATE_SAVE_FAILED_MESSAGE));
  }
};

/** 自分のテンプレートを消す。既に消えていても成功にする（profile.channel-templates.delete.already-gone） */
export const deleteChannelTemplate = async (
  userId: string,
  templateId: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase
      .from('discord_channel_templates')
      .delete()
      .eq('owner_user_id', userId)
      .eq('template_id', templateId);

    if (!isNil(error)) throw error;
    return ok(undefined);
  } catch (error) {
    logger.error`チャンネル構成のテンプレートの削除に失敗しました（templateId: ${templateId}）: ${error}`;
    return err(new Error(TEMPLATE_DELETE_FAILED_MESSAGE));
  }
};

/** 自分のテンプレートの共有を始め、ID を返す。共有中なら、いまの ID を返す */
export const shareChannelTemplate = async (
  templateId: string,
): Promise<Result<string>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('share_channel_template', {
      p_template_id: templateId,
    });

    if (!isNil(error) || isNil(data)) throw error;
    return ok(data);
  } catch (error) {
    logger.error`チャンネル構成のテンプレートの共有に失敗しました（templateId: ${templateId}）: ${error}`;
    return err(new Error(TEMPLATE_SHARE_FAILED_MESSAGE));
  }
};

/** 自分のテンプレートの共有を止める。既に止まっていても成功にし、ほかの人のものは失敗にする */
export const unshareChannelTemplate = async (
  userId: string,
  templateId: string,
): Promise<Result<null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('discord_channel_template_shares')
      .delete()
      .eq('template_id', templateId)
      .select('template_id');

    if (!isNil(error) || isNil(data)) throw error;
    if (data.length === 0) {
      const own = await getOwnChannelTemplate(userId, templateId);
      if (!own.success || isNil(own.data)) {
        return err(new Error(TEMPLATE_UNSHARE_FAILED_MESSAGE));
      }
    }
    return ok(null);
  } catch (error) {
    logger.error`チャンネル構成のテンプレートの共有の停止に失敗しました（templateId: ${templateId}）: ${error}`;
    return err(new Error(TEMPLATE_UNSHARE_FAILED_MESSAGE));
  }
};

/** ID から、共有中のテンプレートの内容を返す。止めたものと無いものは、どちらも null を返す */
export const getSharedChannelTemplate = async (
  shareId: string,
): Promise<Result<SharedChannelTemplate | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('get_shared_channel_template', {
      p_share_id: shareId,
    });

    if (!isNil(error) || isNil(data)) throw error;
    const template = data[0];
    if (isNil(template)) return ok(null);
    return ok({
      ...channelTemplateSchema.parse(template),
      ownerName: template.owner_name,
    });
  } catch (error) {
    // ID を知っていれば中身を見られるので、ID は記録に残さない
    logger.error`共有されたテンプレートの取得に失敗しました: ${error}`;
    return err(new Error(SHARED_TEMPLATE_READ_FAILED_MESSAGE));
  }
};
