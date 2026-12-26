import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { searchScenariosForSessionAction } from '../actions';
import { SESSION_DESCRIPTION_MAX_LENGTH } from '../schema';
import { scenarioFixture } from './ScenarioSelectSection/fixtures';
import * as stories from './SessionForm.stories';

import { ok } from '@/types/result';

vi.mock('../actions', () => ({
  searchScenariosForSessionAction: vi.fn(),
}));
vi.mock('../../memberSearch/actions');

const { Default, Filled, WithErrors, Submitting } = composeStories(stories);

describe('SessionForm', () => {
  // US-S101: GMとして、シナリオ未定でもセッションを募集できる
  describe('S101: シナリオ未定での募集', () => {
    it('S101-01: シナリオセクションの空状態が表示される', () => {
      render(<Default />);

      // シナリオセクションの見出しが表示されること
      expect(
        screen.getByRole('heading', { name: /シナリオ/i }),
      ).toBeInTheDocument();

      // 未定の案内が表示されること
      expect(
        within(screen.getByRole('region', { name: 'シナリオ' })).getByText(
          '未定でも作成できます',
        ),
      ).toBeInTheDocument();
    });

    it('S101-02: シナリオを検索ボタンが表示される', () => {
      render(<Default />);

      // 未選択状態で「シナリオを検索」ボタンが表示されること
      const searchButton = screen.getByRole('button', {
        name: /シナリオを検索/i,
      });
      expect(searchButton).toBeInTheDocument();
    });
  });

  // US-S102: GMとして、日程未定でもセッションを募集できる
  describe('S102: 日程未定での募集', () => {
    it('S102-01: 日程未選択でフォームが送信できる', async () => {
      const user = userEvent.setup();
      const handleSubmit = vi.fn();
      render(<Default onSubmit={handleSubmit} />);

      // 必須項目のみ入力
      await user.type(
        screen.getByRole('textbox', { name: 'セッション名' }),
        'テストセッション',
      );
      await user.type(
        screen.getByRole('textbox', { name: '募集文' }),
        'テスト説明',
      );

      // 送信
      await user.click(
        screen.getByRole('button', { name: /セッションを作成/i }),
      );

      await waitFor(() => {
        expect(handleSubmit).toHaveBeenCalled();
      });
    });

    it('S102-02: 日程を指定できる', async () => {
      const user = userEvent.setup();
      render(<Default />);

      // 「開催日時を指定」スイッチをオン
      const scheduleSwitch = screen.getByRole('checkbox', {
        name: /開催日時を指定/i,
      });
      await user.click(scheduleSwitch);

      // datetime-local が表示される
      const dateInput = await screen.findByLabelText('開催開始日時 1');
      expect(dateInput).toBeInTheDocument();

      // 日付を入力
      await user.type(dateInput, '2026-02-01T20:00');
      expect(dateInput).toHaveValue('2026-02-01T20:00');
    });
  });

  // US-S103: GMとして、人数未定でもセッションを募集できる
  describe('S103: 人数未定での募集', () => {
    it('S103-01: 人数未指定でフォームが送信できる', async () => {
      const user = userEvent.setup();
      const handleSubmit = vi.fn();
      render(<Default onSubmit={handleSubmit} />);

      // 必須項目のみ入力（人数なし）
      await user.type(
        screen.getByRole('textbox', { name: 'セッション名' }),
        'テストセッション',
      );
      await user.type(
        screen.getByRole('textbox', { name: '募集文' }),
        'テスト説明',
      );

      // 送信
      await user.click(
        screen.getByRole('button', { name: /セッションを作成/i }),
      );

      await waitFor(() => {
        expect(handleSubmit).toHaveBeenCalled();
      });
    });

    it('S103-02: 人数を指定できる', async () => {
      render(<Default />);

      // NumberInput の spinbutton を確認
      const spinbutton = screen.getByRole('spinbutton');
      expect(spinbutton).toBeInTheDocument();
    });
  });

  // フォームUI テスト
  describe('FORM: フォームUI', () => {
    it('FORM-01: 募集文（必須）を入力できる', async () => {
      const user = userEvent.setup();
      render(<Default />);

      const descriptionInput = screen.getByRole('textbox', { name: '募集文' });
      await user.type(descriptionInput, 'テスト募集文です');

      expect(descriptionInput).toHaveValue('テスト募集文です');
    });

    it('FORM-02: セッション名（必須）を入力できる', async () => {
      const user = userEvent.setup();
      render(<Default />);

      const nameInput = screen.getByRole('textbox', { name: 'セッション名' });
      await user.type(nameInput, 'テストセッション');

      expect(nameInput).toHaveValue('テストセッション');
    });

    it('FORM-03: 使用ツールを入力できる', async () => {
      const user = userEvent.setup();
      render(<Default />);

      const toolsInput = screen.getByLabelText(/使用ツール/i);
      await user.type(toolsInput, 'Discord + ココフォリア');

      expect(toolsInput).toHaveValue('Discord + ココフォリア');
    });

    it('FORM-04: 初心者歓迎スイッチを操作できる', async () => {
      const user = userEvent.setup();
      render(<Default />);

      const checkbox = screen.getByRole('checkbox', {
        name: /初心者歓迎/i,
      });
      expect(checkbox).not.toBeChecked();

      await user.click(checkbox);
      expect(checkbox).toBeChecked();
    });

    it('FORM-05: 公開範囲を選択できる', async () => {
      const user = userEvent.setup();
      render(<Default />);

      const followersSwitch = screen.getByRole('switch', {
        name: /フォロワー限定公開/i,
      });
      expect(followersSwitch).not.toBeChecked();

      await user.click(followersSwitch);
      expect(followersSwitch).toBeChecked();
    });

    it('FORM-06: 送信ボタンクリックでフォーム送信', async () => {
      const user = userEvent.setup();
      const handleSubmit = vi.fn();
      render(<Filled onSubmit={handleSubmit} />);

      await user.click(
        screen.getByRole('button', { name: /セッションを作成/i }),
      );

      await waitFor(() => {
        expect(handleSubmit).toHaveBeenCalled();
      });
    });

    it('FORM-07: バリデーションエラー時にエラー表示', () => {
      render(<WithErrors />);

      expect(screen.getByText('セッション名は必須です')).toBeInTheDocument();
      expect(screen.getByText('募集文は必須です')).toBeInTheDocument();
    });

    it.each([
      ['募集文', 'テスト募集文', 'セッション名を入力してください'],
      ['セッション名', 'テストセッション', '募集文を入力してください'],
    ])('%s だけ入れて送ると、空の欄の検証メッセージを出し、送信しない', async (filled, value, message) => {
      const user = userEvent.setup();
      const handleSubmit = vi.fn();
      render(<Default onSubmit={handleSubmit} />);

      await user.type(screen.getByRole('textbox', { name: filled }), value);
      await user.click(
        screen.getByRole('button', { name: /セッションを作成/i }),
      );

      expect(await screen.findByText(message)).toBeVisible();
      expect(handleSubmit).not.toHaveBeenCalled();
    });

    it('送信中は送信ボタンが無効化される', () => {
      render(<Submitting />);

      // 送信中は loadingText が表示される
      const submitButton = screen.getByRole('button', { name: /作成中/i });
      expect(submitButton).toBeDisabled();
    });
  });

  // 参加者セクションテスト
  describe('参加者セクション', () => {
    it('参加者セクションの見出しが表示される', () => {
      render(<Default />);

      expect(
        screen.getByRole('heading', { name: /参加者/i }),
      ).toBeInTheDocument();
    });

    it('メンバー検索入力が表示される', () => {
      render(<Default />);

      expect(
        screen.getByRole('combobox', { name: '参加者を追加' }),
      ).toBeInTheDocument();
    });

    it('メンバーが未追加の場合に空メッセージが表示される', () => {
      render(<Default />);

      expect(
        screen.getByText(/追加した参加者がここに表示されます/i),
      ).toBeInTheDocument();
    });
  });

  describe('作成の目次', () => {
    it('セッション名と募集文の両方を入力すると基本情報が完了する', async () => {
      const user = userEvent.setup();
      render(<Default />);

      const toc = within(screen.getByRole('navigation', { name: '目次' }));
      const basic = within(toc.getByRole('link', { name: /基本情報/ }));
      expect(toc.getByRole('link', { name: /基本情報/ })).toHaveAttribute(
        'aria-current',
        'location',
      );
      expect(basic.getByText('必須')).toBeInTheDocument();
      expect(basic.queryByText('完了')).not.toBeInTheDocument();

      await user.type(
        screen.getByRole('textbox', { name: 'セッション名' }),
        '深海卓',
      );
      expect(basic.queryByText('完了')).not.toBeInTheDocument();

      await user.type(screen.getByRole('textbox', { name: '募集文' }), '第2回');
      expect(basic.getByText('完了')).toBeInTheDocument();

      await user.clear(screen.getByRole('textbox', { name: 'セッション名' }));
      expect(basic.queryByText('完了')).not.toBeInTheDocument();
    });

    it('シナリオを選ぶと完了し、選択を外すと完了表示が消える', async () => {
      const user = userEvent.setup();
      vi.mocked(searchScenariosForSessionAction).mockResolvedValue(
        ok([scenarioFixture]),
      );
      render(<Default />);

      const toc = within(screen.getByRole('navigation', { name: '目次' }));
      const scenario = within(toc.getByRole('link', { name: /シナリオ/ }));
      expect(scenario.getByText('任意')).toBeInTheDocument();
      expect(scenario.queryByText('完了')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'シナリオを検索' }));
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(
        await dialog.findByRole('radio', { name: /深海より還る声.*潮見ルカ/ }),
      );
      await user.click(dialog.getByRole('button', { name: '選択' }));
      expect(scenario.getByText('完了')).toBeInTheDocument();
      const section = within(
        await screen.findByRole('region', { name: 'シナリオ' }),
      );
      expect(section.getByText(/秘匿HO/)).toBeInTheDocument();

      await user.click(
        section.getByRole('button', { name: 'シナリオの選択を外す' }),
      );
      expect(scenario.queryByText('完了')).not.toBeInTheDocument();
    });

    it('参加者と日程と募集の設定は入力後も任意とだけ示す', async () => {
      const user = userEvent.setup();
      render(<Filled />);

      await user.click(screen.getByRole('radio', { name: 'プレイヤー' }));
      const toc = within(screen.getByRole('navigation', { name: '目次' }));
      for (const name of [/参加者/, /日程と募集の設定/]) {
        const row = toc.getByRole('link', { name });
        const section = within(row);
        expect(row.querySelector('[data-complete="false"]')).toHaveAttribute(
          'aria-hidden',
          'true',
        );
        expect(section.getByText('任意')).toBeInTheDocument();
        expect(section.queryByText('完了')).not.toBeInTheDocument();
      }
    });
  });

  it('募集文の文字数とスキーマの上限を表示する', async () => {
    const user = userEvent.setup();
    render(<Default />);

    const description = screen.getByRole('textbox', { name: '募集文' });
    expect(description).toHaveAccessibleDescription(
      `0 / ${SESSION_DESCRIPTION_MAX_LENGTH}`,
    );
    await user.type(description, 'テスト募集文');
    expect(description).toHaveAccessibleDescription(
      `6 / ${SESSION_DESCRIPTION_MAX_LENGTH}`,
    );
  });

  it('参加種別を矢印キーで選ぶと左の案内の文言と送信値が変わる', async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();
    render(<Filled onSubmit={handleSubmit} />);

    const roles = within(
      screen.getByRole('radiogroup', { name: 'あなたの参加種別' }),
    );
    const keeper = roles.getByRole('radio', { name: 'キーパー' });
    const player = roles.getByRole('radio', { name: 'プレイヤー' });
    const spectator = roles.getByRole('radio', { name: '観戦者' });
    expect(keeper).toBeChecked();
    expect(
      screen.getByText('作成すると、あなたはキーパーとして参加します。'),
    ).toBeInTheDocument();

    keeper.focus();
    await user.keyboard('{ArrowRight}');
    expect(player).toBeChecked();
    expect(
      screen.getByText('作成すると、あなたはプレイヤーとして参加します。'),
    ).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(spectator).toBeChecked();
    expect(
      screen.getByText('作成すると、あなたは観戦者として参加します。'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'セッションを作成' }));

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ creatorParticipantType: 'SPECTATOR' }),
        { scenario: null, members: [] },
      );
    });
  });

  it('入力したタイトルと自分のニックネームを募集プレビューに表示する', async () => {
    const user = userEvent.setup();
    render(<Default creatorName="あおい" />);

    await user.type(
      screen.getByRole('textbox', { name: 'セッション名' }),
      '深海卓',
    );
    const preview = within(
      screen.getByRole('complementary', { name: '募集での見え方' }),
    );
    expect(
      preview.getByRole('heading', { name: '深海卓' }),
    ).toBeInTheDocument();
    expect(preview.getByText('あおい')).toBeInTheDocument();
    expect(preview.queryByRole('link')).not.toBeInTheDocument();
  });

  it(
    '募集プレビューの名前は、作成者がGMなら自分、招待したGMがいれば最初の人、いなければ自分にする',
    { meta: { criteria: ['sessions.new.preview.organizer-name'] } },
    () => {
      const invited = [
        { userId: 'player', participantType: 'PLAYER' as const },
        { userId: 'keeper', participantType: 'KEEPER' as const },
        { userId: 'second', participantType: 'KEEPER' as const },
      ];
      const initialMembers = [
        { user_id: 'second', user_name: 'c', nickname: 'なつき', image: null },
        { user_id: 'keeper', user_name: 'b', nickname: 'はるか', image: null },
        { user_id: 'player', user_name: 'a', nickname: 'みなと', image: null },
      ];
      const shownName = (
        creatorParticipantType: 'KEEPER' | 'PLAYER',
        invitedMembers: typeof invited,
      ) => {
        const { unmount } = render(
          <Default
            creatorName="あおい"
            initialMembers={initialMembers}
            defaultValues={{ creatorParticipantType, invitedMembers }}
          />,
        );
        const preview = within(
          screen.getByRole('complementary', { name: '募集での見え方' }),
        );
        const names = ['あおい', 'はるか', 'なつき', 'みなと'].filter(
          (name) => preview.queryByText(name) !== null,
        );
        unmount();
        return names;
      };

      expect(shownName('KEEPER', invited)).toEqual(['あおい']);
      expect(shownName('PLAYER', invited)).toEqual(['はるか']);
      expect(shownName('PLAYER', invited.slice(0, 1))).toEqual(['あおい']);
    },
  );

  // 全項目入力テスト
  describe('統合テスト', () => {
    it('全項目を入力して送信できる', async () => {
      const user = userEvent.setup();
      const handleSubmit = vi.fn();
      render(<Default onSubmit={handleSubmit} />);

      // 必須項目
      await user.type(
        screen.getByRole('textbox', { name: 'セッション名' }),
        'テストセッション',
      );
      await user.type(
        screen.getByRole('textbox', { name: '募集文' }),
        'テスト募集文です',
      );

      // オプション項目
      const spinbutton = screen.getByRole('spinbutton');
      await user.clear(spinbutton);
      await user.type(spinbutton, '4');
      await user.type(screen.getByLabelText(/使用ツール/i), 'Discord');
      await user.click(screen.getByRole('checkbox', { name: /初心者歓迎/i }));

      // 送信
      await user.click(
        screen.getByRole('button', { name: /セッションを作成/i }),
      );

      await waitFor(() => {
        expect(handleSubmit).toHaveBeenCalledWith(
          expect.objectContaining({
            sessionName: 'テストセッション',
            sessionDescription: 'テスト募集文です',
            tools: 'Discord',
            isBeginnerFriendly: true,
          }),
          { scenario: null, members: [] },
        );
      });
    });
  });
});
