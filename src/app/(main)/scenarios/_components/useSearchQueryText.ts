'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { formatCommittedSearchQuery, parseSearchQuery } from '../searchQuery';

import type {
  SystemItem,
  TagItem,
} from '@/components/blocks/FilterPanel/interface';
import type { FilterParams } from '../searchParams';

type UseSearchQueryTextOptions = {
  committed: FilterParams;
  systems: SystemItem[];
  tags: TagItem[];
  commitWith: (params: FilterParams) => boolean;
};

/**
 * URLへ確定済みの条件と検索欄の入力中テキストを双方向に同期する。
 */
export const useSearchQueryText = ({
  committed,
  systems,
  tags,
  commitWith,
}: UseSearchQueryTextOptions) => {
  const serializedCommitted = useMemo(
    () => formatCommittedSearchQuery(committed, { systems, tags }),
    [committed, systems, tags],
  );
  const [value, setValue] = useState(serializedCommitted);
  const submittedDisplay = useRef<string | null>(null);

  useEffect(() => {
    const wasAlreadyDisplayed =
      serializedCommitted === submittedDisplay.current;
    submittedDisplay.current = null;
    // Enter ですでに表示した条件が URL に反映されたときは、その後の入力を上書きしない。
    if (!wasAlreadyDisplayed) setValue(serializedCommitted);
  }, [serializedCommitted]);

  const submit = () => {
    const next = parseSearchQuery(value, { systems, tags });
    if (!commitWith(next)) return;
    const nextDisplay = formatCommittedSearchQuery(next, { systems, tags });
    submittedDisplay.current =
      nextDisplay === serializedCommitted ? null : nextDisplay;
    setValue(nextDisplay);
  };

  return { value, setValue, submit };
};

export type UseSearchQueryTextReturn = ReturnType<typeof useSearchQueryText>;
