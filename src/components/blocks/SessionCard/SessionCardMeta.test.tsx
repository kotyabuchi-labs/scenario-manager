import { Users } from '@phosphor-icons/react/ssr';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionCardMeta } from './SessionCardMeta';

describe('SessionCardMeta', () => {
  it('本文と読み上げ用の補足を順に置き、装飾アイコンを読み上げから外す', () => {
    render(
      <SessionCardMeta
        icon={<Users role="img" aria-label="参加者アイコン" />}
        screenReaderLabel="参加者"
      >
        3 / 4人
      </SessionCardMeta>,
    );

    expect(screen.getByText('3 / 4人')).toHaveTextContent('参加者 3 / 4人');
    const icon = screen.getByRole('img', { hidden: true });
    expect(icon).toBeVisible();
    expect(icon.closest('[aria-hidden="true"]')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('本文だけでも使える', () => {
    render(<SessionCardMeta>残り2席 / 4人</SessionCardMeta>);

    expect(screen.getByText('残り2席 / 4人')).toBeVisible();
    expect(screen.queryByRole('img', { hidden: true })).not.toBeInTheDocument();
    expect(screen.queryByText('参加者')).not.toBeInTheDocument();
  });
});
