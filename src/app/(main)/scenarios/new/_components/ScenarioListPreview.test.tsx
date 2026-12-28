import { FormProvider, useForm } from 'react-hook-form';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { systems, tags } from './fixtures';
import { ScenarioListPreview } from './ScenarioListPreview';

import { describeElement } from '@/components/blocks/FeedbackModal/elementPicker/describeElement';

import type { ScenarioFormInput } from './schema';

const previewUrl = 'blob:http://localhost/cover';

const TestForm = () => {
  const form = useForm<ScenarioFormInput>({
    defaultValues: { name: '', scenarioSystemId: '', tagIds: [] },
  });

  return (
    <FormProvider {...form}>
      <input aria-label="入力するシナリオ名" {...form.register('name')} />
      <button
        type="button"
        onClick={() => {
          form.setValue('scenarioSystemId', 'coc');
          form.setValue('minPlayer', 2);
          form.setValue('maxPlayer', 3);
          form.setValue('minPlaytime', 240);
          form.setValue('maxPlaytime', 300);
          form.setValue('tagIds', ['mystery', 'missing-tag']);
        }}
      >
        プレイ条件と分類を設定
      </button>
      <ScenarioListPreview
        systems={systems}
        tags={tags}
        previewUrl={previewUrl}
      />
    </FormProvider>
  );
};

it('未入力の表示からフォームの値を反映し、blob URL の画像をそのまま使う', async () => {
  const user = userEvent.setup();
  render(<TestForm />);

  const preview = within(
    screen.getByRole('complementary', { name: '一覧での見え方' }),
  );
  expect(
    preview.getByRole('heading', { name: 'シナリオ名', level: 3 }),
  ).toBeVisible();
  expect(preview.getByText('ゲームシステム')).toBeVisible();
  expect(preview.getByAltText('')).toHaveAttribute('src', previewUrl);
  expect(preview.getByAltText('')).not.toHaveAttribute('srcset');

  await user.type(
    screen.getByRole('textbox', { name: '入力するシナリオ名' }),
    '深海より還る声',
  );
  await user.click(
    screen.getByRole('button', { name: 'プレイ条件と分類を設定' }),
  );

  expect(
    preview.getByRole('heading', { name: '深海より還る声', level: 3 }),
  ).toBeVisible();
  expect(preview.getByText('クトゥルフ神話TRPG')).toBeVisible();
  expect(preview.getByText('2〜3人')).toBeVisible();
  expect(preview.getByText('4〜5時間')).toBeVisible();
  expect(preview.getByText('ミステリー')).toBeVisible();
  expect(preview.queryByText('ホラー')).not.toBeInTheDocument();
});

it(
  'フィードバックに添える要素の文言に、入力中のシナリオ名を入れない',
  {
    meta: {
      criteria: ['feedback.element.privacy.no-input-values#scenario-preview'],
    },
  },
  async () => {
    const user = userEvent.setup();
    const { container } = render(<TestForm />);
    await user.type(
      screen.getByRole('textbox', { name: '入力するシナリオ名' }),
      '深海より還る声',
    );
    expect(
      screen.getByRole('heading', { name: '深海より還る声' }),
    ).toBeVisible();
    expect(describeElement(container).label).not.toContain('深海より還る声');
  },
);
