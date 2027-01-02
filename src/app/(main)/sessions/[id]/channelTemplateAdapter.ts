import { isNil } from 'ramda';

import { PARTICIPANT_ERROR_MESSAGES } from '../participantAdapter';
import { PERMISSION_DENIED_CODE } from '../rpcErrorCodes';
import { CHANNELS_CREATED_MESSAGE } from './messages';

import { userFacingError } from '@/lib/actionFailure';
import {
  TEMPLATE_MISSING_CODE,
  TEMPLATE_MISSING_MESSAGE,
} from '@/lib/channelTemplates/missingTemplate';
import {
  CHANNEL_TEMPLATE_PRESETS,
  channelTemplatePresetIdSchema,
} from '@/lib/channelTemplates/presets';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { SessionChannelTemplate } from '../interface';

const logger = getAppLogger(['app', 'sessions']);

// チャンネルが作成済みのときに、RPC が返す SQLSTATE
const CHANNELS_CREATED_CODE = 'PT409';

/** セッションに選ばれているチャンネル構成。主催者でなければ null */
export const getSessionChannelTemplate = async (
  sessionId: string,
): Promise<Result<SessionChannelTemplate | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .rpc(
        'get_session_channel_template',
        { p_session_id: sessionId },
        { get: true },
      )
      .maybeSingle();
    if (!isNil(error)) throw new Error(error.message);
    if (isNil(data)) return ok(null);

    const preset = channelTemplatePresetIdSchema.safeParse(data.template);
    return ok({
      templateId: data.template,
      name: preset.success
        ? CHANNEL_TEMPLATE_PRESETS[preset.data].name
        : data.template_name,
      ownerName: data.owner_name,
      unlinkedUserIds: data.unlinked_user_ids,
      isCreating: data.is_creating,
      created: data.is_created
        ? {
            templateName: data.created_template_name,
            channelCount: data.channel_count,
            isDeleting: data.is_deleting,
            isDeletionFailed: data.is_deletion_failed,
            openChannel: isNil(data.open_channel_id)
              ? null
              : {
                  guildId: data.created_guild_id,
                  channelId: data.open_channel_id,
                },
          }
        : null,
    });
  } catch (e) {
    logger.error`セッションのチャンネル構成の取得エラー（sessionId: ${sessionId}）: ${e}`;
    return err(new Error('チャンネル構成を取得できませんでした'));
  }
};

/**
 * セッションのチャンネル構成を選び直す。
 * 主催者か・自分のテンプレートか・チャンネルが作成済みでないかは、DB の関数が確かめる
 */
export const updateSessionChannelTemplate = async (
  sessionId: string,
  templateId: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('set_session_channel_template', {
      p_session_id: sessionId,
      p_template: templateId,
    });

    if (error?.code === PERMISSION_DENIED_CODE) {
      return err(userFacingError(PARTICIPANT_ERROR_MESSAGES.NO_PERMISSION));
    }
    if (error?.code === TEMPLATE_MISSING_CODE) {
      return err(userFacingError(TEMPLATE_MISSING_MESSAGE));
    }
    if (error?.code === CHANNELS_CREATED_CODE) {
      return err(userFacingError(CHANNELS_CREATED_MESSAGE));
    }
    if (!isNil(error)) return err(new Error(error.message));
    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};
