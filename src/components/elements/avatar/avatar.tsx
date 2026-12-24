import { User } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { AvatarImage } from './AvatarImage';
import * as styles from './styles';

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
   * 画像がないとき・読み込みに失敗したときに表示するイニシャル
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
 * 画像がない場合と読み込みに失敗した場合は、イニシャル・フォールバック・人型アイコンの順で表示する。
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
  // 代わりの表示でも、alt があれば名前として読み上げられるようにする
  const hasTextAlternative = !ariaHidden && !isNil(alt) && alt !== '';
  const fallbackContent = (
    <span
      data-testid="avatar-fallback"
      {...(hasTextAlternative ? { role: 'img', 'aria-label': alt } : {})}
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
  );

  return (
    <span
      data-testid="avatar"
      data-size={size}
      data-shape={shape}
      aria-hidden={ariaHidden}
      className={`${styles.avatar({ size, shape })} ${className ?? ''}`}
    >
      {src ? (
        <AvatarImage
          // src が変わったら作り直し、前の画像の失敗を引き継がない
          key={src}
          src={src}
          alt={alt ?? ''}
          size={imageSize}
          fallback={fallbackContent}
        />
      ) : (
        fallbackContent
      )}
    </span>
  );
};

export type { AvatarProps };
