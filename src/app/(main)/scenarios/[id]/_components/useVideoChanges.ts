import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import { equals, isNil } from 'ramda';
import { ulid } from 'ulid';

import {
  VIDEO_DELETE_ERROR_MESSAGE,
  VIDEO_DELETE_UNKNOWN_MESSAGE,
  VIDEO_SAVE_ERROR_MESSAGE,
  VIDEO_SAVE_UNKNOWN_MESSAGE,
} from '../messages';
import { parseVideoDraft, type VideoFormInput } from '../schema';
import { toVideoUrl } from '../videoUrl';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { useAuth } from '@/context';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { api } from '@/lib/api/client';
import { save } from '@/lib/api/save';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, saveFailureMessage } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';

import type { RegistrableSession, VideoLinkWithSession } from '../interface';

type VideoChangesOptions = {
  /** フォームの送信のボタン */
  submitRef: RefObject<HTMLButtonElement | null>;
  scenarioId: string;
  /** 読み込めなかったときは null */
  videos: VideoLinkWithSession[] | null;
  registrableSessions: RegistrableSession[];
};

type VideoChange =
  | { type: 'create'; video: VideoLinkWithSession }
  | { type: 'delete'; videoLinkId: string };

/** 登録できなかった理由。field があれば、その欄の下に出す */
type VideoFormFailure = {
  message: string;
  field?: 'videoUrl';
};

const applyChange = (videos: VideoLinkWithSession[], change: VideoChange) => {
  if (change.type === 'delete')
    return videos.filter(
      ({ videoLinkId }) => videoLinkId !== change.videoLinkId,
    );
  const { video } = change;
  // 貼り付けた URL のままなので、保存したあとと同じ書き方にして並べる
  const videoUrl = toVideoUrl(video.videoUrl) ?? video.videoUrl;
  return [{ ...video, videoUrl }, ...videos];
};

/** プレイ動画の登録と削除。押した直後に一覧へ反映し、失敗したら元に戻す。 */
export const useVideoChanges = ({
  submitRef,
  scenarioId,
  videos,
  registrableSessions,
}: VideoChangesOptions) => {
  const { user } = useAuth();
  const router = useRouter();
  const { showLoginExpired } = useLoginExpiredPrompt();
  const { addMessage, clearOperation } = useSystemMessageActions();
  /** 送ったが、結果の分からないままの操作 */
  const unconfirmedKey = useRef<string | null>(null);
  const deleteOperation = `video-delete:${scenarioId}`;
  const [isPending, startTransition] = useTransition();
  const [shownVideos, showChange] = useOptimistic(videos ?? [], applyChange);
  const [dialog, setDialog] = useState<'form' | 'delete' | null>(null);
  /** 削除を確かめている動画。閉じていく間も文面を保つため、閉じても残す */
  const [videoToDelete, setVideoToDelete] =
    useState<VideoLinkWithSession | null>(null);
  const [failure, setFailure] = useState<VideoFormFailure | null>(null);
  const emptyInput: VideoFormInput = {
    videoUrl: '',
    title: '',
    sessionId: registrableSessions[0]?.gameSessionId ?? '',
    spoiler: false,
  };
  /**
   * フォームの最初の内容。formKey を変えると、フォームを作り直す。
   * sentId は、その内容を前に送ったときの動画の ID。まだ送っていなければ null
   */
  const [form, setForm] = useState<{
    formKey: number;
    input: VideoFormInput;
    sentId: string | null;
  }>({ formKey: 0, input: emptyInput, sentId: null });

  const openForm = (input: VideoFormInput) => {
    setForm(({ formKey }) => ({
      formKey: formKey + 1,
      input,
      sentId: null,
    }));
    setFailure(null);
    setDialog('form');
  };

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `video-${scenarioId}`,
    parse: parseVideoDraft,
    canRestore: !isNil(videos) && registrableSessions.length > 0,
    onRestore: openForm,
  });

  // 開き直したフォームの上に重なるように、ダイアログの状態を反映したあとに案内を開く。
  const [expiredInput, setExpiredInput] = useState<VideoFormInput | null>(null);
  const openLogin = useEffectEvent((input: VideoFormInput) => {
    keepDraftForLogin(VIDEO_SAVE_ERROR_MESSAGE, input, submitRef);
  });
  useEffect(() => {
    if (!isNil(expiredInput)) openLogin(expiredInput);
  }, [expiredInput]);

  const submit = (input: VideoFormInput) => {
    if (isPending || isNil(user)) return;
    // 前と同じ内容なら同じ ID で送り、前の登録が済んでいても1件だけになるようにする
    const videoLinkId =
      (equals(input, form.input) ? form.sentId : null) ?? ulid();
    const now = new Date().toISOString();
    const { userId, userName, nickname } = user;
    setFailure(null);
    // ダイアログのフォームは閉じると外れるので、失敗して開き直したときに戻す内容を残す
    setForm((current) => ({ ...current, input }));
    setDialog(null);
    startTransition(async () => {
      showChange({
        type: 'create',
        video: {
          ...input,
          title: input.title.trim(),
          videoLinkId,
          scenarioId,
          createdById: userId,
          createdAt: now,
          updatedAt: now,
          session: { gameSessionId: input.sessionId },
          user: { userId, userName, nickname },
        },
      });
      const { id, result } = await sendNewRow(videoLinkId, (sentId) =>
        confirmSave(unconfirmedKey, sentId, () =>
          save(
            api.videos.$post({
              json: { target: { scenarioId, videoLinkId: sentId }, input },
            }),
            { refetch: router },
          ),
        ),
      );
      setForm((current) => ({ ...current, sentId: id }));
      if (result?.success) {
        removeDraft();
        return;
      }
      setDialog('form');
      if (isNil(result)) setFailure({ message: VIDEO_SAVE_UNKNOWN_MESSAGE });
      else if (isLoginExpired(result.error)) setExpiredInput({ ...input });
      else {
        setFailure(result.error);
        // 結果の分からなかった前の登録が済んでいれば、読み直した一覧に出る
        router.refresh();
      }
    });
  };

  const remove = () => {
    if (dialog !== 'delete' || isNil(videoToDelete) || isPending) return;
    const { videoLinkId } = videoToDelete;
    clearOperation(deleteOperation);
    setDialog(null);
    startTransition(async () => {
      showChange({ type: 'delete', videoLinkId });
      const result = await confirmSave(
        unconfirmedKey,
        `delete:${videoLinkId}`,
        (isResend) =>
          save(
            api.videos[':videoLinkId'].$delete({
              param: { videoLinkId },
              json: { isResend },
            }),
            { refetch: router },
          ),
      );
      if (result?.success) return;
      if (isNil(result)) {
        addMessage('danger', VIDEO_DELETE_UNKNOWN_MESSAGE, deleteOperation);
      } else if (isLoginExpired(result.error)) {
        showLoginExpired(VIDEO_DELETE_ERROR_MESSAGE);
      } else {
        addMessage(
          'danger',
          saveFailureMessage(VIDEO_DELETE_ERROR_MESSAGE, result.error),
          deleteOperation,
        );
        // 別の画面で削除済みなら、読み直した一覧から行が消える
        router.refresh();
      }
    });
  };

  return {
    shownVideos,
    isPending,
    dialog,
    videoToDelete,
    form,
    failure,
    register: () => {
      if (isPending) return;
      // 結果の分からないままの登録があれば、送った内容のまま開き、送り直せるようにする
      if (!isNil(form.sentId) && unconfirmedKey.current === form.sentId) {
        setDialog('form');
      } else {
        openForm(emptyInput);
      }
    },
    confirmDelete: (video: VideoLinkWithSession) => {
      if (isPending) return;
      setVideoToDelete(video);
      setDialog('delete');
    },
    submit,
    remove,
    closeDialog: () => setDialog(null),
  };
};

export type { VideoFormFailure };
