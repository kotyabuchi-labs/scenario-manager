/** シナリオの画像を置くキーの先頭 */
export const SCENARIO_IMAGE_PREFIX = 'scenarios/';

/**
 * シナリオの画像を配信する URL の先頭（末尾の / は無し）。next.config.ts の許可リストでも使う。
 * 許可リストはビルド時に決まるので、R2_PUBLIC_URL を変えるときはビルドと実行の両方に同じ値を渡す。
 */
export const getScenarioImageBaseUrl = (): string =>
  process.env.R2_PUBLIC_URL ??
  'https://pub-f95dd6b93a8642b39889342b87ba0852.r2.dev';
