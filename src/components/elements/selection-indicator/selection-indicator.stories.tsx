import { useState } from 'react';
import { expect, waitFor } from 'storybook/test';

import { SelectionIndicator } from './selection-indicator';
import { host, sample_item, sample_list } from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const LABELS = ['すべて', 'セッション', 'フィードバック'];

const Sample = () => {
  const [selected, setSelected] = useState(LABELS[0]);
  return (
    <div className={`${sample_list} ${host}`}>
      <SelectionIndicator />
      {LABELS.map((label) => (
        <button
          key={label}
          type="button"
          className={sample_item}
          aria-pressed={selected === label}
          onClick={() => setSelected(label)}
        >
          {label}
        </button>
      ))}
    </div>
  );
};

const meta = {
  title: 'Elements/SelectionIndicator',
  component: Sample,
} satisfies Meta<typeof Sample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  play: async ({ canvas, canvasElement, userEvent }) => {
    const target = canvas.getByRole('button', { name: 'フィードバック' });
    await userEvent.click(target);
    const face = canvasElement.querySelector('[data-visible="true"]');
    await waitFor(() =>
      expect(face?.getBoundingClientRect().left).toBeCloseTo(
        target.getBoundingClientRect().left,
        0,
      ),
    );
  },
};
