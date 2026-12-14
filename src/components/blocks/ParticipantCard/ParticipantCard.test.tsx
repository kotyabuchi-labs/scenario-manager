import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ParticipantCard } from './ParticipantCard';

describe('ParticipantCard', () => {
  it('画像があれば丸い40pxのアバターに表示し、主催と役割のチップを別に出す', () => {
    render(
      <ul>
        <ParticipantCard
          name="はるか"
          image="/storybook/avatar-haruka.jpg"
          participantType="KEEPER"
          isHost
        />
      </ul>,
    );

    const card = within(screen.getByRole('listitem'));
    const avatar = card.getByTestId('avatar');
    const image = avatar.querySelector('img');
    expect(avatar).toHaveAttribute('data-shape', 'circle');
    expect(avatar).toHaveAttribute('aria-hidden', 'true');
    expect(image).toHaveAttribute('width', '40');
    expect(image).toHaveAttribute('height', '40');
    expect(image).toHaveAttribute('alt', '');
    expect(card.queryByTestId('avatar-fallback')).not.toBeInTheDocument();
    expect(card.getByText('はるか')).toBeVisible();
    expect(
      card.getAllByTestId('badge').map((badge) => badge.textContent),
    ).toEqual(['主催', 'GM']);
  });

  it('画像がなければ頭文字を使い、名前と補足を同じ欄に出す', () => {
    render(
      <ul>
        <ParticipantCard
          name="雨宮"
          participantType="PLAYER"
          detail="キャラシあり"
        />
      </ul>,
    );

    const card = within(screen.getByRole('listitem'));
    expect(card.getByTestId('avatar-fallback')).toHaveTextContent('雨');
    expect(card.getByText('雨宮').parentElement).toContainElement(
      card.getByText('キャラシあり'),
    );
    expect(card.getByText('PL', { exact: true })).toBeVisible();
    expect(card.queryByText('主催')).not.toBeInTheDocument();
  });

  it('空き席には参加者名や役割のチップを出さない', () => {
    render(
      <ul>
        <ParticipantCard variant="vacant" />
      </ul>,
    );

    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('空き席');
    expect(item.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
    expect(within(item).queryByTestId('badge')).not.toBeInTheDocument();
  });
});
