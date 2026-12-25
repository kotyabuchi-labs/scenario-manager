'use client';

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

const getStatusMessage = (
  enabled: boolean,
  isPending: boolean,
  result: DiscordDmSaveResult | null,
) => {
  if (isPending) return '設定を保存しています';
  if (result?.success === false) {
    return 'reason' in result.error
      ? saveFailureMessage(DISCORD_DM_SAVE_FAILED_SUMMARY, result.error)
      : result.error.message;
  }
  if (result?.success) {
    return enabled
      ? 'オンにしました。次のお知らせからDMで届きます。'
      : 'オフにしました。DMは送りません。';
  }
  return enabled
    ? 'オン：DMでお知らせを受け取ります。'
    : 'オフ：DMは送りません。この項目は切り替えるとすぐに保存されます。';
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
        description="スケジュール提出・日程確定のリマインド（20時）と、セッション開始前のお知らせ（前日・1時間前）を、BotがDiscordのDMで送ります"
        checked={enabled}
        onCheckedChange={({ checked }) => save(checked)}
      />
      <output
        className={styles.notification_status({
          tone: result?.success === false && !isPending ? 'error' : 'neutral',
        })}
      >
        {getStatusMessage(enabled, isPending, result)}
      </output>
    </section>
  );
};
