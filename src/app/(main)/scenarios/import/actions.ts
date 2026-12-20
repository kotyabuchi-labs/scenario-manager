'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import {
  checkDistributeUrlDuplicate,
  createScenario,
  getUserByAuthUserId,
} from '../adapter';
import { checkScenarioCreation } from '../scenarioCreationCheck';
import { importFormSchema } from './_components/schema';

import { checkRateLimit } from '@/lib/rateLimit';
import { fetchAndParseScenario } from '@/lib/scenario-fetcher';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { ParsedScenario } from '@/lib/scenario-fetcher';
import type { ImportFormValues } from './_components/schema';

/**
 * URLを解析してシナリオ情報を取得するServer Action
 */
export const parseScenarioUrlAction = async (
  url: string,
): Promise<Result<ParsedScenario>> => {
  // 認証確認
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return err(new Error('ログインが必要です'));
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

  // レートリミットチェック（URL解析: 1分5回）
  const rateLimitResult = await checkRateLimit({
    userId,
    action: 'parse_scenario_url',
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

  // 配布URLの重複チェック
  const urlDuplicateResult = await checkDistributeUrlDuplicate({
    distributeUrl: url,
  });

  if (!urlDuplicateResult.success) {
    return err(urlDuplicateResult.error);
  }

  if (urlDuplicateResult.data.isDuplicate) {
    return err(new Error('このURLのシナリオは既に登録されています'));
  }

  // URL解析
  return await fetchAndParseScenario(url);
};

/**
 * インポートしたシナリオを登録するServer Action
 */
export const createImportedScenarioAction = async (
  input: ImportFormValues,
): Promise<Result<{ scenarioId: string }>> => {
  const checkResult = await checkScenarioCreation(input, importFormSchema);
  if (!checkResult.success) {
    return err(checkResult.error);
  }

  const { userId, data } = checkResult.data;

  // シナリオ作成（ソース情報付き）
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
      sourceType: data.sourceType,
      sourceUrl: data.sourceUrl,
      sourceFetchedAt: new Date().toISOString(),
    },
    userId,
  );

  if (!createResult.success) {
    return err(createResult.error);
  }

  revalidatePath('/scenarios');

  return ok({ scenarioId: createResult.data.scenarioId });
};
