import { z } from 'zod';

import { SessionPhases } from '@/db/enum';

export const PUBLIC_SEARCH_PHASES = [
  SessionPhases.RECRUITING.value,
  SessionPhases.PREPARATION.value,
] as const;

export const publicSessionPhaseSchema = z.enum(PUBLIC_SEARCH_PHASES);

export type PublicSearchPhase = z.infer<typeof publicSessionPhaseSchema>;
