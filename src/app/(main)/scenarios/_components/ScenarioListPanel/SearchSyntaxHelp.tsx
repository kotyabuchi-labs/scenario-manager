'use client';

import { useRef, useState } from 'react';
import { Question } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Modal } from '@/components/elements/modal';

type SearchSyntaxHelpProps = {
  /** 入口のボタンの id（検索欄の aria-describedby から参照する） */
  id: string;
  /** 選んだ例を検索欄に入れる */
  onSelectExample: (example: string) => void;
  /** 例を選んで閉じたあとに、フォーカスを移す検索欄 */
  getSearchInput: () => HTMLElement | null;
};

const SEARCH_EXAMPLES = [
  { example: '図書館', result: 'シナリオ名に「図書館」を含む' },
  { example: 'author:霧島', result: '作者名に「霧島」を含む' },
  {
    example: 'tags:ホラー,短編',
    result: '「ホラー」と「短編」の両方のタグ付き',
  },
  { example: 'system:エモクロアTRPG,シノビガミ', result: 'どちらかのシステム' },
  { example: 'players:3-4', result: 'プレイ人数 3〜4人' },
  { example: 'time:-3', result: 'プレイ時間 3時間以内' },
  { example: 'is:fav', result: 'お気に入り登録済み' },
  { example: 'is:played', result: 'プレイ済み' },
  { example: 'is:unplayed', result: '未プレイ' },
  { example: '-tags:ホラー', result: '「ホラー」のタグなし' },
  {
    example: 'ホラー players:4',
    result: 'シナリオ名に「ホラー」を含み、4人で遊べる',
  },
  {
    example: 'author:"霧島 あお"',
    result: '作者名に、空白の入った「霧島 あお」を含む',
  },
] as const;

/** 検索欄の下に置く「検索の書き方」の入口と、構文を解説するダイアログ */
export const SearchSyntaxHelp = ({
  id,
  onSelectExample,
  getSearchInput,
}: SearchSyntaxHelpProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const isSelectedRef = useRef(false);

  const handleOpen = () => {
    isSelectedRef.current = false;
    setIsOpen(true);
  };

  const handleSelect = (example: string) => {
    isSelectedRef.current = true;
    onSelectExample(example);
    setIsOpen(false);
  };

  return (
    <>
      <button
        id={id}
        type="button"
        className={styles.searchHelpTriggerClassName}
        onClick={handleOpen}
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
        finalFocus={() => (isSelectedRef.current ? getSearchInput() : null)}
      >
        <section
          aria-label="検索の書き方の本文"
          className={styles.searchHelp}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: 本文をキーボードでスクロールできるようにする
          tabIndex={0}
        >
          <p>例を選ぶと、検索欄に入力されます。</p>
          <table className={styles.searchHelpTable}>
            <thead>
              <tr>
                <th scope="col">書き方</th>
                <th scope="col">絞り込まれるシナリオ</th>
              </tr>
            </thead>
            <tbody>
              {SEARCH_EXAMPLES.map(({ example, result }) => (
                <tr key={example}>
                  <td>
                    <button
                      type="button"
                      className={styles.searchHelpExample}
                      onClick={() => handleSelect(example)}
                    >
                      {example}
                    </button>
                  </td>
                  <td>{result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </Modal>
    </>
  );
};
