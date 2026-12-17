import { Bell } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

// バッジに出す件数の上限（bell.badge-cap）。超えたら「99+」
const BADGE_CAP = 99;

/** ベルのアクセシブル名（a11y.bell-name）。PC のボタンとスマホのリンクで共通。 */
export const bellLabel = (unreadCount: number) =>
  unreadCount > 0 ? `通知（未読 ${unreadCount}件）` : '通知';

type BellIconProps = { unreadCount: number };

/** ベルのアイコンと未読のバッジ。0件ならバッジを出さない。 */
export const BellIcon = ({ unreadCount }: BellIconProps) => (
  <>
    <Bell size={20} aria-hidden="true" />
    {unreadCount > 0 && (
      <span data-part="badge" aria-hidden="true" className={styles.bell_badge}>
        {unreadCount > BADGE_CAP ? `${BADGE_CAP}+` : unreadCount}
      </span>
    )}
  </>
);
