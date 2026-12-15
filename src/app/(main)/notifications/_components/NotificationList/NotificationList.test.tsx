import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import * as stories from './NotificationList.stories';

const { Grouped, Many } = composeStories(stories);

/** 行の1行目を、画面に出ている順に読む。 */
const titlesIn = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-part="title"]')).map(
    (title) => title.textContent,
  );

const approved = (index: number) => `「卓${index}」への参加が承認されました`;

describe('通知の一覧の並び', () => {
  it(
    '作られた日時の新しい順に並ぶ',
    { meta: { criteria: ['notifications.list.order-newest'] } },
    () => {
      render(<Grouped />);
      expect(titlesIn(document.body)).toEqual([1, 2, 3, 4, 5].map(approved));
    },
  );

  it(
    '今日の通知は「今日」、昨日の通知は「昨日」の見出しの下に出る',
    { meta: { criteria: ['notifications.list.group-today-yesterday'] } },
    () => {
      render(<Grouped />);
      const today = screen.getByRole('region', { name: '今日' });
      const yesterday = screen.getByRole('region', { name: '昨日' });
      expect(
        within(today).getByRole('heading', { name: '今日' }),
      ).toBeVisible();
      expect(titlesIn(today)).toEqual([approved(1), approved(2)]);
      expect(titlesIn(yesterday)).toEqual([approved(3)]);
    },
  );

  it(
    '6日前の通知は「今週」、7日前の通知は「それより前」の見出しの下に出る',
    { meta: { criteria: ['notifications.list.group-this-week'] } },
    () => {
      render(<Grouped />);
      expect(titlesIn(screen.getByRole('region', { name: '今週' }))).toEqual([
        approved(4),
      ]);
      expect(
        titlesIn(screen.getByRole('region', { name: 'それより前' })),
      ).toEqual([approved(5)]);
    },
  );
});

describe('通知の一覧の「もっと見る」', () => {
  it(
    '31件あると新しい順に30件を出し、「もっと見る」を押すと31件目を出す',
    { meta: { criteria: ['notifications.list.show-more'] } },
    async () => {
      const user = userEvent.setup();
      render(<Many />);
      const shown = titlesIn(document.body);
      expect(shown).toHaveLength(30);
      expect(shown[0]).toBe(approved(1));
      expect(shown[29]).toBe(approved(30));

      await user.click(screen.getByRole('button', { name: 'もっと見る' }));

      expect(titlesIn(document.body)).toHaveLength(31);
      expect(titlesIn(document.body)[30]).toBe(approved(31));
      expect(screen.queryByRole('button', { name: 'もっと見る' })).toBeNull();
    },
  );
});
