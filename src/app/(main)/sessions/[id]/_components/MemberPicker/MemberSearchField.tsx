'use client';

import { type RefObject, useEffect, useId } from 'react';
import { MagnifyingGlass, SpinnerGap } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SearchFailure } from '../../../_components/SearchFailure';
import { visuallyHidden } from '../../styles';
import * as styles from '../styles';

import { FieldError } from '@/components/elements/field-error/field-error';
import { Input } from '@/components/elements/input';

import type { FieldError as FormFieldError } from 'react-hook-form';

type MemberSearchFieldProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  isSearching: boolean;
  hasNoMatch: boolean;
  /** 下に並べている候補の人数。変わったら読み上げる */
  matchCount: number;
  failureMessage: string | null;
  /** 選ばずに送ろうとしたときなどの、選択の誤り */
  error: FormFieldError | undefined;
  onQueryChange: (value: string) => void;
  onRetry: () => void;
  /** 検索欄の下に並べる候補 */
} & React.PropsWithChildren;

/** 利用者を名前で探す欄。候補・検索の失敗・選択の誤りを、検索欄のすぐ下に出す */
export const MemberSearchField = ({
  inputRef,
  query,
  isSearching,
  hasNoMatch,
  matchCount,
  failureMessage,
  error,
  onQueryChange,
  onRetry,
  children,
}: MemberSearchFieldProps) => {
  const inputId = useId();
  const errorId = `${inputId}-error`;

  // 選ばずに送ろうとしたら、選び直せる検索欄へ移す。スマホで知らせが画面の外になるため
  useEffect(() => {
    // instanceof で絞るのは、台帳の抽出器が focus の呼び出し先を追えるようにするため
    const input = inputRef.current;
    if (!isNil(error) && input instanceof HTMLElement) input.focus();
  }, [error, inputRef]);

  return (
    <div className={styles.dialog_field}>
      <label htmlFor={inputId} className={styles.dialog_label}>
        利用者を探す
      </label>
      <Input
        ref={inputRef}
        id={inputId}
        // フォームに属させない。名前を探す Enter で、選んだ人に送ってしまわないため
        form=""
        enterKeyHint="search"
        size="form"
        focusStyle="field"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="例: はなこ、hanako_trpg"
        autoComplete="off"
        prefix={<MagnifyingGlass aria-hidden="true" />}
        suffix={
          isSearching ? (
            <SpinnerGap
              className={styles.memberSearch_spinner}
              aria-hidden="true"
            />
          ) : null
        }
        aria-busy={isSearching}
        aria-invalid={!isNil(error)}
        aria-describedby={isNil(error) ? undefined : errorId}
      />
      {/* 候補が多くても画面に入るよう、候補より上に出す */}
      <FieldError id={errorId} error={error} />
      {isNil(failureMessage) ? null : (
        <SearchFailure message={failureMessage} onRetry={onRetry} />
      )}
      {children}
      <output className={styles.dialog_note}>
        {hasNoMatch ? '一致する利用者がいません' : null}
        {matchCount > 0 ? (
          <span className={visuallyHidden}>候補が{matchCount}人います</span>
        ) : null}
      </output>
    </div>
  );
};

export type { MemberSearchFieldProps };
