import { getParticipantRoleLabel, type ParticipantRole } from './labels';

import { Badge } from '@/components/elements/badge';

type ParticipantRoleBadgeProps = {
  participant: ParticipantRole;
};

/** 主催と参加種別を、それぞれ役割チップとして表示する。 */
export const ParticipantRoleBadge = ({
  participant,
}: ParticipantRoleBadgeProps) => (
  <Badge size="xs" variant="subtle">
    {getParticipantRoleLabel(participant)}
  </Badge>
);
