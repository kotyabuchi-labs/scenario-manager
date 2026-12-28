'use client';

import { useState } from 'react';

import * as styles from './styles';

type ScenarioResultStatusProps = {
  totalCount: number;
  /** 今の条件と並び順を表すもの。変わったら、検索が終わったときに件数を読み上げる */
  conditionKey: string;
  /** 前の条件の結果を出したまま、取り直している */
  isSearching: boolean;
  /** 今の条件の件数がまだ分からない（最初の取得中・条件を変えた取得に失敗） */
  isCountUnknown: boolean;
};

/**
 * 総件数を読み上げる文と「検索中」の表示。
 * 読み上げの領域は最初から置き、中の文だけを入れ替える（領域ごと出し入れすると読まれない）。
 * 開いたときの件数は領域の外に置き、条件を変えるまでは読み上げない。
 */
export const ScenarioResultStatus = ({
  totalCount,
  conditionKey,
  isSearching,
  isCountUnknown,
}: ScenarioResultStatusProps) => {
  const [initialKey] = useState(conditionKey);
  const [isConditionChanged, setIsConditionChanged] = useState(false);
  if (!isConditionChanged && conditionKey !== initialKey) {
    setIsConditionChanged(true);
  }

  const countText = `検索結果：${totalCount}件`;
  const isCountAnnounced =
    isConditionChanged && !isSearching && !isCountUnknown;

  return (
    <>
      {isCountAnnounced ? null : (
        <span className={styles.srOnly}>{countText}</span>
      )}
      <output className={isSearching ? styles.searchProgress : styles.srOnly}>
        {isSearching ? '検索中' : null}
        {/* 件数が同じでも条件が変わったら読み上げるよう、要素ごと入れ替える */}
        {isCountAnnounced ? <span key={conditionKey}>{countText}</span> : null}
      </output>
    </>
  );
};

export type { ScenarioResultStatusProps };
