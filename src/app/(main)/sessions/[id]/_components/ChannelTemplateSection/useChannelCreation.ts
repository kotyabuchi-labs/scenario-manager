import {
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import {
  createSessionChannelsAction,
  getChannelProgressAction,
} from '../../actions';
import {
  CHANNEL_CREATION_UNCONFIRMED_MESSAGE,
  CHANNELS_NOT_CREATED_MESSAGE,
} from '../../messages';
import { CHECK_INTERVAL_MS } from './checkInterval';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import {
  isLoginExpired,
  saveFailureMessage,
  settleSave,
} from '@/lib/saveFailureMessage';

import type { RefObject } from 'react';

const MAX_CHECKS = 3;

/**
 * 作成を頼んだ返事が届かないときに、作成がどこまで進んだかを読む。
 * 読めなければ null。画面を離れたら読むのをやめる
 */
const readOutcome = async (
  sessionId: string,
  isMounted: RefObject<boolean>,
) => {
  for (let count = 0; count < MAX_CHECKS; count += 1) {
    await new Promise<void>((resolve) => {
      setTimeout(() => resolve(), CHECK_INTERVAL_MS);
    });
    if (!isMounted.current) return null;
    try {
      const progress = await getChannelProgressAction(sessionId);
      if (progress.success) return progress.data;
    } catch {
      // 返事が届かなければ、時間を置いて読み直す
    }
  }
  return null;
};

/** チャンネルの作成。作り終わると、画面の更新と同時に onFinished を呼ぶ */
export const useChannelCreation = (
  sessionId: string,
  onFinished: () => void,
) => {
  const [, startTransition] = useTransition();
  const [isCreating, showCreating] = useOptimistic(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const router = useRouter();
  const isMounted = useRef(false);
  const { showLoginExpired } = useLoginExpiredPrompt();

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const create = (guildId: string) => {
    setErrorMessage(undefined);
    startTransition(async () => {
      showCreating(true);
      const result = await settleSave(
        createSessionChannelsAction(sessionId, guildId),
      );
      const progress = isNil(result)
        ? await readOutcome(sessionId, isMounted)
        : undefined;
      if (!isMounted.current) return;
      startTransition(() => {
        if (isNil(result)) {
          if (isNil(progress)) {
            setErrorMessage(CHANNEL_CREATION_UNCONFIRMED_MESSAGE);
          } else if (progress === 'none') {
            setErrorMessage(CHANNELS_NOT_CREATED_MESSAGE);
          } else {
            // 作成中なら、取り直した画面が終わるまで確かめ続ける
            router.refresh();
            onFinished();
          }
        } else if (result.success) {
          onFinished();
        } else if (isLoginExpired(result.error)) {
          onFinished();
          showLoginExpired(CHANNELS_NOT_CREATED_MESSAGE);
        } else {
          setErrorMessage(
            'reason' in result.error
              ? saveFailureMessage(CHANNELS_NOT_CREATED_MESSAGE, result.error)
              : result.error.message,
          );
        }
      });
    });
  };

  return {
    isCreating,
    errorMessage,
    create,
    clearError: () => setErrorMessage(undefined),
  };
};
