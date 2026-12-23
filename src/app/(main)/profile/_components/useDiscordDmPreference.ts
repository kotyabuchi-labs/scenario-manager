'use client';

import { useOptimistic, useState, useTransition } from 'react';

import { updateDiscordDmPreference } from '../actions';
import { DISCORD_DM_SAVE_FAILED_MESSAGE } from './schema';

import { err } from '@/types/result';

type DiscordDmSaveResult = Awaited<
  ReturnType<typeof updateDiscordDmPreference>
>;

/** 切り替えをその場で表示に反映しながら保存し、失敗したら最後に保存した設定へ戻す。 */
export const useDiscordDmPreference = (initialEnabled: boolean) => {
  const [savedEnabled, setSavedEnabled] = useState(initialEnabled);
  const [enabled, setOptimisticEnabled] = useOptimistic(savedEnabled);
  const [result, setResult] = useState<DiscordDmSaveResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const save = (next: boolean) => {
    // disabled にするとキーボード操作中のフォーカスが外れるので、保存中は操作だけを無視する
    if (isPending) return;

    startTransition(async () => {
      setOptimisticEnabled(next);
      let saved: DiscordDmSaveResult;
      try {
        saved = await updateDiscordDmPreference(next);
      } catch {
        saved = err({ message: DISCORD_DM_SAVE_FAILED_MESSAGE });
      }

      startTransition(() => {
        if (saved.success) setSavedEnabled(next);
        setResult(saved);
      });
    });
  };

  return { enabled, isPending, result, save };
};

export type { DiscordDmSaveResult };
