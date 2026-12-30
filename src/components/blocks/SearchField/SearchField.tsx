'use client';

import { useRef } from 'react';
import { MagnifyingGlass, X } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Input } from '@/components/elements/input';

type SearchFieldProps = {
  /** 入力欄の名前 */
  label: string;
  placeholder: string;
  /** 入力中の語（まだ検索に使っていないもの） */
  value: string;
  onChange: (value: string) => void;
  /** Enter（スマホは検索キー）を押したとき */
  onSubmit: () => void;
};

/** 一覧の検索欄。入力しただけでは検索せず、Enter で確定する。 */
export const SearchField = ({
  label,
  placeholder,
  value,
  onChange,
  onSubmit,
}: SearchFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    onChange('');
    const input = inputRef.current;
    if (!isNil(input)) input.focus();
  };

  return (
    <search>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <Input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          focusStyle="field"
          size="lg"
          className={styles.input}
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          prefix={<MagnifyingGlass size={18} aria-hidden="true" />}
          suffix={
            <span className={styles.suffix}>
              {value !== '' && (
                <button
                  type="button"
                  aria-label="検索欄をクリア"
                  className={styles.clearButton}
                  onClick={handleClear}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
              <span className={styles.submitHint} aria-hidden="true">
                <kbd className={styles.keycap}>Enter</kbd>で検索
              </span>
            </span>
          }
        />
      </form>
    </search>
  );
};

export type { SearchFieldProps };
