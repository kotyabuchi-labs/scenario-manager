'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { MagnifyingGlassIcon, SpinnerGapIcon } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SearchFailure } from '../../../_components/SearchFailure';
import { useMemberSearch } from '../../../memberSearch/useMemberSearch';
import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';

import type { UserSummary } from '../../../memberSearch/actions';

type MemberSearchInputProps = {
  /** ユーザー選択時のコールバック */
  onSelect: (user: UserSummary) => void;
  /** 除外するユーザーID（既に追加済み + 自分自身） */
  excludeUserIds: string[];
};

export const MemberSearchInput = ({
  onSelect,
  excludeUserIds,
}: MemberSearchInputProps) => {
  const inputId = useId();
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const {
    inputRef,
    query,
    results: found,
    failureMessage,
    isPending,
    changeQuery,
    clear,
    retry,
  } = useMemberSearch();
  const [shownResults, setShownResults] = useState(found);
  // 検索し直すたびに、閉じていた候補を開き、選んでいた位置を戻す
  if (shownResults !== found) {
    setShownResults(found);
    setIsOpen(true);
    setActiveIndex(-1);
  }
  const results = (found ?? []).filter(
    ({ user_id }) => !excludeUserIds.includes(user_id),
  );
  const isExpanded = isOpen && results.length > 0;

  const handleSelect = (user: UserSummary) => {
    onSelect(user);
    clear();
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
    <FormField id={inputId} label="参加者を追加">
      <div ref={containerRef} className={styles.memberSearch}>
        <div className={styles.memberSearch_inputWrapper}>
          <Input
            ref={inputRef}
            id={inputId}
            size="form"
            focusStyle="field"
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="例: はなこ、hanako_trpg"
            aria-expanded={isExpanded}
            role="combobox"
            aria-controls={isExpanded ? listboxId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              isExpanded && activeUserId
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

        {isExpanded && (
          <div
            id={listboxId}
            role="listbox"
            aria-label="追加する参加者の検索結果"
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
          <SearchFailure message={failureMessage} onRetry={retry} />
        )}
      </div>
    </FormField>
  );
};
