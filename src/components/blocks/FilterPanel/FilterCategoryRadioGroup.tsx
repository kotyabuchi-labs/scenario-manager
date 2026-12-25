'use client';

import { isNil } from 'ramda';

import { RadioGroup } from '@/components/elements/radio-group';

import type { MouseEventHandler } from 'react';
import type {
  ScenarioCategoryCount,
  ScenarioCategoryCounts,
} from '@/app/(main)/scenarios/interface';
import type { ScenarioCategory } from '@/app/(main)/scenarios/searchParams';

type FilterCategoryRadioGroupProps = {
  category: ScenarioCategory | null;
  categoryCounts: ScenarioCategoryCounts;
  onChange: (category: ScenarioCategory | null) => void;
  onRequireLogin?: (() => void) | undefined;
};

const COUNT_UNIT = '件';

/** 件数があれば行の右端に出す（未ログインの個人の分類や、取得の失敗で件数が無いときは出さない） */
const toCount = (count: ScenarioCategoryCount) =>
  isNil(count) || count === 'unavailable'
    ? {}
    : { count: { value: count, unit: COUNT_UNIT } };

/** シナリオ分類を1つ選ぶラジオグループ */
export const FilterCategoryRadioGroup = ({
  category,
  categoryCounts,
  onChange,
  onRequireLogin,
}: FilterCategoryRadioGroupProps) => {
  // 未ログインの個人の分類は、クリックを取り消してログインを促す。
  // 取り消せば本物のラジオの checked も変わらないため、値と見た目がずれない
  // （onValueChange で弾くだけだと、値が変わらないため Ark が checked を戻さずに残る）
  const rejectUnavailable: MouseEventHandler = (event) => {
    event.preventDefault();
    onRequireLogin?.();
  };
  const items = [
    {
      label: 'すべて',
      ...toCount(categoryCounts.all),
      value: 'all',
    },
    {
      label: 'お気に入り',
      ...toCount(categoryCounts.fav),
      value: 'fav',
      onClickCapture: isNil(categoryCounts.fav) ? rejectUnavailable : undefined,
    },
    {
      label: 'プレイ済み',
      ...toCount(categoryCounts.played),
      value: 'played',
      onClickCapture: isNil(categoryCounts.played)
        ? rejectUnavailable
        : undefined,
    },
    {
      label: '未プレイ',
      ...toCount(categoryCounts.unplayed),
      value: 'unplayed',
      onClickCapture: isNil(categoryCounts.unplayed)
        ? rejectUnavailable
        : undefined,
    },
  ];

  return (
    <RadioGroup
      variant="list"
      orientation="vertical"
      aria-label="分類"
      name="scenario-category"
      items={items}
      value={category ?? 'all'}
      onValueChange={({ value }) => {
        if (value === 'all') {
          onChange(null);
          return;
        }
        if (value === 'fav' || value === 'played' || value === 'unplayed') {
          // ログインの案内は rejectUnavailable が出す。ここでは条件を変えないことだけを保証する
          if (isNil(categoryCounts[value])) return;
          onChange(value);
        }
      }}
    />
  );
};

export type { FilterCategoryRadioGroupProps };
