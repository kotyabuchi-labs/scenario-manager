import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import {
  CREATOR_ID,
  createDetail,
  openSessionDetail,
} from '@/__tests__/helpers/sessionDetail';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';

import type { PropsWithChildren } from 'react';
import type { SessionPhase } from '@/app/(main)/sessions/sessionPhase';

/** チャンネルの節の操作に要る、取得とログインの案内の枠 */
export const createChannelsWrapper = () => {
  const QueryWrapper = createQueryTestWrapper({
    queryClient: createTestQueryClient(),
  });
  return ({ children }: PropsWithChildren) => (
    <QueryWrapper>
      <AuthPromptProvider>{children}</AuthPromptProvider>
    </QueryWrapper>
  );
};

/** 作成者として、セッション詳細を開く */
export const openAsCreator = (sessionPhase: SessionPhase = 'RECRUITING') =>
  openSessionDetail({
    viewerId: CREATOR_ID,
    session: createDetail({ sessionPhase }),
    Wrapper: createChannelsWrapper(),
  });
