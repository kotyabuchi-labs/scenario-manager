import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as adapter from '../adapter';
import { checkScenarioInput } from '../scenarioSaveCheck';

import { err, ok } from '@/types/result';

import type { ScenarioFormValues } from '../new/_components/schema';

vi.mock('../adapter');

const ID = 'own';
const FAILED = '保存に失敗しました';
const INPUT: ScenarioFormValues = {
  name: '狂気山脈',
  scenarioSystemId: 'coc7',
  handoutType: 'NONE',
  tagIds: [],
  author: undefined,
  description: undefined,
  scenarioImageUrl: undefined,
  distributeUrl: 'https://booth.pm/items/1',
};
const CURRENT = {
  name: INPUT.name,
  scenarioSystemId: INPUT.scenarioSystemId,
  distributeUrl: 'https://booth.pm/items/1',
};
const { checkScenarioNameDuplicate, checkDistributeUrlDuplicate } =
  vi.mocked(adapter);

describe('checkScenarioInput', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    checkScenarioNameDuplicate.mockResolvedValue(ok(null));
    checkDistributeUrlDuplicate.mockResolvedValue(ok(null));
  });

  it('重なりが無ければ、検証した入力を返す', async () => {
    expect(
      await checkScenarioInput(ID, { ...INPUT, name: ' 狂気山脈 ' }, FAILED),
    ).toEqual(ok(expect.objectContaining({ name: '狂気山脈' })));
  });

  it('入力が正しくなければ、重複を確かめずに検証の文言で失敗する', async () => {
    expect(
      await checkScenarioInput(ID, { ...INPUT, name: '' }, FAILED),
    ).toStrictEqual(err({ message: 'シナリオ名は必須です' }));
    expect(checkScenarioNameDuplicate).not.toHaveBeenCalled();
  });

  it('重複を確かめられなければ、内部の文言を出さずに決まった文言で失敗する', async () => {
    for (const check of [
      checkScenarioNameDuplicate,
      checkDistributeUrlDuplicate,
    ]) {
      check.mockResolvedValueOnce(err(new Error('db down')));
      expect(await checkScenarioInput(ID, INPUT, FAILED)).toStrictEqual(
        err({ message: FAILED }),
      );
    }
  });

  it('重なった欄と、既にあるシナリオの ID を返す', async () => {
    checkScenarioNameDuplicate.mockResolvedValueOnce(ok('same-name'));
    expect(await checkScenarioInput(ID, INPUT, FAILED)).toStrictEqual(
      err({
        message: '同じシステムに同名のシナリオが既に登録されています',
        duplicate: { field: 'name', scenarioId: 'same-name' },
      }),
    );
    checkDistributeUrlDuplicate.mockResolvedValueOnce(ok('same-url'));
    expect(await checkScenarioInput(ID, INPUT, FAILED)).toStrictEqual(
      err({
        message: 'この配布URLのシナリオは既に登録されています',
        duplicate: { field: 'distributeUrl', scenarioId: 'same-url' },
      }),
    );
  });

  it('保存するシナリオ自身との重なりは、重複にしない', async () => {
    checkScenarioNameDuplicate.mockResolvedValueOnce(ok(ID));
    checkDistributeUrlDuplicate.mockResolvedValueOnce(ok(ID));
    expect((await checkScenarioInput(ID, INPUT, FAILED)).success).toBe(true);
  });

  it('編集では、変えていない項目の重複を確かめない', async () => {
    const result = await checkScenarioInput(
      ID,
      { ...INPUT, author: '潮見', distributeUrl: `${CURRENT.distributeUrl}/` },
      FAILED,
      CURRENT,
    );
    expect(result.success).toBe(true);
    expect(checkScenarioNameDuplicate).not.toHaveBeenCalled();
    expect(checkDistributeUrlDuplicate).not.toHaveBeenCalled();
  });

  it('編集では、名前・システム・配布URLのうち変えたものだけを確かめる', async () => {
    for (const changed of [{ name: '深海' }, { scenarioSystemId: 'sw25' }]) {
      checkScenarioNameDuplicate.mockClear();
      await checkScenarioInput(ID, { ...INPUT, ...changed }, FAILED, CURRENT);
      expect(checkScenarioNameDuplicate).toHaveBeenCalledExactlyOnceWith({
        name: INPUT.name,
        scenarioSystemId: INPUT.scenarioSystemId,
        ...changed,
      });
    }
    expect(checkDistributeUrlDuplicate).not.toHaveBeenCalled();

    const distributeUrl = 'https://booth.pm/items/2';
    await checkScenarioInput(ID, { ...INPUT, distributeUrl }, FAILED, CURRENT);
    expect(checkDistributeUrlDuplicate).toHaveBeenCalledExactlyOnceWith(
      distributeUrl,
    );
  });
});
