import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore, Provider } from 'jotai';
import { describe, expect, it } from 'vitest';

import { SystemMessage } from './SystemMessage';

import {
  type MessageLevel,
  systemMessageActionsAtom,
} from '@/store/systemMessage';

const renderMessages = () => {
  const store = createStore();
  const { container } = render(
    <Provider store={store}>
      <SystemMessage />
    </Provider>,
  );
  const add = (level: MessageLevel, message: string) =>
    act(() =>
      store.set(systemMessageActionsAtom, {
        type: 'add',
        level,
        message,
        operation: undefined,
      }),
    );
  return { container, store, add };
};

/** 支援技術に変化を伝える領域。role の alert・status は aria-live を暗に持つ。 */
const liveRegions = (container: HTMLElement) => [
  ...container.querySelectorAll('[aria-live], [role="alert"], [role="status"]'),
];

describe('SystemMessage', () => {
  it(
    'メッセージが出る前から読み上げの領域があり、出たあとも領域は1つだけ',
    { meta: { criteria: ['common.notice.single-live-region'] } },
    () => {
      const { container, add } = renderMessages();
      const [region, ...others] = liveRegions(container);
      expect(region).toBeEmptyDOMElement();
      expect(others).toEqual([]);

      add('danger', 'お気に入りを保存できませんでした');
      add('success', 'リンクをコピーしました');

      expect(liveRegions(container)).toEqual([region]);
      expect(region).toHaveTextContent('お気に入りを保存できませんでした');
      expect(region).toHaveTextContent('リンクをコピーしました');
    },
  );

  it(
    '種類の印と閉じるボタンの名前が日本語で、閉じるとそのメッセージだけが消える',
    { meta: { criteria: ['common.notice.japanese-names'] } },
    async () => {
      const { add } = renderMessages();
      for (const [level, name] of [
        ['danger', 'エラー'],
        ['warning', '注意'],
        ['success', '成功'],
        ['info', 'お知らせ'],
      ] as const) {
        add(level, `${name}の文`);
        expect(screen.getByRole('img', { name })).toBeInTheDocument();
      }

      const [first] = screen.getAllByRole('button', { name: '閉じる' });
      if (!first) throw new Error('閉じるボタンがありません');
      expect(within(first).queryByRole('img')).not.toBeInTheDocument();
      await userEvent.click(first);

      expect(screen.queryByText('エラーの文')).not.toBeInTheDocument();
      expect(screen.getByText('注意の文')).toBeInTheDocument();
    },
  );

  it('次の行動のボタンを、文と一緒に出す', () => {
    const { store } = renderMessages();
    act(() =>
      store.set(systemMessageActionsAtom, {
        type: 'add',
        level: 'danger',
        message: '削除できたか確認できませんでした',
        operation: undefined,
        nextStep: <button type="button">一覧を確かめる</button>,
      }),
    );
    expect(
      screen.getByRole('button', { name: '一覧を確かめる' }),
    ).toBeVisible();
  });
});
