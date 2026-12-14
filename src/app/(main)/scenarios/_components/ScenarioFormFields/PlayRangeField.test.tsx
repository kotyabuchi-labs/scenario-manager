import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { PlayRangeField } from './PlayRangeField';

describe('PlayRangeField', () => {
  it('最小プレイ人数を空にすると null を渡す', async () => {
    const user = userEvent.setup();
    const onMinChange = vi.fn();
    render(
      <PlayRangeField
        label="プレイ人数"
        unit="人"
        minValue={2}
        onMinChange={onMinChange}
        onMaxChange={vi.fn()}
      />,
    );

    await user.clear(
      screen.getByRole('spinbutton', { name: '最小プレイ人数' }),
    );

    expect(onMinChange).toHaveBeenLastCalledWith(null);
  });

  it('最大プレイ人数の入力を数値で渡す', async () => {
    const user = userEvent.setup();
    const onMaxChange = vi.fn();
    render(
      <PlayRangeField
        label="プレイ人数"
        unit="人"
        onMinChange={vi.fn()}
        onMaxChange={onMaxChange}
      />,
    );

    await user.type(
      screen.getByRole('spinbutton', { name: '最大プレイ人数' }),
      '4',
    );

    expect(onMaxChange).toHaveBeenLastCalledWith(4);
  });

  it('プレイ時間は時間で表示し、分で渡す', async () => {
    const user = userEvent.setup();
    const onMinChange = vi.fn();
    const onMaxChange = vi.fn();
    const ControlledPlaytime = () => {
      const [minValue, setMinValue] = useState<number | null>(90);

      return (
        <PlayRangeField
          label="プレイ時間"
          unit="時間"
          minValue={minValue}
          onMinChange={(value) => {
            setMinValue(value);
            onMinChange(value);
          }}
          onMaxChange={onMaxChange}
        />
      );
    };
    render(<ControlledPlaytime />);

    const input = screen.getByRole('spinbutton', {
      name: '最小プレイ時間（時間）',
    });
    expect(input).toHaveValue('2');

    await user.clear(input);
    expect(onMinChange).toHaveBeenLastCalledWith(null);

    await user.type(input, '4');

    expect(onMinChange).toHaveBeenLastCalledWith(240);
    expect(input).toHaveValue('4');
  });
});
