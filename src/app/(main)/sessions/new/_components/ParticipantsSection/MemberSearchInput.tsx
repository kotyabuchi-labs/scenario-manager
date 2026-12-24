'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from 'react';
import { MagnifyingGlassIcon, SpinnerGapIcon } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { searchUsersAction } from '../../actions';
import { MEMBER_SEARCH_FAILED_MESSAGE } from '../../searchFailedMessages';
import { SearchFailure } from '../SearchFailure';
import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { err } from '@/types/result';

import type { UserSummary } from '../../actions';

type MemberSearchInputProps = {
  /** ユーザー選択時のコールバック */
  onSelect: (user: UserSummary) => void;
  /** 除外するユーザーID（既に追加済み + 自分自身） */
  excludeUserIds: string[];
};

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 2;

export const MemberSearchInput = ({
  onSelect,
  excludeUserIds,
}: MemberSearchInputProps) => {
  const inputId = useId();
  const listboxId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSummary[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // 待っている間に入力が変わったら、前の語の結果や失敗を出さない
  const latestQueryRef = useRef('');
  const shouldFocusInputRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // 候補を選ぶか入力を消して欄が空になったら、待っている検索を取り消し、あとから候補や失敗を出さない
  useEffect(() => {
    if (query !== '') return;
    latestQueryRef.current = '';
    if (timerRef.current) clearTimeout(timerRef.current);
    setFailureMessage(null);
  }, [query]);

  const search = useCallback(
    (value: string) => {
      setFailureMessage(null);
      startTransition(async () => {
        let result: Awaited<ReturnType<typeof searchUsersAction>>;
        try {
          result = await searchUsersAction(value);
        } catch {
          result = err({ message: MEMBER_SEARCH_FAILED_MESSAGE });
        }
        if (latestQueryRef.current !== value) return;

        const users = result.success
          ? result.data.filter((u) => !excludeUserIds.includes(u.user_id))
          : [];
        setResults(users);
        setIsOpen(users.length > 0);
        setActiveIndex(-1);
        setFailureMessage(result.success ? null : result.error.message);
      });
    },
    [excludeUserIds],
  );

  const handleSearch = useCallback(
    (value: string) => {
      latestQueryRef.current = value;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      if (value.length < MIN_QUERY_LENGTH) {
        setResults([]);
        setIsOpen(false);
        setActiveIndex(-1);
        setFailureMessage(null);
        return;
      }

      timerRef.current = setTimeout(() => search(value), DEBOUNCE_MS);
    },
    [search],
  );

  const handleRetry = () => {
    shouldFocusInputRef.current = true;
    search(query);
  };

  // 押した「再試行」は検索の間に消えるので、結果を選べる入力欄へフォーカスを戻す
  useEffect(() => {
    if (!isNil(failureMessage) || !shouldFocusInputRef.current) return;
    shouldFocusInputRef.current = false;
    inputRef.current?.focus();
  }, [failureMessage]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    handleSearch(value);
  };

  const handleSelect = (user: UserSummary) => {
    onSelect(user);
    setQuery('');
    setResults([]);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (results.length === 0) return;

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
        }
        setActiveIndex((prev) => (prev < results.length - 1 ? prev + 1 : 0));
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
        }
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
        break;
      }
      case 'Enter': {
        if (isOpen && activeIndex >= 0 && results[activeIndex]) {
          e.preventDefault();
          handleSelect(results[activeIndex]);
        }
        break;
      }
      case 'Escape': {
        setIsOpen(false);
        setActiveIndex(-1);
        break;
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const activeUserId =
    activeIndex >= 0 ? results[activeIndex]?.user_id : undefined;

  return (
    <FormField id={inputId} label="メンバーを招待">
      <div ref={containerRef} className={styles.memberSearch}>
        <div className={styles.memberSearch_inputWrapper}>
          <Input
            ref={inputRef}
            id={inputId}
            size="form"
            focusStyle="field"
            value={query}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="ユーザー名で検索"
            aria-expanded={isOpen}
            role="combobox"
            aria-controls={isOpen ? listboxId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              isOpen && activeUserId
                ? `${listboxId}-${activeUserId}`
                : undefined
            }
            autoComplete="off"
            prefix={<MagnifyingGlassIcon aria-hidden="true" />}
            aria-busy={isPending}
            suffix={
              isPending && (
                <SpinnerGapIcon
                  className={styles.memberSearch_loadingIcon}
                  aria-hidden="true"
                />
              )
            }
          />
        </div>

        {isOpen && results.length > 0 && (
          <div
            id={listboxId}
            role="listbox"
            aria-label="招待するメンバーの検索結果"
            className={styles.memberSearch_dropdown}
          >
            {results.map((user, index) => (
              <div
                key={user.user_id}
                id={`${listboxId}-${user.user_id}`}
                role="option"
                tabIndex={-1}
                aria-selected={index === activeIndex}
                data-active={index === activeIndex ? 'true' : undefined}
                className={styles.memberSearch_item}
                onClick={() => handleSelect(user)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect(user);
                  }
                }}
              >
                <Avatar
                  {...(user.image ? { src: user.image } : {})}
                  alt=""
                  size="md"
                  shape="square"
                  initial={Array.from(user.nickname)[0] ?? ''}
                />
                <div className={styles.memberSearch_itemText}>
                  <span className={styles.memberSearch_nickname}>
                    {user.nickname}
                  </span>
                  <span className={styles.memberSearch_username}>
                    @{user.user_name}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
        {isNil(failureMessage) ? null : (
          <SearchFailure message={failureMessage} onRetry={handleRetry} />
        )}
      </div>
    </FormField>
  );
};
