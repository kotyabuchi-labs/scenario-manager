import { Link as MockLink } from '@storybook/nextjs-vite/link.mock';

import type NextLink from 'next/link';
import type { ComponentProps, MouseEvent } from 'react';

/** 別のタブで開く・ダウンロードするなど、画面を移らずにブラウザに任せるクリックか */
const isLeftToBrowser = ({
  currentTarget,
  metaKey,
  ctrlKey,
  shiftKey,
  altKey,
}: MouseEvent<HTMLAnchorElement>) =>
  (currentTarget.target !== '' && currentTarget.target !== '_self') ||
  currentTarget.hasAttribute('download') ||
  metaKey ||
  ctrlKey ||
  shiftKey ||
  altKey;

/**
 * Storybook の next/link のモックは onNavigate を呼ばない。
 * リンクを押したときにダイアログを閉じるなどの動きを Story でも確かめられるよう、
 * 実物と同じく、onClick が移動を止めなかったときだけ onNavigate を呼ぶ。
 */
export default function Link({
  onClick,
  onNavigate,
  ...props
}: ComponentProps<typeof NextLink>) {
  return (
    <MockLink
      {...props}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        // モック（vite-plugin-storybook-nextjs のもの）は onClick の前に既定の動きを止めるので、
        // onClick が止めたかは preventDefault が呼ばれたかどうかで見分ける
        let isStopped = false;
        const { preventDefault } = event;
        event.preventDefault = () => {
          isStopped = true;
          preventDefault.call(event);
        };
        onClick?.(event);
        if (isStopped || isLeftToBrowser(event)) return;
        // モックは画面を移らないので、onNavigate が止めても止めなくても同じ
        onNavigate?.({ preventDefault: () => {} });
      }}
    />
  );
}

export { useLinkStatus } from '@storybook/nextjs-vite/link.mock';
