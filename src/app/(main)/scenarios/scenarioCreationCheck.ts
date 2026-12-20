import { isNil } from 'ramda';

import { checkScenarioNameDuplicate, getUserByAuthUserId } from './adapter';

import { checkRateLimit } from '@/lib/rateLimit';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { z } from 'zod';

type ScenarioIdentity = { name: string; scenarioSystemId: string };

/**
 * シナリオを登録する前の確認をまとめて行う（手入力と URL からの取り込みで共通）。
 * ログイン・入力のバリデーション・利用者の解決・レート制限・同名シナリオの重複を、この順に確かめる。
 */
export const checkScenarioCreation = async <
  Schema extends z.ZodType<ScenarioIdentity>,
>(
  input: unknown,
  schema: Schema,
): Promise<Result<{ userId: string; data: z.output<Schema> }>> => {
  // 認証確認
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return err(new Error('ログインが必要です'));
  }

  // Zodバリデーション
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return err(
      new Error(parsed.error.issues[0]?.message ?? 'バリデーションエラー'),
    );
  }

  // ユーザーIDとロールを取得
  const userResult = await getUserByAuthUserId(authUser.id);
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

  return ok({ userId, data: parsed.data });
};
