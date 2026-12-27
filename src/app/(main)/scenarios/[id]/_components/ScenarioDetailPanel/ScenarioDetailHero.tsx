import { ImageSquare } from '@phosphor-icons/react/ssr';
import Image from 'next/image';

import * as styles from './styles';

import {
  browseDetailTitle,
  DETAIL_PANEL_MIN_WIDTH,
} from '@/components/blocks/BrowsePanel';
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';
import { systemColorStyle } from '@/lib/systemColor';

import type { ReactNode, Ref } from 'react';
import type { ScenarioDetail } from '../../interface';

type ScenarioDetailHeroProps = {
  scenario: Pick<
    ScenarioDetail,
    'scenarioId' | 'name' | 'author' | 'createdAt' | 'scenarioImageUrl'
  > & {
    system: Pick<ScenarioDetail['system'], 'name' | 'color'>;
  };
  actions: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
};

const registrationMonthFormat = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: 'long',
  timeZone: 'Asia/Tokyo',
});

/** シナリオのカバー画像、見出し、登録情報と操作欄を表示する。 */
export const ScenarioDetailHero = ({
  scenario,
  actions,
  titleRef,
}: ScenarioDetailHeroProps) => {
  const { scenarioId, name, author, createdAt, scenarioImageUrl, system } =
    scenario;

  return (
    <header className={styles.hero}>
      <div className={styles.hero_media}>
        {scenarioImageUrl ? (
          <Image
            src={scenarioImageUrl}
            alt=""
            fill
            sizes={`(min-width: ${DETAIL_PANEL_MIN_WIDTH}) 600px, 100vw`}
            className={styles.hero_image}
          />
        ) : (
          <div
            className={styles.hero_placeholder}
            // biome-ignore lint/plugin: DB 由来のシステム色を CSS 変数で注入する
            style={systemColorStyle(system.color)}
          >
            <ImageSquare size={40} aria-hidden />
          </div>
        )}
        <span className={styles.hero_system}>{system.name}</span>
      </div>
      <div className={styles.hero_heading}>
        <h1
          key={scenarioId}
          ref={titleRef}
          tabIndex={-1}
          className={browseDetailTitle}
        >
          {name}
        </h1>
        <p className={styles.hero_meta}>
          {author && `作者: ${author} ・ `}
          <time dateTime={createdAt}>
            {registrationMonthFormat.format(
              new Date(withUtcOffsetFallback(createdAt)),
            )}
          </time>
          {' 登録'}
        </p>
      </div>
      {actions}
    </header>
  );
};
