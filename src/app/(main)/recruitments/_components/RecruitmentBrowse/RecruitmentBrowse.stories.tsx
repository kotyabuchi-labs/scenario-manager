import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { expect, userEvent, within } from 'storybook/test';

import { recruitmentListArgs } from '../../__mocks__/RecruitmentsStoryFrame';
import { RecruitmentBrowse } from './RecruitmentBrowse';

import { twoPaneStyles } from '@/components/blocks/TwoPaneLayout';
import { SEARCH_QUERY_TOO_LONG_MESSAGE } from '@/lib/searchQueryLength';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/一覧/Components/RecruitmentBrowse',
  component: RecruitmentBrowse,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <NuqsTestingAdapter hasMemory>
        <div className={twoPaneStyles.shell}>
          <Story />
        </div>
      </NuqsTestingAdapter>
    ),
  ],
  args: recruitmentListArgs,
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof RecruitmentBrowse>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const MobileFilterSheet: Story = {
  name: 'スマホの絞り込みシート',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: '絞り込み' }),
    );
    await expect(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: '絞り込み',
      }),
    ).toBeVisible();
  },
};

export const QueryTooLong: Story = {
  name: '検索条件が多すぎる',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('searchbox', { name: 'キーワード' }),
    );
    await userEvent.paste('あ'.repeat(900));
    await userEvent.keyboard('{Enter}');
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      SEARCH_QUERY_TOO_LONG_MESSAGE,
    );
  },
};

export const Empty: Story = {
  name: '空',
  args: { fetcher: async () => Response.json({ sessions: [], totalCount: 0 }) },
};

export const Loading: Story = {
  name: '読み込み中',
  args: { fetcher: () => new Promise<Response>(() => {}) },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('status', {
        name: '募集を読み込み中',
      }),
    ).toBeVisible();
  },
};

export const Failed: Story = {
  name: '失敗',
  args: { fetcher: async () => new Response(null, { status: 500 }) },
};
