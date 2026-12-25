import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../../__mocks__/detailMocks';
import { updateBasicInfoAction } from '../../actions';
import { BasicInfoSection } from './BasicInfoSection';

import { err, ok } from '@/types/result';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../../actions', () => ({ updateBasicInfoAction: vi.fn() }));
vi.mock('@/app/(main)/sessions/listQueries', () => ({
  markSessionListsDirty: vi.fn(),
}));

describe('基本情報の公開範囲', () => {
  beforeEach(() => {
    vi.mocked(updateBasicInfoAction).mockReset();
  });

  it('基本情報の見出しに続けて、6項目の名前と値を対応させて表示する', () => {
    render(<BasicInfoSection session={mockSession} />);
    const section = within(screen.getByRole('region', { name: '基本情報' }));
    expect(
      section.getByRole('heading', { name: '基本情報', level: 2 }),
    ).toBeInTheDocument();
    const terms = section.getAllByRole('term');
    const definitions = section.getAllByRole('definition');
    expect(
      terms.map((term, index) => [
        term.textContent,
        definitions[index]?.textContent,
      ]),
    ).toEqual([
      ['シナリオ', '深淵の呼び声'],
      ['システム', 'クトゥルフ神話TRPG'],
      ['最大人数', '5人（PL）'],
      ['公開範囲', '公開'],
      ['GM', 'GM太郎'],
      ['作成日', '2026年2月1日'],
    ]);
    expect(
      terms.every(
        (term, index) => term.nextElementSibling === definitions[index],
      ),
    ).toBe(true);
  });

  it(
    '基本情報のシナリオ名がシナリオの詳細へのリンクになる',
    { meta: { criteria: ['sessions.detail.view.basic-info-scenario-link'] } },
    () => {
      render(<BasicInfoSection session={mockSession} />);
      expect(
        screen.getByRole('link', { name: '深淵の呼び声' }),
      ).toHaveAttribute(
        'href',
        `/scenarios/${mockSession.scenario?.scenarioId}`,
      );
    },
  );

  it('参加上限が0なら制限なしと表示する', () => {
    render(
      <BasicInfoSection session={{ ...mockSession, maxParticipantCount: 0 }} />,
    );
    expect(
      screen.getByText('最大人数', { selector: 'dt' }).nextElementSibling,
    ).toHaveTextContent('制限なし');
  });

  it('公開とフォロワー限定公開をそれぞれ表示する', () => {
    const { rerender } = render(<BasicInfoSection session={mockSession} />);
    expect(screen.getByText('公開', { selector: 'dd' })).toBeVisible();

    rerender(
      <BasicInfoSection
        session={{ ...mockSession, visibility: 'FOLLOWERS_ONLY' }}
      />,
    );
    expect(screen.getByText('公開範囲')).toBeVisible();
    expect(screen.getByText('フォロワー限定公開')).toBeVisible();
  });

  it.each([
    ['PUBLIC', 'FOLLOWERS_ONLY', false],
    ['FOLLOWERS_ONLY', 'PUBLIC', true],
  ] as const)('公開範囲を %s から %s に切り替えて保存できる', async (before, after, initiallyChecked) => {
    vi.mocked(updateBasicInfoAction).mockResolvedValue(ok(undefined));
    const user = userEvent.setup();
    render(
      <BasicInfoSection
        session={{ ...mockSession, visibility: before }}
        showEditButton
      />,
    );

    await user.click(screen.getByRole('button', { name: '基本情報を編集' }));
    const visibility = screen.getByRole('switch', {
      name: 'フォロワー限定公開',
    });
    expect(visibility).toHaveProperty('checked', initiallyChecked);
    expect(visibility).toHaveAccessibleDescription(
      'フォロワー限定に切り替えると非フォロワーには表示されません',
    );
    await user.click(visibility);
    expect(visibility).toHaveProperty('checked', !initiallyChecked);
    await user.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() =>
      expect(updateBasicInfoAction).toHaveBeenCalledWith(
        mockSession.gameSessionId,
        mockSession.updatedAt,
        expect.objectContaining({ visibility: after }),
      ),
    );
  });

  it('保存に失敗すると公開範囲が戻り、エラーが表示される', async () => {
    vi.mocked(updateBasicInfoAction).mockResolvedValue(
      err({ message: '基本情報の更新に失敗しました' }),
    );
    const user = userEvent.setup();
    render(<BasicInfoSection session={mockSession} showEditButton />);

    await user.click(screen.getByRole('button', { name: '基本情報を編集' }));
    const visibility = screen.getByRole('switch', {
      name: 'フォロワー限定公開',
    });
    await user.click(visibility);
    expect(visibility).toBeChecked();
    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '基本情報の更新に失敗しました',
    );
    expect(visibility).not.toBeChecked();
  });
});
