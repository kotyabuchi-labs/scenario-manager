import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { NumberInput } from './number-input';

import { numberInput as numberInputRecipe } from '@/styles/recipes/number-input';

describe('NumberInput', () => {
  it('stepper の左右ボタンで値を調整し、上下限で止まる', async () => {
    const user = userEvent.setup();
    render(
      <NumberInput
        id="stepper"
        layout="stepper"
        defaultValue="2"
        min={1}
        max={3}
        aria-label="人数"
      />,
    );

    const input = screen.getByRole('spinbutton', { name: '人数' });
    const decrement = screen.getByRole('button', { name: '値を減らす' });
    const increment = screen.getByRole('button', { name: '値を増やす' });
    expect(input).toHaveClass('numberInput__stepperInput--size_md');
    expect(decrement).toHaveAttribute('aria-controls', input.id);
    expect(increment).toHaveAttribute('aria-controls', input.id);

    await user.click(increment);
    await waitFor(() => expect(input).toHaveValue('3'));
    expect(increment).toBeDisabled();
    await user.click(increment);
    expect(input).toHaveValue('3');

    await user.click(decrement);
    await waitFor(() => expect(input).toHaveValue('2'));
    await user.click(decrement);
    await waitFor(() => expect(input).toHaveValue('1'));
    expect(decrement).toBeDisabled();
    await user.click(decrement);
    expect(input).toHaveValue('1');
  });

  it('stepper をキーボードで操作でき、矢印キーでも上下限を守る', async () => {
    const user = userEvent.setup();
    render(<NumberInput layout="stepper" defaultValue="2" min={1} max={3} />);

    const input = screen.getByRole('spinbutton');
    await user.click(input);
    expect(input).toHaveFocus();

    await user.keyboard('{ArrowUp}{ArrowUp}');
    await waitFor(() => {
      expect(input).toHaveAttribute('aria-valuenow', '3');
      expect(input).toHaveValue('3');
    });

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    await waitFor(() => {
      expect(input).toHaveAttribute('aria-valuenow', '1');
      expect(input).toHaveValue('1');
    });
  });

  it.each([
    'xs',
    'sm',
    'md',
    'lg',
  ] as const)('サイズ %s の高さと角丸を適用する', (size) => {
    render(<NumberInput size={size} />);
    expect(screen.getByRole('spinbutton').parentElement).toHaveClass(
      `numberInput__wrapper--size_${size}`,
    );
    const dimensions = {
      h: `control.${size}`,
      borderRadius: `control.${size}`,
    };
    expect(numberInputRecipe.variants?.size?.[size]).toMatchObject({
      wrapper: dimensions,
      stepperInput: dimensions,
    });
  });

  it('初期値を表示できる', () => {
    render(<NumberInput value="50" onValueChange={vi.fn()} />);
    expect(screen.getByRole('spinbutton')).toHaveValue('50');
  });

  it('ラベルを表示できる', () => {
    render(<NumberInput label="数量" onValueChange={vi.fn()} />);
    expect(screen.getByText('数量')).toBeInTheDocument();
  });

  it('増加ボタンをクリックすると値が増える', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <NumberInput value="5" onValueChange={handleChange} min={0} max={10} />,
    );

    const incrementButton = screen.getByLabelText('increment value');
    await user.click(incrementButton);

    expect(handleChange).toHaveBeenCalled();
  });

  it('減少ボタンをクリックすると値が減る', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <NumberInput value="5" onValueChange={handleChange} min={0} max={10} />,
    );

    const decrementButton = screen.getByLabelText('decrease value');
    await user.click(decrementButton);

    expect(handleChange).toHaveBeenCalled();
  });

  it('disabled状態ではクリックできない', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(<NumberInput value="5" onValueChange={handleChange} disabled />);

    const input = screen.getByRole('spinbutton');
    expect(input).toBeDisabled();

    await user.type(input, '10');
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('min/maxの範囲制限が適用される', () => {
    render(<NumberInput value="5" onValueChange={vi.fn()} min={0} max={10} />);

    const input = screen.getByRole('spinbutton');
    expect(input).toHaveAttribute('aria-valuemin', '0');
    expect(input).toHaveAttribute('aria-valuemax', '10');
  });

  it('stepを指定できる', () => {
    render(<NumberInput value="5" onValueChange={vi.fn()} step={5} />);

    const input = screen.getByRole('spinbutton');
    expect(input).toBeInTheDocument();
  });
});
