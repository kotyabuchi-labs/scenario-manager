import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../../__mocks__/detailMocks';
import { updateBasicInfoAction } from '../../actions';
import { BasicInfoSection } from './BasicInfoSection';

import { err, ok } from '@/types/result';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));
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
      ['公開範囲', '全体公開'],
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

  it.each([
    ['PUBLIC', '全体公開'],
    ['FOLLOWERS_ONLY', 'フォロワーのみ'],
    ['LINK_ONLY', 'URLを知っている人だけ'],
  ] as const)('公開範囲が %s なら「%s」と表示する', (visibility, label) => {
    render(<BasicInfoSection session={{ ...mockSession, visibility }} />);
    expect(
      screen.getByText('公開範囲', { selector: 'dt' }).nextElementSibling,
    ).toHaveTextContent(label);
  });

  it.each([
    ['PUBLIC', 'LINK_ONLY', '全体公開', 'URLを知っている人だけ'],
    ['LINK_ONLY', 'PUBLIC', 'URLを知っている人だけ', '全体公開'],
  ] as const)('公開範囲を %s から %s に変えて保存できる', async (before, after, beforeLabel, afterLabel) => {
    vi.mocked(updateBasicInfoAction).mockResolvedValue(ok(undefined));
    const user = userEvent.setup();
    render(
      <BasicInfoSection
        session={{ ...mockSession, visibility: before }}
        showEditButton
      />,
    );

    await user.click(screen.getByRole('button', { name: '基本情報を編集' }));
    expect(screen.getByRole('radio', { name: beforeLabel })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: afterLabel }));
    await user.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() =>
      expect(updateBasicInfoAction).toHaveBeenCalledWith(
        mockSession.gameSessionId,
        mockSession.updatedAt,
        expect.objectContaining({ visibility: after }),
        false,
      ),
    );
  });

  it('公開範囲の見え方が、選択肢の説明として読み上げられる', async () => {
    const user = userEvent.setup();
    render(<BasicInfoSection session={mockSession} showEditButton />);
    await user.click(screen.getByRole('button', { name: '基本情報を編集' }));
    await user.click(
      screen.getByRole('radio', { name: 'URLを知っている人だけ' }),
    );
    expect(
      screen.getByRole('radio', { name: 'URLを知っている人だけ' }),
    ).toHaveAccessibleDescription('募集一覧には表示されません');
  });

  it(
    '参加上限をオフにすると人数の欄を隠して上限なしで保存し、オンに戻すと人数を決められる',
    { meta: { criteria: ['sessions.detail.info.max-switch'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(updateBasicInfoAction).mockResolvedValue(ok(undefined));
      render(
        <BasicInfoSection
          session={{ ...mockSession, maxParticipantCount: 4 }}
          showEditButton
        />,
      );
      await user.click(screen.getByRole('button', { name: '基本情報を編集' }));
      const capacity = () =>
        screen.queryByRole('spinbutton', { name: '参加上限の人数' });
      const limit = screen.getByRole('switch', { name: '参加上限' });
      expect(limit).toBeChecked();
      expect(capacity()).toHaveValue('4');

      await user.click(limit);
      expect(capacity()).toBeNull();
      await user.click(limit);
      expect(capacity()).toHaveValue('4');

      await user.click(limit);
      await user.click(screen.getByRole('button', { name: '保存' }));
      await waitFor(() =>
        expect(updateBasicInfoAction).toHaveBeenCalledWith(
          mockSession.gameSessionId,
          mockSession.updatedAt,
          expect.objectContaining({ maxParticipantCount: 0 }),
          false,
        ),
      );
    },
  );

  it('保存に失敗すると公開範囲が戻り、エラーが表示される', async () => {
    vi.mocked(updateBasicInfoAction).mockResolvedValue(
      err({ message: '基本情報を保存できませんでした' }),
    );
    const user = userEvent.setup();
    render(<BasicInfoSection session={mockSession} showEditButton />);

    await user.click(screen.getByRole('button', { name: '基本情報を編集' }));
    const choice = screen.getByRole('radio', { name: 'フォロワーのみ' });
    await user.click(choice);
    expect(choice).toBeChecked();
    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '基本情報を保存できませんでした',
    );
    await waitFor(() => expect(choice).not.toBeChecked());
    expect(screen.getByRole('radio', { name: '全体公開' })).toBeChecked();
  });
});
