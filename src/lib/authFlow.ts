import { isNil } from 'ramda';
import { z } from 'zod';

import { LOGIN_PROVIDERS } from './loginProvider';

/**
 * 始めた認証の目印（Cookie）。コールバックが読んで消し、結果の渡し方を決める。
 * 認証先のページが元のウィンドウとのつながりを切ることがあるので、ウィンドウの名前や opener では見分けない。
 * 長くかかった認証でも見分けられるよう期限は付けず、ブラウザーを閉じるまで残す。
 */
export const AUTH_FLOW_COOKIE_NAME = 'auth-flow';

const POPUP = 'popup';
const SAME_TAB = 'tab';

/** アプリ設定で「連携」を置いている節。失敗を、押したボタンのある節に出すために使う */
const LINK_SECTIONS = ['account', 'discord'] as const;
const LOGIN = 'login';

type LinkSection = (typeof LINK_SECTIONS)[number];

export const authFlowSchema = z.object({
  /** 始めた画面が、自分の認証の結果かを見分ける番号 */
  id: z.string().min(1),
  provider: z.enum(LOGIN_PROVIDERS),
  isPopup: z.boolean(),
  /** 連携を始めた節。ログインなら null */
  linkFrom: z.enum(LINK_SECTIONS).nullable(),
});

type AuthFlow = z.infer<typeof authFlowSchema>;

/** 認証を始める直前に、ブラウザーで「方法.開き方.目的.番号」の形で残す。番号（ULID）も含めて、符号化の要らない文字だけになる。 */
export const saveAuthFlow = (flow: AuthFlow) => {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は対応していないブラウザーが残る
  document.cookie = `${AUTH_FLOW_COOKIE_NAME}=${flow.provider}.${flow.isPopup ? POPUP : SAME_TAB}.${flow.linkFrom ?? LOGIN}.${flow.id}; Path=/; SameSite=Lax${secure}`;
};

/** コールバックに届いた Cookie の値を読む。無い・壊れているときは null（同じタブの認証として扱う） */
export const parseAuthFlow = (value: string | undefined): AuthFlow | null => {
  if (isNil(value)) return null;
  const [provider, target, purpose, id] = value.split('.');
  return (
    authFlowSchema.safeParse({
      id,
      provider,
      isPopup: target === POPUP,
      linkFrom: purpose === LOGIN ? null : purpose,
    }).data ?? null
  );
};

export type { AuthFlow, LinkSection };
