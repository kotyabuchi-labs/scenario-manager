import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { RatingInput } from './rating-input';

const Rating = () => {
  const [value, setValue] = useState<number | null>(null);
  return (
    <>
      <RatingInput label="評価" value={value} onChange={setValue} />
      <output>{value ?? 'なし'}</output>
    </>
  );
};
const star = (count: number) =>
  screen.getByRole('radio', { name: `星${count}つ` });

describe('RatingInput', () => {
  it('星を押すと評価が付き、「評価を外す」で外れる', async () => {
    const user = userEvent.setup();
    render(<Rating />);
    expect(screen.getByRole('radiogroup', { name: '評価' })).toBeVisible();
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();

    await user.click(star(4));
    await waitFor(() => expect(star(4)).toBeChecked());
    expect(screen.getByRole('status')).toHaveTextContent('4');

    await user.click(screen.getByRole('button', { name: '評価を外す' }));
    expect(screen.getByRole('status')).toHaveTextContent('なし');
    await waitFor(() =>
      expect(screen.queryByRole('radio', { checked: true })).toBeNull(),
    );
  });

  it('矢印キーで評価を変えられる', async () => {
    const user = userEvent.setup();
    render(<Rating />);

    await user.tab();
    expect(star(1)).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(star(1)).toBeChecked());
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(star(2)).toBeChecked());
    await waitFor(() => expect(star(2)).toHaveFocus());

    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(star(1)).toBeChecked());
    await user.keyboard('{ArrowLeft}');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('なし'),
    );
  });
});
