import { expect, mocked, userEvent, within } from 'storybook/test';

import { endedSessionViews, recapFixture } from '../__mocks__/endedSessionView';
import { updateSessionRecapAction } from '../actions';
import { RECAP_FAILED_MESSAGE } from '../messages';
import { SessionRecapSection } from './SessionRecapSection';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/SessionRecapSection',
  component: SessionRecapSection,
  args: {
    sessionId: endedSessionViews.completed.gameSessionId,
    recap: { ...recapFixture, canEdit: true },
  },
} satisfies Meta<typeof SessionRecapSection>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };

export const Mobile: Story = { name: 'スマホ', globals: mobile };

export const Participant: Story = {
  name: '参加者',
  args: { recap: { ...recapFixture, canEdit: false } },
};

export const Empty: Story = {
  name: 'まだ書いていない',
  args: { recap: { result: '', body: '', canEdit: true } },
};

export const ResultOnly: Story = {
  name: '結果だけ',
  args: { recap: { ...recapFixture, body: '', canEdit: true } },
};

export const BodyOnly: Story = {
  name: '振り返りだけ',
  args: { recap: { ...recapFixture, result: '', canEdit: true } },
};

export const LongResult: Story = {
  name: '長い結果（スマホ）',
  args: {
    recap: {
      ...recapFixture,
      result: '2人生還・1人ロスト（灯台守は終点の駅に残ることを選んだ）',
      canEdit: true,
    },
  },
  globals: mobile,
};

export const Editing: Story = {
  name: '編集',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: '振り返りを編集' }),
    );
    await expect(canvas.getByRole('textbox', { name: '結果' })).toHaveFocus();
  },
};

export const EditingMobile: Story = {
  ...Editing,
  name: '編集（スマホ）',
  globals: mobile,
};

export const SaveFailed: Story = {
  name: '保存に失敗',
  beforeEach: () => {
    mocked(updateSessionRecapAction).mockResolvedValue(
      err({ message: RECAP_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: '振り返りを編集' }),
    );
    await userEvent.click(canvas.getByRole('button', { name: '保存する' }));
    await canvas.findByRole('alert');
  },
};
