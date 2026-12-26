import { FormProvider, useForm } from 'react-hook-form';
import { fn } from 'storybook/test';

import { RecruitmentFilterFields } from './RecruitmentFilterFields';
import { DEFAULT_SEARCH_FORM_VALUES, type SearchFormValues } from './schema';
import * as styles from './styles';

import { css, cx } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/共通/Components/RecruitmentFilterFields',
  component: RecruitmentFilterFields,
  args: {
    systems: [
      { systemId: 'coc', name: 'クトゥルフ神話TRPG' },
      { systemId: 'emoklore', name: 'エモクロアTRPG' },
    ],
    isLoggedIn: true,
    keywordError: undefined,
    dateError: undefined,
    datePickerKey: 0,
    portalled: true,
    optionSurface: 'card',
    onSelect: fn(),
    onKeywordEnter: fn(),
  },
  decorators: [
    (Story) => {
      const methods = useForm<SearchFormValues>({
        defaultValues: DEFAULT_SEARCH_FORM_VALUES,
      });
      return (
        <FormProvider {...methods}>
          <form
            className={cx(
              styles.stack,
              css({ w: 'sidePanelWidth', maxW: 'full' }),
            )}
            onSubmit={(event) => event.preventDefault()}
          >
            <Story />
          </form>
        </FormProvider>
      );
    },
  ],
} satisfies Meta<typeof RecruitmentFilterFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const LoggedOut: Story = {
  name: '未ログイン',
  args: { isLoggedIn: false },
};

export const KeywordTooLong: Story = {
  name: 'キーワードが長すぎる',
  args: { keywordError: 'キーワードは200文字以内で入力してください' },
};

export const InvalidDateRange: Story = {
  name: '範囲エラー',
  args: { dateError: '開催日の範囲が正しくありません' },
};
