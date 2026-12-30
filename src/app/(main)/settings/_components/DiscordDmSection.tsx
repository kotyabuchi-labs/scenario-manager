'use client';

import { useId } from 'react';
import { Check } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { DISCORD_DM_SAVE_FAILED_SUMMARY } from './schema';
import { SETTINGS_SECTIONS } from './sections';
import * as styles from './styles';
import { useDiscordDmPreference } from './useDiscordDmPreference';

import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { Switch } from '@/components/elements/switch';
import { saveFailureMessage } from '@/lib/saveFailureMessage';
import { settings_section, settings_sectionTitle } from '@/styles/settingsPage';

import type { UserRow } from '@/db/helpers';
import type { DiscordDmSaveResult } from './useDiscordDmPreference';

type DiscordDmSectionProps = {
  discordDmEnabled: UserRow['discordDmEnabled'];
};

const { id, label } = SETTINGS_SECTIONS.discordDm;
const TITLE_ID = `${id}-title`;

const getFailureMessage = (result: DiscordDmSaveResult) => {
  if (result.success) return null;
  return 'reason' in result.error
    ? saveFailureMessage(DISCORD_DM_SAVE_FAILED_SUMMARY, result.error)
    : result.error.message;
};

/** Discord DM通知を受け取るかを切り替える。切り替えた時点で保存する。 */
export const DiscordDmSection = ({
  discordDmEnabled,
}: DiscordDmSectionProps) => {
  const inputId = useId();
  const { enabled, isPending, result, save } =
    useDiscordDmPreference(discordDmEnabled);

  return (
    <section id={id} className={settings_section} aria-labelledby={TITLE_ID}>
      <div className={styles.discordDm_header}>
        <h2 id={TITLE_ID} className={settings_sectionTitle}>
          {/* 見出しを押しても切り替わるよう、入力欄の label にする */}
          <label htmlFor={inputId} className={styles.section_heading}>
            <DiscordIcon size={20} aria-hidden />
            {label}
          </label>
        </h2>
        <Switch
          checked={enabled}
          onCheckedChange={({ checked }) => save(checked)}
          ariaLabelledBy={TITLE_ID}
          inputId={inputId}
          role="switch"
        />
        {/* 切り替えた直後に読み上げられるよう、結果が無い間も置いておく */}
        <output className={styles.discordDm_result}>
          {isNil(result) || isPending ? null : (
            <span
              className={styles.discordDm_status({
                tone: result.success ? 'success' : 'error',
              })}
            >
              {result.success ? (
                <>
                  <Check aria-hidden="true" />
                  保存しました
                </>
              ) : (
                getFailureMessage(result)
              )}
            </span>
          )}
        </output>
      </div>
    </section>
  );
};
