'use client';

import { useId, useRef } from 'react';
import { isNotNil } from 'ramda';

import { formatUnmatchedTarget } from '../../searchQuery';
import { SearchQueryInput } from '../SearchQueryInput';
import { SearchSyntaxHelp } from './SearchSyntaxHelp';
import * as styles from './styles';

import type { SearchQueryOptions } from '../../searchQuery';

type ScenarioKeywordSearchProps = SearchQueryOptions & {
  /** 入力中のキーワード（未確定） */
  value: string;
  onChange: (value: string) => void;
  /** Enter（モバイルは検索キー）で確定する */
  onSubmit: () => void;
  /** 名前から解決できなかったタグ・システム指定 */
  unmatched?: string[];
  /** 2ペインの狭い検索欄では小さい入力を使う */
  size?: 'sm' | 'lg';
  /** Enterキーの補助表示 */
  showSubmitHint?: boolean;
};

const formatUnmatchedMessage = (unmatched: string): string | null => {
  const target = formatUnmatchedTarget(unmatched);
  return isNotNil(target) ? `${target}は見つかりません` : null;
};

/** 一覧パネルのフリーワード検索欄。Enter で確定する */
export const ScenarioKeywordSearch = ({
  value,
  onChange,
  onSubmit,
  systems,
  tags,
  unmatched = [],
  size = 'lg',
  showSubmitHint = true,
}: ScenarioKeywordSearchProps) => {
  const hintId = useId();
  const searchRef = useRef<HTMLElement>(null);
  const unmatchedMessages = unmatched
    .map(formatUnmatchedMessage)
    .filter(isNotNil);

  return (
    <search
      ref={searchRef}
      aria-label="シナリオ検索"
      className={styles.searchArea}
    >
      <SearchQueryInput
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
        systems={systems}
        tags={tags}
        describedBy={hintId}
        size={size}
        showSubmitHint={showSubmitHint}
      />
      <SearchSyntaxHelp
        id={hintId}
        onSelectExample={(example) => onChange(example)}
        getSearchInput={() =>
          searchRef.current?.querySelector<HTMLElement>('[role="combobox"]') ??
          null
        }
      />
      {unmatchedMessages.length > 0 && (
        <output className={styles.searchStatus}>
          {unmatchedMessages.map((message) => (
            <span key={message}>{message}</span>
          ))}
        </output>
      )}
    </search>
  );
};
