import { beforeEach, describe, expect, it, vi } from 'vitest';

import { err, ok } from '@/types/result';

const dependencies = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  checkScenarioNameDuplicate: vi.fn(),
}));

vi.mock('@/lib/currentUser', () => ({
  getCurrentUserId: dependencies.getCurrentUserId,
}));
vi.mock('../adapter', () => ({
  checkScenarioNameDuplicate: dependencies.checkScenarioNameDuplicate,
}));
// スキーマは、名前とシステムだけを確かめる形に差し替える。
vi.mock('../new/_components/schema', async () => {
  const { z } = await import('zod');
  return {
    scenarioFormSchema: z.object({
      name: z.string().min(1, 'シナリオ名を入力してください'),
      scenarioSystemId: z.string().min(1, 'システムを選択してください'),
    }),
  };
});

import { checkScenarioCreation } from '../scenarioCreationCheck';

const input = { name: '狂気山脈', scenarioSystemId: 'system-1' };

describe('checkScenarioCreation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dependencies.getCurrentUserId.mockResolvedValue(ok('user-1'));
    dependencies.checkScenarioNameDuplicate.mockResolvedValue(
      ok({ isDuplicate: false }),
    );
  });

  it('すべて通れば、検証した入力を返す', async () => {
    const result = await checkScenarioCreation(input);

    expect(result).toEqual(ok(input));
    expect(dependencies.checkScenarioNameDuplicate).toHaveBeenCalledWith(input);
  });

  it('利用者を確認できなければ、その理由のまま失敗し、入力の検証より先に止める', async () => {
    for (const reason of ['unauthenticated', 'unregistered', 'unavailable']) {
      const failure = err({ reason, message: `${reason} の案内` });
      dependencies.getCurrentUserId.mockResolvedValue(failure);

      expect(await checkScenarioCreation({ name: '' })).toStrictEqual(failure);
    }
    expect(dependencies.checkScenarioNameDuplicate).not.toHaveBeenCalled();
  });

  it('入力が正しくなければ、最初の検証エラーの文言で失敗する', async () => {
    const result = await checkScenarioCreation({ ...input, name: '' });

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe('シナリオ名を入力してください');
    expect(dependencies.checkScenarioNameDuplicate).not.toHaveBeenCalled();
  });

  it('重複を確かめられなければ、内部の文言を出さずに決まった文言で失敗する', async () => {
    dependencies.checkScenarioNameDuplicate.mockResolvedValueOnce(
      err(new Error('db down')),
    );

    expect(await checkScenarioCreation(input)).toStrictEqual(
      err({ message: 'シナリオの作成に失敗しました' }),
    );
  });

  it('同じシステムに同名があれば失敗する', async () => {
    dependencies.checkScenarioNameDuplicate.mockResolvedValue(
      ok({ isDuplicate: true }),
    );

    const result = await checkScenarioCreation(input);

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe(
        '同じシステムに同名のシナリオが既に登録されています',
      );
  });
});
