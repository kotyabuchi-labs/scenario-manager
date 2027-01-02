import { useEffect, useState } from 'react';
import { mocked } from 'storybook/test';

import { mockCreatedTemplate } from '../../src/app/(main)/sessions/[id]/__mocks__/channelTemplateMocks';
import { ChannelTemplateSection } from '../../src/app/(main)/sessions/[id]/_components/ChannelTemplateSection';
import { createSessionChannelsAction } from '../../src/app/(main)/sessions/[id]/actions';
import { waitForMockAction } from '../mocks/actionDelay';

import { ok } from '@/types/result';

import type { ComponentProps } from 'react';

/** サーバーから届く表示の代わりに、作成を頼むと「作成済み」に変える。 */
export const CreationFlowPreview = (
  args: ComponentProps<typeof ChannelTemplateSection>,
) => {
  const [template, setTemplate] = useState(args.template);

  useEffect(() => {
    mocked(createSessionChannelsAction).mockImplementation(async () => {
      await waitForMockAction();
      setTemplate(mockCreatedTemplate);
      return ok(undefined);
    });
  }, []);

  return <ChannelTemplateSection {...args} template={template} />;
};
