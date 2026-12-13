import { expect, it } from 'vitest';

import { createCiCheckError, readCiFailedCheck } from './ciCheckFailure';

import type { CiFailedCheck } from './ciCheckFailure';

it('自分で生成した照合失敗から固定名だけを読む', () => {
  const error = createCiCheckError('collection-digest');
  expect(readCiFailedCheck(error)).toBe('collection-digest');
  expect(error.message).toBe(
    'CI workerの全登録の収集結果がplannerと一致しません。',
  );
});

it('他の例外や同名プロパティを持つ値を照合失敗として読まない', () => {
  for (const value of [
    new Error('collection-digest'),
    { check: 'collection-digest' },
    Object.assign(new Error('x'), { check: 'plan-digest' }),
    null,
    'plan-digest',
  ]) {
    expect(readCiFailedCheck(value)).toBeUndefined();
  }
});

it('固定名以外では照合失敗を作らない', () => {
  const invalid = 'secret-token' as CiFailedCheck;
  expect(() => createCiCheckError(invalid)).toThrow();
});
