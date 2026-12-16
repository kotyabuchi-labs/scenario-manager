import { isNil } from 'ramda';
import { z } from 'zod';

import { extname } from 'node:path';

/** gh を引数の配列で呼び、標準出力を返す。シェルを通さない。 */
type Gh = (args: readonly string[]) => Promise<string>;

type ArtifactType = 'generic' | 'embedded_html';

type PublishInput = {
  /** `owner/name` */
  repo: string;
  pull: number;
  /** タブに出る名前。同じ名前で公開し直すと上書きされる */
  name: string;
  /** 本文のファイル。`.md` は generic、`.html` は embedded_html */
  file: string;
  /** 生成したときの head。省くと今の head に付ける */
  commit?: string;
  gh: Gh;
};

/**
 * `skipped`（正常な見送り）と `invalid`（呼び出しの誤り）を分けるため、Result 型ではなく3つの状態で返す。
 * gh の失敗（401・404・422 など）は例外のまま投げ、CLI が1か所で整形する。
 */
type PublishResult =
  | { status: 'published'; commit: string }
  | { status: 'skipped'; reason: string }
  | { status: 'invalid'; reason: string };

const REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/;
/** `.` と `..` は URL のパスで正規化され、別の API を指しうる。 */
const DOT_SEGMENT_PATTERN = /^\.{1,2}$/;
const COMMIT_PATTERN = /^[0-9a-f]{40}$/;
export const SHORT_SHA_LENGTH = 7;

const pullSchema = z.object({
  state: z.string(),
  head: z.object({ sha: z.string() }),
});

/** 同じ名前の artifact は type を変えられない（409）ので、拡張子から1つに決める。 */
export const artifactTypeFor = (file: string): ArtifactType | null => {
  const extension = extname(file).toLowerCase();
  if (extension === '.html') return 'embedded_html';
  if (extension === '.md') return 'generic';
  return null;
};

/** 入力を検証し、本文の type を決める。 */
const validate = (
  input: PublishInput,
): { type: ArtifactType } | { reason: string } => {
  if (input.name.trim() === '' || DOT_SEGMENT_PATTERN.test(input.name))
    return { reason: `artifact の名前が不正: ${input.name}` };
  if (
    !REPO_PATTERN.test(input.repo) ||
    input.repo.split('/').some((part) => DOT_SEGMENT_PATTERN.test(part))
  )
    return { reason: `リポジトリは owner/name の形で指定する: ${input.repo}` };
  if (!Number.isInteger(input.pull) || input.pull <= 0)
    return { reason: 'PR 番号は正の整数で指定する' };
  if (!isNil(input.commit) && !COMMIT_PATTERN.test(input.commit))
    return { reason: `commit は 40 桁の16進で指定する: ${input.commit}` };
  const type = artifactTypeFor(input.file);
  if (isNil(type))
    return { reason: `本文は .md か .html のファイルにする: ${input.file}` };
  return { type };
};

/**
 * PR に artifact を公開する。生成した後に PR が閉じたり head が進んだりしていたら、
 * 古い結果で上書きしないよう公開しない（新しい head の実行が公開する）。
 * 比較の基準は merge-base なので、base が進んだだけでは止めない。
 */
export const publishArtifact = async (
  input: PublishInput,
): Promise<PublishResult> => {
  const validated = validate(input);
  if ('reason' in validated)
    return { status: 'invalid', reason: validated.reason };
  const { type } = validated;

  const endpoint = `repos/${input.repo}/pulls/${input.pull}`;
  const pull = pullSchema.parse(JSON.parse(await input.gh(['api', endpoint])));
  if (pull.state !== 'open')
    return { status: 'skipped', reason: 'PR が閉じているため公開しない' };

  const commit = input.commit ?? pull.head.sha;
  if (pull.head.sha !== commit)
    return {
      status: 'skipped',
      reason: `PR の head が ${pull.head.sha.slice(0, SHORT_SHA_LENGTH)} に進んだため公開しない（生成は ${commit.slice(0, SHORT_SHA_LENGTH)}）`,
    };

  await input.gh([
    'api',
    '--method',
    'PUT',
    `${endpoint}/artifacts/${encodeURIComponent(input.name)}`,
    '-f',
    `type=${type}`,
    '-f',
    `commit_oid=${commit}`,
    '-F',
    `body=@${input.file}`,
  ]);
  return { status: 'published', commit };
};

export type { Gh, PublishInput, PublishResult };
