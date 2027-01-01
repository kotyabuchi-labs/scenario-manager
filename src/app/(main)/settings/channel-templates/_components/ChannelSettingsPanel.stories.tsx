import { useRef, useState } from 'react';
import { fn } from 'storybook/test';

import { ChannelSettings } from './ChannelSettings';
import { ChannelSettingsPanel } from './ChannelSettingsPanel';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

// 実画面の編集の面と同じ高さの枠に重ねる
const stage = css({ h: 'desktopContentHeight' });

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelSettingsPanel',
  component: ChannelSettingsPanel,
  args: {
    open: true,
    onOpenChange: fn(),
    title: '「共通情報」の設定',
    listRef: { current: null },
    returnFocusRef: { current: null },
    children: (
      <ChannelSettings
        channel={{
          name: '共通情報',
          kind: 'text',
          isPerPlayer: false,
          playerAccess: 'read',
          spectatorAccess: 'hidden',
          target: 'all',
          slots: [],
        }}
        issues={{}}
        index={1}
        count={5}
        onChange={fn()}
        onMove={fn()}
      />
    ),
  },
  render: function Render(args) {
    const [open, setOpen] = useState(args.open);
    const rowRef = useRef<HTMLButtonElement>(null);
    return (
      <div className={`${styles.editorPane} ${stage}`}>
        <div className={styles.channelsAndPreview}>
          <Button ref={rowRef} type="button" onClick={() => setOpen(true)}>
            共通情報
          </Button>
        </div>
        <ChannelSettingsPanel
          {...args}
          open={open}
          onOpenChange={(details) => {
            args.onOpenChange(details);
            setOpen(details.open);
          }}
          returnFocusRef={rowRef}
        />
      </div>
    );
  },
} satisfies Meta<typeof ChannelSettingsPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Closed: Story = { name: '閉じている', args: { open: false } };
