'use client';

import { FilterCategoryRadioGroup } from './FilterCategoryRadioGroup';
import { FilterCheckboxList } from './FilterCheckboxList';
import { FilterRangeField } from './FilterRangeField';
import { FilterSection } from './FilterSection';
import * as styles from './styles';
import { useRangeSlider } from './useRangeSlider';

import { Slider } from '@/components/elements/slider/slider';

import type { FilterPanelProps } from './interface';

const INITIAL_SHOW_COUNT = 5;

// スライダーの範囲定数
const PLAYER_MIN = 1;
const PLAYER_MAX = 10;
const PLAYTIME_MIN = 1;
const PLAYTIME_MAX = 20;

const formatPlayer = (v: number) => (v === PLAYER_MAX ? `${v}人+` : `${v}人`);
const formatPlaytime = (v: number) => (v === PLAYTIME_MAX ? `${v}h+` : `${v}h`);

/** panel の見出し行に出す範囲（例: 2〜4人 / 3〜20時間+） */
const formatRangeText = (range: number[], unit: string, max: number) => {
  const lower = range[0] ?? 0;
  const upper = range[1] ?? max;
  const upperText = `${upper}${unit}${upper === max ? '+' : ''}`;
  return lower === upper ? upperText : `${lower}〜${upperText}`;
};

/**
 * フィルターパネルコンポーネント
 * - variant: 'sidebar'（ドラフト）, 'bottomsheet'（モバイル）, 'panel'（常設パネルと即時適用シート）
 * - フィルターの状態管理はuseFilterState / useFilterDraftフックで行う
 * - 即時適用モード（useFilterState）では、スライダーはドラッグ終了・キー操作の確定時にだけ条件へ反映する
 */
export const FilterPanel = ({
  variant = 'sidebar',
  systems,
  tags,
  filterState,
  showSystems = true,
  showClear = true,
  categoryCounts,
  onRequireLogin,
}: FilterPanelProps) => {
  const {
    mode,
    params,
    setOption,
    setCategory,
    setPlayerRange,
    setPlaytimeRange,
    clearAll,
    activeFilterCount,
  } = filterState;
  const commitOnEnd = mode === 'immediate';

  const player = useRangeSlider({
    min: PLAYER_MIN,
    max: PLAYER_MAX,
    valueMin: params.minPlayer,
    valueMax: params.maxPlayer,
    onCommit: setPlayerRange,
    commitOnEnd,
  });
  const playtime = useRangeSlider({
    min: PLAYTIME_MIN,
    max: PLAYTIME_MAX,
    valueMin: params.minPlaytime,
    valueMax: params.maxPlaytime,
    onCommit: setPlaytimeRange,
    commitOnEnd,
  });

  const systemOptions = systems.map((s) => ({ id: s.systemId, name: s.name }));
  const tagOptions = tags.map((t) => ({ id: t.tagId, name: t.name }));

  const systemFilters = showSystems ? (
    <FilterCheckboxList
      legend="システム"
      options={systemOptions}
      includedIds={params.systems}
      excludedIds={params.notSystems}
      onChange={(id, state) => setOption('systems', id, state)}
      initialShowCount={INITIAL_SHOW_COUNT}
    />
  ) : null;
  const tagFilters = (
    <FilterCheckboxList
      legend="タグ"
      options={tagOptions}
      includedIds={params.tags}
      excludedIds={params.notTags}
      onChange={(id, state) => setOption('tags', id, state)}
      initialShowCount={INITIAL_SHOW_COUNT}
    />
  );

  const handleClearAll = () => {
    // 反映前の操作が残っていても、表示を明示的に戻す。
    player.reset();
    playtime.reset();
    clearAll();
  };

  const clearButton = showClear &&
    variant !== 'bottomsheet' &&
    activeFilterCount > 0 && (
      <button
        type="button"
        onClick={handleClearAll}
        className={styles.clearButton}
      >
        フィルターをクリア
      </button>
    );

  // 分類は見出しを付けない（モックどおり）。名前は radiogroup の aria-label が担う
  const categorySection = categoryCounts ? (
    <FilterCategoryRadioGroup
      category={params.is}
      categoryCounts={categoryCounts}
      onChange={setCategory}
      onRequireLogin={onRequireLogin}
    />
  ) : null;

  return (
    <div className={styles.filterPanel({ variant })}>
      {categorySection}
      {variant === 'panel' ? (
        <>
          <FilterRangeField
            label="プレイ人数"
            valueText={formatRangeText(player.range, '人', PLAYER_MAX)}
            value={player.range}
            min={PLAYER_MIN}
            max={PLAYER_MAX}
            onValueChange={player.onValueChange}
            onValueChangeEnd={player.onValueChangeEnd}
            formatValue={formatPlayer}
          />
          <FilterRangeField
            label="プレイ時間"
            valueText={formatRangeText(playtime.range, '時間', PLAYTIME_MAX)}
            value={playtime.range}
            min={PLAYTIME_MIN}
            max={PLAYTIME_MAX}
            onValueChange={playtime.onValueChange}
            onValueChangeEnd={playtime.onValueChangeEnd}
            formatValue={formatPlaytime}
          />

          {systemFilters}
          {tagFilters}
        </>
      ) : (
        <>
          {systemFilters}
          {tagFilters}

          {/* プレイ人数 / プレイ時間（広い時だけ横並び） */}
          <div className={styles.rangeContainer}>
            <div className={styles.rangeGrid}>
              <FilterSection label="プレイ人数">
                <div className={styles.sliderContainer}>
                  <Slider
                    aria-label="プレイ人数"
                    value={player.range}
                    onValueChange={player.onValueChange}
                    onValueChangeEnd={player.onValueChangeEnd}
                    getAriaValueText={(details) => formatPlayer(details.value)}
                    min={PLAYER_MIN}
                    max={PLAYER_MAX}
                    step={1}
                    range
                    showValue
                    formatValue={formatPlayer}
                    minLabel={formatPlayer(PLAYER_MIN)}
                    maxLabel={formatPlayer(PLAYER_MAX)}
                  />
                </div>
              </FilterSection>

              <FilterSection label="プレイ時間">
                <div className={styles.sliderContainer}>
                  <Slider
                    aria-label="プレイ時間"
                    value={playtime.range}
                    onValueChange={playtime.onValueChange}
                    onValueChangeEnd={playtime.onValueChangeEnd}
                    getAriaValueText={(details) =>
                      formatPlaytime(details.value)
                    }
                    min={PLAYTIME_MIN}
                    max={PLAYTIME_MAX}
                    step={1}
                    range
                    showValue
                    formatValue={formatPlaytime}
                    minLabel={formatPlaytime(PLAYTIME_MIN)}
                    maxLabel={formatPlaytime(PLAYTIME_MAX)}
                  />
                </div>
              </FilterSection>
            </div>
          </div>
        </>
      )}
      {/* bottomsheetは3ボタンフッターと重複するため非表示 */}
      {clearButton}
    </div>
  );
};
