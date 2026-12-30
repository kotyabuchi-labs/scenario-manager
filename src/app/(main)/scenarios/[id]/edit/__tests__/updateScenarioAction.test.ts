import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as adapter from '../../../adapter';
import { deleteUnusedScenarioImage } from '../../../unusedScenarioImage';
import { scenarioFixture } from '../../_components/ScenarioDetailPanel/fixtures';
import { updateScenarioAction } from '../actions';

import { getCurrentViewer } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, ok } from '@/types/result';

import type { ScenarioUpdateInput } from '../../../interface';

vi.mock('../../../adapter');
vi.mock('../../../unusedScenarioImage');
vi.mock('@/lib/currentUser');
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const ID = scenarioFixture.scenarioId;
const VALUES: ScenarioUpdateInput = {
  keepsImage: false,
  name: '深海より還る声',
  scenarioSystemId: 'coc7',
  handoutType: 'NONE',
  tagIds: [],
  author: undefined,
  description: undefined,
  scenarioImageUrl: 'https://example.com/new.png',
  distributeUrl: undefined,
};
const CAUSE = new Error('connection terminated');
const DB_ERROR = err(CAUSE);
const FAILED = err({ message: 'シナリオを更新できませんでした' });

describe('updateScenarioAction', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    vi.mocked(getCurrentViewer).mockResolvedValue(
      ok({ userId: 'owner', role: 'MEMBER' }),
    );
    vi.mocked(adapter.getScenarioById).mockResolvedValue(
      ok({ ...scenarioFixture, createdById: 'owner' }),
    );
    vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValue(ok(null));
    vi.mocked(adapter.updateScenario).mockResolvedValue(
      ok({ previousImageUrl: 'https://example.com/old.png' }),
    );
  });

  it('保存し、使わなくなった前の画像だけを後片付けする', async () => {
    expect(await updateScenarioAction(ID, VALUES)).toEqual(
      ok({ scenarioId: ID }),
    );
    expect(adapter.updateScenario).toHaveBeenCalledExactlyOnceWith(ID, VALUES);
    expect(deleteUnusedScenarioImage).toHaveBeenCalledExactlyOnceWith(
      'https://example.com/old.png',
    );
    // 一覧と詳細を、保存した内容で描き直す
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      ['/scenarios'],
      [`/scenarios/${ID}`],
    ]);
  });

  it(
    '登録で受け付けない値は保存しない',
    { meta: { criteria: ['scenarios.edit.validation.server'] } },
    async () => {
      for (const values of [
        { name: ' ' },
        { name: 'あ'.repeat(101) },
        { minPlayer: 0 },
        { maxPlayer: 21 },
        { minPlaytime: 59 },
        { maxPlaytime: 2881 },
        { minPlayer: 5, maxPlayer: 4 },
        { minPlaytime: 180, maxPlaytime: 120 },
      ]) {
        const result = await updateScenarioAction(ID, { ...VALUES, ...values });
        expect(result.success, JSON.stringify(values).slice(0, 80)).toBe(false);
      }
      expect(adapter.updateScenario).not.toHaveBeenCalled();
    },
  );

  it('画像を変えていなければ、保存に失敗しても画像を消さない', async () => {
    vi.mocked(adapter.updateScenario).mockResolvedValueOnce(DB_ERROR);
    const kept = { ...VALUES, keepsImage: true };
    expect((await updateScenarioAction(ID, kept)).success).toBe(false);
    expect(adapter.updateScenario).toHaveBeenCalledExactlyOnceWith(ID, kept);
    expect(deleteUnusedScenarioImage).not.toHaveBeenCalled();
  });

  /** 失敗を返し、保存せず、新しい画像だけを後片付けすることを確かめる。 */
  const rejectsBeforeSaving = async (expected: unknown) => {
    vi.mocked(deleteUnusedScenarioImage).mockClear();
    expect(await updateScenarioAction(ID, VALUES)).toStrictEqual(expected);
    expect(adapter.updateScenario).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(deleteUnusedScenarioImage).toHaveBeenCalledExactlyOnceWith(
      VALUES.scenarioImageUrl,
    );
  };

  it(
    '利用者を確認できなければ、その理由のまま返し、保存も画像の削除もしない',
    { meta: { commonEvidence: ['scenario-edit-viewer'] } },
    async () => {
      for (const reason of [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const) {
        const failure = err({ reason, message: `${reason} の案内` });
        vi.mocked(getCurrentViewer).mockResolvedValueOnce(failure);
        expect(await updateScenarioAction(ID, VALUES)).toStrictEqual(failure);
      }
      expect(adapter.getScenarioById).not.toHaveBeenCalled();
      expect(adapter.updateScenario).not.toHaveBeenCalled();
      expect(deleteUnusedScenarioImage).not.toHaveBeenCalled();
    },
  );

  it(
    '権限と重複は対処できる理由で返し、保存しない',
    { meta: { commonEvidence: ['scenario-edit-reasons'] } },
    async () => {
      vi.mocked(getCurrentViewer).mockResolvedValueOnce(
        ok({ userId: 'other', role: 'MEMBER' }),
      );
      await rejectsBeforeSaving(
        err({ message: 'この操作を行う権限がありません' }),
      );
      vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValueOnce(
        ok('registered'),
      );
      await rejectsBeforeSaving(
        err({
          message: '同じシステムに同名のシナリオが既に登録されています',
          duplicate: { field: 'name', scenarioId: 'registered' },
        }),
      );
    },
  );

  it(
    '今のシナリオか重複を確かめられなければ、決まった文言で返し、保存しない',
    { meta: { commonEvidence: ['scenario-edit-precondition-failure'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'scenarios']), 'error');
      vi.mocked(adapter.getScenarioById).mockResolvedValueOnce(DB_ERROR);
      await rejectsBeforeSaving(FAILED);
      vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValueOnce(
        DB_ERROR,
      );
      await rejectsBeforeSaving(FAILED);
      expect(logError.mock.calls).toHaveLength(2);
      expect(logError).toHaveBeenCalledWith(expect.anything(), CAUSE);
      vi.mocked(adapter.getScenarioById).mockResolvedValueOnce(ok(null));
      await rejectsBeforeSaving(FAILED);
    },
  );

  it(
    '保存に失敗すると、DB の文言をログにだけ残し、決まった文言で失敗を返す',
    { meta: { commonEvidence: ['scenario-edit-write-failure'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'scenarios']), 'error');
      vi.mocked(adapter.updateScenario).mockResolvedValueOnce(DB_ERROR);

      expect(await updateScenarioAction(ID, VALUES)).toStrictEqual(FAILED);
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        CAUSE,
      );
      expect(deleteUnusedScenarioImage).toHaveBeenCalledExactlyOnceWith(
        VALUES.scenarioImageUrl,
      );
    },
  );
});
