import { FormProvider, useForm } from 'react-hook-form';
import { composeStories } from '@storybook/react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { tags } from './fixtures';
import { OverviewSection } from './OverviewSection';
import * as stories from './OverviewSection.stories';

import type { ScenarioFormInput } from './schema';

const { WithErrors } = composeStories(stories);

const TestForm = ({
  onSubmit,
}: {
  onSubmit: (values: ScenarioFormInput) => void;
}) => {
  const form = useForm<ScenarioFormInput>({
    defaultValues: { description: '', tagIds: [] },
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit((values) => onSubmit(values))}>
        <OverviewSection tags={tags} errors={form.formState.errors} />
        <button type="submit">保存</button>
      </form>
    </FormProvider>
  );
};

it('概要の文字数を更新し、入力欄の説明として関連付ける', async () => {
  const user = userEvent.setup();
  render(<TestForm onSubmit={vi.fn()} />);

  const description = screen.getByRole('textbox', { name: 'シナリオ概要' });
  expect(description).toHaveAccessibleDescription('0 / 2000');
  await user.type(description, '海辺の町');
  expect(description).toHaveAccessibleDescription('4 / 2000');
  expect(description).toHaveAttribute('maxlength', '2000');
});

it(
  '概要の文字数とエラーを同じ入力欄の説明として関連付ける',
  { meta: { criteria: ['scenarios.new.a11y.error-described'] } },
  () => {
    render(<WithErrors />);

    expect(
      screen.getByRole('textbox', { name: 'シナリオ概要' }),
    ).toHaveAccessibleDescription(
      '0 / 2000 概要は2000文字以内で入力してください',
    );
  },
);

it('タグのエラーをタググループの説明として関連付ける', () => {
  render(
    <WithErrors
      errors={{
        tagIds: { root: { type: 'custom', message: 'タグを確認してください' } },
      }}
    />,
  );

  expect(
    screen.getByRole('group', { name: 'タグ' }),
  ).toHaveAccessibleDescription('タグを確認してください');
});

it('タグは表示順を保ったまま選択・解除でき、選択結果がフォームに入る', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<TestForm onSubmit={onSubmit} />);

  const mystery = screen.getByRole('button', { name: 'ミステリー' });
  const horror = screen.getByRole('button', { name: 'ホラー' });
  await user.click(horror);
  await user.click(mystery);
  expect(horror).toHaveAttribute('aria-pressed', 'true');
  expect(mystery).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByRole('button', { pressed: true })).toEqual([
    mystery,
    horror,
  ]);

  await user.click(mystery);
  await user.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => {
    expect(onSubmit).toHaveBeenCalledWith({
      description: '',
      tagIds: ['horror'],
    });
  });
  expect(mystery).toHaveAttribute('aria-pressed', 'false');
});
