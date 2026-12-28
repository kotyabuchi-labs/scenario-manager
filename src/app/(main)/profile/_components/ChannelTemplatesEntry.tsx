import { ArrowRight } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { LinkButton } from '@/components/elements/link-button';

/** Discord に作るチャンネルの構成を編集する画面への入口。 */
export const ChannelTemplatesEntry = () => (
  <section
    className={styles.form_section}
    aria-labelledby="profile-channel-templates-title"
  >
    <h2 id="profile-channel-templates-title" className={styles.section_title}>
      チャンネル構成
    </h2>
    <div className={styles.account_actions}>
      <p>
        Discord
        でセッション用のチャンネルを作るときの構成を、自分の卓に合わせて用意できます。
      </p>
      <LinkButton
        href="/profile/channel-templates"
        size="sm"
        variant="subtle"
        status="secondary"
      >
        テンプレートを編集
        <ArrowRight aria-hidden="true" />
      </LinkButton>
    </div>
  </section>
);
