import { beforeEach, describe, expect, it, vi } from 'vitest';

import { err, ok } from '@/types/result';

const dependencies = vi.hoisted(() => ({
  getUser: vi.fn(),
  getUserByAuthUserId: vi.fn(),
  checkScenarioNameDuplicate: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: dependencies.getUser } }),
}));
vi.mock('../adapter', () => ({
  getUserByAuthUserId: dependencies.getUserByAuthUserId,
  checkScenarioNameDuplicate: dependencies.checkScenarioNameDuplicate,
}));
vi.mock('@/lib/rateLimit', () => ({
  checkRateLimit: dependencies.checkRateLimit,
}));
// 入口ごとのスキーマは、名前とシステムだけを確かめる形に差し替える（どちらを使うかを見分けるため文言を変える）。
vi.mock('../new/_components/schema', async () => {
  const { z } = await import('zod');
  return {
    scenarioFormSchema: z.object({
      name: z.string().min(1, '手入力: シナリオ名を入力してください'),
      scenarioSystemId: z.string().min(1, 'システムを選択してください'),
    }),
  };
});
vi.mock('../import/_components/schema', async () => {
  const { z } = await import('zod');
  return {
    importFormSchema: z.object({
      name: z.string().min(1, '取り込み: シナリオ名を入力してください'),
      scenarioSystemId: z.string().min(1, 'システムを選択してください'),
    }),
  };
});

import { checkScenarioCreation } from '../scenarioCreationCheck';

const input = { name: '狂気山脈', scenarioSystemId: 'system-1' };

describe('checkScenarioCreation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dependencies.getUser.mockResolvedValue({
      data: { user: { id: 'auth-1' } },
    });
    dependencies.getUserByAuthUserId.mockResolvedValue(
      ok({ userId: 'user-1', role: 'USER' }),
    );
    dependencies.checkRateLimit.mockResolvedValue(ok({ allowed: true }));
    dependencies.checkScenarioNameDuplicate.mockResolvedValue(
      ok({ isDuplicate: false }),
    );
  });

  it('すべて通れば、利用者 ID と検証した入力を返す', async () => {
    const result = await checkScenarioCreation(input, 'manual');

    expect(result).toEqual({
      success: true,
      data: { userId: 'user-1', data: input },
    });
    expect(dependencies.checkRateLimit).toHaveBeenCalledWith({
      userId: 'user-1',
      action: 'create_scenario',
      userRole: 'USER',
    });
    expect(dependencies.checkScenarioNameDuplicate).toHaveBeenCalledWith(input);
  });

  it('未ログインなら「ログインが必要です」で失敗し、入力の検証より先に止める', async () => {
    dependencies.getUser.mockResolvedValue({ data: { user: null } });

    const result = await checkScenarioCreation({ name: '' }, 'manual');

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe('ログインが必要です');
    expect(dependencies.getUserByAuthUserId).not.toHaveBeenCalled();
  });

  it('入力が正しくなければ、最初の検証エラーの文言で失敗する', async () => {
    const result = await checkScenarioCreation(
      { ...input, name: '' },
      'manual',
    );

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe('手入力: シナリオ名を入力してください');
    expect(dependencies.getUserByAuthUserId).not.toHaveBeenCalled();
  });

  it('取り込みのときは取り込みのスキーマで確かめる', async () => {
    const result = await checkScenarioCreation(
      { ...input, name: '' },
      'import',
    );

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe(
        '取り込み: シナリオ名を入力してください',
      );
  });

  it('利用者が見つからなければ「ユーザーが見つかりません」で失敗する', async () => {
    dependencies.getUserByAuthUserId.mockResolvedValue(ok(null));

    const result = await checkScenarioCreation(input, 'manual');

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe('ユーザーが見つかりません');
  });

  it('利用者を引く処理が失敗したら、そのエラーで失敗する', async () => {
    dependencies.getUserByAuthUserId.mockResolvedValue(
      err(new Error('db down')),
    );

    const result = await checkScenarioCreation(input, 'manual');

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.message).toBe('db down');
  });

  it('レート制限にかかったら、制限の文言で失敗し、重複は確かめない', async () => {
    dependencies.checkRateLimit.mockResolvedValue(
      ok({ allowed: false, message: '登録の上限に達しました' }),
    );

    const result = await checkScenarioCreation(input, 'manual');

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe('登録の上限に達しました');
    expect(dependencies.checkScenarioNameDuplicate).not.toHaveBeenCalled();
  });

  it('レート制限の文言が無ければ、共通の文言で失敗する', async () => {
    dependencies.checkRateLimit.mockResolvedValue(ok({ allowed: false }));

    const result = await checkScenarioCreation(input, 'manual');

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe(
        'しばらく時間をおいてから再度お試しください',
      );
  });

  it('同じシステムに同名があれば失敗する', async () => {
    dependencies.checkScenarioNameDuplicate.mockResolvedValue(
      ok({ isDuplicate: true }),
    );

    const result = await checkScenarioCreation(input, 'manual');

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe(
        '同じシステムに同名のシナリオが既に登録されています',
      );
  });
});
