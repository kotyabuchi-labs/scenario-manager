import {
  CalendarBlank,
  ClockCounterClockwise,
  Megaphone,
  Stack,
} from '@phosphor-icons/react/ssr';

export const ABOUT_FEATURES = [
  {
    title: 'シナリオを探す',
    text: 'システム・人数・時間・タグで絞り込み、レビューを読んで選べます',
    href: '/scenarios',
    icon: Stack,
  },
  {
    title: 'セッションを募集する',
    text: '募集を出して参加申請を受け付け、メンバーを決められます',
    href: '/recruitments',
    icon: Megaphone,
  },
  {
    title: '日程を合わせる',
    text: '参加者がスケジュールを出すと、全員が空いている候補が出ます',
    href: '/sessions',
    icon: CalendarBlank,
  },
  {
    title: '遊んだ記録を残す',
    text: '振り返りメモとレビューで、遊んだセッションを残しておけます',
    href: '/sessions/history',
    icon: ClockCounterClockwise,
  },
] as const;

export const ABOUT_SECTIONS = {
  features: { id: 'sec-what', label: 'できること' },
  contact: { id: 'sec-contact', label: 'ご意見・不具合の報告' },
  policies: { id: 'sec-policies', label: '利用規約とプライバシー' },
  copyright: { id: 'sec-copyright', label: '権利表記' },
} as const;

export const ABOUT_TOC = Object.values(ABOUT_SECTIONS);

export const ABOUT_INTRO =
  'シナプレ管理くんは、TRPGのシナリオ検索とセッション管理をまとめるWebアプリです。';

export const ABOUT_FEEDBACK =
  '要望や不具合は「みんなのフィードバック」から送れます。同じ要望には投票でき、対応の状況もそこで確かめられます。';

export const ABOUT_POLICIES =
  '利用の条件と禁止していることは利用規約に、集める情報と使いみち、削除を求める方法はプライバシーポリシーにまとめています。';

export const ABOUT_RIGHTS_NOTE =
  '各シナリオの著作権は、それぞれの作者に帰属します。ゲームシステム名は各権利者の商標または登録商標です。';
