'use client';

import { useState } from 'react';
import { Question } from '@phosphor-icons/react/ssr';

import { EXCLUSION_PREFIX, scenarioCategoryLabels } from '../../searchParams';
import * as styles from './styles';

import { Modal } from '@/components/elements/modal';

type SearchSyntaxHelpProps = {
  /** 入口のボタンの id（検索欄の aria-describedby から参照する） */
  id: string;
};

const SEARCH_KEY_GUIDES = [
  { example: 'author:作者名', target: '作者', how: '作者名の一部で探します' },
  {
    example: 'tags:ホラー,初心者向け',
    target: 'タグ',
    how: 'カンマ（,）で区切ると、すべてのタグを持つものに絞ります',
  },
  {
    example: 'system:クトゥルフ神話TRPG',
    target: 'システム',
    how: 'カンマ（,）で区切ると、いずれかのシステムのものに絞ります',
  },
  {
    example: 'players:3-4',
    target: 'プレイ人数',
    how: '数字ひとつ、または「最小-最大」の範囲で指定します（片側は省略できます）',
  },
  {
    example: 'time:2-4',
    target: 'プレイ時間',
    how: '時間単位で、players: と同じ書き方で指定します',
  },
  {
    example: 'is:fav',
    target: '分類',
    how: Object.entries(scenarioCategoryLabels)
      .map(([value, label]) => `${value}（${label}）`)
      .join('・'),
  },
] as const;

/** 検索欄の下に置く「検索の書き方」の入口と、構文を解説するダイアログ */
export const SearchSyntaxHelp = ({ id }: SearchSyntaxHelpProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        id={id}
        type="button"
        className={styles.searchHelpTriggerClassName}
        onClick={() => setIsOpen(true)}
      >
        <Question size={14} aria-hidden="true" />
        <span className={styles.searchHelpTriggerLabel}>検索の書き方</span>
      </button>
      <Modal
        open={isOpen}
        onOpenChange={({ open }) => setIsOpen(open)}
        title="検索の書き方"
        size="md"
        closeOnInteractOutside
        initialFocus="close"
      >
        <section
          aria-label="検索の書き方の本文"
          className={styles.searchHelp}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: 本文をキーボードでスクロールできるようにする
          tabIndex={0}
        >
          <section className={styles.searchHelpSection}>
            <h3 className={styles.searchHelpHeading}>基本</h3>
            <p>
              言葉を入れるとシナリオ名から探します。<code>キー:値</code>
              の形で書くと、その項目で絞り込みます。空白で区切って並べた条件は、すべてを満たすものに絞ります。
            </p>
          </section>

          <section className={styles.searchHelpSection}>
            <h3 className={styles.searchHelpHeading}>使えるキー</h3>
            <dl className={styles.searchHelpKeys}>
              {SEARCH_KEY_GUIDES.map(({ example, target, how }) => (
                <div key={example} className={styles.searchHelpKeyRow}>
                  <dt>
                    <code>{example}</code>
                  </dt>
                  <dd>
                    <strong className={styles.searchHelpKeyTarget}>
                      {target}
                    </strong>
                    。{how}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={styles.searchHelpSection}>
            <h3 className={styles.searchHelpHeading}>除外</h3>
            <p>
              条件の先頭に <code>{EXCLUSION_PREFIX}</code>{' '}
              を付けると、それに当てはまるものを除きます。言葉・作者・タグ・システム・分類に使えます。
            </p>
          </section>

          <section className={styles.searchHelpSection}>
            <h3 className={styles.searchHelpHeading}>空白を含む名前</h3>
            <p>
              値に空白やカンマが入るときは、<code>"</code> で囲みます。
            </p>
          </section>

          <section className={styles.searchHelpSection}>
            <h3 className={styles.searchHelpHeading}>入力中の操作</h3>
            <p>
              キーや値の候補が出ます。<kbd>↑</kbd> <kbd>↓</kbd> で選び、
              <kbd>Tab</kbd> で補完、<kbd>Enter</kbd> で検索します。
              左の絞り込みで選んだ条件も、この欄に反映されます。
            </p>
          </section>
        </section>
      </Modal>
    </>
  );
};
