import { useRef } from 'react';
import { FormProvider, useForm } from 'react-hook-form';

import { filledSessionValues } from '../__mocks__/sessionFormMocks';
import { scenarioFixture } from './ScenarioSelectSection/fixtures';
import { SessionCreationSidebar } from './SessionCreationSidebar';

import { creationLayout } from '@/components/blocks/CreationLayout';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionFormInput } from '../schema';

type SidebarStoryProps = {
  defaultValues?: Partial<SessionFormInput>;
};

const meta = {
  title: 'Pages/Sessions/作成/Components/SessionCreationSidebar',
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  render: function Render({ defaultValues }: SidebarStoryProps) {
    const methods = useForm<SessionFormInput>({
      defaultValues: defaultValues ?? {},
    });
    const scrollViewportRef = useRef<HTMLDivElement>(null);
    return (
      <FormProvider {...methods}>
        <div className={creationLayout.creationShell}>
          <div className={creationLayout.creationGrid}>
            <SessionCreationSidebar scrollViewportRef={scrollViewportRef} />
          </div>
        </div>
      </FormProvider>
    );
  },
} satisfies Meta<SidebarStoryProps>;

export default meta;
type Story = StoryObj<SidebarStoryProps>;

export const Default: Story = { name: '既定' };

export const Completed: Story = {
  name: '完了',
  args: {
    defaultValues: {
      ...filledSessionValues,
      scenarioId: scenarioFixture.scenarioId,
    },
  },
};
