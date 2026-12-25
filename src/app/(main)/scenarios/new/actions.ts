'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import { checkDistributeUrlDuplicate, createScenario } from '../adapter';
import {
  checkScenarioCreation,
  failScenarioCreation,
} from '../scenarioCreationCheck';

import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { ScenarioFormValues } from './_components/schema';

type CreateScenarioResult = {
  scenarioId: string;
};

/**
 * シナリオを作成するServer Action
 */
export const createScenarioAction = async (
  input: ScenarioFormValues,
): Promise<Result<CreateScenarioResult, SaveFailure>> => {
  const checkResult = await checkScenarioCreation(input);
  if (!checkResult.success) return checkResult;

  const data = checkResult.data;

  // 配布URLの重複チェック
  if (!isNil(data.distributeUrl)) {
    const urlDuplicateResult = await checkDistributeUrlDuplicate({
      distributeUrl: data.distributeUrl,
    });

    if (!urlDuplicateResult.success) {
      return failScenarioCreation(urlDuplicateResult.error);
    }

    if (urlDuplicateResult.data.isDuplicate) {
      return err({ message: 'この配布URLのシナリオは既に登録されています' });
    }
  }

  const createResult = await createScenario(data);

  if (!createResult.success) {
    return failScenarioCreation(createResult.error);
  }

  // キャッシュの再検証
  revalidatePath('/scenarios');

  return ok({ scenarioId: createResult.data.scenarioId });
};
