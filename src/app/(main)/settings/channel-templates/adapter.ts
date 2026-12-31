import { isNil } from 'ramda';

import {
  TEMPLATE_DELETE_FAILED_MESSAGE,
  TEMPLATE_LIMIT_MESSAGE,
  TEMPLATE_SAVE_FAILED_MESSAGE,
} from './messages';

import { userFacingError } from '@/lib/actionFailure';
import { templateChannelsSchema } from '@/lib/channelTemplates/schema';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { SavedChannelTemplate } from './interface';

type TemplateRow = Pick<
  Database['public']['Tables']['discord_channel_templates']['Row'],
  'template_id' | 'name' | 'channels' | 'updated_at'
>;

const COLUMNS = 'template_id, name, channels, updated_at';
/** 上限の件数に達しているときに、DB が返すエラーコード */
const LIMIT_REACHED = 'PT429';
const UNIQUE_VIOLATION = '23505';

const logger = getAppLogger(['app', 'settings']);

const toSavedTemplate = (row: TemplateRow): SavedChannelTemplate => ({
  templateId: row.template_id,
  name: row.name,
  channels: templateChannelsSchema.parse(row.channels),
  updatedAt: row.updated_at,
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

/** 新しいテンプレートを保存し、その版を返す。同じ ID が既に保存されていれば null を返す */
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

    if (error?.code === UNIQUE_VIOLATION) return ok(null);
    if (error?.code === LIMIT_REACHED) {
      // 件数は ID の重複より先に調べられるので、上限ちょうどの1件を送り直したときもここに来る
      const sent = await getOwnChannelTemplate(userId, templateId);
      if (!sent.success) return err(new Error(TEMPLATE_SAVE_FAILED_MESSAGE));
      if (!isNil(sent.data)) return ok(null);
      return err(userFacingError(TEMPLATE_LIMIT_MESSAGE));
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
