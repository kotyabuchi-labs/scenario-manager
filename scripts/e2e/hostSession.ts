/**
 * 実行を呼び出した Claude Code のセッションの ID（`local_…`）を返す。
 * デスクトップアプリが子プロセスへ渡す環境変数から読み、無ければ null。
 * キューの札と品質サマリーに残し、どのセッションの実行かを外から引けるようにする。
 */
export const hostSessionId = (
  env: Readonly<Record<string, string | undefined>>,
): string | null => {
  const id = env.CLAUDE_CODE_HOST_SESSION_ID;
  return typeof id === 'string' && id !== '' ? id : null;
};
