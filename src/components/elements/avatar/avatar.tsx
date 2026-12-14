import { User } from '@phosphor-icons/react/ssr';
import Image from 'next/image';
import { isNil } from 'ramda';

import * as styles from './styles';

import { isAvatarPath } from '@/lib/storage/discordAvatarRules';

const imageSizeMap = {
  xs: 24,
  sm: 28,
  md: 36,
  'md-plus': 40,
  lg: 44,
  xl: 64,
  'xl-plus': 72,
  '2xl': 100,
} as const;

type AvatarProps = styles.AvatarVariants & {
  /**
   * 画像URL
   */
  src?: string;

  /**
   * 代替テキスト
   */
  alt?: string;

  /**
   * 画像がないときに表示するイニシャル
   */
  initial?: string;

  /**
   * カスタムフォールバック要素
   */
  fallback?: React.ReactNode;

  /**
   * 追加のクラス名
   */
  className?: string;
} & Pick<React.ComponentProps<'span'>, 'aria-hidden'>;

/**
 * アバターコンポーネント
 *
 * ユーザーのプロフィール画像を表示する。
 * 画像がない場合はイニシャルかフォールバックを表示する。
 *
 * @example
 * // 画像あり
 * <Avatar src="/user.jpg" alt="ユーザー名" />
 *
 * @example
 * // フォールバック（画像なし）
 * <Avatar alt="ユーザー名" />
 *
 * @example
 * // 角丸のイニシャル
 * <Avatar shape="square" initial="AB" />
 */
export const Avatar = ({
  src,
  alt,
  size = 'md',
  shape = 'circle',
  tone = 'primary',
  initial,
  fallback,
  className,
  'aria-hidden': ariaHidden,
}: AvatarProps) => {
  const imageSize = imageSizeMap[size];
  // 画像が無いときも、alt があれば名前として読み上げられるようにする
  const hasTextAlternative = !src && !ariaHidden && !isNil(alt) && alt !== '';

  return (
    <span
      data-testid="avatar"
      data-size={size}
      data-shape={shape}
      aria-hidden={ariaHidden}
      {...(hasTextAlternative ? { role: 'img', 'aria-label': alt } : {})}
      className={`${styles.avatar({ size, shape })} ${className ?? ''}`}
    >
      {src ? (
        <Image
          src={src}
          alt={alt ?? ''}
          className={styles.avatarImage()}
          width={imageSize}
          height={imageSize}
          // R2 に写したアイコンは API の経路（/api/avatars/…）から返す。本番の画像の最適化は
          // 相対パスを静的ファイルからしか取らないため、この経路だけ最適化を通さずブラウザに直接読ませる
          unoptimized={isAvatarPath(src)}
        />
      ) : (
        <span
          data-testid="avatar-fallback"
          className={styles.avatarFallback({ tone })}
        >
          {!isNil(initial) && initial !== '' ? (
            <span className={styles.avatarInitial} aria-hidden="true">
              {initial}
            </span>
          ) : (
            (fallback ?? <User size={imageSize / 2} aria-hidden="true" />)
          )}
        </span>
      )}
    </span>
  );
};

export type { AvatarProps };
