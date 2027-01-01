'use server';

import { revalidatePath } from 'next/cache';

import { createScenario } from '../adapter';
import { SCENARIO_CREATE_FAILED_MESSAGE } from '../saveFailedMessages';
import { checkScenarioInput, failScenarioSave } from '../scenarioSaveCheck';
import { deleteUnusedScenarioImage } from '../unusedScenarioImage';

import { getCurrentUserId } from '@/lib/currentUser';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { ScenarioSaveFailure } from '../scenarioSaveCheck';
import type { ScenarioFormValues } from './_components/schema';

type CreateScenarioResult = Result<void, ScenarioSaveFailure>;

/** 入力・重複を確かめて登録する。登録の回数の上限は、DB のトリガー（limit_scenario_creation）が確かめる。 */
const create = async (
  scenarioId: string,
  userId: string,
  input: ScenarioFormValues,
): Promise<CreateScenarioResult> => {
  const checked = await checkScenarioInput(
    scenarioId,
    input,
    SCENARIO_CREATE_FAILED_MESSAGE,
  );
  if (!checked.success) return checked;

  const created = await createScenario(scenarioId, userId, checked.data);
  if (!created.success)
    return failScenarioSave(created.error, SCENARIO_CREATE_FAILED_MESSAGE);

  revalidatePath('/scenarios');
  return ok(undefined);
};

/**
 * シナリオを、画面が決めた ID で登録する。登録できなければ、そのためにアップロードした画像を消す。
 * ID がほかのシナリオと重なったときは、画面が ID を振り直して同じ画像で送り直すので、消さない。
 * 利用者を確かめられないときは、誰の画像か分からないので消さない。
 */
export const createScenarioAction = async (
  scenarioId: string,
  input: ScenarioFormValues,
): Promise<CreateScenarioResult> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return viewer;

  const result = isValidUlid(scenarioId)
    ? await create(scenarioId, viewer.data, input)
    : err({ message: SCENARIO_CREATE_FAILED_MESSAGE });
  if (!result.success && !('isIdTaken' in result.error))
    await deleteUnusedScenarioImage(input.scenarioImageUrl);
  return result;
};
