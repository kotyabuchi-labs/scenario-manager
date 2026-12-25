import { useEffect, useEffectEvent, useState, useTransition } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { scenarioListKeys } from '../../listQuery';
import {
  createReviewAction,
  deleteReviewAction,
  updateReviewAction,
} from '../actions';
import {
  REVIEW_DELETE_ERROR_MESSAGE,
  REVIEW_DELETE_UNKNOWN_MESSAGE,
  REVIEW_SAVE_FAILED_SUMMARY,
  REVIEW_SAVE_UNKNOWN_MESSAGE,
} from '../messages';
import {
  parseReviewDraft,
  type ReviewDraft,
  type ReviewFormValues,
} from '../schema';

import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { useAuth } from '@/context';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import {
  isLoginExpired,
  type SaveFailure,
  saveFailureMessage,
} from '@/lib/saveFailureMessage';

import type { Result } from '@/types/result';
import type { ReviewWithUser } from '../interface';
import type { ReviewChange } from '../reviewChange';

type OwnReviewOptions = {
  scenarioId: string;
  /** レビューの一覧を読み込めたか。読み込めなかったときはフォームを出せない */
  isLoaded: boolean;
  currentUserId: string | undefined;
  /** 開いたときに投稿済みだったか。確かめられなかったときは null */
  hasOwnReview: boolean | null;
  isPlayed: boolean | null;
  reviews: ReviewWithUser[];
  pendingChange: ReviewChange | null;
  previewChange: (change: ReviewChange) => void;
  saveChange: (change: ReviewChange) => void;
  /** 保存を待つ間、プレイ済みにした表示にする */
  onMarkPlayed: () => void;
};

/** 開いているダイアログ。played はフォームの上に重ねる */
type OwnReviewDialog =
  | { type: 'form' }
  | { type: 'played'; values: ReviewFormValues }
  | { type: 'delete'; userReviewId: string };

/** ログインの案内を開くきっかけ。save は、書いた内容を残してから開く */
type LoginRequest =
  | { type: 'write' }
  | { type: 'save'; draft: ReviewDraft }
  | { type: 'delete' };

const EMPTY_VALUES: ReviewFormValues = {
  rating: null,
  openComment: null,
  spoilerComment: null,
};

/** 保存の結果。応答が届かず、保存されたか分からないときは null */
const settle = async (
  save: Promise<Result<void, SaveFailure>>,
): Promise<Result<void, SaveFailure> | null> => {
  try {
    return await save;
  } catch {
    return null;
  }
};

/** 自分のレビューの投稿・編集・削除。押した直後に表示へ反映し、失敗したら元に戻す。 */
export const useOwnReview = ({
  scenarioId,
  isLoaded,
  currentUserId,
  hasOwnReview,
  isPlayed,
  reviews,
  pendingChange,
  previewChange,
  saveChange,
  onMarkPlayed,
}: OwnReviewOptions) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const openAuthPrompt = useAuthPrompt();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const deleteOperation = `review-delete:${scenarioId}`;
  const [isPending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<OwnReviewDialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** フォームの対象と最初の内容。formKey を変えると、フォームを作り直す */
  const [form, setForm] = useState<ReviewDraft & { formKey: number }>({
    formKey: 0,
    userReviewId: null,
    values: EMPTY_VALUES,
  });
  /** この画面で投稿か削除をしたあとの、投稿済みか */
  const [savedHasOwn, setSavedHasOwn] = useState<boolean | null>(null);
  const { draft, keepDraftForLogin, removeDraft } = useFormDraft({
    name: `review-${scenarioId}`,
    parse: parseReviewDraft,
    canRestore: isLoaded,
  });

  // 開き直したフォームの上に重なるように、ダイアログの状態を反映したあとに案内を開く。
  const [loginRequest, setLoginRequest] = useState<LoginRequest | null>(null);
  const openLogin = useEffectEvent((request: LoginRequest) => {
    switch (request.type) {
      case 'write':
        openAuthPrompt({ message: 'レビューを書くにはログインが必要です。' });
        break;
      case 'save':
        keepDraftForLogin(REVIEW_SAVE_FAILED_SUMMARY, request.draft);
        break;
      case 'delete':
        openAuthPrompt(
          createLoginExpiredRequest(REVIEW_DELETE_ERROR_MESSAGE, {
            isInputKept: false,
          }),
        );
        break;
    }
  });
  useEffect(() => {
    if (!isNil(loginRequest)) openLogin(loginRequest);
  }, [loginRequest]);

  const openForm = (next: ReviewDraft) => {
    setForm(({ formKey }) => ({ ...next, formKey: formKey + 1 }));
    setError(null);
    setDialog({ type: 'form' });
  };

  const [openedDraft, setOpenedDraft] = useState<ReviewDraft>();
  if (!isNil(draft) && draft !== openedDraft) {
    setOpenedDraft(draft);
    openForm(draft);
  }

  const hasReview = isNil(pendingChange)
    ? reviews.some(({ userId }) => userId === currentUserId) ||
      (savedHasOwn ?? hasOwnReview ?? false)
    : pendingChange.type !== 'delete';

  const createChange = (
    userReviewId: string,
    values: ReviewFormValues,
    userId: string,
  ): ReviewChange => {
    if (!isNil(form.userReviewId)) return { type: 'update', userId, values };
    const now = new Date().toISOString();
    return {
      type: 'create',
      review: {
        ...values,
        userReviewId,
        scenarioId,
        sessionId: null,
        userId,
        createdAt: now,
        updatedAt: now,
        role: null,
        user: {
          userId,
          nickname: user?.nickname ?? '',
          userName: '',
          image: user?.avatar ?? null,
        },
      },
    };
  };

  const save = (values: ReviewFormValues, isPlayedMarked: boolean) => {
    if (isPending || isNil(currentUserId)) return;
    const isEditing = !isNil(form.userReviewId);
    const userReviewId = form.userReviewId ?? ulid();
    const change = createChange(userReviewId, values, currentUserId);
    setError(null);
    setDialog(null);
    startTransition(async () => {
      previewChange(change);
      if (isPlayedMarked) onMarkPlayed();
      const target = { scenarioId, userReviewId };
      const result = await settle(
        isEditing
          ? updateReviewAction(target, values)
          : createReviewAction(target, values, isPlayedMarked),
      );
      if (result?.success) {
        saveChange(change);
        setSavedHasOwn(true);
        removeDraft();
        void queryClient.invalidateQueries({ queryKey: scenarioListKeys.all });
        return;
      }
      setDialog({ type: 'form' });
      if (isNil(result)) {
        setError(REVIEW_SAVE_UNKNOWN_MESSAGE);
        return;
      }
      if (isLoginExpired(result.error)) {
        setLoginRequest({
          type: 'save',
          draft: { userReviewId: form.userReviewId, values },
        });
        return;
      }
      setError(result.error.message);
    });
  };

  const remove = () => {
    if (dialog?.type !== 'delete' || isPending || isNil(currentUserId)) return;
    const { userReviewId } = dialog;
    const change: ReviewChange = { type: 'delete', userId: currentUserId };
    clearOperation(deleteOperation);
    setDialog(null);
    startTransition(async () => {
      previewChange(change);
      const result = await settle(
        deleteReviewAction({ scenarioId, userReviewId }),
      );
      if (result?.success) {
        saveChange(change);
        setSavedHasOwn(false);
        void queryClient.invalidateQueries({ queryKey: scenarioListKeys.all });
      } else if (isNil(result)) {
        addMessage('danger', REVIEW_DELETE_UNKNOWN_MESSAGE, deleteOperation);
      } else if (isLoginExpired(result.error)) {
        setLoginRequest({ type: 'delete' });
      } else {
        addMessage(
          'danger',
          saveFailureMessage(REVIEW_DELETE_ERROR_MESSAGE, result.error),
          deleteOperation,
        );
      }
    });
  };

  return {
    canWrite: !hasReview,
    isPending,
    dialog,
    form,
    error,
    write: () => {
      if (isNil(currentUserId)) {
        setLoginRequest({ type: 'write' });
        return;
      }
      if (!isPending) openForm({ userReviewId: null, values: EMPTY_VALUES });
    },
    edit: ({
      userReviewId,
      rating,
      openComment,
      spoilerComment,
    }: ReviewWithUser) => {
      if (isPending) return;
      openForm({
        userReviewId,
        values: { rating, openComment, spoilerComment },
      });
    },
    confirmDelete: (userReviewId: string) => {
      if (!isPending) setDialog({ type: 'delete', userReviewId });
    },
    submit: (values: ReviewFormValues) => {
      if (isNil(form.userReviewId) && isPlayed !== true) {
        setDialog({ type: 'played', values });
        return;
      }
      save(values, false);
    },
    post: (isPlayedMarked: boolean) => {
      if (dialog?.type === 'played') save(dialog.values, isPlayedMarked);
    },
    remove,
    closeDialog: () => setDialog(null),
    backToForm: () => setDialog({ type: 'form' }),
  };
};
