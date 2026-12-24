import { Bell, ExclamationMark } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { FAILURE_TEXTS } from './failureTexts';
import * as styles from './styles';

import type { SummaryFailure } from './useNotificationSummary';

// バッジに出す件数の上限（bell.badge-cap）。超えたら「99+」
const BADGE_CAP = 99;

type BellIconProps = {
  unreadCount: number;
  failure: SummaryFailure | null;
};

/** ベルのアクセシブル名（a11y.bell-name）。PC のボタンとスマホのリンクで共通。 */
export const bellLabel = ({ unreadCount, failure }: BellIconProps) => {
  const notes = [
    ...(unreadCount > 0 ? [`未読 ${unreadCount}件`] : []),
    ...(isNil(failure) ? [] : [FAILURE_TEXTS[failure].label]),
  ];
  return notes.length > 0 ? `通知（${notes.join('、')}）` : '通知';
};

/** ベルのアイコンと未読のバッジ。0件ならバッジを出さない。通知を確認できていなければ印を付ける。 */
export const BellIcon = ({ unreadCount, failure }: BellIconProps) => (
  <>
    <Bell size={20} aria-hidden="true" />
    {unreadCount > 0 && (
      <span data-part="badge" aria-hidden="true" className={styles.bell_badge}>
        {unreadCount > BADGE_CAP ? `${BADGE_CAP}+` : unreadCount}
      </span>
    )}
    {!isNil(failure) && (
      <span
        data-part="failure"
        aria-hidden="true"
        className={styles.bell_failure}
      >
        <ExclamationMark size={12} weight="bold" />
      </span>
    )}
  </>
);
