import { isNil } from 'ramda';

import {
  checkDistributeUrlDuplicate,
  checkScenarioNameDuplicate,
} from './adapter';
import { scenarioFormSchema } from './new/_components/schema';
import { normalizeDistributeUrl } from './normalizeDistributeUrl';
import { DUPLICATE_MESSAGES } from './saveFailedMessages';

import { toActionFailure } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { Scenario } from './interface';
import type { ScenarioFormValues } from './new/_components/schema';

const logger = getAppLogger(['app', 'scenarios']);

/** 重なった欄と、既にあるシナリオ */
type ScenarioDuplicate = {
  field: keyof typeof DUPLICATE_MESSAGES;
  scenarioId: Scenario['scenarioId'];
};

/** シナリオの登録と編集の失敗。ほかのシナリオと重なったときだけ duplicate を持つ。 */
type ScenarioSaveFailure = SaveFailure & { duplicate?: ScenarioDuplicate };

/** 保存できなかった原因をログに残し、画面に返す失敗にする。DB の文言は返さない。 */
export const failScenarioSave = (error: Error, message: string) => {
  logger.error`シナリオを保存できませんでした: ${error}`;
  return err(toActionFailure(error, message));
};

type CurrentScenario = Pick<
  Scenario,
  'name' | 'scenarioSystemId' | 'distributeUrl'
>;

/**
 * 同じシステムの同じ名前か、同じ配布URLのシナリオを探す。無ければ null。
 * 保存するシナリオ自身は数えない（登録の応答が届かずに送り直したときは、既に登録されていることがある）。
 * 編集では今のシナリオを渡し、変えた項目だけを確かめる。
 */
const findScenarioDuplicate = async (
  scenarioId: string,
  { name, scenarioSystemId, distributeUrl }: ScenarioFormValues,
  current?: CurrentScenario,
): Promise<Result<ScenarioDuplicate | null>> => {
  if (name !== current?.name || scenarioSystemId !== current.scenarioSystemId) {
    const result = await checkScenarioNameDuplicate({ name, scenarioSystemId });
    if (!result.success) return result;
    if (!isNil(result.data) && result.data !== scenarioId)
      return ok({ field: 'name', scenarioId: result.data });
  }

  const currentUrl = current?.distributeUrl;
  if (
    !isNil(distributeUrl) &&
    (isNil(currentUrl) ||
      normalizeDistributeUrl(distributeUrl) !==
        normalizeDistributeUrl(currentUrl))
  ) {
    const result = await checkDistributeUrlDuplicate(distributeUrl);
    if (!result.success) return result;
    if (!isNil(result.data) && result.data !== scenarioId)
      return ok({ field: 'distributeUrl', scenarioId: result.data });
  }

  return ok(null);
};

/** 保存する前に、入力の形と、ほかのシナリオとの重複を、この順に確かめる。 */
export const checkScenarioInput = async (
  scenarioId: string,
  input: unknown,
  failedMessage: string,
  current?: CurrentScenario,
): Promise<Result<ScenarioFormValues, ScenarioSaveFailure>> => {
  const parsed = scenarioFormSchema.safeParse(input);
  if (!parsed.success)
    return err({ message: parsed.error.issues[0]?.message ?? failedMessage });

  const duplicate = await findScenarioDuplicate(
    scenarioId,
    parsed.data,
    current,
  );
  if (!duplicate.success)
    return failScenarioSave(duplicate.error, failedMessage);
  if (!isNil(duplicate.data))
    return err({
      message: DUPLICATE_MESSAGES[duplicate.data.field],
      duplicate: duplicate.data,
    });

  return ok(parsed.data);
};

export type { ScenarioDuplicate, ScenarioSaveFailure };
