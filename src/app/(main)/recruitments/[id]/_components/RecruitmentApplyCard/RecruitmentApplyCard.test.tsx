import { composeStories } from '@storybook/react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fn } from 'storybook/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  RecruitmentApplyCard,
  type RecruitmentApplyCardProps,
} from './RecruitmentApplyCard';
import * as stories from './RecruitmentApplyCard.stories';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { err, ok, type Result } from '@/types/result';

import type { ActionFailure } from '@/lib/actionFailure';

vi.mock('@/app/(main)/sessions/listQueries', () => ({
  markSessionListsDirty: vi.fn(),
}));

const { Guest } = composeStories(stories);

const createProps = () =>
  ({
    sessionId: 'test-session',
    sessionPhase: 'RECRUITING',
    hasKeeper: true,
    isLoggedIn: true,
    participantStatus: null,
    onApply: fn<RecruitmentApplyCardProps['onApply']>(async () =>
      ok(undefined),
    ),
    onCancel: fn<RecruitmentApplyCardProps['onCancel']>(async () =>
      ok(undefined),
    ),
  }) satisfies RecruitmentApplyCardProps;

describe('募集詳細の参加申請カード', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    null,
    'PENDING',
  ] as const)('初回描画ではカード外のフォーカスを維持する（参加状態: %s）', (participantStatus) => {
    render(<button type="button">募集一覧を開く</button>);
    const previousControl = screen.getByRole('button', {
      name: '募集一覧を開く',
    });
    previousControl.focus();

    render(
      <RecruitmentApplyCard
        {...createProps()}
        participantStatus={participantStatus}
      />,
    );

    expect(previousControl).toHaveFocus();
  });

  it('未申請のフォームを表示し、選択した参加タイプとメッセージを送る', async () => {
    const props = createProps();
    const user = userEvent.setup();
    render(<RecruitmentApplyCard {...props} />);

    expect(
      screen.getByRole('heading', { level: 2, name: '参加を申請する' }),
    ).toBeVisible();
    expect(screen.getByText('GMが承認すると参加が決まります')).toBeVisible();

    const group = screen.getByRole('radiogroup', { name: '参加タイプ' });
    expect(
      within(group).getByRole('radio', { name: 'プレイヤー' }),
    ).toBeChecked();
    expect(
      within(group).queryByRole('radio', { name: 'GM' }),
    ).not.toBeInTheDocument();

    const spectator = within(group).getByRole('radio', { name: '観戦者' });
    expect(spectator).toHaveAccessibleDescription(
      '席は使わず、観戦者として参加します',
    );
    await user.click(spectator);

    const message = screen.getByRole('textbox', { name: /GMへのメッセージ/ });
    expect(message).toHaveAttribute('maxlength', '200');
    await user.type(message, '観戦を希望します');
    await user.click(
      screen.getByRole('button', { name: '観戦者として申請する' }),
    );

    expect(props.onApply).toHaveBeenCalledExactlyOnceWith({
      participantType: 'SPECTATOR',
      applicationMessage: '観戦を希望します',
    });
  });

  it('送信直後に承認待ちの見出しへフォーカスを移し、成功後に一覧を無効化する', async () => {
    const props = createProps();
    const request = Promise.withResolvers<Result<void, ActionFailure>>();
    props.onApply.mockReturnValueOnce(request.promise);
    const user = userEvent.setup();
    render(<RecruitmentApplyCard {...props} />);

    await user.click(
      screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
    );

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: '参加申請の承認をお待ちください',
      }),
    ).toHaveFocus();
    const status = screen.getByRole('status', {
      name: '参加申請の承認をお待ちください',
    });
    expect(status).toHaveTextContent(
      '承認されると、このセッションが『セッション』の参加予定に入ります',
    );
    expect(
      screen.getByRole('button', { name: '申請を取り消す' }),
    ).toBeDisabled();
    expect(markSessionListsDirty).not.toHaveBeenCalled();

    await act(async () => request.resolve(ok(undefined)));

    expect(screen.getByRole('status')).toBeVisible();
    expect(
      screen.getByRole('button', { name: '申請を取り消す' }),
    ).toBeEnabled();
    expect(markSessionListsDirty).toHaveBeenCalledTimes(1);
  });

  it('送信が失敗するとエラーを表示し、入力を保ったメッセージ欄へフォーカスを戻す', async () => {
    const props = createProps();
    const request = Promise.withResolvers<Result<void, ActionFailure>>();
    props.onApply.mockReturnValueOnce(request.promise);
    const user = userEvent.setup();
    render(<RecruitmentApplyCard {...props} />);

    await user.click(screen.getByRole('radio', { name: '観戦者' }));
    await user.type(
      screen.getByRole('textbox', { name: /GMへのメッセージ/ }),
      '次回の参考にしたいです',
    );
    await user.click(
      screen.getByRole('button', { name: '観戦者として申請する' }),
    );
    expect(screen.getByRole('status')).toBeVisible();

    await act(async () =>
      request.resolve(err({ message: '申請を送信できませんでした' })),
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      '申請を送信できませんでした',
    );
    expect(screen.getByRole('radio', { name: '観戦者' })).toBeChecked();
    const message = screen.getByRole('textbox', { name: /GMへのメッセージ/ });
    expect(message).toHaveValue('次回の参考にしたいです');
    expect(message).toHaveFocus();
    expect(markSessionListsDirty).not.toHaveBeenCalled();
  });

  it('募集を締め切っているときは申請フォームを表示しない', () => {
    render(
      <RecruitmentApplyCard {...createProps()} sessionPhase="PREPARATION" />,
    );

    expect(
      screen.getByRole('heading', { name: '募集を締め切りました' }),
    ).toBeVisible();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('未ログインの送信ではログイン案内を表示する', async () => {
    const { onApply } = createProps();
    const user = userEvent.setup();
    render(<Guest onApply={onApply} />);

    await user.click(
      screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
    );

    expect(await screen.findByRole('dialog')).toHaveTextContent(
      '参加申請にはログインが必要です。',
    );
    expect(onApply).not.toHaveBeenCalled();
  });

  it('GM がいないときは GM を選べ、申請ボタンが選択に追従する', async () => {
    const user = userEvent.setup();
    render(<RecruitmentApplyCard {...createProps()} hasKeeper={false} />);

    const keeper = screen.getByRole('radio', { name: 'GM' });
    expect(keeper).toHaveAccessibleDescription(
      'このセッションの GM を担当します',
    );
    await user.click(keeper);

    expect(keeper).toBeChecked();
    expect(
      screen.getByRole('button', { name: 'GMとして申請する' }),
    ).toBeVisible();
  });

  it('申請の取り消しは確認操作で実行され、成功すると申請フォームの見出しへフォーカスを移す', async () => {
    const props = createProps();
    const user = userEvent.setup();
    render(<RecruitmentApplyCard {...props} participantStatus="PENDING" />);

    await user.click(screen.getByRole('button', { name: '申請を取り消す' }));

    const dialog = await screen.findByRole('alertdialog', {
      name: '参加申請を取り消しますか？',
    });
    expect(props.onCancel).not.toHaveBeenCalled();
    await user.click(
      within(dialog).getByRole('button', { name: '申請を取り消す' }),
    );

    expect(props.onCancel).toHaveBeenCalledExactlyOnceWith(props.sessionId, {});
    expect(
      await screen.findByRole('heading', { name: '参加を申請する' }),
    ).toHaveFocus();
  });
});
