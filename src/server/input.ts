import { zValidator } from '@hono/zod-validator';
import { HTTPException } from 'hono/http-exception';

import { err } from '@/types/result';

import type { ValidationTargets } from 'hono';
import type { ZodType } from 'zod';

const INVALID_INPUT = 400;
const INVALID_INPUT_MESSAGE = '送った内容を確かめられませんでした';

/**
 * 送られてきた内容を読む、ただ1つの入口。スキーマに合わなければ、処理に進まずに、どの API も同じ失敗を返す。
 * 画面の型も、このスキーマから付く。
 */
export const input = <
  Schema extends ZodType,
  Target extends keyof ValidationTargets,
>(
  target: Target,
  schema: Schema,
) =>
  zValidator(target, schema, (result) => {
    if (result.success) return;
    throw new HTTPException(INVALID_INPUT, {
      cause: result.error.issues,
      res: Response.json(err({ message: INVALID_INPUT_MESSAGE }), {
        status: INVALID_INPUT,
      }),
    });
  });
