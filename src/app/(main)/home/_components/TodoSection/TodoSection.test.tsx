import { render, screen, within } from '@testing-library/react';
import { assert, describe, expect, it, vi } from 'vitest';

import { mockTodos } from '../_mocks';
import { TodoSection } from './TodoSection';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

describe('TodoSection', () => {
  it('タスクの種類・件数・説明と、セッション名・操作のリンクを表示する', () => {
    render(<TodoSection todos={mockTodos.slice(0, 2)} />);

    const section = within(screen.getByRole('region', { name: 'あなたの番' }));
    expect(
      section.getByRole('heading', { level: 2, name: 'あなたの番' }),
    ).toBeInTheDocument();
    expect(section.getByText('返事や提出を待たれている卓')).toBeInTheDocument();
    expect(section.getByText('2件')).toBeInTheDocument();

    const cards = section.getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    const [applicationCard, availabilityCard] = cards;
    assert(applicationCard && availabilityCard);

    const application = within(applicationCard);
    expect(application.getByText('参加申請')).toBeInTheDocument();
    expect(application.getByText('主催', { exact: true })).toBeVisible();
    expect(application.getByText('GM', { exact: true })).toBeVisible();
    expect(application.getByText('2件の申請')).toBeInTheDocument();
    expect(
      application.getByText('承認を待っている参加申請があります。'),
    ).toBeInTheDocument();
    expect(
      application.getByRole('link', { name: '夜明けのない図書館 タイマン' }),
    ).toHaveAttribute('href', '/sessions/todo-applications');
    expect(
      application.getByRole('link', { name: '申請を確認' }),
    ).toHaveAttribute('href', '/sessions/todo-applications/applications');

    const availability = within(availabilityCard);
    expect(availability.getByText('スケジュール提出')).toBeInTheDocument();
    expect(
      availability.getByText('日程調整に向けて、空き時間を提出してください。'),
    ).toBeInTheDocument();
    expect(
      availability.getByRole('link', { name: '星喰みの庭' }),
    ).toHaveAttribute('href', '/sessions/todo-availability');
    expect(
      availability.getByRole('link', { name: 'スケジュールを提出' }),
    ).toHaveAttribute(
      'href',
      '/sessions/todo-availability/schedule/availability',
    );
  });

  it('0件のときは件数と空表示を出す', () => {
    render(<TodoSection todos={[]} />);

    expect(screen.getByText('0件')).toBeInTheDocument();
    expect(
      screen.getByText('返事や提出が必要な卓はありません'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it(
    '取得に失敗したときはエラーを表示する',
    {
      meta: {
        criteria: ['home.error.todo-load'],
        commonEvidence: ['home-todo-failure'],
      },
    },
    () => {
      render(<TodoSection todos={null} />);

      expect(screen.getByRole('status')).toHaveTextContent(
        '返事や提出が必要な卓を取得できませんでした',
      );
      expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
      expect(screen.queryByText('返事や提出が必要な卓はありません')).toBeNull();
      expect(screen.queryByText('0件')).not.toBeInTheDocument();
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
    },
  );
});
