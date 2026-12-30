'use client';

import { Check } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { DISCORD_DM_SAVE_FAILED_SUMMARY } from './schema';
import * as styles from './styles';
import { useDiscordDmPreference } from './useDiscordDmPreference';

import { LabeledSwitch } from '@/components/blocks/LabeledSwitch';
import { saveFailureMessage } from '@/lib/saveFailureMessage';

import type { UserRow } from '@/db/helpers';
import type { DiscordDmSaveResult } from './useDiscordDmPreference';

type ProfileNotificationSectionProps = {
  discordDmEnabled: UserRow['discordDmEnabled'];
};

const getFailureMessage = (result: DiscordDmSaveResult) => {
  if (result.success) return null;
  return 'reason' in result.error
    ? saveFailureMessage(DISCORD_DM_SAVE_FAILED_SUMMARY, result.error)
    : result.error.message;
};

/** Discord DM通知を受け取るかを切り替える。切り替えた時点で保存し、プロフィールの「更新する」とは関係しない。 */
export const ProfileNotificationSection = ({
  discordDmEnabled,
}: ProfileNotificationSectionProps) => {
  const { enabled, isPending, result, save } =
    useDiscordDmPreference(discordDmEnabled);

  return (
    <section
      className={styles.form_section}
      aria-labelledby="profile-notification-title"
    >
      <h2 id="profile-notification-title" className={styles.section_title}>
        通知
      </h2>
      <LabeledSwitch
        label="Discord DM通知"
        description="セッションの予定に関するお知らせを、BotがDiscordのDMで送ります"
        checked={enabled}
        onCheckedChange={({ checked }) => save(checked)}
      />
      {/* 切り替えた直後に読み上げられるよう、結果が無い間も置いておく */}
      <output>
        {isNil(result) || isPending ? null : (
          <span
            className={styles.notification_status({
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
    </section>
  );
};
