'use client';

import { sharedTemplateHref } from '../searchParams';
import { CopyField } from './CopyField';

import { formatShareId } from '@/lib/channelTemplates/shareId';

type ShareFieldsProps = {
  shareId: string;
};

/** 共有中のテンプレートを渡すためのリンクと ID。 */
export const ShareFields = ({ shareId }: ShareFieldsProps) => (
  <>
    <CopyField
      label="リンク"
      value={`${location.origin}${sharedTemplateHref(shareId)}`}
    />
    <CopyField label="ID" value={formatShareId(shareId)} />
  </>
);

export type { ShareFieldsProps };
