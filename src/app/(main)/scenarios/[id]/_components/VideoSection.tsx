'use client';

import { useState } from 'react';
import {
  EyeSlash,
  FilmSlate,
  PlayCircle,
  Plus,
} from '@phosphor-icons/react/ssr';
import Image from 'next/image';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { Switch } from '@/components/elements/switch';
import { underlineLabel } from '@/styles/interaction';

import type { VideoLinkWithSession } from '../interface';

type VideoSectionProps = {
  headingId: string;
  videos: VideoLinkWithSession[];
  isPlayed: boolean;
};

/** 動画の ID がパスに入る YouTube の URL（埋め込み・配信・ショート） */
const YOUTUBE_ID_PATH = /^\/(?:embed|live|shorts)\/([^/]+)/;

/**
 * YouTube動画IDを抽出する
 */
const extractYouTubeId = (url: string): string | null => {
  if (!URL.canParse(url)) return null;
  const { hostname, pathname, searchParams } = new URL(url);
  if (hostname === 'youtu.be') return pathname.slice(1) || null;
  return searchParams.get('v') ?? YOUTUBE_ID_PATH.exec(pathname)?.[1] ?? null;
};

/**
 * プラットフォームを判定する
 */
const getPlatform = (url: string): 'youtube' | 'niconico' | 'unknown' => {
  if (url.includes('youtube.com') || url.includes('youtu.be')) return 'youtube';
  if (url.includes('nicovideo.jp')) return 'niconico';
  return 'unknown';
};

/**
 * 表示するプラットフォーム名を返す。対応外の配信先はホスト名を出す
 */
const getPlatformLabel = (url: string): string | null => {
  const platform = getPlatform(url);
  if (platform === 'youtube') return 'YouTube';
  if (platform === 'niconico') return 'ニコニコ動画';
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : null;
};

/**
 * サムネイルURLを取得する
 */
const getThumbnailUrl = (url: string): string | null => {
  const platform = getPlatform(url);

  if (platform === 'youtube') {
    const videoId = extractYouTubeId(url);
    return videoId
      ? `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`
      : null;
  }

  if (platform === 'niconico') {
    // ニコニコ動画のサムネイルはAPIが必要なため、プレースホルダーを返す
    return null;
  }

  return null;
};

/**
 * 動画タイトルを取得（動画データにタイトルがあれば使う、なければプラットフォーム名）
 */
const getVideoTitle = (video: VideoLinkWithSession): string => {
  const platform = getPlatform(video.videoUrl);
  if (platform === 'youtube') return 'YouTube動画';
  if (platform === 'niconico') return 'ニコニコ動画';
  return '動画リンク';
};

/**
 * 動画行（モック準拠: 小サムネ左＋タイトル・投稿者）
 */
const VideoRow = ({
  video,
  position,
  isRevealed,
  onReveal,
}: {
  video: VideoLinkWithSession;
  position: number;
  isRevealed: boolean;
  onReveal: () => void;
}) => {
  const thumbnailUrl = getThumbnailUrl(video.videoUrl);
  const title = getVideoTitle(video);
  const platformLabel = getPlatformLabel(video.videoUrl);
  const labelContext = `${video.user.nickname}の投稿、${position}件目`;

  return (
    <Card asChild className={styles.relatedCard} padding="sm" radius="md">
      <li>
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
            <FilmSlate size={12} aria-hidden="true" />
            <span>
              {isNil(platformLabel) ? null : `${platformLabel}・`}
              投稿者:{' '}
              <Link
                href={`/users/${video.user.userId}`}
                className={`group ${styles.userLink}`}
              >
                <span className={underlineLabel}>{video.user.nickname}</span>
              </Link>
            </span>
          </div>
        </div>
      </li>
    </Card>
  );
};

/** プレイ動画一覧と、サムネイルのネタバレ表示を切り替える操作を表示する。 */
export const VideoSection = ({
  headingId,
  videos,
  isPlayed,
}: VideoSectionProps) => {
  const [revealedVideos, setRevealedVideos] = useState<Set<string>>(new Set());

  // ネタバレ動画があるかどうか
  const hasSpoilerVideos = videos.some((v) => v.spoiler);
  const spoilerVideoIds = videos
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

  return (
    <div className={styles.section}>
      <div className={styles.section_header}>
        <h2 id={headingId} className={styles.section_title}>
          プレイ動画
        </h2>
        <div className={styles.section_headerActions}>
          {hasSpoilerVideos && (
            <Switch
              checked={allSpoilersRevealed}
              onCheckedChange={handleToggleSpoiler}
            >
              ネタバレ表示
            </Switch>
          )}
          {isPlayed && videos.length > 0 && (
            <Button type="button" size="sm" prefix={<Plus size={12} />}>
              動画を登録
            </Button>
          )}
        </div>
      </div>
      {videos.length === 0 ? (
        <div className={styles.section_empty}>
          {isPlayed ? (
            <>
              <p className={styles.section_emptyText}>
                <FilmSlate size={14} />
                プレイ動画を投稿して、セッションの思い出を共有しましょう！
              </p>
              <Button type="button" size="sm">
                動画を登録する
              </Button>
            </>
          ) : (
            <p className={styles.section_emptyText}>
              <FilmSlate size={14} /> まだプレイ動画がありません
            </p>
          )}
        </div>
      ) : (
        <ul className={styles.relatedList}>
          {videos.map((video, index) => (
            <VideoRow
              key={video.videoLinkId}
              video={video}
              position={index + 1}
              isRevealed={revealedVideos.has(video.videoLinkId)}
              onReveal={() => handleRevealVideo(video.videoLinkId)}
            />
          ))}
        </ul>
      )}
    </div>
  );
};
