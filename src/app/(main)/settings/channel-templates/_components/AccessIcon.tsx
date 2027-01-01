import { Eye, EyeSlash, PencilSimple } from '@phosphor-icons/react/ssr';

import type { ChannelAccess } from '@/lib/channelTemplates/schema';

type AccessIconProps = {
  access: ChannelAccess;
};

/** チャンネルでできることの絵。名前は隣の文字で示す。 */
export const AccessIcon = ({ access }: AccessIconProps) => {
  if (access === 'write') return <PencilSimple size={14} aria-hidden="true" />;
  if (access === 'read') return <Eye size={14} aria-hidden="true" />;
  return <EyeSlash size={14} aria-hidden="true" />;
};

export type { AccessIconProps };
