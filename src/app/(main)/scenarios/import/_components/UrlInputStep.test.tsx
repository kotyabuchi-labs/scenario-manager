import { composeStories } from '@storybook/react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fn } from 'storybook/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { boothParsed } from '../__fixtures__/parsedScenario';
import { parseScenarioUrlAction } from '../actions';
import * as stories from './UrlInputStep.stories';

import { err, ok } from '@/types/result';

vi.mock('../actions', () => ({
  parseScenarioUrlAction: vi.fn(),
}));

const { Default } = composeStories(stories);
const urlHint =
  'BOOTH か TALTO のページの URL を、アドレスバーからそのまま貼れます。';

const getUrlInput = () => screen.getByRole('textbox', { name: /^シナリオURL/ });

describe('UrlInputStep', () => {
  beforeEach(() => {
    vi.mocked(parseScenarioUrlAction).mockReset();
  });

  it('空のまま読み込むとURL欄に必須エラーを表示する', async () => {
    const user = userEvent.setup();
    render(<Default />);
    const url = getUrlInput();

    await user.click(screen.getByRole('button', { name: '読み込む' }));

    await waitFor(() => {
      expect(url).toHaveAttribute('aria-invalid', 'true');
      expect(url).toHaveAccessibleDescription(
        `${urlHint} URLを入力してください`,
      );
    });
    expect(parseScenarioUrlAction).not.toHaveBeenCalled();
  });

  it('対応外のURLを読み込むとURL欄に対応サイトを案内する', async () => {
    const user = userEvent.setup();
    render(<Default />);
    const url = getUrlInput();

    await user.type(url, 'https://example.com/x');
    await user.click(screen.getByRole('button', { name: '読み込む' }));

    await waitFor(() => {
      expect(url).toHaveAttribute('aria-invalid', 'true');
      expect(url).toHaveAccessibleDescription(
        `${urlHint} BOOTH か TALTO のページの URL を入力してください`,
      );
    });
    expect(parseScenarioUrlAction).not.toHaveBeenCalled();
  });

  it('入力したBOOTHのURLを読み込み、成功した解析結果をonParsedに渡す', async () => {
    const user = userEvent.setup();
    const onParsed = fn();
    vi.mocked(parseScenarioUrlAction).mockResolvedValueOnce(ok(boothParsed));
    render(<Default onParsed={onParsed} />);

    await user.type(getUrlInput(), boothParsed.sourceUrl);
    await user.click(screen.getByRole('button', { name: '読み込む' }));

    await waitFor(() => {
      expect(onParsed).toHaveBeenCalledExactlyOnceWith(boothParsed);
    });
    expect(parseScenarioUrlAction).toHaveBeenCalledExactlyOnceWith(
      boothParsed.sourceUrl,
    );
  });

  it('解析に失敗するとURL欄に返されたエラーを表示し、onParsedを呼ばない', async () => {
    const user = userEvent.setup();
    const onParsed = fn();
    const message = '配布ページを読み込めませんでした';
    vi.mocked(parseScenarioUrlAction).mockResolvedValueOnce(
      err(new Error(message)),
    );
    render(<Default onParsed={onParsed} />);
    const url = getUrlInput();

    await user.type(url, boothParsed.sourceUrl);
    await user.click(screen.getByRole('button', { name: '読み込む' }));

    await waitFor(() => {
      expect(url).toHaveAttribute('aria-invalid', 'true');
      expect(url).toHaveAccessibleDescription(`${urlHint} ${message}`);
    });
    expect(onParsed).not.toHaveBeenCalled();
  });

  it('自動読み込みのエラーを警告の帯に表示する', () => {
    const message = '自動読み込みに失敗しました。URLを確認してください。';
    render(<Default autoParseError={message} />);

    const banner = screen.getByRole('alert');
    expect(banner).toHaveAttribute('data-testid', 'auto-parse-error');
    expect(banner).toHaveTextContent(message);
  });

  it('手動で入力する場合はこちらからシナリオ登録画面へ移れる', () => {
    render(<Default />);

    expect(
      screen.getByRole('link', { name: '手動で入力する場合はこちら' }),
    ).toHaveAttribute('href', '/scenarios/new');
  });
});
