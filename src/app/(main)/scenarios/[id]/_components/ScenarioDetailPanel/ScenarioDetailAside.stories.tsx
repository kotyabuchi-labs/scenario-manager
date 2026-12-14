import { getScenarioDetailSections } from '../../sections';
import { scenarioFixture, sessionFixtures } from './fixtures';
import { ScenarioDetailAside } from './ScenarioDetailAside';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioDetailAside',
  component: ScenarioDetailAside,
  args: {
    sections: getScenarioDetailSections(scenarioFixture),
    nextSession: null,
  },
  render: (args) => (
    <div className={styles.asideStory}>
      <article className={styles.asideStory_article}>
        {args.sections.map(({ id, label }) => (
          <section key={id} id={id} className={styles.asideStory_section}>
            <h2>{label}</h2>
          </section>
        ))}
      </article>
      <ScenarioDetailAside {...args} />
    </div>
  ),
} satisfies Meta<typeof ScenarioDetailAside>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TocOnly: Story = { name: '目次のみ' };

export const WithNextSession: Story = {
  name: '目次＋次回の開催',
  args: { nextSession: sessionFixtures[0] ?? null },
};
