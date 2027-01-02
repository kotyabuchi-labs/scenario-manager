import { isNil } from 'ramda';

import { currentUserFailureStatus } from '@/lib/currentUser';

import type { Context, TypedResponse } from 'hono';
import type { Result } from '@/types/result';

/** 応答にすると Error の文言は消えるので、素のオブジェクトだけを受け付ける */
type PlainFailure = { message: string; name?: never };

type ResultStatus = 200 | 401 | 403 | 422 | 503;

const failureStatus = (error: PlainFailure | null): ResultStatus =>
  (isNil(error) || !('reason' in error)
    ? undefined
    : currentUserFailureStatus(error.reason)) ?? 422;

/** 処理の結果を、画面が readResult で受け取れる形で返す。失敗のときは、理由に応じたステータスを付ける。 */
export const sendResult = <Saved, Failure extends PlainFailure | null>(
  c: Context,
  result: Result<Saved, Failure>,
): Response & TypedResponse<Result<Saved, Failure>, ResultStatus, 'json'> =>
  c.json(result, result.success ? 200 : failureStatus(result.error)) as never;
