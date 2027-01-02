import { isNil } from 'ramda';

import { isEndedPhase } from '../sessionPhase';
import { participantName } from './_components/ParticipantsSection/playerSlotAssignments';
import { getSessionChannelTemplate } from './channelTemplateAdapter';

import { getOwnChannelTemplates } from '@/app/(main)/settings/channel-templates/adapter';

import type { SessionChannelTemplateView, SessionDetail } from '../interface';

/**
 * 主催者の詳細に出す、Discord のチャンネルの構成。
 * 終わったセッションでは選んでも使えないので、作成済みのときだけ返す
 */
export const loadChannelTemplateView = async (
  { gameSessionId, sessionPhase, participants }: SessionDetail,
  managerId: string,
): Promise<SessionChannelTemplateView | undefined> => {
  const [selected, own] = await Promise.all([
    getSessionChannelTemplate(gameSessionId),
    getOwnChannelTemplates(managerId),
  ]);
  if (!selected.success) return { status: 'unavailable' };
  // 開いてから主催者でなくなったとき
  if (isNil(selected.data)) return undefined;

  const { templateId, name, ownerName, unlinkedUserIds, isCreating, created } =
    selected.data;
  const isEnded = isEndedPhase(sessionPhase);
  // 終わったセッションではチャンネルを使い終えているので、連携を促さない
  const unlinkedParticipants = isEnded
    ? []
    : participants
        .filter(({ userId }) => unlinkedUserIds.includes(userId))
        .map((participant) => ({
          userId: participant.userId,
          name: participantName(participant),
          image: participant.user.image,
        }));
  if (!isNil(created))
    return { status: 'created', ...created, unlinkedParticipants };
  if (isEnded) return undefined;
  if (isCreating) return { status: 'creating', unlinkedParticipants };
  if (!own.success) return { status: 'unavailable' };

  return {
    status: 'selectable',
    templateId,
    ownTemplates: own.data,
    othersTemplate: isNil(ownerName)
      ? undefined
      : { templateId, name, ownerName },
    unlinkedParticipants,
  };
};
