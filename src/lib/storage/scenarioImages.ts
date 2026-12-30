/** シナリオの画像を置くキーの先頭 */
export const SCENARIO_IMAGE_PREFIX = 'scenarios/';

/** シナリオの画像を保存できなかったときの文言。サーバーの応答と、応答を読めなかった画面の両方で使う。 */
export const SCENARIO_IMAGE_UPLOAD_FAILED_MESSAGE =
  'サムネイル画像をアップロードできませんでした';

/**
 * シナリオの画像を配信する URL の先頭（末尾の / は無し）。next.config.ts の許可リストでも使う。
 * 許可リストはビルド時に決まるので、R2_PUBLIC_URL を変えるときはビルドと実行の両方に同じ値を渡す。
 */
export const getScenarioImageBaseUrl = (): string =>
  process.env.R2_PUBLIC_URL ??
  'https://pub-f95dd6b93a8642b39889342b87ba0852.r2.dev';

const SCENARIO_IMAGE_KEY_PATTERN =
  /^scenarios\/\d+-[0-9a-f-]{36}\.(?:png|jpg|webp|gif)$/;

/** アップロードした画像の URL なら、その保存先のキーを返す。ほかの URL は null。 */
export const toScenarioImageKey = (url: string): string | null => {
  const base = `${getScenarioImageBaseUrl()}/`;
  if (!url.startsWith(base)) return null;
  const key = url.slice(base.length);
  return SCENARIO_IMAGE_KEY_PATTERN.test(key) ? key : null;
};
