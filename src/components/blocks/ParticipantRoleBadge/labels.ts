import { ParticipantTypes } from '@/db/enum';

export type ParticipantRole = keyof typeof ParticipantTypes | 'host';

/** 一覧の補足とチップで同じ短い表示名を使う。 */
export const getParticipantRoleLabel = (role: ParticipantRole) =>
  role === 'host' ? '主催' : ParticipantTypes[role].shortLabel;
