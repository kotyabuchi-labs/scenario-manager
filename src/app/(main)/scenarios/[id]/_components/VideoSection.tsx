'use client';

import { useRef, useState } from 'react';
import { FilmSlate, Plus } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { DeleteVideoDialog } from './DeleteVideoDialog';
import { SectionLoadError } from './SectionLoadError';
import * as styles from './styles';
import { useVideoChanges } from './useVideoChanges';
import { VideoFormDialog } from './VideoFormDialog';
import { VideoRow } from './VideoRow';

import { Button } from '@/components/elements/button/button';
import { Switch } from '@/components/elements/switch';

import type { RegistrableSession, VideoLinkWithSession } from '../interface';

type VideoSectionProps = {
  headingId: string;
  /** 読み込めなかったときは null */
  videos: VideoLinkWithSession[] | null;
  currentUserId?: string;
  scenarioId: string;
  scenarioName: string;
  /** 閲覧者が動画を登録できるセッション。無ければ「動画を登録」を出さない */
  registrableSessions: RegistrableSession[];
};

/** プレイ動画の一覧と、ネタバレ表示の切り替え・登録・削除の操作を表示する。 */
export const VideoSection = ({
  headingId,
  videos,
  currentUserId,
  scenarioId,
  scenarioName,
  registrableSessions,
}: VideoSectionProps) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const registerButtonRef = useRef<HTMLButtonElement>(null);
  /** 削除を確定した動画が並んでいた位置 */
  const deletedIndexRef = useRef<number | null>(null);
  const {
    shownVideos,
    isPending,
    dialog,
    videoToDelete,
    form,
    failure,
    register,
    confirmDelete,
    submit,
    remove,
    closeDialog,
    checkList,
    isSaveUnknown,
  } = useVideoChanges({
    submitRef,
    headingRef,
    scenarioId,
    videos,
    registrableSessions,
  });
  const [revealedVideos, setRevealedVideos] = useState<Set<string>>(new Set());

  if (isNil(videos))
    return <SectionLoadError headingId={headingId} title="プレイ動画" />;

  // ネタバレ動画があるかどうか
  const hasSpoilerVideos = shownVideos.some((v) => v.spoiler);
  const spoilerVideoIds = shownVideos
    .filter((v) => v.spoiler)
    .map((v) => v.videoLinkId);
  const allSpoilersRevealed = spoilerVideoIds.every((id) =>
    revealedVideos.has(id),
  );

  const handleRevealVideo = (videoId: string) => {
    setRevealedVideos((prev) => new Set([...prev, videoId]));
  };

  const handleToggleSpoiler = () => {
    if (allSpoilersRevealed) {
      // 全て非表示にする
      setRevealedVideos(new Set());
    } else {
      // 全てのネタバレ動画を表示
      setRevealedVideos(new Set(spoilerVideoIds));
    }
  };

  const handleDelete = () => {
    // 続けて押したときは、もう行が消えているので、最初の位置を残す
    deletedIndexRef.current ??= shownVideos.findIndex(
      ({ videoLinkId }) => videoLinkId === videoToDelete?.videoLinkId,
    );
    remove();
  };

  // 押したボタンが行ごと消えるので、同じ位置に来た次の行へ、無ければ見出しへ移す。
  const handleDeleteDialogClosed = () => {
    const index = deletedIndexRef.current;
    if (isNil(index)) return;
    deletedIndexRef.current = null;
    const row = listRef.current?.children[index];
    if (row instanceof HTMLElement) row.focus();
    else {
      const heading = headingRef.current;
      if (heading instanceof HTMLElement) heading.focus();
    }
  };

  // 失敗して開き直したフォームは、開いたボタンを覚えていないので、閉じたら戻す。
  const handleFormClosed = () => {
    const registerButton = registerButtonRef.current;
    if (registerButton instanceof HTMLElement) registerButton.focus();
  };

  return (
    <div className={styles.section}>
      <div className={styles.section_header}>
        <h2
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          className={styles.videoSection_title}
        >
          プレイ動画
        </h2>
        {hasSpoilerVideos && (
          <div className={styles.videoSection_spoilerSwitch}>
            <Switch
              checked={allSpoilersRevealed}
              onCheckedChange={handleToggleSpoiler}
            >
              ネタバレ表示
            </Switch>
          </div>
        )}
        {registrableSessions.length > 0 ? (
          <Button
            ref={registerButtonRef}
            type="button"
            status="primary"
            size="sm"
            aria-disabled={isPending}
            onClick={register}
          >
            <Plus size={16} aria-hidden="true" />
            動画を登録
          </Button>
        ) : null}
      </div>
      {shownVideos.length === 0 ? (
        <div className={styles.section_empty}>
          <p className={styles.section_emptyText}>
            <FilmSlate size={14} aria-hidden="true" />
            まだプレイ動画がありません
          </p>
        </div>
      ) : (
        <ul ref={listRef} className={styles.relatedList}>
          {shownVideos.map((video, index) => (
            <VideoRow
              key={video.videoLinkId}
              video={video}
              position={index + 1}
              isRevealed={revealedVideos.has(video.videoLinkId)}
              onReveal={() => handleRevealVideo(video.videoLinkId)}
              isOwn={video.createdById === currentUserId}
              isBusy={isPending}
              onDelete={() => confirmDelete(video)}
            />
          ))}
        </ul>
      )}

      <VideoFormDialog
        key={form.formKey}
        open={dialog === 'form'}
        onClose={() => closeDialog()}
        scenarioName={scenarioName}
        sessions={registrableSessions}
        initialValues={form.input}
        onSubmit={(input) => submit(input)}
        failure={failure}
        isSaveUnknown={isSaveUnknown}
        onCheckList={() => checkList()}
        submitRef={submitRef}
        onExitComplete={() => handleFormClosed()}
      />
      <DeleteVideoDialog
        open={dialog === 'delete'}
        video={videoToDelete}
        onClose={() => closeDialog()}
        onDelete={() => handleDelete()}
        onExitComplete={handleDeleteDialogClosed}
      />
    </div>
  );
};
