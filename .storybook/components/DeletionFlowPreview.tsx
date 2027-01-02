import { useState } from 'react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useRouter } from 'next/navigation';
import { mocked } from 'storybook/test';

import { mockSelectableTemplate } from '../../src/app/(main)/sessions/[id]/__mocks__/channelTemplateMocks';
import {
  ChannelTemplateSection,
  isDeletionFinished,
} from '../../src/app/(main)/sessions/[id]/_components/ChannelTemplateSection';
import { getChannelProgressAction } from '../../src/app/(main)/sessions/[id]/actions';
import { waitForMockAction } from '../mocks/actionDelay';

import { ok } from '@/types/result';

import type { ComponentProps } from 'react';

/** サーバーから届く表示の代わりに、削除を頼むと「削除中」、取り直すと消し終えた状態に変える。 */
export const DeletionFlowPreview = (
  args: ComponentProps<typeof ChannelTemplateSection>,
) => {
  const router = useRouter();
  const [template, setTemplate] = useState(args.template);

  const handleRequested = () => {
    if (template?.status !== 'created') return;
    mocked(getChannelProgressAction).mockImplementation(async () => {
      await waitForMockAction();
      return ok('none');
    });
    setTemplate({ ...template, isDeleting: true });
  };

  return (
    <AppRouterContext
      value={{ ...router, refresh: () => setTemplate(mockSelectableTemplate) }}
    >
      <ChannelTemplateSection
        {...args}
        template={template}
        isDeleted={isDeletionFinished(template)}
        onDeletionRequested={handleRequested}
      />
    </AppRouterContext>
  );
};
