import { isNil } from 'ramda';

import {
  legacyContextFromEnvironment,
  legacySessionPrefix,
} from '../fixtures/legacyContext';
import { cleanupLegacySession } from '../fixtures/legacySessionCleanup';

/**
 * E2Eテスト用のユニークなセッション名を生成する
 *
 * describe の直下で呼ぶ spec があり、test の列挙（--list）でも動くため、専用環境の外でも名前を返す。
 */
export function generateE2ESessionName(base: string): string {
  const local = legacyContextFromEnvironment();
  const prefix = isNil(local) ? '[E2E]' : legacySessionPrefix(local.context);
  return `${prefix} ${Date.now()} ${base}`;
}

/**
 * 特定のセッションをクリーンアップする
 *
 * 並列テスト実行時に他プロジェクトのセッションを誤削除しないよう、
 * セッションIDを指定して削除する。専用環境の外では、アプリの接続設定（.env）を使わずに止める。
 */
export async function cleanupE2ESession(sessionId: string): Promise<void> {
  const local = legacyContextFromEnvironment();
  if (isNil(local))
    throw new Error('pnpm test:e2e:legacy:local から実行してください。');
  await cleanupLegacySession(local.connection, local.context, sessionId);
}
