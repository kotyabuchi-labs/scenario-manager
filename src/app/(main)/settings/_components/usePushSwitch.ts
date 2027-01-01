'use client';

import { useEffect, useOptimistic, useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { disablePush, enablePush } from '../pushActions';
import {
  PUSH_DISABLE_FAILED_MESSAGE,
  PUSH_ENABLE_FAILED_MESSAGE,
} from './pushSchema';
import { usePushEnvironment } from './usePushEnvironment';

import { confirmRepeatableSave } from '@/lib/confirmSave';
import {
  saveFailureMessage,
  unconfirmedMessage,
} from '@/lib/saveFailureMessage';
import {
  isBrowserSubscribed,
  subscribeBrowser,
  unsubscribeBrowser,
} from '@/lib/webPush/browserPush';
import { err } from '@/types/result';

/** ブラウザの登録を取り消す。残っても、次にアプリ設定を開いたときに取り消すので、失敗は無視する。 */
const discardBrowserSubscription = async () => {
  try {
    await unsubscribeBrowser();
  } catch {
    // 上のとおり、次に開いたときに取り消す
  }
};

/** ブラウザを登録し、届け先を返す。できなければ null（ブラウザの事情を含みうる中身は出さない） */
const registerBrowser = async () => {
  try {
    return await subscribeBrowser();
  } catch {
    return null;
  }
};

/** ブラウザの許可の小窓を出し、答えを返す。出せなければ null */
const askPermission = async () => {
  try {
    return await Notification.requestPermission();
  } catch {
    return null;
  }
};

const ENABLE_FAILED = err({ message: PUSH_ENABLE_FAILED_MESSAGE });

/** サーバーの届け先とブラウザの登録を突き合わせ、このブラウザが受け取れる状態かを返す。 */
const reconcile = async (isRegistered: boolean) => {
  if (isRegistered) return isBrowserSubscribed();
  await discardBrowserSubscription();
  return false;
};

/** 使っているブラウザで受け取るかを切り替える。オンにするときは、ブラウザの通知の許可を先に求める。 */
export const usePushSwitch = (isRegistered: boolean) => {
  const environment = usePushEnvironment();
  const isReady = environment?.availability === 'ready';
  // 突き合わせが済むまでは null。その間はサーバーの状態を見せる
  const [isReceiving, setIsReceiving] = useState<boolean | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, startTransition] = useTransition();
  const [isOn, showOn] = useOptimistic(
    (environment?.isAllowed ?? true) && (isReceiving ?? isRegistered),
  );

  useEffect(() => {
    if (!isReady) return;
    let isCurrent = true;
    reconcile(isRegistered)
      .catch(() => isRegistered)
      .then((receiving) => {
        if (isCurrent) setIsReceiving(receiving);
      });
    return () => {
      isCurrent = false;
    };
  }, [isReady, isRegistered]);

  // 許可が外れると、ブラウザの登録も消える。許可し直しても、オンにするまでは届かない
  const isAllowed = environment?.isAllowed;
  useEffect(() => {
    if (isAllowed === false) setIsReceiving(false);
  }, [isAllowed]);

  const turnOn = () => {
    startTransition(async () => {
      showOn(true);
      const subscription = await registerBrowser();
      const result = isNil(subscription)
        ? ENABLE_FAILED
        : await confirmRepeatableSave(() => enablePush(subscription));
      if (!result?.success) await discardBrowserSubscription();

      startTransition(() => {
        setIsReceiving(result?.success ?? false);
        setIsSaved(result?.success ?? false);
        if (isNil(result))
          setFailure(unconfirmedMessage('プッシュ通知をオンにできた'));
        else if (!result.success)
          setFailure(
            saveFailureMessage(PUSH_ENABLE_FAILED_MESSAGE, result.error),
          );
      });
    });
  };

  const turnOff = () => {
    startTransition(async () => {
      showOn(false);
      const result = await confirmRepeatableSave(disablePush);
      if (result?.success) await discardBrowserSubscription();

      startTransition(() => {
        if (result?.success) {
          setIsReceiving(false);
          setIsSaved(true);
          return;
        }
        setFailure(
          isNil(result)
            ? unconfirmedMessage('プッシュ通知をオフにできた')
            : saveFailureMessage(PUSH_DISABLE_FAILED_MESSAGE, result.error),
        );
      });
    });
  };

  const change = async (next: boolean) => {
    setFailure(null);
    setIsSaved(false);
    if (!next) {
      turnOff();
      return;
    }
    if (!environment?.isAllowed) {
      setIsAsking(true);
      // iPhone は、押した直後にしか許可を求められない。この前に通信や待ちを挟まない
      const permission = await askPermission();
      setIsAsking(false);
      if (isNil(permission)) setFailure(PUSH_ENABLE_FAILED_MESSAGE);
      if (permission !== 'granted') return;
    }
    turnOn();
  };

  return {
    environment,
    isOn,
    isAsking,
    /** 切り替えを受け付けないあいだ */
    isBusy: isAsking || isSaving || (isReady && isNil(isReceiving)),
    isSaved,
    failure,
    change,
  };
};
