import { useState } from 'react';
import { isNil } from 'ramda';

import { SamplePage } from '../__mocks__/SamplePage';
import { describeElement } from './describeElement';
import { ElementHighlight } from './ElementHighlight';

import type { Meta, StoryObj } from '@storybook/react';

type HighlightedPageProps = {
  /** 枠を付ける要素の CSS セレクタ */
  selector: string;
  shouldConfirm: boolean;
};

const HighlightedPage = ({ selector, shouldConfirm }: HighlightedPageProps) => {
  const [page, setPage] = useState<HTMLElement | null>(null);
  const element = page?.querySelector(selector);

  return (
    <>
      <div ref={setPage}>
        <SamplePage />
      </div>
      {isNil(element) ? null : (
        <ElementHighlight
          highlight={{
            element,
            description: describeElement(element),
            shouldConfirm,
          }}
        />
      )}
    </>
  );
};

const meta = {
  title: 'Blocks/FeedbackModal/ElementHighlight',
  component: HighlightedPage,
  parameters: { layout: 'fullscreen' },
  args: { selector: 'button', shouldConfirm: false },
} satisfies Meta<typeof HighlightedPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const TagInside: Story = {
  name: '画面の上端の要素',
  args: { selector: 'main' },
};

export const Touch: Story = {
  name: '指で選んだとき（札なし）',
  args: { shouldConfirm: true },
};
