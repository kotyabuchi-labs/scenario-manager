import { isNil } from 'ramda';

import { checkScenarioNameDuplicate } from './adapter';
import { importFormSchema } from './import/_components/schema';
import { scenarioFormSchema } from './new/_components/schema';

import { getCurrentUser } from '@/db/currentUser';
import { checkRateLimit } from '@/lib/rateLimit';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { ImportFormValues } from './import/_components/schema';
import type { ScenarioFormValues } from './new/_components/schema';

/** 登録の入口ごとの、検証したあとの入力。 */
type ScenarioCreationValues = {
  manual: ScenarioFormValues;
  import: ImportFormValues;
};

/**
 * シナリオを登録する前の確認をまとめて行う（手入力 `manual` と URL からの取り込み `import` で共通）。
 * ログイン・入力のバリデーション・利用者の解決・レート制限・同名シナリオの重複を、この順に確かめる。
 */
export const checkScenarioCreation = async <
  Kind extends keyof ScenarioCreationValues,
>(
  input: unknown,
  kind: Kind,
): Promise<Result<{ userId: string; data: ScenarioCreationValues[Kind] }>> => {
  // 認証確認
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return err(new Error('ログインが必要です'));
  }

  // Zodバリデーション
  // 入口ごとのスキーマを直接呼ぶ（引数で受けたスキーマを呼ぶと、台帳の解析が呼び先を決められない）。
  const parsed =
    kind === 'import'
      ? importFormSchema.safeParse(input)
      : scenarioFormSchema.safeParse(input);
  if (!parsed.success) {
    return err(
      new Error(parsed.error.issues[0]?.message ?? 'バリデーションエラー'),
    );
  }

  // ユーザーIDとロールを取得
  const userResult = await getCurrentUser();
  if (!userResult.success) {
    return err(userResult.error);
  }

  if (isNil(userResult.data)) {
    return err(new Error('ユーザーが見つかりません'));
  }

  const { userId, role } = userResult.data;

  // レートリミットチェック（シナリオ作成: 1時間5件）
  const rateLimitResult = await checkRateLimit({
    userId,
    action: 'create_scenario',
    userRole: role,
  });

  if (!rateLimitResult.success) {
    return err(rateLimitResult.error);
  }

  if (!rateLimitResult.data.allowed) {
    return err(
      new Error(
        rateLimitResult.data.message ??
          'しばらく時間をおいてから再度お試しください',
      ),
    );
  }

  // シナリオ名の重複チェック
  const nameDuplicateResult = await checkScenarioNameDuplicate({
    name: parsed.data.name,
    scenarioSystemId: parsed.data.scenarioSystemId,
  });

  if (!nameDuplicateResult.success) {
    return err(nameDuplicateResult.error);
  }

  if (nameDuplicateResult.data.isDuplicate) {
    return err(new Error('同じシステムに同名のシナリオが既に登録されています'));
  }

  return ok({
    userId,
    data: parsed.data as ScenarioCreationValues[Kind],
  });
};
