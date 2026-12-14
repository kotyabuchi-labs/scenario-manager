import { AuthAction } from './AuthAction';
import * as styles from './styles';

type ClosingCtaProps = {
  isAuthenticated: boolean;
};

export const ClosingCta = ({ isAuthenticated }: ClosingCtaProps) => (
  <section aria-labelledby="cta-title" className={styles.cta_section}>
    <div className={styles.cta_panel}>
      <div className={styles.cta_copy}>
        <h2 id="cta-title" className={styles.cta_title}>
          さあ、はじめよう
        </h2>
        <p className={styles.cta_description}>
          無料で今すぐ始められます。Discordのアカウントでログインするだけです。
        </p>
      </div>
      <AuthAction
        isAuthenticated={isAuthenticated}
        size="lg"
        status="secondary"
      />
    </div>
  </section>
);
