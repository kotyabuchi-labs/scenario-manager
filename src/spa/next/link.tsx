import { useRouter } from './navigation';

import type { ComponentProps, MouseEvent } from 'react';

type Href = string | { pathname: string; search?: string };
type LinkProps = Omit<ComponentProps<'a'>, 'href'> & {
  href: Href;
  replace?: boolean;
  scroll?: boolean;
  /** 移った先の画面のプログラムは小さいので、先には読み込まない */
  prefetch?: boolean | null;
  onNavigate?: (event: { preventDefault: () => void }) => void;
};

const toUrl = (href: Href) =>
  typeof href === 'string' ? href : `${href.pathname}${href.search ?? ''}`;

/** 別のタブで開く・ダウンロードするなど、画面を移らずにブラウザーに任せるクリックか */
const isLeftToBrowser = (event: MouseEvent<HTMLAnchorElement>) =>
  event.button !== 0 ||
  event.metaKey ||
  event.ctrlKey ||
  event.shiftKey ||
  event.altKey ||
  event.currentTarget.hasAttribute('download') ||
  !['', '_self'].includes(event.currentTarget.target) ||
  event.currentTarget.origin !== window.location.origin;

/** next/link の代わり（next/navigation の代わりと同じ扱い）。 */
export default function Link({
  href,
  replace = false,
  scroll = true,
  prefetch: _prefetch,
  onNavigate,
  onClick,
  ...props
}: LinkProps) {
  const router = useRouter();
  const url = toUrl(href);
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || isLeftToBrowser(event)) return;
    event.preventDefault();
    let isStopped = false;
    onNavigate?.({
      preventDefault: () => {
        isStopped = true;
      },
    });
    if (!isStopped) router[replace ? 'replace' : 'push'](url, { scroll });
  };
  return <a {...props} href={url} onClick={handleClick} />;
}
