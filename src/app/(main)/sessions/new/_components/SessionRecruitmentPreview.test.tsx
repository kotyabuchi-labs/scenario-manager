import { FormProvider, useForm } from 'react-hook-form';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { filledSessionValues } from '../__mocks__/sessionFormMocks';
import { scenarioFixture } from './ScenarioSelectSection/fixtures';
import { SessionRecruitmentPreview } from './SessionRecruitmentPreview';

import { describeElement } from '@/components/blocks/FeedbackModal/elementPicker/describeElement';

import type { SessionFormInput } from '../schema';

const TestForm = () => {
  const form = useForm<SessionFormInput>({
    defaultValues: { ...filledSessionValues, sessionName: '秘密の卓' },
  });
  return (
    <FormProvider {...form}>
      <p>作成の手順</p>
      <SessionRecruitmentPreview
        creatorName="あおい"
        scenario={scenarioFixture}
      />
    </FormProvider>
  );
};

it('フィードバックに添える要素の文言に、入力中のセッション名を入れない', () => {
  const { container } = render(<TestForm />);
  expect(screen.getByRole('heading', { name: /秘密の卓/ })).toBeVisible();
  expect(describeElement(container).label).toBe('作成の手順');
});
