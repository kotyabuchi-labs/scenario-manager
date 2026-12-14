import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { BrowseFilterClearButton } from './BrowseFilterClearButton';
import { BrowsePanelHeader } from './BrowsePanelHeader';

describe('BrowsePanelHeader', () => {
  it('既定で h2 を表示する', () => {
    render(<BrowsePanelHeader title="絞り込み" />);

    expect(
      screen.getByRole('heading', { level: 2, name: '絞り込み' }),
    ).toBeInTheDocument();
  });

  it('詳細の h2 に ID と ReactNode のタイトルを設定する', () => {
    render(
      <BrowsePanelHeader
        id="members-title"
        layout="detail"
        title={
          <>
            {'参加者 '}
            <span>2 / 4人</span>
          </>
        }
      />,
    );

    const heading = screen.getByRole('heading', {
      level: 2,
      name: '参加者 2 / 4人',
    });

    expect(heading.tagName).toBe('H2');
    expect(heading).toHaveAttribute('id', 'members-title');
    expect(within(heading).getByText('2 / 4人')).toBeInTheDocument();
  });

  it('指定された h1 と件数・説明・アクションを表示する', () => {
    render(
      <BrowsePanelHeader
        level="h1"
        title="セッション"
        titleAddon={<span>12件</span>}
        description="参加・主催しているセッション"
        actions={<button type="button">セッションを作成</button>}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'セッション' }),
    ).toBeInTheDocument();
    expect(screen.getByText('12件')).toBeInTheDocument();
    expect(
      screen.getByText('参加・主催しているセッション'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'セッションを作成' }),
    ).toBeInTheDocument();
  });

  it('共通のクリアボタンから指定した操作を実行する', async () => {
    const user = userEvent.setup();
    const handleClear = vi.fn();

    render(
      <BrowsePanelHeader
        title="絞り込み"
        actions={
          <BrowseFilterClearButton label="条件をクリア" onClick={handleClear} />
        }
      />,
    );

    await user.click(screen.getByRole('button', { name: '条件をクリア' }));
    expect(handleClear).toHaveBeenCalledOnce();
  });

  it('縮めた一覧は戻るリンク、見出しと件数、絞り込み、条件の順で表示する', () => {
    const { container } = render(
      <BrowsePanelHeader
        layout="compact"
        title="募集"
        backLink={<a href="/recruitments">一覧に戻る</a>}
        titleAddon={<span>4件</span>}
        actions={<button type="button">絞り込み</button>}
        summary="募集中 / 開催日順"
      />,
    );

    expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      '/recruitments',
    );
    expect(
      screen.getByRole('heading', { level: 2, name: '募集' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '絞り込み' }),
    ).toBeInTheDocument();
    expect(container).toHaveTextContent(
      '一覧に戻る募集4件絞り込み募集中 / 開催日順',
    );
  });
});
