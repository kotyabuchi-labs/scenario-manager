import type { ComponentProps } from 'react';

type ImageProps = ComponentProps<'img'> & {
  fill?: boolean;
  priority?: boolean;
  unoptimized?: boolean;
};

export default function Image({
  fill,
  priority: _priority,
  unoptimized: _unoptimized,
  alt,
  ...props
}: ImageProps) {
  return (
    <img
      alt={alt}
      {...props}
      {...(fill
        ? {
            style: {
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
            },
          }
        : {})}
    />
  );
}
