'use client';

import { useSyncExternalStore } from 'react';

const COARSE_POINTER_QUERY = '(pointer: coarse)';

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(COARSE_POINTER_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

const getSnapshot = () => window.matchMedia(COARSE_POINTER_QUERY).matches;

const getServerSnapshot = () => false;

/** 主な入力が指（タッチ）かどうか。サーバーでは false。 */
export const useCoarsePointer = () =>
  useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
