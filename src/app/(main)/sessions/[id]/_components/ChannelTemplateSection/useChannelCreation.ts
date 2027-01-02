import {
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import { isEmpty, isNil } from 'ramda';

import {
  createSessionChannelsAction,
  findMissingMembersAction,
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
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type {
  BotPermissionCheck,
  GuildChoice,
} from '@/workers/discord-bot/channels/types';
import type {
  ChannelCreationFailure,
  MissingMemberNames,
} from '../../../interface';

type Destination = Pick<GuildChoice, 'guildId' | 'guildName'>;

/** 作成先に選んだサーバーと、そこにまだ入れない人 */
type MissingAt = MissingMemberNames & { guild: Destination };

/** Bot の権限が足りずに作れなかったこと */
type PermissionRejection = {
  guildId: string;
  botPermissions: BotPermissionCheck;
  rejectedAt: number;
};

type CreationFailure = { message: string; rejection?: PermissionRejection };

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

/** 入れない人の確認か、作成 */
type WaitingFor = 'members' | 'creation';

/**
 * チャンネルの作成。入れない人がいないかを確かめ、いれば作る前に知らせる。
 * 作成を頼むと onStarted を、作り終わると画面の更新と同時に onFinished を呼ぶ
 */
export const useChannelCreation = (
  sessionId: string,
  onStarted: () => void,
  onFinished: () => void,
) => {
  const [, startTransition] = useTransition();
  const [isCreating, showCreating] = useOptimistic(false);
  const [isChecking, setIsChecking] = useState(false);
  const [missing, setMissing] = useState<MissingAt>();
  const [failure, setFailure] = useState<CreationFailure>();
  const router = useRouter();
  const isMounted = useRef(false);
  /** いまの確認の番号。確かめている途中でやめたら、届いた結果を使わない */
  const checkId = useRef(0);
  const { showLoginExpired } = useLoginExpiredPrompt();

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const showFailure = (
    error: SaveFailure | ChannelCreationFailure,
    guildId: string,
  ) => {
    if (isLoginExpired(error)) {
      onFinished();
      showLoginExpired(CHANNELS_NOT_CREATED_MESSAGE);
    } else if ('reason' in error) {
      setFailure({
        message: saveFailureMessage(CHANNELS_NOT_CREATED_MESSAGE, error),
      });
    } else {
      const { message } = error;
      const botPermissions =
        'botPermissions' in error ? error.botPermissions : undefined;
      setFailure(
        isNil(botPermissions)
          ? { message }
          : {
              message,
              rejection: { guildId, botPermissions, rejectedAt: Date.now() },
            },
      );
    }
  };

  const startCreation = (guildId: string) =>
    startTransition(async () => {
      showCreating(true);
      onStarted();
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
            setFailure({ message: CHANNEL_CREATION_UNCONFIRMED_MESSAGE });
          } else if (progress === 'none') {
            setFailure({ message: CHANNELS_NOT_CREATED_MESSAGE });
          } else {
            // 作成中なら、取り直した画面が終わるまで確かめ続ける
            router.refresh();
            onFinished();
          }
        } else if (result.success) {
          onFinished();
        } else {
          showFailure(result.error, guildId);
        }
      });
    });

  const create = async (guild: Destination) => {
    setFailure(undefined);
    setIsChecking(true);
    checkId.current += 1;
    const id = checkId.current;
    const result = await settleSave(
      findMissingMembersAction(sessionId, guild.guildId),
    );
    if (!isMounted.current || checkId.current !== id) return;
    setIsChecking(false);
    if (isNil(result)) {
      setFailure({ message: CHANNELS_NOT_CREATED_MESSAGE });
    } else if (!result.success) {
      showFailure(result.error, guild.guildId);
    } else if (
      isEmpty(result.data.notInGuild) &&
      isEmpty(result.data.notLinked)
    ) {
      startCreation(guild.guildId);
    } else {
      setMissing({ ...result.data, guild });
    }
  };

  const waitingFor: WaitingFor | undefined = isCreating
    ? 'creation'
    : isChecking
      ? 'members'
      : undefined;

  /** 前の失敗と、入れない人の確認を消す */
  const reset = () => {
    setFailure(undefined);
    setMissing(undefined);
  };

  return {
    /** いま待っていること */
    waitingFor,
    missing,
    failure,
    create,
    /** 入れない人がいるまま作る */
    proceed: (guildId: string) => {
      reset();
      startCreation(guildId);
    },
    /** ダイアログを閉じた。確認はやめ、見終えた失敗は消す。始まった作成は続く */
    leave: () => {
      checkId.current += 1;
      setIsChecking(false);
      setFailure(undefined);
    },
    reset,
  };
};

export type {
  CreationFailure,
  Destination,
  MissingAt,
  PermissionRejection,
  WaitingFor,
};
