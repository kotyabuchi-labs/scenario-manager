import { EyeSlash, PlayCircle } from '@phosphor-icons/react/ssr';
import Image from 'next/image';
import Link from 'next/link';
import { isNil } from 'ramda';

import { describeVideo } from '../videoUrl';
import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { userNickname, WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';
import { underlineLabel } from '@/styles/interaction';

import type { VideoLinkWithSession } from '../interface';

type VideoRowProps = {
  video: VideoLinkWithSession;
  /** 一覧での順番 */
  position: number;
  isRevealed: boolean;
  onReveal: () => void;
  /** 閲覧している本人が登録した動画か。本人のときだけ「削除」を出す */
  isOwn: boolean;
  /** 保存中で、削除を受け付けない */
  isBusy: boolean;
  onDelete: () => void;
};

/** プレイ動画の1件。ネタバレありの動画は、開くまでサムネイルの代わりにボタンを出す。 */
export const VideoRow = ({
  video,
  position,
  isRevealed,
  onReveal,
  isOwn,
  isBusy,
  onDelete,
}: VideoRowProps) => {
  const { title } = video;
  const { siteName, thumbnailUrl } = describeVideo(video.videoUrl);
  const labelContext = `${userNickname(video.user)}の登録、${position}件目`;

  return (
    <Card asChild className={styles.videoRow} padding="sm" radius="md">
      <li tabIndex={-1}>
        <div className={styles.videoRow_thumbnail}>
          {video.spoiler && !isRevealed ? (
            // ネタバレ未解除時はリンクにせず、解除ボタンのみ
            <button
              type="button"
              aria-label={`ネタバレ表示（${labelContext}）`}
              className={styles.videoRow_spoilerOverlay}
              onClick={onReveal}
            >
              <EyeSlash size={14} aria-hidden="true" />
              <span>ネタバレ表示</span>
            </button>
          ) : (
            <a
              href={video.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.videoRow_thumbnailLink}
            >
              {thumbnailUrl ? (
                <>
                  <Image
                    src={thumbnailUrl}
                    alt=""
                    fill
                    sizes="120px"
                    className={styles.video_thumbnailImage}
                  />
                  <PlayCircle
                    aria-hidden="true"
                    size={20}
                    className={styles.videoRow_playIcon}
                  />
                </>
              ) : (
                <div className={styles.videoRow_placeholder}>
                  <PlayCircle size={20} aria-hidden="true" />
                </div>
              )}
              <span className={styles.srOnly}>
                {title}を開く（{labelContext}）
              </span>
            </a>
          )}
        </div>
        <div className={styles.videoRow_info}>
          <a
            href={video.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`group ${styles.videoRow_title}`}
            aria-label={`${title}（${labelContext}）`}
          >
            <span className={underlineLabel}>{title}</span>
          </a>
          <div className={styles.videoRow_meta}>
            <span>
              {siteName}・登録:{' '}
              {isNil(video.user) ? (
                WITHDRAWN_USER_NAME
              ) : (
                <Link
                  href={`/users/@${video.user.userName}`}
                  className={`group ${styles.userLink}`}
                >
                  <span className={underlineLabel}>{video.user.nickname}</span>
                </Link>
              )}
            </span>
            {isOwn ? (
              <button
                type="button"
                className={`group ${styles.videoRow_delete}`}
                aria-label={`${title}を削除`}
                aria-disabled={isBusy}
                onClick={onDelete}
              >
                <span className={underlineLabel}>削除</span>
              </button>
            ) : null}
          </div>
        </div>
      </li>
    </Card>
  );
};

export type { VideoRowProps };
