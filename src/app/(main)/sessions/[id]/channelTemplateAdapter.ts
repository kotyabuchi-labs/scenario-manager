import { isNil } from 'ramda';

import { PARTICIPANT_ERROR_MESSAGES } from '../participantAdapter';
import { PERMISSION_DENIED_CODE } from '../rpcErrorCodes';
import {
  CHANNEL_TEMPLATE_MISSING_MESSAGE,
  CHANNELS_CREATED_MESSAGE,
} from './messages';

import { userFacingError } from '@/lib/actionFailure';
import {
  CHANNEL_TEMPLATE_PRESETS,
  channelTemplatePresetIdSchema,
} from '@/lib/channelTemplates/presets';
import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

/** セッションに選ばれているチャンネル構成 */
type SessionChannelTemplate = {
  /** 既定のテンプレートの ID か、利用者が作ったテンプレートの ID */
  templateId: string;
  name: string;
  /** 作った人の名前。自分のテンプレートと既定のテンプレートでは null */
  ownerName: string | null;
  /** 作成済みのチャンネル。まだ作っていなければ null */
  created: { templateName: string | null } | null;
};

const logger = getAppLogger(['app', 'sessions']);

// 選んだテンプレートが無いか自分のものでないときと、チャンネルが作成済みのときに、RPC が返す SQLSTATE
const TEMPLATE_MISSING_CODE = 'PT404';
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
      created: data.is_created
        ? { templateName: data.created_template_name }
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
      return err(userFacingError(CHANNEL_TEMPLATE_MISSING_MESSAGE));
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

export type { SessionChannelTemplate };
