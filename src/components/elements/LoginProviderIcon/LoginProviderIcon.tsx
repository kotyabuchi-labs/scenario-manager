import * as styles from './styles';

import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { GoogleIcon } from '@/components/elements/GoogleIcon';

import type { LoginProvider } from '@/lib/loginProvider';

type LoginProviderIconProps = {
  provider: LoginProvider;
};

/** ログイン方法の公式の色のマーク。名前は隣の文字か、置く側の aria-label で伝える */
export const LoginProviderIcon = ({ provider }: LoginProviderIconProps) =>
  provider === 'discord' ? (
    <span className={styles.discordMark}>
      <DiscordIcon size={20} aria-hidden />
    </span>
  ) : (
    <GoogleIcon size={20} />
  );
