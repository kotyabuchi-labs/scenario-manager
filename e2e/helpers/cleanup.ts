import { isNil } from 'ramda';

import {
  sharedSeedContextFromEnvironment,
  sharedSeedSessionPrefix,
} from '../fixtures/sharedSeedContext';
import { cleanupSharedSeedSession } from '../fixtures/sharedSeedSessionCleanup';

/**
 * E2Eテスト用のユニークなセッション名を生成する
 *
 * describe の直下で呼ぶ spec があり、test の列挙（--list）でも動くため、専用環境の外でも名前を返す。
 */
export function generateE2ESessionName(base: string): string {
  const local = sharedSeedContextFromEnvironment();
  const prefix = isNil(local)
    ? '[E2E]'
    : sharedSeedSessionPrefix(local.context);
  return `${prefix} ${Date.now()} ${base}`;
}

/**
 * 特定のセッションをクリーンアップする
 *
 * 並列テスト実行時に他プロジェクトのセッションを誤削除しないよう、
 * セッションIDを指定して削除する。専用環境の外では、アプリの接続設定（.env）を使わずに止める。
 */
export async function cleanupE2ESession(sessionId: string): Promise<void> {
  const local = sharedSeedContextFromEnvironment();
  if (isNil(local))
    throw new Error('pnpm test:e2e:shared-seed:local から実行してください。');
  await cleanupSharedSeedSession(local.connection, local.context, sessionId);
}
