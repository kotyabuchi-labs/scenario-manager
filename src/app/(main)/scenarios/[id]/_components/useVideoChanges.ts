import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useState,
  useTransition,
} from 'react';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { createVideoAction, deleteVideoAction } from '../actions';
import {
  VIDEO_DELETE_ERROR_MESSAGE,
  VIDEO_DELETE_UNKNOWN_MESSAGE,
  VIDEO_SAVE_FAILED_SUMMARY,
  VIDEO_SAVE_UNKNOWN_MESSAGE,
} from '../messages';
import { parseVideoDraft, type VideoFormInput } from '../schema';
import { toVideoUrl } from '../videoUrl';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { useAuth } from '@/context';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import {
  isLoginExpired,
  saveFailureMessage,
  settleSave,
} from '@/lib/saveFailureMessage';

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
type VideoFormFailure = { message: string; field?: 'videoUrl' };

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
  const { showLoginExpired } = useLoginExpiredPrompt();
  const { addMessage, clearOperation } = useSystemMessageActions();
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
  /** フォームの最初の内容。formKey を変えると、フォームを作り直す */
  const [form, setForm] = useState({ formKey: 0, input: emptyInput });

  const openForm = (input: VideoFormInput) => {
    setForm(({ formKey }) => ({ formKey: formKey + 1, input }));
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
    keepDraftForLogin(VIDEO_SAVE_FAILED_SUMMARY, input, submitRef);
  });
  useEffect(() => {
    if (!isNil(expiredInput)) openLogin(expiredInput);
  }, [expiredInput]);

  const submit = (input: VideoFormInput) => {
    if (isPending || isNil(user)) return;
    const videoLinkId = ulid();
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
      const result = await settleSave(
        createVideoAction({ scenarioId, videoLinkId }, input),
      );
      if (result?.success) {
        removeDraft();
        return;
      }
      setDialog('form');
      if (isNil(result)) setFailure({ message: VIDEO_SAVE_UNKNOWN_MESSAGE });
      else if (isLoginExpired(result.error)) setExpiredInput({ ...input });
      else setFailure(result.error);
    });
  };

  const remove = () => {
    if (dialog !== 'delete' || isNil(videoToDelete) || isPending) return;
    const { videoLinkId } = videoToDelete;
    clearOperation(deleteOperation);
    setDialog(null);
    startTransition(async () => {
      showChange({ type: 'delete', videoLinkId });
      const result = await settleSave(
        deleteVideoAction({ scenarioId, videoLinkId }),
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
      if (!isPending) openForm(emptyInput);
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
