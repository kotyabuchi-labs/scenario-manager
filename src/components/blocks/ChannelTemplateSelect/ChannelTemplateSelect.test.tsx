import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ChannelTemplateSelect } from './ChannelTemplateSelect';

import type { OwnChannelTemplate } from '@/lib/channelTemplates/templateChoices';

const LABEL = 'チャンネル構成';
const channel = (audience: 'players' | 'per_player') => ({
  name: '一般',
  kind: 'text' as const,
  audience,
  readOnly: false,
  slots: [],
});
const OWN: OwnChannelTemplate[] = [
  {
    templateId: '01J00000000000000000000002',
    name: 'いつもの卓',
    channels: [channel('players'), channel('per_player')],
  },
  {
    templateId: '01J00000000000000000000001',
    name: '密談なし',
    channels: [channel('players')],
  },
];

const openOptions = async () => {
  await userEvent.click(screen.getByRole('combobox', { name: LABEL }));
  const texts = (group: string) =>
    within(screen.getByRole('group', { name: group }))
      .getAllByRole('option')
      .map(({ textContent }) => textContent);
  await screen.findByRole('listbox');
  return texts;
};

describe('ChannelTemplateSelect', () => {
  it(
    '自分のテンプレートを受け取った順に、続けて既定の3種を、名前と中身の要約とともに並べる',
    { meta: { criteria: ['sessions.channel-template.select.choices'] } },
    async () => {
      const onChange = vi.fn();
      render(
        <ChannelTemplateSelect
          aria-label={LABEL}
          ownTemplates={OWN}
          value="standard"
          onChange={onChange}
        />,
      );
      const texts = await openOptions();
      expect(texts('自分のテンプレート')).toEqual([
        'いつもの卓2種類・PL別あり',
        '密談なし1種類・PL別なし',
      ]);
      expect(texts('既定のテンプレート')).toEqual([
        '標準一般・共通情報・PC別・観戦・解説・VC2つ',
        'シンプル一般・PC別・VC1つ',
        'テキストのみ一般・共通情報・PC別',
      ]);
      expect(screen.getAllByRole('option')[0]).toHaveTextContent('いつもの卓');

      await userEvent.click(screen.getByRole('option', { name: /密談なし/ }));
      expect(onChange).toHaveBeenCalledExactlyOnceWith(OWN[1]?.templateId);
    },
  );

  it('ほかの主催者のテンプレートが選ばれていれば、名前と作った人の名前を先頭に出す', async () => {
    render(
      <ChannelTemplateSelect
        aria-label={LABEL}
        ownTemplates={[]}
        othersTemplate={{
          templateId: '01J00000000000000000000009',
          name: '密談多めの卓',
          ownerName: 'ミナ',
        }}
        value="01J00000000000000000000009"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole('combobox', { name: LABEL })).toHaveTextContent(
      '密談多めの卓',
    );
    const texts = await openOptions();
    expect(texts('ほかの主催者のテンプレート')).toEqual([
      '密談多めの卓ミナのテンプレート',
    ]);
    expect(
      screen.queryByRole('group', { name: '自分のテンプレート' }),
    ).not.toBeInTheDocument();
  });
});
