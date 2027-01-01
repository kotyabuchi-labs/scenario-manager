'use client';

import { useId } from 'react';
import {
  BellRinging,
  Check,
  SpinnerGap,
  WarningCircle,
} from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { PushGuide } from './PushGuide';
import { PushKindList } from './PushKindList';
import { SETTINGS_SECTIONS } from './sections';
import * as styles from './styles';
import { usePushKinds } from './usePushKinds';
import { usePushSwitch } from './usePushSwitch';

import { Pill } from '@/components/elements/Pill';
import { Switch } from '@/components/elements/switch';
import { settings_section, settings_sectionTitle } from '@/styles/settingsPage';

import type { PushEnvironment } from '@/lib/webPush/pushEnvironment';
import type { SettingsViewModel } from '../viewModel';

type PushSectionProps = Pick<
  SettingsViewModel,
  'isPushRegistered' | 'pushOptOuts'
>;

const { id, label } = SETTINGS_SECTIONS.push;
const TITLE_ID = `${id}-title`;

/** スイッチのそばに示す、切り替える対象か、押せない理由 */
const AVAILABILITY_LABELS = {
  ready: { browser: 'このブラウザ', device: 'この端末' },
  blocked: { browser: 'ブロック中', device: 'ブロック中' },
  'not-added': { browser: '未追加', device: '未追加' },
  unsupported: { browser: 'このブラウザは非対応', device: '非対応' },
} as const satisfies Record<
  PushEnvironment['availability'],
  Record<PushEnvironment['target'], string>
>;

/** 使っているブラウザで、プッシュ通知を受け取るかを切り替える。切り替えた時点で保存する。 */
export const PushSection = ({
  isPushRegistered,
  pushOptOuts,
}: PushSectionProps) => {
  const inputId = useId();
  const noteId = useId();
  const {
    environment,
    isOn,
    isAsking,
    isBusy,
    isSaved: isSwitchSaved,
    hideSaved: hideSwitchSaved,
    failure,
    change,
  } = usePushSwitch(isPushRegistered);
  const {
    enabled,
    saving,
    failures,
    isSaved: isKindSaved,
    hideSaved: hideKindSaved,
    save: saveKind,
  } = usePushKinds(pushOptOuts);
  const isReady = environment?.availability === 'ready';
  const isSaved = isReady && (isSwitchSaved || isKindSaved);

  return (
    <section id={id} className={settings_section} aria-labelledby={TITLE_ID}>
      <div className={styles.push_header}>
        <div className={styles.push_heading}>
          <h2 id={TITLE_ID} className={settings_sectionTitle}>
            {/* 見出しを押しても切り替わるよう、入力欄の label にする */}
            <label htmlFor={inputId} className={styles.section_heading}>
              <BellRinging size={22} aria-hidden />
              {label}
            </label>
          </h2>
          {/* 切り替えた直後に読み上げられるよう、結果が無い間も置いておく */}
          <output id={noteId} className={styles.push_note}>
            {isSaved ? (
              <span className={styles.status({ tone: 'success' })}>
                <Check aria-hidden="true" />
                保存しました
              </span>
            ) : null}
            {isAsking ? (
              <Pill
                tone="blue"
                size="sm"
                icon={
                  <SpinnerGap
                    weight="bold"
                    className={styles.push_spinner}
                    aria-hidden
                  />
                }
              >
                許可待ち
              </Pill>
            ) : null}
            {!isAsking && !isNil(environment) ? (
              <span className={styles.push_target({ isSaved })}>
                <Pill
                  tone={
                    environment.availability === 'blocked' ? 'red' : 'muted'
                  }
                  size="sm"
                >
                  {
                    AVAILABILITY_LABELS[environment.availability][
                      environment.target
                    ]
                  }
                </Pill>
              </span>
            ) : null}
          </output>
        </div>
        <Switch
          checked={isOn}
          unavailable={isAsking || (!isNil(environment) && !isReady)}
          readOnly={isNil(environment) || isBusy}
          onCheckedChange={({ checked }) => {
            hideKindSaved();
            change(checked);
          }}
          ariaLabelledBy={TITLE_ID}
          ariaDescribedBy={noteId}
          inputId={inputId}
          role="switch"
        />
      </div>
      <div role="alert" className={styles.push_failure}>
        {isNil(failure) ? null : (
          <span className={styles.status({ tone: 'error' })}>
            <WarningCircle aria-hidden />
            {failure}
          </span>
        )}
      </div>
      {environment?.availability === 'not-added' ? (
        <PushGuide place="ios-browser" />
      ) : null}
      {environment?.availability === 'blocked' ? (
        <PushGuide place={environment.unblockPlace} />
      ) : null}
      {isOn ? (
        <PushKindList
          enabled={enabled}
          saving={saving}
          failures={failures}
          onKindChange={(kind, next) => {
            hideSwitchSaved();
            saveKind(kind, next);
          }}
        />
      ) : null}
    </section>
  );
};
