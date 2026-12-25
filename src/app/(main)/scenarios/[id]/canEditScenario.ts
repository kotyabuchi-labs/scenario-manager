import { isNil } from 'ramda';

import { Roles } from '@/db/enum';

import type { CurrentAppUser } from '@/db/helpers';
import type { Scenario } from '../interface';

/** シナリオを編集できるのは登録者と運営。登録者が無いシナリオは運営だけ。 */
export const canEditScenario = (
  viewer: CurrentAppUser | null,
  createdById: Scenario['createdById'],
): boolean =>
  !isNil(viewer) &&
  (viewer.role === Roles.MODERATOR.value || viewer.userId === createdById);
