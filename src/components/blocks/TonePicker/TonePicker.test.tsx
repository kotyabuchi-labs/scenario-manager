import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TonePicker } from './TonePicker';
import { toneInitScript } from './toneStore';

const setup = () => {
  const user = userEvent.setup();
  render(
    <>
      <h2 id="tone-label">配色</h2>
      <TonePicker labelId="tone-label" />
    </>,
  );
  return { user };
};

const currentTone = () => document.documentElement.dataset.pandaTheme;
const option = (name: string) => screen.getByRole('radio', { name });

/** 次に画面を開いたとき、描画の前に保存済みの配色を当てる処理 */
const reopenPage = () => {
  cleanup();
  delete document.documentElement.dataset.pandaTheme;
  new Function(toneInitScript)();
};

describe('TonePicker', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.pandaTheme;
  });

  it(
    '見本を選ぶと、画面全体の配色が変わり、選んだ見本だけが選択中になる',
    { meta: { criteria: ['settings.tone.choose'] } },
    async () => {
      const { user } = setup();
      expect(option('緑')).toBeChecked();

      await user.click(screen.getByText('クリーム＋紺'));

      expect(currentTone()).toBe('creamNavy');
      expect(screen.getAllByRole('radio', { checked: true })).toEqual([
        option('クリーム＋紺'),
      ]);

      await user.click(screen.getByText('緑'));

      expect(currentTone()).toBeUndefined();
      expect(option('緑')).toBeChecked();
    },
  );

  it(
    '選んだ配色はブラウザに残り、開き直しても同じ配色になる',
    { meta: { criteria: ['settings.tone.persists'] } },
    async () => {
      const { user } = setup();
      await user.click(screen.getByText('青'));

      reopenPage();

      expect(currentTone()).toBe('blue');
      setup();
      expect(option('青')).toBeChecked();
    },
  );

  it(
    '「配色」の名前の選択肢のまとまりで、キーボードだけで選べる',
    { meta: { criteria: ['settings.a11y.tone'] } },
    async () => {
      const { user } = setup();
      expect(screen.getByRole('radiogroup', { name: '配色' })).toBeVisible();

      await user.tab();
      expect(option('緑')).toHaveFocus();
      await user.keyboard('{ArrowRight}');

      await vi.waitFor(() => expect(option('青')).toBeChecked());
      expect(currentTone()).toBe('blue');
    },
  );
});
