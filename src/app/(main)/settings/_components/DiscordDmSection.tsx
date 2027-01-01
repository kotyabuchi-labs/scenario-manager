'use client';

import { Check } from '@phosphor-icons/react/ssr';

import { NotificationKindRow } from './NotificationKindRow';
import * as styles from './styles';
import { useDiscordDmSettings } from './useDiscordDmSettings';

import { Switch } from '@/components/elements/switch';

import type { SettingsViewModel } from '../viewModel';

type DiscordDmSectionProps = Pick<
  SettingsViewModel,
  'discordDmEnabled' | 'discordDmOptOuts'
> & {
  /** 全体のスイッチの id */
  inputId: string;
};

const TITLE_ID = 'discord-dm-title';
const PARTICIPATING_ID = 'discord-dm-participating';
const MANAGING_ID = 'discord-dm-managing';

/** Discord DM通知を受け取るかと、受け取る種類を切り替える。切り替えた時点で保存する。 */
export const DiscordDmSection = ({
  discordDmEnabled,
  discordDmOptOuts,
  inputId,
}: DiscordDmSectionProps) => {
  const { enabled, saving, failures, isSaved, save } = useDiscordDmSettings({
    discordDmEnabled,
    discordDmOptOuts,
  });

  return (
    <section className={styles.discordDm} aria-labelledby={TITLE_ID}>
      <div className={styles.discordDm_header}>
        <h3 id={TITLE_ID} className={styles.discord_itemTitle}>
          {/* 見出しを押しても切り替わるよう、入力欄の label にする */}
          <label htmlFor={inputId}>DM通知</label>
        </h3>
        <Switch
          checked={enabled.all}
          readOnly={saving.all ?? false}
          onCheckedChange={({ checked }) => save('all', checked)}
          ariaLabelledBy={TITLE_ID}
          inputId={inputId}
          role="switch"
        />
        {/* 切り替えた直後に読み上げられるよう、結果が無い間も置いておく */}
        <output className={styles.discordDm_result}>
          {failures.all ? (
            <span className={styles.status({ tone: 'error' })}>
              {failures.all}
            </span>
          ) : (
            isSaved && (
              <span className={styles.status({ tone: 'success' })}>
                <Check aria-hidden="true" />
                保存しました
              </span>
            )
          )}
        </output>
      </div>
      {enabled.all ? (
        <div className={styles.notificationKind_groups}>
          <section aria-labelledby={PARTICIPATING_ID}>
            <h4
              id={PARTICIPATING_ID}
              className={styles.notificationKind_groupTitle}
            >
              参加するセッション
            </h4>
            <ul>
              {(
                [
                  'SESSION_DAY_BEFORE',
                  'SESSION_HOUR_BEFORE',
                  'SCHEDULE_NOT_SUBMITTED',
                ] as const
              ).map((kind) => (
                <NotificationKindRow
                  key={kind}
                  kind={kind}
                  enabled={enabled[kind]}
                  isSaving={saving[kind] ?? false}
                  failureMessage={failures[kind]}
                  onEnabledChange={(next) => save(kind, next)}
                />
              ))}
            </ul>
          </section>
          <section aria-labelledby={MANAGING_ID}>
            <h4 id={MANAGING_ID} className={styles.notificationKind_groupTitle}>
              主催するセッション
            </h4>
            <ul>
              <NotificationKindRow
                kind="DATE_NOT_CONFIRMED"
                enabled={enabled.DATE_NOT_CONFIRMED}
                isSaving={saving.DATE_NOT_CONFIRMED ?? false}
                failureMessage={failures.DATE_NOT_CONFIRMED}
                onEnabledChange={(next) => save('DATE_NOT_CONFIRMED', next)}
              />
            </ul>
          </section>
        </div>
      ) : null}
    </section>
  );
};
