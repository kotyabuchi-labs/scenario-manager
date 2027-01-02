import { useRouter } from './navigation';

import type { ComponentProps, MouseEvent } from 'react';

type LinkProps = Omit<ComponentProps<'a'>, 'href'> & {
  href: string | { pathname?: string };
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean | null;
};

/** next/link の代わり。修飾キーや別タブは、ブラウザーの動きに任せる */
export default function Link({
  href,
  replace = false,
  scroll = true,
  prefetch: _prefetch,
  onClick,
  ...props
}: LinkProps) {
  const router = useRouter();
  const to = typeof href === 'string' ? href : (href.pathname ?? '/');
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      props.target === '_blank' ||
      !to.startsWith('/')
    )
      return;
    event.preventDefault();
    if (replace) router.replace(to, { scroll });
    else router.push(to, { scroll });
  };
  return <a href={to} onClick={handleClick} {...props} />;
}
