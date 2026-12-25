import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as adapter from '../../adapter';
import { createScenarioAction } from '../actions';

import { getCurrentUser } from '@/db/currentUser';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

import type { UserRow } from '@/db/helpers';
import type { ScenarioFormValues } from '../_components/schema';

vi.mock('../../adapter');
vi.mock('@/db/currentUser');
vi.mock('@/lib/currentUser');
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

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

/** 回数の制限は利用者ごとに数えるので、呼ぶたびに別の利用者にする。 */
let viewerCount = 0;
const signIn = (role: UserRow['role'] = 'MEMBER') => {
  viewerCount += 1;
  vi.mocked(getCurrentUserId).mockResolvedValue(
    ok(`action-viewer-${viewerCount}`),
  );
  vi.mocked(getCurrentUser).mockResolvedValue(
    ok({ userId: `action-viewer-${viewerCount}`, role } as UserRow),
  );
};

const accepts = async (values: Partial<ScenarioFormValues>) => {
  signIn();
  vi.mocked(adapter.createScenario).mockClear();
  expect(await createScenarioAction({ ...VALUES, ...values })).toEqual(
    ok({ scenarioId: 'created' }),
  );
  expect(adapter.createScenario).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining(values),
    `action-viewer-${viewerCount}`,
  );
};
const rejects = async (values: Partial<ScenarioFormValues>) => {
  signIn();
  vi.mocked(adapter.createScenario).mockClear();
  expect(
    (await createScenarioAction({ ...VALUES, ...values })).success,
    JSON.stringify(values).slice(0, 80),
  ).toBe(false);
  expect(adapter.createScenario).not.toHaveBeenCalled();
};

describe('createScenarioAction', () => {
  beforeEach(() => {
    vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValue(
      ok({ isDuplicate: false }),
    );
    vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValue(
      ok({ isDuplicate: false }),
    );
    vi.mocked(adapter.createScenario).mockResolvedValue(
      ok({ scenarioId: 'created' }),
    );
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
  it('失敗の理由は Error ではなく文言だけのオブジェクトで返し、DB の文言は含めない', async () => {
    signIn();
    const dbError = err(new Error('duplicate key value'));
    const withUrl = { ...VALUES, distributeUrl: 'https://booth.pm/items/1' };
    const failed = err({ message: 'シナリオの作成に失敗しました' });

    vi.mocked(adapter.createScenario).mockResolvedValueOnce(dbError);
    expect(await createScenarioAction(VALUES)).toStrictEqual(failed);
    vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValueOnce(
      dbError,
    );
    expect(await createScenarioAction(withUrl)).toStrictEqual(failed);
    vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValueOnce(
      ok({ isDuplicate: true }),
    );
    expect(await createScenarioAction(withUrl)).toStrictEqual(
      err({ message: 'この配布URLのシナリオは既に登録されています' }),
    );
  });

  it(
    '運営は、同じ1時間に6件以上でも登録できる',
    { meta: { criteria: ['scenarios.new.limit.moderator-exempt'] } },
    async () => {
      const createSeven = async () => {
        const results: boolean[] = [];
        for (let index = 0; index < 7; index += 1)
          results.push(
            (
              await createScenarioAction({
                ...VALUES,
                name: `シナリオ${index}`,
              })
            ).success,
          );
        return results;
      };
      signIn('MODERATOR');
      expect(await createSeven()).toEqual(Array(7).fill(true));
      // 運営でなければ、同じ操作の6件目から止まる
      signIn('MEMBER');
      expect(await createSeven()).toEqual([
        ...Array(5).fill(true),
        false,
        false,
      ]);
    },
  );
});
