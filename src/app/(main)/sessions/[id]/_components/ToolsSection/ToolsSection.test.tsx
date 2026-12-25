import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteLinkAction, upsertLinkAction } from '../../actions';
import { ToolsSection } from './ToolsSection';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { err, ok } from '@/types/result';

import type { SessionLink } from '../../../interface';

vi.mock('../../actions', () => ({
  deleteLinkAction: vi.fn(),
  upsertLinkAction: vi.fn(),
}));

const link = {
  linkId: '01HLINK000000000000000001',
  sessionId: '01HSESSION0000000000000001',
  linkType: 'CCFOLIA',
  url: 'https://ccfolia.com/rooms/example',
  label: 'セッション会場',
  createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-01T10:00:00Z',
} satisfies SessionLink;

const managerProps = {
  canViewLinks: true,
  userRole: 'manager',
  sessionId: link.sessionId,
} as const;

const openDeleteDialog = async (
  user: ReturnType<typeof userEvent.setup>,
  displayLabel = link.label,
) => {
  await user.click(
    screen.getByRole('button', { name: `${displayLabel}を削除` }),
  );
  return screen.findByRole('alertdialog', {
    name: `「${displayLabel}」を削除しますか？`,
  });
};

const openAddDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'リンクを追加' }));
  return screen.findByRole('dialog', { name: 'リンクを追加' });
};

describe('ToolsSection', () => {
  beforeEach(mockVisibleClientRects);

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(deleteLinkAction).mockReset();
    vi.mocked(upsertLinkAction).mockReset();
  });

  it('ラベルのないリンクの削除確認でキャンセルにフォーカスし、キャンセルするとリンクが残る', async () => {
    const user = userEvent.setup();
    render(
      <ToolsSection {...managerProps} links={[{ ...link, label: null }]} />,
    );

    const dialog = await openDeleteDialog(user, 'ココフォリア');
    expect(dialog).toHaveAccessibleDescription(
      'このリンクをセッションから外します。',
    );
    const cancel = within(dialog).getByRole('button', { name: 'キャンセル' });
    await waitFor(() => expect(cancel).toHaveFocus());
    await user.click(cancel);

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'ココフォリア' })).toBeVisible();
    expect(deleteLinkAction).not.toHaveBeenCalled();
  });

  it('確認するとリンクを楽観的に消し、削除に成功するとダイアログを閉じる', async () => {
    const user = userEvent.setup();
    const request =
      Promise.withResolvers<Awaited<ReturnType<typeof deleteLinkAction>>>();
    vi.mocked(deleteLinkAction).mockReturnValueOnce(request.promise);
    const { rerender } = render(
      <ToolsSection {...managerProps} links={[link]} />,
    );

    const linkElement = screen.getByRole('link', { name: link.label });
    const dialog = await openDeleteDialog(user);
    const confirm = within(dialog).getByRole('button', { name: '削除する' });
    const cancel = within(dialog).getByRole('button', { name: 'キャンセル' });
    await user.click(confirm);

    expect(deleteLinkAction).toHaveBeenCalledWith(link.linkId, link.sessionId);
    expect(linkElement).not.toBeInTheDocument();
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(cancel).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(dialog).toBeVisible();

    // Server Action の成功時に再検証されたリンク一覧が配信される。
    await act(async () => {
      rerender(<ToolsSection {...managerProps} links={[]} />);
      request.resolve(ok(undefined));
    });

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(
      screen.queryByRole('link', { name: link.label }),
    ).not.toBeInTheDocument();
  });

  it('削除に失敗すると確認ダイアログにエラーを出し、リンクが一覧に戻る', async () => {
    const user = userEvent.setup();
    const request =
      Promise.withResolvers<Awaited<ReturnType<typeof deleteLinkAction>>>();
    vi.mocked(deleteLinkAction).mockReturnValueOnce(request.promise);
    const { container } = render(
      <ToolsSection {...managerProps} links={[link]} />,
    );

    const linkElement = screen.getByRole('link', { name: link.label });
    const dialog = await openDeleteDialog(user);
    const confirm = within(dialog).getByRole('button', { name: '削除する' });
    await user.click(confirm);
    expect(linkElement).not.toBeInTheDocument();

    const message = 'リンクを削除できませんでした。';
    await act(async () => request.resolve(err({ message: message })));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(dialog).toBeVisible();
    expect(
      within(container).getByText(link.label, { selector: 'a' }),
    ).toBeVisible();
    expect(confirm).toBeEnabled();
  });

  it('リンクを追加するとリンクタイプのトリガーにフォーカスする', async () => {
    const user = userEvent.setup();
    render(<ToolsSection {...managerProps} links={[]} />);

    const dialog = within(await openAddDialog(user));
    const trigger = dialog.getByRole('combobox', { name: 'リンクタイプ' });

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveTextContent('Discord');
    expect(dialog.getByRole('textbox', { name: 'URL' })).toBeRequired();
  });

  it('追加に失敗するとダイアログにエラーを出して入力内容を保つ', async () => {
    const user = userEvent.setup();
    const url = 'https://discord.gg/example';
    const message = 'リンクを保存できませんでした。';
    vi.mocked(upsertLinkAction).mockResolvedValueOnce(
      err({ message: message }),
    );
    render(<ToolsSection {...managerProps} links={[]} />);

    const dialog = within(await openAddDialog(user));
    const urlInput = dialog.getByRole('textbox', { name: 'URL' });
    const submit = dialog.getByRole('button', { name: '追加' });
    await user.type(urlInput, url);
    await user.click(submit);

    expect(upsertLinkAction).toHaveBeenCalledWith(
      link.sessionId,
      expect.objectContaining({ linkType: 'DISCORD', url }),
    );
    const alert = await dialog.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    expect(alert.nextElementSibling).toContainElement(submit);
    expect(urlInput).toHaveValue(url);
  });
});

describe('会場・ツールのリンクの公開範囲', () => {
  it(
    'リンクを読めない利用者には、リンクの代わりに公開範囲を伝える',
    { meta: { criteria: ['sessions.detail.links.non-member-hidden'] } },
    () => {
      render(
        <ToolsSection
          links={[]}
          canViewLinks={false}
          userRole="guest"
          sessionId={link.sessionId}
        />,
      );
      expect(
        screen.getByText('リンクは参加が確定した人にだけ表示されます'),
      ).toBeVisible();
      expect(
        screen.queryByText('リンクはまだ追加されていません'),
      ).not.toBeInTheDocument();
    },
  );
});

describe('会場・ツールのリンクの一覧', () => {
  const unlabeled = {
    ...link,
    linkId: '01HLINK000000000000000002',
    label: null,
  } satisfies SessionLink;

  it(
    '読める利用者には、リンクをラベル（無ければ種類の名前）とともに表示し、無ければそのことを伝える',
    { meta: { criteria: ['sessions.detail.links.member-list'] } },
    () => {
      for (const userRole of ['manager', 'participant'] as const) {
        const { unmount, rerender } = render(
          <ToolsSection
            links={[link, unlabeled]}
            canViewLinks
            userRole={userRole}
            sessionId={link.sessionId}
          />,
        );
        expect(
          screen.getByRole('link', { name: /セッション会場/ }),
        ).toHaveAttribute('href', link.url);
        expect(
          screen.getByRole('link', { name: /ココフォリア/ }),
        ).toHaveAttribute('href', link.url);

        rerender(
          <ToolsSection
            links={[]}
            canViewLinks
            userRole={userRole}
            sessionId={link.sessionId}
          />,
        );
        expect(
          screen.getByText('リンクはまだ追加されていません'),
        ).toBeVisible();
        unmount();
      }
    },
  );
});
