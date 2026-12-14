import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { PlayConditionSection } from './PlayConditionSection';
import { scenarioFormSchema } from './schema';

import { HandoutTypes } from '@/db/enum';

import type { ScenarioFormInput, ScenarioFormValues } from './schema';

const TestForm = ({
  onSubmit,
}: {
  onSubmit: (values: ScenarioFormValues) => void;
}) => {
  const form = useForm<ScenarioFormInput, unknown, ScenarioFormValues>({
    resolver: zodResolver(scenarioFormSchema),
    defaultValues: {
      name: '深海より還る声',
      scenarioSystemId: 'coc',
      handoutType: HandoutTypes.NONE.value,
      minPlayer: 2,
      minPlaytime: '240',
    },
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit((values) => onSubmit(values))}>
        <PlayConditionSection errors={form.formState.errors} />
        <button type="submit">保存</button>
      </form>
    </FormProvider>
  );
};

it('人数と時間を入力でき、時間を分で送信する。消した範囲端は未設定になる', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<TestForm onSubmit={onSubmit} />);

  const minTime = screen.getByRole('spinbutton', {
    name: '最小プレイ時間（時間）',
  });
  const maxTime = screen.getByRole('spinbutton', {
    name: '最大プレイ時間（時間）',
  });
  expect(minTime).toHaveValue('4');
  expect(maxTime).toHaveValue('');
  await user.clear(minTime);
  await user.type(maxTime, '5');
  expect(minTime).toHaveValue('');
  await user.type(
    screen.getByRole('spinbutton', { name: '最大プレイ人数' }),
    '3',
  );
  await user.click(screen.getByRole('button', { name: '保存' }));

  await waitFor(() => {
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        minPlayer: 2,
        maxPlayer: 3,
        minPlaytime: undefined,
        maxPlaytime: 300,
      }),
    );
  });
});

it('範囲が逆のときは対応する欄にエラーを表示する', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<TestForm onSubmit={onSubmit} />);

  await user.type(
    screen.getByRole('spinbutton', { name: '最大プレイ時間（時間）' }),
    '3',
  );
  await user.click(screen.getByRole('button', { name: '保存' }));

  await waitFor(() => {
    expect(
      screen.getByRole('spinbutton', { name: '最小プレイ時間（時間）' }),
    ).toHaveAccessibleDescription(
      '最小プレイ時間は最大プレイ時間以下にしてください',
    );
  });
  expect(onSubmit).not.toHaveBeenCalled();
});
