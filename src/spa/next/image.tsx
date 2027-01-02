import { type ComponentProps, useState } from 'react';

type ImageProps = Omit<
  ComponentProps<'img'>,
  'src' | 'alt' | 'width' | 'height'
> & {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  /** 親の大きさいっぱいに敷く */
  fill?: boolean;
  unoptimized?: boolean;
};

const FILL_STYLE = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
} as const;

/**
 * next/image の代わり。元の画像をそのまま出す。
 * 本番の Next.js も縮小の仕組み（IMAGES）をつないでおらず、元の画像を Worker が中継していた。
 */
export default function Image({
  alt,
  fill = false,
  unoptimized: _unoptimized,
  sizes: _sizes,
  style,
  onError,
  ...props
}: ImageProps) {
  // 読み込む間は代わりの文言を見せず、読み込めなかったときだけ見せる
  const [hasFailed, setHasFailed] = useState(false);
  return (
    // biome-ignore lint/performance/noImgElement: next/image の代わりそのもの
    <img
      loading="lazy"
      decoding="async"
      {...props}
      alt={alt}
      // biome-ignore lint/plugin: next/image と同じ指定を、使う側の style の下に敷く
      style={{
        ...(fill ? FILL_STYLE : {}),
        ...(hasFailed ? {} : { color: 'transparent' }),
        ...style,
      }}
      onError={(event) => {
        setHasFailed(true);
        onError?.(event);
      }}
    />
  );
}
