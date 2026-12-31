'use client';

import { Controller, useFormContext } from 'react-hook-form';
import { isNil } from 'ramda';

import * as styles from './styles';

import { ChannelTemplateSelect } from '@/components/blocks/ChannelTemplateSelect';
import { SectionLoadError } from '@/components/blocks/SectionLoadError';
import { FormField } from '@/components/elements/form-field';
import { DEFAULT_TEMPLATE_ID } from '@/lib/channelTemplates/presets';
import { availableTemplateId } from '@/lib/channelTemplates/templateChoices';

import type { OwnChannelTemplate } from '@/lib/channelTemplates/templateChoices';
import type { SessionFormInput } from '../schema';

type ChannelTemplateFieldProps = {
  /** 自分のテンプレート（更新の新しい順）。取得できなければ null */
  ownTemplates: OwnChannelTemplate[] | null;
};

const LABEL = 'Discordのチャンネル構成';

/** `/channels` で作るチャンネルの構成を選ぶ欄 */
export const ChannelTemplateField = ({
  ownTemplates,
}: ChannelTemplateFieldProps) => {
  const { control } = useFormContext<SessionFormInput>();
  return (
    <div className={styles.channelTemplateField}>
      <FormField label={LABEL}>
        {isNil(ownTemplates) ? (
          <SectionLoadError subject="チャンネル構成" align="start" />
        ) : (
          <Controller
            name="channelTemplateId"
            control={control}
            render={({ field }) => (
              <ChannelTemplateSelect
                aria-label={LABEL}
                ownTemplates={ownTemplates}
                value={availableTemplateId(
                  field.value ?? DEFAULT_TEMPLATE_ID,
                  ownTemplates,
                )}
                onChange={(templateId) => field.onChange(templateId)}
              />
            )}
          />
        )}
      </FormField>
    </div>
  );
};
