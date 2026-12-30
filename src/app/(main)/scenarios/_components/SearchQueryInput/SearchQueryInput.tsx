'use client';

import { Fragment, useId, useLayoutEffect, useMemo, useRef } from 'react';
import { MagnifyingGlass, X } from '@phosphor-icons/react/ssr';
import { isNil, isNotNil } from 'ramda';

import { getSearchQueryHighlights } from '../../searchQuery';
import { SearchSyntaxHelp } from '../ScenarioListPanel/SearchSyntaxHelp';
import * as styles from './styles';
import { useSearchCompletion } from './useSearchCompletion';

import { inputGroup } from '@/styled-system/recipes';

import type { SearchQueryOptions } from '../../searchQuery';

const COMPLETION_HEADINGS = {
  key: '絞り込み',
  tag: 'タグ',
  system: 'システム',
  category: '分類',
};

type SearchQueryInputProps = SearchQueryOptions & {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  size?: 'sm' | 'lg';
  showSubmitHint?: boolean;
};

/** 構文を強調し、カーソル位置のキーや値を補完する検索欄。書き方の説明の入口を下に添える。 */
export const SearchQueryInput = ({
  value,
  onChange,
  onSubmit,
  systems,
  tags,
  size = 'lg',
  showSubmitHint = true,
}: SearchQueryInputProps) => {
  const group = inputGroup({
    focusStyle: 'field',
    size: size === 'sm' ? 'xs' : 'lg',
  });
  const listId = useId();
  const headingId = `${listId}-heading`;
  const keysId = `${listId}-keys`;
  const hintId = `${listId}-hint`;
  const mirrorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Ark UI Combobox は入力全体を選択値として扱う。文中の範囲だけを差し替えるため、
  // ネイティブのテキスト入力に ARIA combobox の一覧を組み合わせる。
  const {
    inputRef,
    completion,
    activeIndex,
    updateSelection,
    handleBlur,
    handleChange,
    handleCompositionStart,
    handleCompositionEnd,
    handleKeyDown,
    handleKeyUp,
    handleComplete,
    handleApply,
    handleSubmit,
  } = useSearchCompletion({ value, onChange, onSubmit, systems, tags });
  const kind = completion?.kind;
  const items = completion?.items ?? [];
  const isOpen = isNotNil(kind) && items.length > 0;
  const getOptionId = (index: number) => `${listId}-option-${index}`;
  const activeId = isOpen ? getOptionId(activeIndex) : undefined;
  const highlights = useMemo(
    () => getSearchQueryHighlights(value, { systems, tags }),
    [value, systems, tags],
  );

  const syncScroll = () => {
    if (isNotNil(mirrorRef.current) && isNotNil(inputRef.current)) {
      mirrorRef.current.scrollLeft = inputRef.current.scrollLeft;
    }
  };

  useLayoutEffect(() => {
    syncScroll();
    const list = listRef.current;
    if (isNil(list) || isNil(activeId)) return;
    const option = list.ownerDocument.getElementById(activeId);
    if (isNil(option)) return;

    // 候補一覧の内側だけをスクロールさせる。
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  });

  return (
    <>
      <form onSubmit={handleSubmit} className={styles.field}>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: 入力欄の余白を押した場合も入力欄にフォーカスする */}
        <div
          className={group.root}
          onMouseDown={(event) => {
            if (event.target === inputRef.current) return;
            event.preventDefault();
            inputRef.current?.focus();
          }}
        >
          <span className={group.addon} aria-hidden="true">
            <MagnifyingGlass size={size === 'sm' ? 16 : 18} />
          </span>
          <div className={styles.textArea({ size })}>
            <div
              className={styles.mirror}
              ref={mirrorRef}
              data-user-value
              aria-hidden="true"
            >
              {highlights.map(
                ({ key, value: rawValue, isUnmatched, isExcluded }, index) => {
                  const previousEnd = highlights[index - 1]?.value[1] ?? 0;
                  const hasValue = rawValue[0] < rawValue[1];
                  const tone = isUnmatched
                    ? 'unmatched'
                    : isExcluded
                      ? 'exclude'
                      : 'include';
                  return (
                    <Fragment key={key[0]}>
                      {value.slice(previousEnd, key[0])}
                      <span className={styles.highlightKey({ tone, hasValue })}>
                        {value.slice(...key)}
                      </span>
                      {hasValue && (
                        <span className={styles.highlightValue({ tone })}>
                          {value.slice(...rawValue)}
                        </span>
                      )}
                    </Fragment>
                  );
                },
              )}
              {value.slice(highlights.at(-1)?.value[1] ?? 0)}
            </div>
            <input
              ref={inputRef}
              className={`${group.input} ${styles.textInput}`}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="シナリオ名・作者・タグで検索"
              value={value}
              role="combobox"
              aria-label="フリーワード検索"
              aria-describedby={hintId}
              aria-expanded={isOpen}
              aria-controls={listId}
              aria-activedescendant={activeId}
              aria-autocomplete="list"
              onChange={(event) => handleChange(event.currentTarget)}
              onClick={(event) => updateSelection(event.currentTarget, true)}
              onScroll={syncScroll}
              onBlur={handleBlur}
              onCompositionStart={handleCompositionStart}
              onCompositionEnd={(event) =>
                handleCompositionEnd(event.currentTarget)
              }
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
            />
          </div>
          {value !== '' && (
            <button
              type="button"
              aria-label="検索欄をクリア"
              className={styles.clearButton}
              // 入力欄からフォーカスを外さない（外側の onMouseDown は入力欄以外の押下でフォーカスを戻す）
              onClick={() => {
                onChange('');
                inputRef.current?.focus();
              }}
            >
              <X size={size === 'sm' ? 14 : 16} aria-hidden="true" />
            </button>
          )}
          {showSubmitHint && (
            <span className={styles.submitHint} aria-hidden="true">
              <kbd className={styles.keycap}>Enter</kbd>で検索
            </span>
          )}
        </div>
        <div className={styles.popup} hidden={!isOpen}>
          <div id={headingId} className={styles.listHeading}>
            {completion?.isExcluded
              ? '除外'
              : isNotNil(kind)
                ? COMPLETION_HEADINGS[kind]
                : null}
          </div>
          <div
            id={listId}
            ref={listRef}
            role="listbox"
            aria-labelledby={headingId}
            aria-describedby={keysId}
            className={styles.options({ size })}
          >
            {items.map((item, index) => (
              <div
                key={item.label}
                id={getOptionId(index)}
                role="option"
                aria-label={item.label}
                aria-description={item.description}
                aria-selected={index === activeIndex}
                tabIndex={-1}
                className={styles.option}
                onMouseDown={(event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  handleComplete(item);
                }}
                onClick={(event) => {
                  if (event.detail === 0) handleComplete(item);
                }}
              >
                <span className={styles.optionLabel}>
                  {isNil(item.match) ? (
                    item.label
                  ) : (
                    <>
                      {item.label.slice(0, item.match[0])}
                      <mark className={styles.match}>
                        {item.label.slice(...item.match)}
                      </mark>
                      {item.label.slice(item.match[1])}
                    </>
                  )}
                </span>
                {item.description && (
                  <span className={styles.optionDescription}>
                    {item.description}
                  </span>
                )}
                <span className={styles.optionShortcut} aria-hidden="true">
                  <kbd className={styles.keycap}>Tab</kbd>
                </span>
              </div>
            ))}
          </div>
          <hr className={styles.divider} />
          <div id={keysId} className={styles.help}>
            <span>
              <kbd>↑</kbd>
              <kbd>↓</kbd> 選択
            </span>
            <span>
              <kbd>Tab</kbd> 補完
            </span>
            <span>
              <kbd>Esc</kbd> 閉じる
            </span>
          </div>
        </div>
      </form>
      <SearchSyntaxHelp
        id={hintId}
        onSelectExample={(text) =>
          handleApply({ text, caret: text.length, index: null })
        }
        getSearchInput={() => inputRef.current}
      />
    </>
  );
};

export type { SearchQueryInputProps };
