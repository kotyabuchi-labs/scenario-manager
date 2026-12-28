import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { searchUsersAction, type UserSummary } from './actions';
import { MIN_QUERY_LENGTH } from './constants';
import { MEMBER_SEARCH_FAILED_MESSAGE } from './messages';

import { err } from '@/types/result';

const DEBOUNCE_MS = 300;

/** 利用者を名前で探す。入力が止まるのを待って検索し、入力欄・候補・失敗の状態を持つ。 */
export const useMemberSearch = () => {
  const [query, setQuery] = useState('');
  // 消してから、まだ検索の結果が出ていなければ null
  const [results, setResults] = useState<UserSummary[] | null>(null);
  // いまの入力で検索し終えたか。候補が無いのが、一致する人がいないためかを見分ける
  const [isSearched, setIsSearched] = useState(false);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // 待っている間に入力が変わったら、前の語の結果や失敗を出さない
  const latestQueryRef = useRef('');
  const shouldFocusInputRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const showResults = useCallback(
    (users: UserSummary[] | null, message: string | null) => {
      setResults(users);
      setFailureMessage(message);
    },
    [],
  );

  const search = useCallback(
    (value: string) => {
      setFailureMessage(null);
      setIsSearched(false);
      startTransition(async () => {
        let result: Awaited<ReturnType<typeof searchUsersAction>>;
        try {
          result = await searchUsersAction(value);
        } catch {
          result = err({ message: MEMBER_SEARCH_FAILED_MESSAGE });
        }
        if (latestQueryRef.current !== value) return;

        if (result.success) {
          showResults(result.data, null);
          setIsSearched(true);
        } else showResults([], result.error.message);
      });
    },
    [showResults],
  );

  const clear = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    latestQueryRef.current = '';
    setQuery('');
    setIsSearched(false);
    showResults(null, null);
  }, [showResults]);

  /** 入力を変え、2文字以上なら検索を予約する。待っている検索は取り消す */
  const changeQuery = useCallback(
    (value: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      latestQueryRef.current = value;
      setQuery(value);
      setIsSearched(false);

      if (value.length < MIN_QUERY_LENGTH) {
        showResults(null, null);
        return;
      }
      timerRef.current = setTimeout(() => search(value), DEBOUNCE_MS);
    },
    [search, showResults],
  );

  const retry = useCallback(() => {
    shouldFocusInputRef.current = true;
    search(latestQueryRef.current);
  }, [search]);

  // 押した「再試行」は検索の間に消えるので、結果を選べる入力欄へフォーカスを戻す
  useEffect(() => {
    if (!isNil(failureMessage) || !shouldFocusInputRef.current) return;
    shouldFocusInputRef.current = false;
    inputRef.current?.focus();
  }, [failureMessage]);

  return {
    inputRef,
    query,
    results,
    /** 検索し終えて、一致する利用者がいなかったか */
    hasNoMatch: isSearched && results?.length === 0,
    failureMessage,
    isPending,
    changeQuery,
    clear,
    retry,
  };
};
