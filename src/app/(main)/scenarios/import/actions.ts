'use server';

import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';

import { checkDistributeUrlDuplicate, createScenario } from '../adapter';
import {
  checkScenarioCreation,
  failScenarioCreation,
} from '../scenarioCreationCheck';
import { SCENARIO_PARSE_FAILED_MESSAGE } from './parseFailedMessage';

import { getCurrentUser } from '@/db/currentUser';
import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rateLimit';
import { fetchAndParseScenario } from '@/lib/scenario-fetcher';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { ParsedScenario } from '@/lib/scenario-fetcher';
import type { ImportFormValues } from './_components/schema';

const logger = getAppLogger(['app', 'scenarios']);

/** 読み込めなかった原因をログに残し、画面に返す失敗にする。相手のサイトや DB の文言は返さない。 */
const failParse = (error: Error) => {
  logger.error`配布ページを読み込めませんでした: ${error}`;
  return err(toActionFailure(error, SCENARIO_PARSE_FAILED_MESSAGE));
};

/**
 * URLを解析してシナリオ情報を取得するServer Action
 */
export const parseScenarioUrlAction = async (
  url: string,
): Promise<Result<ParsedScenario, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return viewer;

  const userResult = await getCurrentUser();
  if (!userResult.success) return failParse(userResult.error);
  if (isNil(userResult.data)) {
    return failParse(new Error('利用者の行がありません'));
  }

  // レートリミットチェック（URL解析: 1分5回）
  const rateLimitResult = await checkRateLimit({
    userId: viewer.data,
    action: 'parse_scenario_url',
    userRole: userResult.data.role,
  });

  if (!rateLimitResult.success) return failParse(rateLimitResult.error);

  if (!rateLimitResult.data.allowed) {
    return err({
      message:
        rateLimitResult.data.message ??
        'しばらく時間をおいてから再度お試しください',
    });
  }

  // 配布URLの重複チェック
  const urlDuplicateResult = await checkDistributeUrlDuplicate({
    distributeUrl: url,
  });

  if (!urlDuplicateResult.success) return failParse(urlDuplicateResult.error);

  if (urlDuplicateResult.data.isDuplicate) {
    return err({ message: 'このURLのシナリオは既に登録されています' });
  }

  // URL解析
  const parsed = await fetchAndParseScenario(url);
  return parsed.success ? parsed : failParse(parsed.error);
};

/**
 * インポートしたシナリオを登録するServer Action
 */
export const createImportedScenarioAction = async (
  input: ImportFormValues,
): Promise<Result<{ scenarioId: string }, SaveFailure>> => {
  const checkResult = await checkScenarioCreation(input, 'import');
  if (!checkResult.success) return checkResult;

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
    return failScenarioCreation(createResult.error);
  }

  revalidatePath('/scenarios');

  return ok({ scenarioId: createResult.data.scenarioId });
};
