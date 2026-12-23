import { NextResponse } from 'next/server';

import { getAppLogger } from '@/lib/logger';

const logger = getAppLogger(['app', 'sessions']);

/** セッションの取得の失敗を返す。DB のエラーの文面は応答に含めず、ログにだけ残す。 */
export const loadFailureResponse = (target: string, error: Error) => {
  logger.error`${target}を取得できませんでした: ${error}`;
  return NextResponse.json(
    { error: `${target}を取得できませんでした` },
    { status: 503 },
  );
};
