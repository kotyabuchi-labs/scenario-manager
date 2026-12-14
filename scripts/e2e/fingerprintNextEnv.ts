// Next 16.5 writeAppTypeDeclarationsとnext.config.tsのdistDirだけを認める。
// buildごとのrun ID・EOL・初回未生成は実入力の差として扱わない。
const PREFIX =
  '/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n';
const SUFFIX =
  '\n\n// NOTE: This file should not be edited\n// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.\n';
// routes.d.tsとroot-params.d.tsを同じdistDirから読む2行だけを認める。
const TYPE_IMPORTS =
  /^import "\.\/(\.next|\.next-e2e(?:\/build-[a-f0-9]{12})?)\/types\/routes\.d\.ts";\nimport "\.\/\1\/types\/root-params\.d\.ts";$/;

/** 任意コード・追加directive・未知distDirを許可せず、既知templateだけを正規化する。 */
export const normalizeNextEnv = (bytes?: Buffer): Buffer => {
  if (bytes) {
    const text = bytes.toString('utf8').replaceAll('\r\n', '\n');
    if (
      !text.startsWith(PREFIX) ||
      !text.endsWith(SUFFIX) ||
      !TYPE_IMPORTS.test(text.slice(PREFIX.length, -SUFFIX.length))
    )
      throw new Error('next-env.d.tsが既知のNext生成templateと一致しません');
  }
  return Buffer.from(
    `${PREFIX}import "./.next/types/routes.d.ts";\nimport "./.next/types/root-params.d.ts";${SUFFIX}`,
  );
};
