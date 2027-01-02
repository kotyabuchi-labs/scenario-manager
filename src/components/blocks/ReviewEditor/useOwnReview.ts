import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import {
  REVIEW_DELETE_ERROR_MESSAGE,
  REVIEW_DELETE_UNKNOWN_MESSAGE,
  REVIEW_SAVE_ERROR_MESSAGE,
  REVIEW_SAVE_UNKNOWN_MESSAGE,
} from '@/app/(main)/scenarios/[id]/messages';
import {
  parseReviewDraft,
  type ReviewDraft,
  type ReviewFormValues,
} from '@/app/(main)/scenarios/[id]/schema';
import { scenarioListKeys } from '@/app/(main)/scenarios/listQuery';
import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { useAuth } from '@/context';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { api } from '@/lib/api/client';
import { save } from '@/lib/api/save';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, saveFailureMessage } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';

import type { ReviewWithUser } from '@/app/(main)/scenarios/[id]/interface';
import type { ReviewChange } from '@/app/(main)/scenarios/[id]/reviewChange';

type OwnReviewOptions = {
  /** フォームの送信のボタン */
  submitRef: RefObject<HTMLButtonElement | null>;
  scenarioId: string;
  /** 投稿するレビューに結び付けるセッション */
  sessionId?: string | undefined;
  /** レビューの一覧を読み込めたか。読み込めなかったときはフォームを出せない */
  isLoaded: boolean;
  currentUserId: string | undefined;
  /** 開いたときに投稿済みだったか。確かめられなかったときは null */
  hasOwnReview: boolean | null;
  isPlayed: boolean | null;
  /** 読み込んだレビュー。自分のものがあるかを見る */
  reviews: Pick<ReviewWithUser, 'userId'>[];
  pendingChange: ReviewChange | null;
  previewChange: (change: ReviewChange) => void;
  saveChange: (change: ReviewChange) => void;
  /** 保存を待つ間、プレイ済みにした表示にする */
  onMarkPlayed: () => void;
};

type EditableReview = Pick<ReviewWithUser, 'userReviewId'> & ReviewFormValues;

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

/** 自分のレビューの投稿・編集・削除。押した直後に表示へ反映し、失敗したら元に戻す。 */
export const useOwnReview = ({
  submitRef,
  scenarioId,
  sessionId,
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
  const router = useRouter();
  const queryClient = useQueryClient();
  const openAuthPrompt = useAuthPrompt();
  const { addMessage, clearOperation } = useSystemMessageActions();
  /** 送ったが、結果の分からないままの操作 */
  const unconfirmedKey = useRef<string | null>(null);
  const deleteOperation = `review-delete:${scenarioId}`;
  const [isPending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<OwnReviewDialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  /**
   * フォームの対象と最初の内容。formKey を変えると、フォームを作り直す。
   * newReviewId は新しく投稿するレビューの ID。同じフォームから何度送っても、1件だけ投稿されるようにする。
   */
  const [form, setForm] = useState<
    ReviewDraft & { formKey: number; newReviewId: string }
  >(() => ({
    formKey: 0,
    newReviewId: ulid(),
    userReviewId: null,
    values: EMPTY_VALUES,
  }));
  /** この画面で投稿か削除をしたあとの、投稿済みか */
  const [savedHasOwn, setSavedHasOwn] = useState<boolean | null>(null);
  const openForm = (next: ReviewDraft) => {
    setForm(({ formKey }) => ({
      ...next,
      formKey: formKey + 1,
      newReviewId: ulid(),
    }));
    setError(null);
    setDialog({ type: 'form' });
  };

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `review-${scenarioId}`,
    parse: parseReviewDraft,
    canRestore: isLoaded,
    onRestore: openForm,
  });

  // 開き直したフォームの上に重なるように、ダイアログの状態を反映したあとに案内を開く。
  const [loginRequest, setLoginRequest] = useState<LoginRequest | null>(null);
  const openLogin = useEffectEvent((request: LoginRequest) => {
    switch (request.type) {
      case 'write':
        openAuthPrompt({ message: 'レビューを書くにはログインが必要です。' });
        break;
      case 'save':
        keepDraftForLogin(REVIEW_SAVE_ERROR_MESSAGE, request.draft, submitRef);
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
        sessionId: sessionId ?? null,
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

  const submitReview = (values: ReviewFormValues, isPlayedMarked: boolean) => {
    if (isPending || isNil(currentUserId)) return;
    const isEditing = !isNil(form.userReviewId);
    const userReviewId = form.userReviewId ?? form.newReviewId;
    const change = createChange(userReviewId, values, currentUserId);
    setError(null);
    // ダイアログのフォームは閉じると外れるので、失敗して開き直したときに戻す内容を残す
    setForm((current) => ({ ...current, values }));
    setDialog(null);
    startTransition(async () => {
      previewChange(change);
      if (isPlayedMarked) onMarkPlayed();
      const { id, result } = await sendNewRow(userReviewId, (sentId) => {
        return confirmSave(unconfirmedKey, sentId, () =>
          isEditing
            ? save(
                api.reviews[':userReviewId'].$put({
                  param: { userReviewId: sentId },
                  json: values,
                }),
                { refetch: router },
              )
            : save(
                api.reviews.$post({
                  json: {
                    target: { scenarioId, userReviewId: sentId, sessionId },
                    input: values,
                    isPlayedMarked,
                  },
                }),
                { refetch: router },
              ),
        );
      });
      setForm((current) => ({ ...current, newReviewId: id }));
      if (result?.success) {
        saveChange(createChange(id, values, currentUserId));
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
      // 結果の分からなかった前の投稿が済んでいれば、読み直した一覧に出る
      router.refresh();
    });
  };

  const remove = () => {
    if (dialog?.type !== 'delete' || isPending || isNil(currentUserId)) return;
    const { userReviewId } = dialog;
    const change: ReviewChange = { type: 'delete', userId: currentUserId };
    clearOperation(deleteOperation);
    // 削除したあとに書くフォームへ、前の内容を残さない
    setForm(({ formKey, newReviewId }) => ({
      formKey: formKey + 1,
      newReviewId,
      userReviewId: null,
      values: EMPTY_VALUES,
    }));
    setDialog(null);
    startTransition(async () => {
      previewChange(change);
      const result = await confirmSave(
        unconfirmedKey,
        `delete:${userReviewId}`,
        (isResend) =>
          save(
            api.reviews[':userReviewId'].$delete({
              param: { userReviewId },
              json: { isResend },
            }),
            { refetch: router },
          ),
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
        // 別の画面で削除済みなら、読み直した一覧から消える
        router.refresh();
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
    }: EditableReview) => {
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
      if (isPending) return;
      if (isNil(form.userReviewId) && isPlayed !== true) {
        setDialog({ type: 'played', values });
        return;
      }
      submitReview(values, false);
    },
    post: (isPlayedMarked: boolean) => {
      if (dialog?.type === 'played')
        submitReview(dialog.values, isPlayedMarked);
    },
    remove,
    closeDialog: () => setDialog(null),
    backToForm: () => setDialog({ type: 'form' }),
  };
};
