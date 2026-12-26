'use client';

import { useEffect } from 'react';

import { useAuth } from '@/context';
import { removeStaleFormDrafts } from '@/lib/formDraft';

/** 期限が過ぎたか、ほかの利用者が残した書きかけの入力を、アプリを開いたときと利用者が変わったときに消す。 */
export const StaleFormDraftCleaner = () => {
  const userId = useAuth().user?.userId;

  useEffect(() => removeStaleFormDrafts(userId), [userId]);

  return null;
};
