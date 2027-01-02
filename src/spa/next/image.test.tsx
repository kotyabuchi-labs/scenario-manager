import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import Image from './image';

it('元の画像をそのまま出し、読み込めなかったときだけ代わりの文言を見せる', () => {
  const onError = vi.fn();
  render(<Image src="/a.png" alt="表紙" fill sizes="40px" onError={onError} />);
  const image = screen.getByRole('img', { name: '表紙' });
  expect(image).toHaveAttribute('src', '/a.png');
  expect(image).not.toHaveAttribute('sizes');
  expect(image).toHaveStyle({
    position: 'absolute',
    color: 'rgba(0, 0, 0, 0)',
  });

  fireEvent.error(image);

  expect(image.style.color).toBe('');
  expect(onError).toHaveBeenCalledOnce();
});
