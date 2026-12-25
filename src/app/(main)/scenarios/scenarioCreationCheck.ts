import { isNil } from 'ramda';

import { checkScenarioNameDuplicate } from './adapter';
import { SCENARIO_CREATE_FAILED_MESSAGE } from './createFailedMessage';
import { scenarioFormSchema } from './new/_components/schema';

import { getCurrentUser } from '@/db/currentUser';
import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rateLimit';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { ScenarioFormValues } from './new/_components/schema';

const logger = getAppLogger(['app', 'scenarios']);

/** 登録できなかった原因をログに残し、画面に返す失敗にする。DB の文言は返さない。 */
export const failScenarioCreation = (error: Error) => {
  logger.error`シナリオを登録できませんでした: ${error}`;
  return err(toActionFailure(error, SCENARIO_CREATE_FAILED_MESSAGE));
};

/**
 * シナリオを登録する前の確認をまとめて行う。
 * ログイン・入力のバリデーション・利用者の解決・レート制限・同名シナリオの重複を、この順に確かめる。
 */
export const checkScenarioCreation = async (
  input: unknown,
): Promise<
  Result<{ userId: string; data: ScenarioFormValues }, SaveFailure>
> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return viewer;

  // Zodバリデーション
  const parsed = scenarioFormSchema.safeParse(input);
  if (!parsed.success) {
    return err({
      message:
        parsed.error.issues[0]?.message ?? SCENARIO_CREATE_FAILED_MESSAGE,
    });
  }

  const userId = viewer.data;
  const userResult = await getCurrentUser();
  if (!userResult.success) return failScenarioCreation(userResult.error);
  if (isNil(userResult.data)) {
    return failScenarioCreation(new Error('利用者の行がありません'));
  }

  // レートリミットチェック（シナリオ作成: 1時間5件）
  const rateLimitResult = await checkRateLimit({
    userId,
    action: 'create_scenario',
    userRole: userResult.data.role,
  });

  if (!rateLimitResult.success)
    return failScenarioCreation(rateLimitResult.error);

  if (!rateLimitResult.data.allowed) {
    return err({
      message:
        rateLimitResult.data.message ??
        'しばらく時間をおいてから再度お試しください',
    });
  }

  // シナリオ名の重複チェック
  const nameDuplicateResult = await checkScenarioNameDuplicate({
    name: parsed.data.name,
    scenarioSystemId: parsed.data.scenarioSystemId,
  });

  if (!nameDuplicateResult.success)
    return failScenarioCreation(nameDuplicateResult.error);

  if (nameDuplicateResult.data.isDuplicate) {
    return err({
      message: '同じシステムに同名のシナリオが既に登録されています',
    });
  }

  return ok({ userId, data: parsed.data });
};
