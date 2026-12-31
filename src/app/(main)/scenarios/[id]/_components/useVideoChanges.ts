import {
  createElement,
  type RefObject,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { createVideoAction, deleteVideoAction } from '../actions';
import {
  VIDEO_DELETE_ERROR_MESSAGE,
  VIDEO_DELETE_UNKNOWN_MESSAGE,
  VIDEO_SAVE_ERROR_MESSAGE,
  VIDEO_SAVE_UNKNOWN_MESSAGE,
} from '../messages';
import { parseVideoDraft, type VideoFormInput } from '../schema';
import { toVideoUrl } from '../videoUrl';
import { CheckVideoListButton } from './CheckVideoListButton';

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
  /** 節の見出し。一覧を読み直すときのフォーカスの移り先 */
  headingRef: RefObject<HTMLHeadingElement | null>;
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

/** 登録できたか分からないか。この文は保存の処理だけが入れるので、同じ意味の値を別に持たない */
const isSaveUnknown = (failure: VideoFormFailure | null) =>
  failure?.message === VIDEO_SAVE_UNKNOWN_MESSAGE;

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
  headingRef,
  scenarioId,
  videos,
  registrableSessions,
}: VideoChangesOptions) => {
  const router = useRouter();
  const { user } = useAuth();
  const { showLoginExpired } = useLoginExpiredPrompt();
  const { addMessage, addMessageWithNextStep, clearOperation } =
    useSystemMessageActions();
  const deleteOperation = `video-delete:${scenarioId}`;
  const [isPending, startTransition] = useTransition();
  const [shownVideos, showChange] = useOptimistic(videos ?? [], applyChange);
  const [dialog, setDialog] = useState<'form' | 'delete' | null>(null);
  /** 削除を確かめている動画。閉じていく間も文面を保つため、閉じても残す */
  const [videoToDelete, setVideoToDelete] =
    useState<VideoLinkWithSession | null>(null);
  const [failure, setFailure] = useState<VideoFormFailure | null>(null);
  /** 登録できたか分からない内容を、フォームに残しているか */
  const [hasUnconfirmedInput, setHasUnconfirmedInput] = useState(false);
  const emptyInput: VideoFormInput = {
    videoUrl: '',
    title: '',
    sessionId: registrableSessions[0]?.gameSessionId ?? '',
    spoiler: false,
  };
  /** フォームの最初の内容。formKey を変えると、フォームを作り直す */
  const [form, setForm] = useState({ formKey: 0, input: emptyInput });

  const inputUrl = toVideoUrl(form.input.videoUrl);
  const isUnconfirmed = hasUnconfirmedInput || isSaveUnknown(failure);
  // 一覧に出ていれば登録できているので、内容を残さない
  if (
    isUnconfirmed &&
    dialog !== 'form' &&
    videos?.some(({ videoUrl }) => videoUrl === inputUrl)
  ) {
    setHasUnconfirmedInput(false);
    setFailure(null);
  }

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
    keepDraftForLogin(VIDEO_SAVE_ERROR_MESSAGE, input, submitRef);
  });
  useEffect(() => {
    if (!isNil(expiredInput)) openLogin(expiredInput);
  }, [expiredInput]);

  const reloadList = () => startTransition(() => router.refresh());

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

  /** 削除できたか分からないときの知らせに添えるボタン */
  const checkDeletedButton = createElement(CheckVideoListButton, {
    onClick: () => {
      clearOperation(deleteOperation);
      const heading = headingRef.current;
      if (heading instanceof HTMLElement) {
        heading.focus();
        reloadList();
      } else {
        // 知らせは画面を移っても残るので、一覧のある画面へ戻る
        router.push(`/scenarios/${scenarioId}`);
      }
    },
  });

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
        addMessageWithNextStep(
          'danger',
          VIDEO_DELETE_UNKNOWN_MESSAGE,
          deleteOperation,
          checkDeletedButton,
        );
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
    isSaveUnknown: isSaveUnknown(failure),
    register: () => {
      if (isPending) return;
      setHasUnconfirmedInput(isUnconfirmed);
      openForm(isUnconfirmed ? form.input : emptyInput);
    },
    confirmDelete: (video: VideoLinkWithSession) => {
      if (isPending) return;
      setVideoToDelete(video);
      setDialog('delete');
    },
    submit,
    remove,
    closeDialog: () => setDialog(null),
    checkList: () => {
      setDialog(null);
      reloadList();
    },
  };
};

export type { VideoFormFailure };
