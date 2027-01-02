import { Trash, User, Warning } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Pill } from '@/components/elements/Pill';
import { WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';

const EFFECTS = [
  {
    label: '消える',
    isKept: false,
    items: [
      'プロフィール',
      'フォロー',
      'お気に入り',
      'プレイ済み',
      'フィードバックへの投票',
      'キャラシのURL',
      '通知',
      'チャンネル構成のテンプレート',
    ],
  },
  {
    label: `「${WITHDRAWN_USER_NAME}」として残る`,
    isKept: true,
    items: [
      'レビュー',
      'フィードバック',
      '登録したシナリオ',
      'プレイ動画',
      '終わったセッション',
    ],
  },
] as const;

type WithdrawalEffectsProps = {
  /** 警告の面に載せる。中止の警告があるときは、そちらだけを目立たせる */
  isHighlighted: boolean;
  /** 取り消せないことの文の ID。入力欄の説明として読み上げる */
  warningId: string;
};

/** 取り消せないことと、退会で消えるもの・名前を外して残るもの。 */
export const WithdrawalEffects = ({
  isHighlighted,
  warningId,
}: WithdrawalEffectsProps) => (
  <div role="note" className={isHighlighted ? styles.warning : undefined}>
    {isHighlighted ? (
      <Warning size={16} aria-hidden="true" className={styles.warning_icon} />
    ) : null}
    <div className={styles.effects}>
      <strong id={warningId} className={styles.warning_title}>
        この操作は取り消せません。
      </strong>
      <dl className={styles.effects_list}>
        {EFFECTS.map(({ label, isKept, items }) => (
          <div key={label}>
            <dt>
              <Pill
                tone={isHighlighted ? 'card' : 'neutralSubtle'}
                size="xs"
                icon={
                  isKept ? (
                    <User size={12} aria-hidden="true" />
                  ) : (
                    <Trash size={12} aria-hidden="true" />
                  )
                }
              >
                {label}
              </Pill>
            </dt>
            <dd className={styles.effects_items}>
              {items.map((item, index) => (
                <span key={item}>
                  {index > 0 ? '・' : null}
                  {index > 0 ? <wbr /> : null}
                  {item}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  </div>
);
