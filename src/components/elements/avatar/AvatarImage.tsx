'use client';

import { useState } from 'react';
import Image from 'next/image';

import * as styles from './styles';

import { isAvatarPath } from '@/lib/storage/discordAvatarRules';

type AvatarImageProps = {
  src: string;
  alt: string;
  /** 画像の幅と高さ（px） */
  size: number;
  /** 読み込みに失敗したときに、画像の代わりに出す表示 */
  fallback: React.ReactNode;
};

/** アバターの画像を表示し、読み込みに失敗したときは代わりの表示に切り替える。 */
export const AvatarImage = ({ src, alt, size, fallback }: AvatarImageProps) => {
  const [hasLoadError, setHasLoadError] = useState(false);

  if (hasLoadError) return fallback;

  return (
    <Image
      src={src}
      alt={alt}
      className={styles.avatarImage()}
      width={size}
      height={size}
      // R2 に写したアイコンは API の経路（/api/avatars/…）から返す。本番の画像の最適化は
      // 相対パスを静的ファイルからしか取らないため、この経路だけ最適化を通さずブラウザに直接読ませる
      unoptimized={isAvatarPath(src)}
      // ハイドレーション前に読み込みが失敗すると onError は届かないので、付いた時点でも確かめる
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0) {
          setHasLoadError(true);
        }
      }}
      onError={() => setHasLoadError(true)}
    />
  );
};

export type { AvatarImageProps };
