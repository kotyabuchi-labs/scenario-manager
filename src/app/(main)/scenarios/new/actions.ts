'use server';

import { revalidatePath } from 'next/cache';

import { createScenario } from '../adapter';
import { SCENARIO_CREATE_FAILED_MESSAGE } from '../saveFailedMessages';
import { checkScenarioInput, failScenarioSave } from '../scenarioSaveCheck';
import { deleteUnusedScenarioImage } from '../unusedScenarioImage';

import { getCurrentUserId } from '@/lib/currentUser';
import { ok, type Result } from '@/types/result';

import type { ScenarioSaveFailure } from '../scenarioSaveCheck';
import type { ScenarioFormValues } from './_components/schema';

type CreateScenarioResult = Result<{ scenarioId: string }, ScenarioSaveFailure>;

/** 入力・重複を確かめて登録する。登録の回数の上限は、DB のトリガー（limit_scenario_creation）が確かめる。 */
const create = async (
  input: ScenarioFormValues,
): Promise<CreateScenarioResult> => {
  const checked = await checkScenarioInput(
    input,
    SCENARIO_CREATE_FAILED_MESSAGE,
  );
  if (!checked.success) return checked;

  const created = await createScenario(checked.data);
  if (!created.success)
    return failScenarioSave(created.error, SCENARIO_CREATE_FAILED_MESSAGE);

  revalidatePath('/scenarios');
  return ok({ scenarioId: created.data.scenarioId });
};

/**
 * シナリオを登録する。登録できなければ、そのためにアップロードした画像を消す。
 * 利用者を確かめられないときは、誰の画像か分からないので消さない。
 */
export const createScenarioAction = async (
  input: ScenarioFormValues,
): Promise<CreateScenarioResult> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return viewer;

  const result = await create(input);
  if (!result.success) await deleteUnusedScenarioImage(input.scenarioImageUrl);
  return result;
};
