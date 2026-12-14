import { isNil } from 'ramda';

import type { ParticipantRole } from '@/components/blocks/ParticipantRoleBadge/labels';
import type { SessionCompactRowSession } from './interface';

export const getSessionCardTitle = (session: SessionCompactRowSession) =>
  session.sessionName || session.scenario?.name || '';

export const getSessionCardRoles = ({
  isOrganizer,
  myRole,
}: SessionCompactRowSession) => {
  const roles: ParticipantRole[] = [];
  if (isOrganizer) roles.push('host');
  if (!isNil(myRole)) roles.push(myRole);
  return roles;
};
