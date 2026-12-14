'use client';

import { useEffect, useRef } from 'react';
import { useSetAtom } from 'jotai';

import { listReturnPositionAtom } from '@/components/blocks/TwoPaneLayout/useListReturnPosition';
import { useAuth } from '@/context';

/** ログイン・ログアウトで別の閲覧者の一覧位置を引き継がない。 */
export const ResetListReturnPosition = () => {
  const { user } = useAuth();
  const viewerId = user?.userId ?? null;
  const previousViewerId = useRef(viewerId);
  const setListReturnPosition = useSetAtom(listReturnPositionAtom);

  useEffect(() => {
    if (previousViewerId.current === viewerId) return;
    previousViewerId.current = viewerId;
    setListReturnPosition(null);
  }, [viewerId, setListReturnPosition]);

  return null;
};
