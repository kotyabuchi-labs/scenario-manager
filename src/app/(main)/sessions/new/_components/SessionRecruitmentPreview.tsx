'use client';

import { useFormContext, useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import { toRecruitmentPreview } from '../recruitmentPreview';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { RecruitmentSessionCard } from '@/components/blocks/RecruitmentSessionCard';
import { SessionVisibilities } from '@/db/enum';

import type { ScenarioSummary } from '../interface';
import type { SessionFormInput } from '../schema';

type SessionRecruitmentPreviewProps = {
  scenario: ScenarioSummary | null;
  creatorName: string;
  currentUserId?: string | undefined;
};

export const SessionRecruitmentPreview = ({
  scenario,
  creatorName,
  currentUserId,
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
  );
  const visibilityNote =
    visibility === SessionVisibilities.FOLLOWERS_ONLY.value
      ? 'フォロワーだけに公開されます。'
      : '誰でも募集一覧から見られます。';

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
      <p className={creationLayout.creationPreviewNote}>
        {isNil(scenario)
          ? 'シナリオを設定すると募集一覧に表示されます。'
          : visibilityNote}
      </p>
    </aside>
  );
};
