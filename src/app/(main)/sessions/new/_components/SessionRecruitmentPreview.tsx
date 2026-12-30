'use client';

import { useFormContext, useWatch } from 'react-hook-form';
import { EyeSlash } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { toRecruitmentPreview } from '../recruitmentPreview';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { RecruitmentSessionCard } from '@/components/blocks/RecruitmentSessionCard';
import { Badge } from '@/components/elements/badge';
import { SessionVisibilities } from '@/db/enum';

import type { UserSummary } from '../../memberSearch/actions';
import type { ScenarioSummary } from '../interface';
import type { SessionFormInput } from '../schema';

type SessionRecruitmentPreviewProps = {
  scenario: ScenarioSummary | null;
  creatorName: string;
  currentUserId?: string | undefined;
  /** 招待した人の表示の情報 */
  memberUsers?: UserSummary[];
};

export const SessionRecruitmentPreview = ({
  scenario,
  creatorName,
  currentUserId,
  memberUsers,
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
      {isNil(scenario) && visibility !== SessionVisibilities.LINK_ONLY.value ? (
        <Badge
          size="xs"
          variant="warning"
          icon={<EyeSlash size={12} aria-hidden="true" />}
          className={creationLayout.creationPreviewBadge}
        >
          募集一覧に非表示・シナリオ未設定
        </Badge>
      ) : null}
      <RecruitmentSessionCard session={session} heading="h3" layout="stacked" />
    </aside>
  );
};
