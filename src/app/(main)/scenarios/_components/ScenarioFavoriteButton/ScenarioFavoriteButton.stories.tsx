import { expect, mocked } from 'storybook/test';

import { pageStoryUser } from '../../../../../../.storybook/components/PageStoryFrame';
import { setFavoriteForCurrentUserAction } from '../../[id]/actions';
import { FAVORITE_ERROR_MESSAGE } from '../../[id]/messages';
import { ScenarioFavoriteButton } from './ScenarioFavoriteButton';
import * as styles from './styles';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AuthProvider } from '@/context';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/共通/Components/ScenarioFavoriteButton',
  component: ScenarioFavoriteButton,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  args: {
    scenarioId: '01K00000000000000000000SEA',
    name: '海辺のあいまいな約束',
    isFavorite: false,
  },
  decorators: [
    (Story) => (
      <JotaiProvider>
        <SystemMessage />
        <AuthProvider initialUser={pageStoryUser}>
          <div className={styles.storyThumbnail}>
            <Story />
          </div>
        </AuthProvider>
      </JotaiProvider>
    ),
  ],
} satisfies Meta<typeof ScenarioFavoriteButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Favorited: Story = {
  name: 'お気に入り済み',
  args: { isFavorite: true },
};

export const SaveFailed: Story = {
  name: '保存に失敗',
  beforeEach: () => {
    mocked(setFavoriteForCurrentUserAction).mockResolvedValueOnce(
      err({ message: FAVORITE_ERROR_MESSAGE }),
    );
  },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', {
      name: `「${args.name}」をお気に入り`,
    });
    await userEvent.click(button);
    await expect(await canvas.findByText(FAVORITE_ERROR_MESSAGE)).toBeVisible();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
  },
};
