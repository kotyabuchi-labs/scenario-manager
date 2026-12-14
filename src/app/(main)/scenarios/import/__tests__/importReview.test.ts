import { describe, expect, it } from 'vitest';

import {
  boothParsed,
  emptyParsed,
  taltoParsed,
} from '../__fixtures__/parsedScenario';
import {
  countReadItems,
  getEditedFields,
  getMissingChoices,
  toImportDefaults,
} from '../importReview';

import { HandoutTypes } from '@/db/enum';

describe('toImportDefaults', () => {
  it('BOOTHから読み込んだ事実情報と配布URLを初期値にする', () => {
    expect(toImportDefaults(boothParsed)).toStrictEqual({
      name: '霧の向こうの灯台',
      author: '灯台文庫',
      minPlayer: 2,
      maxPlayer: 4,
      minPlaytime: 120,
      maxPlaytime: 240,
      scenarioSystemId: '',
      description: '',
      scenarioImage: null,
      scenarioImageUrl: '',
      tagIds: [],
      distributeUrl: boothParsed.sourceUrl,
      sourceUrl: boothParsed.sourceUrl,
      sourceType: 'booth',
    });
  });

  it('TALTOから人数だけ読み込んだときは他の欄を空にする', () => {
    expect(toImportDefaults(taltoParsed)).toMatchObject({
      name: '',
      author: '',
      minPlayer: undefined,
      maxPlayer: 3,
      minPlaytime: undefined,
      maxPlaytime: undefined,
      distributeUrl: taltoParsed.sourceUrl,
      sourceUrl: taltoParsed.sourceUrl,
      sourceType: 'talto',
    });
  });

  it('秒を時間単位に丸め、分で保持する', () => {
    const parsed = {
      ...emptyParsed,
      minPlaytime: { value: 5399, confidence: 'high' },
      maxPlaytime: { value: 5400, confidence: 'high' },
    } as const;
    expect(toImportDefaults(parsed)).toMatchObject({
      minPlaytime: 60,
      maxPlaytime: 120,
    });
  });
});

describe('countReadItems', () => {
  it('読み込めた項目を数え、人数と時間は片側だけでも1項目とする', () => {
    expect(countReadItems(boothParsed)).toBe(4);
    expect(countReadItems(taltoParsed)).toBe(1);
    expect(
      countReadItems({
        ...emptyParsed,
        minPlaytime: boothParsed.minPlaytime,
      }),
    ).toBe(1);
    expect(countReadItems(emptyParsed)).toBe(0);
  });
});

describe('getEditedFields', () => {
  it('読み込めた欄だけを比較し、空にした欄も変更に含める', () => {
    const values = {
      ...toImportDefaults(taltoParsed),
      name: '手入力',
      minPlayer: 1,
      maxPlayer: '',
    };
    expect(getEditedFields(taltoParsed, values)).toEqual(['maxPlayer']);
    expect(getEditedFields(emptyParsed, values)).toEqual([]);
  });

  it('フォームの分と比較し、元の値に戻すと変更扱いを解除する', () => {
    const defaults = toImportDefaults(boothParsed);
    expect(
      getEditedFields(boothParsed, {
        ...defaults,
        name: '訂正後の名前',
        minPlaytime: 60,
      }),
    ).toEqual(['name', 'minPlaytime']);
    expect(
      getEditedFields(boothParsed, { ...defaults, minPlaytime: '120' }),
    ).toEqual([]);
  });
});

describe('getMissingChoices', () => {
  it('未選択のラベルを列挙し、HOの「なし」は選択済みとする', () => {
    expect(getMissingChoices(toImportDefaults(emptyParsed))).toEqual({
      labels: ['ゲームシステム', 'ハンドアウト形式'],
      message: 'ゲームシステムとハンドアウト形式を選んでください',
    });
    expect(getMissingChoices({ scenarioSystemId: 'coc' })).toEqual({
      labels: ['ハンドアウト形式'],
      message: 'ハンドアウト形式を選んでください',
    });
    expect(getMissingChoices({ handoutType: HandoutTypes.NONE.value })).toEqual(
      {
        labels: ['ゲームシステム'],
        message: 'ゲームシステムを選んでください',
      },
    );
    expect(
      getMissingChoices({
        scenarioSystemId: 'coc',
        handoutType: HandoutTypes.NONE.value,
      }),
    ).toEqual({
      labels: [],
      message: '登録するとシナリオ一覧に並びます',
    });
  });
});
