'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import { getScenarioById, updateScenario } from '../../adapter';
import { SCENARIO_UPDATE_FAILED_MESSAGE } from '../../saveFailedMessages';
import { checkScenarioInput, failScenarioSave } from '../../scenarioSaveCheck';
import { deleteUnusedScenarioImage } from '../../unusedScenarioImage';
import { canEditScenario } from '../canEditScenario';

import { getCurrentViewer } from '@/lib/currentUser';
import { err, ok, type Result } from '@/types/result';

import type { CurrentAppUser } from '@/db/helpers';
import type { ScenarioUpdateInput } from '../../interface';
import type { ScenarioSaveFailure } from '../../scenarioSaveCheck';

type UpdateScenarioResult = Result<{ scenarioId: string }, ScenarioSaveFailure>;

/** 権限・入力・重複を確かめて保存する。権限は、保存する DB の関数でも確かめる。 */
const update = async (
  viewer: CurrentAppUser,
  scenarioId: string,
  input: ScenarioUpdateInput,
): Promise<UpdateScenarioResult> => {
  const current = await getScenarioById(scenarioId);
  if (!current.success)
    return failScenarioSave(current.error, SCENARIO_UPDATE_FAILED_MESSAGE);
  if (isNil(current.data))
    return err({ message: SCENARIO_UPDATE_FAILED_MESSAGE });
  if (!canEditScenario(viewer, current.data.createdById))
    return err({ message: 'この操作を行う権限がありません' });

  const checked = await checkScenarioInput(
    input,
    SCENARIO_UPDATE_FAILED_MESSAGE,
    current.data,
  );
  if (!checked.success) return checked;

  const updated = await updateScenario(scenarioId, {
    ...checked.data,
    keepsImage: input.keepsImage,
  });
  if (!updated.success)
    return failScenarioSave(updated.error, SCENARIO_UPDATE_FAILED_MESSAGE);

  await deleteUnusedScenarioImage(updated.data.previousImageUrl);
  revalidatePath('/scenarios');
  revalidatePath(`/scenarios/${scenarioId}`);
  return ok({ scenarioId });
};

/**
 * シナリオを編集する。保存できなければ、そのためにアップロードした画像を消す。
 * 利用者を確かめられないときは、誰の画像か分からないので消さない。
 */
export const updateScenarioAction = async (
  scenarioId: string,
  input: ScenarioUpdateInput,
): Promise<UpdateScenarioResult> => {
  const viewer = await getCurrentViewer();
  if (!viewer.success) return viewer;

  const result = await update(viewer.data, scenarioId, input);
  if (!result.success && !input.keepsImage)
    await deleteUnusedScenarioImage(input.scenarioImageUrl);
  return result;
};
