import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as adapter from '../../adapter';
import { deleteUnusedScenarioImage } from '../../unusedScenarioImage';
import { createScenarioAction } from '../actions';

import { idTakenError } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, ok } from '@/types/result';

import type { ScenarioFormValues } from '../_components/schema';

vi.mock('../../adapter');
vi.mock('../../unusedScenarioImage');
vi.mock('@/lib/currentUser');
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const ID = '01KD0000000000000000000001';
const VALUES: ScenarioFormValues = {
  name: '深海より還る声',
  scenarioSystemId: 'coc7',
  handoutType: 'NONE',
  tagIds: [],
  author: undefined,
  description: undefined,
  scenarioImageUrl: undefined,
  distributeUrl: undefined,
};

const accepts = async (values: Partial<ScenarioFormValues>) => {
  vi.mocked(adapter.createScenario).mockClear();
  expect(await createScenarioAction(ID, { ...VALUES, ...values })).toEqual(
    ok(undefined),
  );
  expect(adapter.createScenario).toHaveBeenCalledExactlyOnceWith(
    ID,
    'viewer',
    expect.objectContaining(values),
  );
};
const rejects = async (values: Partial<ScenarioFormValues>) => {
  vi.mocked(adapter.createScenario).mockClear();
  expect(
    (await createScenarioAction(ID, { ...VALUES, ...values })).success,
    JSON.stringify(values).slice(0, 80),
  ).toBe(false);
  expect(adapter.createScenario).not.toHaveBeenCalled();
};

describe('createScenarioAction', () => {
  beforeEach(() => {
    vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
    vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValue(ok(null));
    vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValue(ok(null));
    vi.mocked(adapter.createScenario).mockResolvedValue(ok(undefined));
  });

  it(
    'シナリオ名は100文字まで受け付ける',
    { meta: { criteria: ['scenarios.new.validation.name-max'] } },
    async () => {
      await accepts({ name: 'あ'.repeat(100) });
      await rejects({ name: 'あ'.repeat(101) });
    },
  );

  it(
    '作者名は100文字まで受け付ける',
    { meta: { criteria: ['scenarios.new.validation.author-max'] } },
    async () => {
      await accepts({ author: 'あ'.repeat(100) });
      await rejects({ author: 'あ'.repeat(101) });
    },
  );

  it(
    '概要は2000文字まで受け付ける',
    { meta: { criteria: ['scenarios.new.validation.description-max'] } },
    async () => {
      await accepts({ description: 'あ'.repeat(2000) });
      await rejects({ description: 'あ'.repeat(2001) });
    },
  );

  it(
    'プレイ人数は1〜20人だけを受け付ける',
    { meta: { criteria: ['scenarios.new.validation.player-range'] } },
    async () => {
      await accepts({ minPlayer: 1, maxPlayer: 20 });
      await rejects({ minPlayer: 0 });
      await rejects({ minPlayer: 0, maxPlayer: 4 });
      await rejects({ maxPlayer: 0 });
      await rejects({ minPlayer: 21 });
      await rejects({ minPlayer: 3, maxPlayer: 21 });
    },
  );

  it(
    'プレイ時間は1〜48時間（60〜2880分）だけを受け付ける',
    { meta: { criteria: ['scenarios.new.validation.playtime-range'] } },
    async () => {
      await accepts({ minPlaytime: 60, maxPlaytime: 2880 });
      await rejects({ minPlaytime: 59 });
      await rejects({ minPlaytime: 59, maxPlaytime: 120 });
      await rejects({ maxPlaytime: 59 });
      await rejects({ minPlaytime: 2881 });
      await rejects({ minPlaytime: 120, maxPlaytime: 2881 });
    },
  );

  it(
    '空白だけのシナリオ名を受け付けず、前後の空白は除いて保存する',
    { meta: { criteria: ['scenarios.new.validation.name-blank-server'] } },
    async () => {
      for (const name of [' ', '　', ' \n\t　']) await rejects({ name });
      await createScenarioAction(ID, { ...VALUES, name: '　深海より 還る声 ' });
      expect(adapter.createScenario).toHaveBeenCalledExactlyOnceWith(
        ID,
        'viewer',
        expect.objectContaining({ name: '深海より 還る声' }),
      );
    },
  );

  it(
    '最小が最大より大きい人数と時間を受け付けない',
    { meta: { criteria: ['scenarios.new.validation.min-max-order-server'] } },
    async () => {
      await accepts({
        minPlayer: 4,
        maxPlayer: 4,
        minPlaytime: 120,
        maxPlaytime: 120,
      });
      await rejects({ minPlayer: 5, maxPlayer: 4 });
      await rejects({ minPlaytime: 180, maxPlaytime: 120 });
    },
  );

  // Error を返すと、本番では文言が画面に届かない
  it(
    '失敗の理由は Error ではなく文言だけのオブジェクトで返し、DB の文言はログにだけ残す',
    { meta: { commonEvidence: ['scenario-create-rpc-failure'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'scenarios']), 'error');
      const dbError = err(new Error('duplicate key value'));
      const withUrl = { ...VALUES, distributeUrl: 'https://booth.pm/items/1' };
      const failed = err({ message: 'シナリオを登録できませんでした' });

      vi.mocked(adapter.createScenario).mockResolvedValueOnce(dbError);
      expect(await createScenarioAction(ID, VALUES)).toStrictEqual(failed);
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        dbError.success ? undefined : dbError.error,
      );
      vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValueOnce(
        dbError,
      );
      expect(await createScenarioAction(ID, withUrl)).toStrictEqual(failed);
      vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValueOnce(
        ok('registered'),
      );
      expect(await createScenarioAction(ID, withUrl)).toStrictEqual(
        err({
          message: 'この配布URLのシナリオは既に登録されています',
          duplicate: { field: 'distributeUrl', scenarioId: 'registered' },
        }),
      );
    },
  );

  it('形の違う ID では登録しない', async () => {
    vi.mocked(adapter.createScenario).mockClear();
    expect(await createScenarioAction('scenario-1', VALUES)).toStrictEqual(
      err({ message: 'シナリオを登録できませんでした' }),
    );
    expect(adapter.createScenario).not.toHaveBeenCalled();
  });

  it('ID がほかのシナリオと重なったら、振り直して送り直せるよう、画像を残して知らせる', async () => {
    const values = { ...VALUES, scenarioImageUrl: 'https://example.com/a.png' };
    vi.mocked(deleteUnusedScenarioImage).mockClear();
    vi.mocked(adapter.createScenario).mockResolvedValueOnce(
      err(idTakenError()),
    );
    expect(await createScenarioAction(ID, values)).toMatchObject({
      success: false,
      error: { isIdTaken: true },
    });
    expect(deleteUnusedScenarioImage).not.toHaveBeenCalled();

    vi.mocked(adapter.createScenario).mockResolvedValueOnce(
      err(new Error('statement timeout')),
    );
    await createScenarioAction(ID, values);
    expect(deleteUnusedScenarioImage).toHaveBeenCalledExactlyOnceWith(
      values.scenarioImageUrl,
    );
  });
});
