import { MagnifyingGlass } from '@phosphor-icons/react/ssr';

import { AuthAction } from './AuthAction';
import { HeroIllustration } from './HeroIllustration';
import * as styles from './heroStyles';

import { LinkButton } from '@/components/elements/link-button';

type LandingHeroProps = {
  isAuthenticated: boolean;
};

export const LandingHero = ({ isAuthenticated }: LandingHeroProps) => (
  <section aria-labelledby="hero-title" className={styles.hero_section}>
    <div className={styles.hero_copy}>
      <span className={styles.hero_kicker}>
        TRPGのシナリオとセッションをひとつに
      </span>
      <h1 id="hero-title" className={styles.hero_title}>
        TRPGセッションを
        <br />
        もっと快適に
      </h1>
      <p className={styles.hero_description}>
        シナリオ検索・セッション管理・思い出の記録を
        <br className={styles.hero_descriptionBreak} />
        ひとつのアプリで。募集から日程調整まで、卓の準備をまとめて進められます。
      </p>
      <div className={styles.hero_actions}>
        <AuthAction
          isAuthenticated={isAuthenticated}
          label="はじめる"
          size="lg"
        />
        <LinkButton
          href="/scenarios"
          size="lg"
          status="secondary"
          variant="outline"
        >
          <MagnifyingGlass aria-hidden="true" />
          まずは見てみる
        </LinkButton>
      </div>
      {isAuthenticated ? null : (
        <p className={styles.hero_note}>
          シナリオの検索と閲覧はログインなしで使えます
        </p>
      )}
    </div>
    <HeroIllustration />
  </section>
);
