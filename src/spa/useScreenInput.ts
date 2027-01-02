import { useMemo } from 'react';
import { useMatches, useParams } from '@tanstack/react-router';

import { toSearchString } from './shownLocation';

import type { ScreenInput } from '@/types/screenInput';

/** 画面に渡す、URL の動的な部分と絞り込みの条件。 */
export const useScreenInput = (): ScreenInput => {
  const params = useParams({ strict: false });
  const search = useMatches({ select: toSearchString });
  return useMemo(
    () => ({ params, searchParams: new URLSearchParams(search) }),
    [params, search],
  );
};
