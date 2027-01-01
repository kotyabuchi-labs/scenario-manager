'use client';

import { useOptimistic, useRef, useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { savePlayerSlotsAction } from '../../actions';
import { PLAYER_SLOTS_FAILED_MESSAGE } from '../../messages';
import {
  assignSlot,
  hasOverlap,
  listSavedAssignments,
  listSlotHolders,
} from './playerSlotAssignments';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmSave } from '@/lib/confirmSave';
import {
  isLoginExpired,
  saveFailureMessage,
  unconfirmedMessage,
} from '@/lib/saveFailureMessage';

import type { SessionParticipantView } from '../../../interface';
import type { PlayerSlotAssignment } from '../../schema';

/**
 * プレイヤーの PC 番号を選び、重なりが無ければすぐに全員分をまとめて保存する。
 * 重なっているあいだは保存せずに選択だけを持ち、解消したときにまとめて保存する
 */
export const usePlayerSlots = (
  sessionId: string,
  participants: SessionParticipantView[],
) => {
  const saved = listSavedAssignments(participants);
  const [optimistic, showOptimistic] =
    useOptimistic<PlayerSlotAssignment[]>(saved);
  const [draft, setDraft] = useState<PlayerSlotAssignment[]>([]);
  const unconfirmedKey = useRef<string | null>(null);
  const [, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const { showLoginExpired } = useLoginExpiredPrompt();
  // 続けて選んだときは前の保存を待ち、その結果を元の番号として送る
  const previousSave = useRef<Promise<void>>(Promise.resolve());
  const lastSaved = useRef({ participants, assignments: saved });
  const operation = `player-slots:${sessionId}`;

  const holderIds = new Set(
    listSlotHolders(participants).map(({ userId }) => userId),
  );
  // 重なっていた相手が参加をやめたら、保存していない選択は捨てる
  const overlapping = draft.filter(({ userId }) => holderIds.has(userId));
  const assignments = hasOverlap(overlapping) ? overlapping : optimistic;

  const save = async (next: PlayerSlotAssignment[]) => {
    const base =
      lastSaved.current.participants === participants
        ? lastSaved.current.assignments
        : saved;
    const values = { base, slots: next };
    const result = await confirmSave(
      unconfirmedKey,
      JSON.stringify(values),
      (isResend) => savePlayerSlotsAction(sessionId, values, isResend),
    );
    if (isNil(result)) {
      addMessage('danger', unconfirmedMessage('PC番号を保存できた'), operation);
      return;
    }
    if (result.success) {
      lastSaved.current = { participants, assignments: next };
    } else if (isLoginExpired(result.error)) {
      showLoginExpired(PLAYER_SLOTS_FAILED_MESSAGE);
    } else {
      addMessage(
        'danger',
        'reason' in result.error
          ? saveFailureMessage(PLAYER_SLOTS_FAILED_MESSAGE, result.error)
          : result.error.message,
        operation,
      );
    }
  };

  const saveAfter = async (
    previous: Promise<void>,
    next: PlayerSlotAssignment[],
  ) => {
    await previous;
    await save(next);
  };

  const selectSlot = (userId: string, slot: number | null) => {
    const next = assignSlot(assignments, userId, slot);
    if (hasOverlap(next)) {
      setDraft(next);
      return;
    }
    setDraft([]);
    clearOperation(operation);
    startTransition(async () => {
      showOptimistic(next);
      const current = saveAfter(previousSave.current, next);
      previousSave.current = current;
      await current;
    });
  };

  return { assignments, selectSlot };
};
