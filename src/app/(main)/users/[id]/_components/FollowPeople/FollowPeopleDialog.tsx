'use client';

import { useRef, useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { removeFollowerAction } from '../../follow/actions';
import {
  REMOVE_FOLLOWER_FAILED_SUMMARY,
  REMOVE_FOLLOWER_UNKNOWN_MESSAGE,
} from '../../follow/messages';
import * as styles from '../styles';
import { FollowPeopleList } from './FollowPeopleList';
import { FOLLOW_LABELS, type FollowKind } from './kinds';

import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { Modal } from '@/components/elements/modal';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired, saveFailureMessage } from '@/lib/saveFailureMessage';

import type { FollowPerson } from '../../follow/adapter';

type FollowPeopleDialogProps = {
  kind: FollowKind;
  /** 読み込めなかったら null */
  people: FollowPerson[] | null;
  open: boolean;
  onClose: () => void;
};

/** フォロー中かフォロワーの一覧。フォロワーの一覧では、確認してから外せる。 */
export const FollowPeopleDialog = ({
  kind,
  people,
  open,
  onClose,
}: FollowPeopleDialogProps) => {
  const { title } = FOLLOW_LABELS[kind];
  const openAuthPrompt = useAuthPrompt();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const isRemoved = useRef(false);
  const [isRemoving, startRemove] = useTransition();
  // 閉じる動きの間も名前を出すため、確認を閉じても target は残す
  const [target, setTarget] = useState<FollowPerson | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removedNotice, setRemovedNotice] = useState('');

  const removeFollower = () => {
    if (isNil(target) || isRemoving) return;
    setRemoveError(null);
    startRemove(async () => {
      const result = await confirmRepeatableSave(() =>
        removeFollowerAction(target.userId),
      );
      if (isNil(result)) {
        setRemoveError(REMOVE_FOLLOWER_UNKNOWN_MESSAGE);
      } else if (result.success) {
        isRemoved.current = true;
        setIsConfirming(false);
        setRemovedNotice(`${target.nickname}さんをフォロワーから外しました`);
      } else if (isLoginExpired(result.error)) {
        setIsConfirming(false);
        openAuthPrompt(
          createLoginExpiredRequest(REMOVE_FOLLOWER_FAILED_SUMMARY, {
            isInputKept: false,
          }),
        );
      } else {
        setRemoveError(
          saveFailureMessage(REMOVE_FOLLOWER_FAILED_SUMMARY, result.error),
        );
      }
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={(details) => {
        if (!details.open) onClose();
      }}
      title={isNil(people) ? title : `${title} ${people.length}人`}
      size="md"
      initialFocus="close"
      closeOnInteractOutside
      closeButtonRef={closeButtonRef}
      outside={
        <ConfirmDialog
          tone="negative"
          open={isConfirming}
          onOpenChange={(details) => {
            if (!details.open) setIsConfirming(false);
          }}
          title={`${target?.nickname ?? ''}さんをフォロワーから外しますか？`}
          description={`${target?.nickname ?? ''}さんは「フォロワーのみ」の募集を見られなくなります。外したことは相手に通知されません。`}
          confirmLabel="外す"
          onConfirm={removeFollower}
          pending={isRemoving}
          error={removeError}
          onExitComplete={() => {
            // 外した人の行ごとメニューのボタンが消えるので、フォーカスを一覧に戻す
            const closeButton = closeButtonRef.current;
            if (isRemoved.current && closeButton instanceof HTMLElement)
              closeButton.focus();
            isRemoved.current = false;
          }}
        />
      }
    >
      <output className={styles.follow_removedNotice}>{removedNotice}</output>
      <FollowPeopleList
        kind={kind}
        people={people}
        onRemove={(person) => {
          setTarget(person);
          setRemoveError(null);
          setRemovedNotice('');
          setIsConfirming(true);
        }}
      />
    </Modal>
  );
};

export type { FollowPeopleDialogProps };
