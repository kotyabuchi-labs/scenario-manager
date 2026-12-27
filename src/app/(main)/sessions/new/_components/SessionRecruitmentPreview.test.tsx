import { FormProvider, useForm } from 'react-hook-form';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { filledSessionValues } from '../__mocks__/sessionFormMocks';
import { getRecruitmentPreviewNote } from '../recruitmentPreview';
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

it.each([
  ['PUBLIC', true, '誰でも募集一覧から見られます。'],
  ['PUBLIC', false, 'シナリオを設定すると募集一覧に表示されます。'],
  ['FOLLOWERS_ONLY', true, 'GMのフォロワーだけが見られます。'],
  [
    'FOLLOWERS_ONLY',
    false,
    'GMのフォロワーだけが見られます。シナリオを設定すると募集一覧に表示されます。',
  ],
  [
    'LINK_ONLY',
    false,
    '募集の一覧や検索には表示されません。作成後に、招待かURLでメンバーを誘えます。',
  ],
] as const)('公開範囲が %s でシナリオの有無が %s なら、見え方の説明は「%s」', (visibility, hasScenario, note) => {
  expect(getRecruitmentPreviewNote(visibility, hasScenario)).toBe(note);
});
