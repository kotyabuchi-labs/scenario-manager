import { FormProvider, useForm } from 'react-hook-form';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { filledSessionValues } from '../__mocks__/sessionFormMocks';
import { scenarioFixture } from './ScenarioSelectSection/fixtures';
import { SessionRecruitmentPreview } from './SessionRecruitmentPreview';

import { describeElement } from '@/components/blocks/FeedbackModal/elementPicker/describeElement';

import type { ScenarioSummary } from '../interface';
import type { SessionFormInput } from '../schema';

type TestFormProps = {
  visibility?: SessionFormInput['visibility'];
  scenario?: ScenarioSummary | null;
};

const TestForm = ({
  visibility = 'PUBLIC',
  scenario = scenarioFixture,
}: TestFormProps) => {
  const form = useForm<SessionFormInput>({
    defaultValues: {
      ...filledSessionValues,
      sessionName: '秘密の卓',
      visibility,
    },
  });
  return (
    <FormProvider {...form}>
      <p>作成の手順</p>
      <SessionRecruitmentPreview creatorName="あおい" scenario={scenario} />
    </FormProvider>
  );
};

it(
  'フィードバックに添える要素の文言に、入力中のセッション名を入れない',
  {
    meta: {
      criteria: ['feedback.element.privacy.no-input-values#session-preview'],
    },
  },
  () => {
    const { container } = render(<TestForm />);
    expect(screen.getByRole('heading', { name: /秘密の卓/ })).toBeVisible();
    expect(describeElement(container).label).toBe('作成の手順');
  },
);

const UNLISTED = '募集一覧に非表示・シナリオ未設定';

it.each([
  ['PUBLIC', true],
  ['FOLLOWERS_ONLY', true],
  ['LINK_ONLY', false],
] as const)('公開範囲が %s でシナリオが未設定のとき、一覧に出ない札の有無は %s', (visibility, isShown) => {
  render(<TestForm visibility={visibility} scenario={null} />);
  expect(screen.queryAllByText(UNLISTED)).toHaveLength(isShown ? 1 : 0);
});

it('シナリオを設定すると、一覧に出ない札を消す', () => {
  render(<TestForm visibility="PUBLIC" />);
  expect(screen.queryByText(UNLISTED)).not.toBeInTheDocument();
});
