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
  const checkResult = await checkScenarioCreation(input, 'manual');
  if (!checkResult.success) return checkResult;

  const { userId, data } = checkResult.data;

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

  // シナリオ作成
  const createResult = await createScenario(
    {
      name: data.name,
      scenarioSystemId: data.scenarioSystemId,
      handoutType: data.handoutType,
      author: data.author,
      description: data.description,
      minPlayer: data.minPlayer,
      maxPlayer: data.maxPlayer,
      minPlaytime: data.minPlaytime,
      maxPlaytime: data.maxPlaytime,
      scenarioImageUrl: data.scenarioImageUrl,
      distributeUrl: data.distributeUrl,
      tagIds: data.tagIds,
    },
    userId,
  );

  if (!createResult.success) {
    return failScenarioCreation(createResult.error);
  }

  // キャッシュの再検証
  revalidatePath('/scenarios');

  return ok({ scenarioId: createResult.data.scenarioId });
};
