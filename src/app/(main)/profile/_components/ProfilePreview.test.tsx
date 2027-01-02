import { useForm } from 'react-hook-form';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { ProfilePreview } from './ProfilePreview';

import { describeElement } from '@/components/blocks/FeedbackModal/elementPicker/describeElement';

import type { ProfileFormValues } from './schema';

const TestForm = () => {
  const { control } = useForm<ProfileFormValues>({
    defaultValues: {
      nickname: '書きかけの名前',
      userName: 'draft_name',
      bio: '書きかけの紹介',
    },
  });
  return (
    <ProfilePreview
      savedUserName="saved_name"
      avatar={null}
      isDiscordLinked
      control={control}
    />
  );
};

it(
  'フィードバックに添える要素の文言に、入力中のプロフィールを入れない',
  {
    meta: {
      criteria: ['feedback.element.privacy.no-input-values#profile-preview'],
    },
  },
  () => {
    const { container } = render(<TestForm />);
    expect(screen.getByText('書きかけの名前')).toBeVisible();
    const { label } = describeElement(container);
    expect(label).toContain('ほかの人からの見え方');
    expect(label).not.toMatch(/書きかけ|draft_name/);
  },
);

it(
  '公開プロフィールへのリンクは、入力中ではなく保存済みのユーザーIDの URL を開く',
  { meta: { criteria: ['users.url.site-links#public-profile'] } },
  () => {
    render(<TestForm />);
    expect(screen.getByText('@draft_name')).toBeVisible();
    expect(
      screen.getByRole('link', { name: '公開プロフィールを開く' }),
    ).toHaveAttribute('href', '/users/@saved_name');
  },
);
