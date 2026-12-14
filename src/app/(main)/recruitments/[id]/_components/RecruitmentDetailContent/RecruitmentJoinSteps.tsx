import * as styles from './styles';

import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';
import { Card } from '@/components/elements/card/card';

const steps = [
  {
    title: '参加を申請',
    description: '参加タイプを選び、必要に応じてGMにメッセージを送ります。',
  },
  {
    title: 'GMが承認',
    description:
      '承認されると、このセッションが『セッション』の参加予定に入ります。',
  },
  {
    title: 'セッションの準備',
    description:
      'キャラクターシートの提出や当日の案内はセッション詳細で確認できます。',
  },
];

type RecruitmentJoinStepsProps = {
  id: string;
  label: string;
  isPending: boolean;
};

/** 申請前と承認待ちで、参加までの流れの現在地を切り替える。 */
export const RecruitmentJoinSteps = ({
  id,
  label,
  isPending,
}: RecruitmentJoinStepsProps) => {
  const current = isPending ? 1 : 0;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className={styles.section}>
      <BrowsePanelHeader id={`${id}-title`} layout="detail" title={label} />
      <ol className={styles.steps_list}>
        {steps.map(({ title, description }, index) => (
          <Card
            key={title}
            asChild
            radius="md"
            padding="md"
            className={styles.steps_card}
          >
            <li aria-current={index === current ? 'step' : undefined}>
              <div className={styles.steps_header}>
                <span
                  aria-hidden={index < current ? undefined : true}
                  className={styles.steps_number({ reached: index <= current })}
                >
                  {index < current ? '済' : index + 1}
                </span>
                <strong>{title}</strong>
              </div>
              <p className={styles.steps_copy}>{description}</p>
            </li>
          </Card>
        ))}
      </ol>
    </section>
  );
};
