'use client';

import { useRef, useState } from 'react';
import { createListCollection, Listbox } from '@ark-ui/react/listbox';
import { MagnifyingGlass, Warning, X } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { ScenarioQuickSearchOption } from './ScenarioQuickSearchOption';
import * as styles from './styles';
import {
  QUICK_SEARCH_LIMIT,
  useScenarioQuickSearch,
} from './useScenarioQuickSearch';

import { SCENARIO_NAME_MAX_LENGTH } from '@/app/(main)/scenarios/new/_components/schema';
import {
  buildScenarioDetailHref,
  SCENARIO_LIST_PATH,
} from '@/app/(main)/scenarios/routePaths';
import { Input } from '@/components/elements/input';
import { RetryButton } from '@/components/elements/retry-button';

import type { Route } from 'next';

type ScenarioQuickSearchProps = {
  /** 選んだシナリオの詳細か、結果をすべて見る一覧を開く */
  onOpen: (href: Route) => void;
};

const SEE_ALL = 'see-all';

/** シナリオ名を入力すると、その場で結果が並び、選んだものを開ける検索欄。 */
export const ScenarioQuickSearch = ({ onOpen }: ScenarioQuickSearchProps) => {
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const { result, isCurrent, hasFailed, isSearching, retry } =
    useScenarioQuickSearch(input);
  const [movedValue, setMovedValue] = useState<string | null>(null);

  const scenarios = result?.scenarios ?? [];
  const hasMore = !isNil(result) && result.totalCount > QUICK_SEARCH_LIMIT;
  const values = [
    ...scenarios.map(({ scenarioId }) => scenarioId),
    ...(hasMore ? [SEE_ALL] : []),
  ];
  // 動かすまでは先頭を選ぶ。いまの入力の結果が届くまでは、Enter で開けないようどれも選ばない
  const selected = values.find((value) => value === movedValue) ?? values[0];
  const highlighted = isCurrent ? (selected ?? null) : null;

  const handleHighlightChange = (value: string | null) => {
    if (isCurrent && !isNil(value)) setMovedValue(value);
  };

  const handleSelect = (value: string) => {
    if (value !== SEE_ALL) {
      onOpen(buildScenarioDetailHref(value));
    } else if (!isNil(result)) {
      const query = new URLSearchParams({ q: result.name });
      onOpen(`${SCENARIO_LIST_PATH}?${query}` as Route);
    }
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    setMovedValue(null);
  };

  const handleClear = () => {
    handleInputChange('');
    inputRef.current?.focus();
  };

  // 押したボタンは検索の間に消えるので、続けて選べる入力欄に戻す
  const handleRetry = () => {
    inputRef.current?.focus();
    retry();
  };

  const getStatus = () => {
    if (isSearching) return values.length > 0 ? null : '検索しています';
    if (hasFailed || isNil(result)) return null;
    return result.totalCount === 0
      ? 'シナリオが見つかりません。名前を確かめてください。'
      : `${result.totalCount}件見つかりました`;
  };

  return (
    <Listbox.Root
      collection={createListCollection({ items: values })}
      value={[]}
      highlightedValue={highlighted}
      onHighlightChange={(details) =>
        handleHighlightChange(details.highlightedValue)
      }
      onSelect={(details) => handleSelect(details.value)}
      className={styles.root}
    >
      <Listbox.Label className={styles.srOnly}>検索結果</Listbox.Label>
      <Listbox.Input asChild>
        <Input
          ref={inputRef}
          role="combobox"
          aria-expanded={values.length > 0}
          aria-label="シナリオ名"
          placeholder="例: 夜明けのない図書館"
          maxLength={SCENARIO_NAME_MAX_LENGTH}
          value={input}
          onChange={(event) => handleInputChange(event.target.value)}
          prefix={<MagnifyingGlass size={16} aria-hidden="true" />}
          suffix={
            input === '' ? null : (
              <button
                type="button"
                aria-label="入力を消す"
                className={styles.clearButton}
                onClick={handleClear}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )
          }
        />
      </Listbox.Input>
      {/* 選んだ行までスクロールする仕組みが開いたときの一覧を見張るので、空でも置いておく */}
      <Listbox.Content className={styles.list} hidden={values.length === 0}>
        {scenarios.map((scenario) => (
          <ScenarioQuickSearchOption
            key={scenario.scenarioId}
            scenario={scenario}
            isHighlighted={highlighted === scenario.scenarioId}
          />
        ))}
        {hasMore ? (
          <Listbox.Item
            item={SEE_ALL}
            aria-selected={highlighted === SEE_ALL}
            className={styles.option}
          >
            <span className={styles.seeAllIcon} aria-hidden="true">
              <MagnifyingGlass size={18} />
            </span>
            <span className={styles.seeAllText}>
              「{result.name}」の検索結果をすべて見る
            </span>{' '}
            <span className={styles.count}>
              {result.totalCount}
              <span className={styles.srOnly}>件</span>
            </span>
          </Listbox.Item>
        ) : null}
      </Listbox.Content>
      {hasFailed ? (
        <div role="alert" className={styles.failure}>
          <Warning
            size={22}
            className={styles.failureIcon}
            aria-hidden="true"
          />
          <p>シナリオを検索できませんでした</p>
          <RetryButton
            variant="outline"
            status="secondary"
            onClick={handleRetry}
          />
        </div>
      ) : null}
      <output className={values.length > 0 ? styles.srOnly : styles.message}>
        {getStatus()}
      </output>
    </Listbox.Root>
  );
};

export type { ScenarioQuickSearchProps };
