'use client';

import { isNil } from 'ramda';

import { Select } from '@/components/elements/select';
import { listTemplateChoices } from '@/lib/channelTemplates/templateChoices';

import type { SelectProps } from '@/components/elements/select';
import type {
  OthersChannelTemplate,
  OwnChannelTemplate,
} from '@/lib/channelTemplates/templateChoices';

type ChannelTemplateSelectProps = {
  /** 自分のテンプレート（更新の新しい順） */
  ownTemplates: OwnChannelTemplate[];
  /** ほかの主催者のテンプレートが選ばれているときの、その名前と作った人 */
  othersTemplate?: OthersChannelTemplate | undefined;
  /** 選んでいるテンプレートの ID */
  value: string;
  onChange: (templateId: string) => void;
} & Pick<SelectProps, 'aria-label'>;

/** `/channels` で使うチャンネル構成を選ぶ欄 */
export const ChannelTemplateSelect = ({
  ownTemplates,
  othersTemplate,
  value,
  onChange,
  ...rest
}: ChannelTemplateSelectProps) => (
  <Select
    items={listTemplateChoices(ownTemplates, othersTemplate)}
    value={[value]}
    onValueChange={({ value: [selected] }) => {
      if (!isNil(selected)) onChange(selected);
    }}
    {...rest}
  />
);

export type { ChannelTemplateSelectProps };
