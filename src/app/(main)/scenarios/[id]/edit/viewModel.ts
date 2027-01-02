import { isNil } from 'ramda';

import { getAllSystems, getAllTags } from '../../adapter';
import { SCENARIO_EDIT_LOAD_FAILED_MESSAGE } from '../../saveFailedMessages';
import { getScenarioDetail } from '../adapter';
import { canEditScenario } from '../canEditScenario';
import { toFormValues } from './toFormValues';

import { getAppLogger } from '@/lib/logger';

import type { CurrentAppUser } from '@/db/helpers';
import type { Result } from '@/types/result';
import type { ScenarioSystem, Tag } from '../../interface';
import type { ScenarioFormInput } from '../../new/_components/schema';

const logger = getAppLogger(['app', 'scenarios']);

type ScenarioEditViewModel =
  | { status: 'not-found' }
  | { status: 'denied' }
  | {
      status: 'editable';
      defaultValues: ScenarioFormInput;
      systems: ScenarioSystem[];
      tags: Tag[];
    };

/** 取得できなければ投げて、error.tsx に再試行の画面を出させる。 */
const unwrap = <T>(result: Result<T>, target: string): T => {
  if (result.success) return result.data;
  logger.error`シナリオの編集に使う${target}を取得できませんでした: ${result.error}`;
  throw new Error(SCENARIO_EDIT_LOAD_FAILED_MESSAGE);
};

/** 編集の画面に出すものを決める。編集できない利用者には、シナリオの中身を渡さない。 */
export const getScenarioEditViewModel = async (
  id: string,
  viewer: CurrentAppUser | null,
): Promise<ScenarioEditViewModel> => {
  const scenario = unwrap(await getScenarioDetail(id), 'シナリオ');
  if (isNil(scenario)) return { status: 'not-found' };
  if (!canEditScenario(viewer, scenario.createdById))
    return { status: 'denied' };

  const [systems, tags] = await Promise.all([getAllSystems(), getAllTags()]);
  return {
    status: 'editable',
    defaultValues: toFormValues(scenario),
    systems: unwrap(systems, 'ゲームシステム'),
    tags: unwrap(tags, 'タグ'),
  };
};
