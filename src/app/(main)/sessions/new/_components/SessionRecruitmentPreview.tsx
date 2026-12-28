'use client';

import { useFormContext, useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import {
  getRecruitmentPreviewNote,
  toRecruitmentPreview,
} from '../recruitmentPreview';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { RecruitmentSessionCard } from '@/components/blocks/RecruitmentSessionCard';

import type { UserSummary } from '../../memberSearch/actions';
import type { ScenarioSummary } from '../interface';
import type { SessionFormInput } from '../schema';

type SessionRecruitmentPreviewProps = {
  scenario: ScenarioSummary | null;
  creatorName: string;
  currentUserId?: string | undefined;
  /** 招待した人の表示の情報 */
  memberUsers?: UserSummary[];
  /** 公開範囲の説明に付ける id */
  noteId?: string | undefined;
};

export const SessionRecruitmentPreview = ({
  scenario,
  creatorName,
  currentUserId,
  memberUsers,
  noteId,
}: SessionRecruitmentPreviewProps) => {
  const { control } = useFormContext<SessionFormInput>();
  const [
    sessionName,
    sessionDescription,
    scheduleType,
    scheduledAt,
    scheduleCandidates,
    recruitedPlayerCount,
    isBeginnerFriendly,
    creatorParticipantType,
    invitedMembers,
    visibility,
  ] = useWatch({
    control,
    name: [
      'sessionName',
      'sessionDescription',
      'scheduleType',
      'scheduledAt',
      'scheduleCandidates',
      'recruitedPlayerCount',
      'isBeginnerFriendly',
      'creatorParticipantType',
      'invitedMembers',
      'visibility',
    ],
  });
  const session = toRecruitmentPreview(
    {
      sessionName,
      sessionDescription,
      scheduleType,
      scheduledAt,
      scheduleCandidates,
      recruitedPlayerCount,
      isBeginnerFriendly,
      creatorParticipantType,
      invitedMembers,
    },
    scenario,
    creatorName,
    currentUserId,
    memberUsers,
  );
  return (
    <aside
      className={creationLayout.creationPreview}
      data-user-value
      aria-labelledby="recruitment-preview-title"
    >
      <h2
        id="recruitment-preview-title"
        className={creationLayout.creationPreviewTitle}
      >
        募集での見え方
      </h2>
      <RecruitmentSessionCard session={session} heading="h3" layout="stacked" />
      <p id={noteId} className={creationLayout.creationPreviewNote}>
        {getRecruitmentPreviewNote(visibility, !isNil(scenario))}
      </p>
    </aside>
  );
};
