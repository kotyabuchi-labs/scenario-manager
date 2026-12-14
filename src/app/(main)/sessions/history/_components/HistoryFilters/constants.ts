import type { RoleFilterValue, StatusFilterValue } from '../../../interface';

export const ROLE_OPTIONS = [
  { value: 'keeper', label: 'GM' },
  { value: 'player', label: 'PL' },
  { value: 'spectator', label: '観戦' },
] as const satisfies readonly { value: RoleFilterValue; label: string }[];

export const STATUS_OPTIONS = [
  { value: 'completed', label: '完了' },
  { value: 'cancelled', label: '中止' },
] as const satisfies readonly { value: StatusFilterValue; label: string }[];
