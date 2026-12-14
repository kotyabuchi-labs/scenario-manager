import { render, screen, within } from '@testing-library/react';
import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import { ScenarioBasicInfo } from './ScenarioBasicInfo';

const baseScenario = {
  system: { name: 'クトゥルフ神話TRPG' },
  handoutType: 'NONE' as const,
  distributeUrl: null,
  author: '作者A',
  createdAt: '2026-01-15T03:00:00.000Z',
};

/** 見出し（dt）と同じタイルにある値（dd）を返す。 */
const getValue = (label: string) => {
  const tile = screen.getByText(label, { selector: 'dt' }).parentElement;
  if (isNil(tile)) throw new Error(`${label} のタイルがありません`);
  return within(tile).getByRole('definition');
};

describe('ScenarioBasicInfo', () => {
  it.each([
    ['NONE', 'HOなし'],
    ['PUBLIC', '公開HO'],
    ['SECRET', '秘匿HO'],
  ] as const)('ハンドアウト種別 %s を「%s」と表示する', (handoutType, text) => {
    render(<ScenarioBasicInfo scenario={{ ...baseScenario, handoutType }} />);
    expect(getValue('ハンドアウト')).toHaveTextContent(text);
  });

  it.each([
    ['https://booth.pm/ja/items/1', 'BOOTH'],
    ['https://talto.cc/projects/abc', 'TALTO'],
    ['https://example.com/scenario', '外部サイト'],
  ])('配布URL %s の出典を「%s」として別タブのリンクで表示する', (url, label) => {
    render(
      <ScenarioBasicInfo scenario={{ ...baseScenario, distributeUrl: url }} />,
    );
    const link = within(getValue('配布')).getByRole('link', {
      name: `${label}（別タブで開く）`,
    });
    expect(link).toHaveAttribute('href', url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('配布URLが無い・http(s)以外のときは配布の項目を出さない', () => {
    const { rerender } = render(<ScenarioBasicInfo scenario={baseScenario} />);
    expect(screen.queryByText('配布', { selector: 'dt' })).toBeNull();

    rerender(
      <ScenarioBasicInfo
        scenario={{ ...baseScenario, distributeUrl: 'javascript:alert(1)' }}
      />,
    );
    expect(screen.queryByText('配布', { selector: 'dt' })).toBeNull();
  });

  it('作者が空白だけのときは作者の項目を出さない', () => {
    render(<ScenarioBasicInfo scenario={{ ...baseScenario, author: '  ' }} />);
    expect(screen.queryByText('作者', { selector: 'dt' })).toBeNull();
  });

  it('システムと登録日を表示する', () => {
    render(<ScenarioBasicInfo scenario={baseScenario} />);
    expect(getValue('システム')).toHaveTextContent('クトゥルフ神話TRPG');
    expect(
      within(getValue('登録日')).getByText(/2026/, { selector: 'time' }),
    ).toHaveAttribute('dateTime', baseScenario.createdAt);
  });
});
