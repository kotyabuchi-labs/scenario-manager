import { isNil } from 'ramda';

import { isEndedPhase } from '../sessionPhase';
import { getSessionChannelTemplate } from './channelTemplateAdapter';

import { getOwnChannelTemplates } from '@/app/(main)/settings/channel-templates/adapter';

import type { SessionChannelTemplateView, SessionDetail } from '../interface';

/**
 * 主催者の詳細に出す、Discord のチャンネルの構成。
 * 終わったセッションでは選んでも使えないので、作成済みのときだけ返す
 */
export const loadChannelTemplateView = async (
  { gameSessionId, sessionPhase }: SessionDetail,
  managerId: string,
): Promise<SessionChannelTemplateView | undefined> => {
  const [selected, own] = await Promise.all([
    getSessionChannelTemplate(gameSessionId),
    getOwnChannelTemplates(managerId),
  ]);
  if (!selected.success) return { status: 'unavailable' };
  // 開いてから主催者でなくなったとき
  if (isNil(selected.data)) return undefined;
  if (!isNil(selected.data.created))
    return { status: 'created', ...selected.data.created };
  if (isEndedPhase(sessionPhase)) return undefined;
  if (!own.success) return { status: 'unavailable' };

  const { templateId, name, ownerName } = selected.data;
  return {
    status: 'selectable',
    templateId,
    ownTemplates: own.data,
    othersTemplate: isNil(ownerName)
      ? undefined
      : { templateId, name, ownerName },
  };
};
