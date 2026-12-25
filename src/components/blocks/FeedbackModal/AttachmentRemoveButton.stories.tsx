import { fn } from 'storybook/test';

import { AttachmentRemoveButton } from './AttachmentRemoveButton';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/FeedbackModal/AttachmentRemoveButton',
  component: AttachmentRemoveButton,
  args: {
    label: 'スクリーンショットを外す',
    disabled: false,
    onClick: fn(),
  },
  decorators: [
    (Story) => (
      <div className={styles.attachmentFrame}>
        {/* biome-ignore lint/performance/noImgElement: 本物と同じく img に重ねるため */}
        <img
          className={styles.screenshotThumbnail}
          src="/storybook/scenario-umibe.jpg"
          alt="添付するスクリーンショット"
        />
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AttachmentRemoveButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Disabled: Story = {
  name: '送信中',
  args: { disabled: true },
};
