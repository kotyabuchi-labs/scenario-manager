// 本番で動いている Discord Bot と、これから出す Bot の中身が同じかを確かめる
//
// デプロイに使うものと同じ道具で束ねた結果と、Bot の設定から印（fingerprint）を作る。
// 印はデプロイした版のタグとして Cloudflare に残し、次のデプロイで比べる。
//
// - git の差分では決めない。Bot は共通のコードや依存パッケージも読み込むので、見る場所の一覧は必ず漏れる
// - 前回のコミットとは比べない。前回のデプロイが失敗・中止していると、その変更を出し忘れる

const { createHash } = require('node:crypto');
const { mkdtemp, readFile, readdir, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const CONFIG = 'src/workers/discord-bot/wrangler.jsonc';
const TAG_LENGTH = 24;

const sha256 = (content) => createHash('sha256').update(content).digest('hex');

/** 束ねた結果のうち、作った時刻が入る README.md と、本番に送らない source map は比べない。 */
const isDeployed = (file) => file !== 'README.md' && !file.endsWith('.map');

const wrangler = async (exec, args, config) => {
  const { exitCode, stdout, stderr } = await exec.getExecOutput(
    'pnpm',
    ['exec', 'wrangler', ...args, '--config', config],
    { silent: true, ignoreReturnCode: true },
  );
  // 既定のままだと、終了コードしか分からず、原因がログに残らない
  if (exitCode !== 0)
    throw new Error(
      `wrangler ${args[0]} が失敗しました。\n${stdout}\n${stderr}`,
    );
  return stdout;
};

/** これから出す Bot の印。束ねられないときは、デプロイもできないので例外のまま止める。 */
const fingerprintBot = async (exec, config = CONFIG) => {
  const outdir = await mkdtemp(join(tmpdir(), 'discord-bot-'));
  try {
    await wrangler(exec, ['deploy', '--dry-run', '--outdir', outdir], config);
    const entries = await readdir(outdir, {
      recursive: true,
      withFileTypes: true,
    });
    const files = entries
      .filter((entry) => entry.isFile() && isDeployed(entry.name))
      .map((entry) => join(entry.parentPath, entry.name))
      .sort();
    if (files.length === 0)
      throw new Error('Bot を束ねた結果のファイルがありません。');
    const parts = [sha256(await readFile(config))];
    for (const file of files)
      parts.push(file.slice(outdir.length), sha256(await readFile(file)));
    return sha256(parts.join('\n')).slice(0, TAG_LENGTH);
  } finally {
    await rm(outdir, { recursive: true, force: true });
  }
};

/** 本番で動いている版。印は、手元から出した版や、secrets を変えたあとの版には無い。 */
const readDeployed = async (exec) => {
  const { versions } = JSON.parse(
    await wrangler(exec, ['deployments', 'status', '--json'], CONFIG),
  );
  if (versions.length !== 1)
    throw new Error(`本番で ${versions.length} つの版が動いています。`);
  const id = versions[0].version_id;
  const version = JSON.parse(
    await wrangler(exec, ['versions', 'view', id, '--json'], CONFIG),
  );
  return { id, fingerprint: version.annotations?.['workers/tag'] };
};

const compareBot = async ({ core, exec }) => {
  const fingerprint = await fingerprintBot(exec);
  let changed = true;
  try {
    const deployed = await readDeployed(exec);
    changed = deployed.fingerprint !== fingerprint;
    core.notice(
      `Bot の中身は本番と${changed ? '違います' : '同じです'}（今の本番の版: ${deployed.id}）。`,
    );
  } catch (error) {
    // 出し忘れるより、同じものを出し直すほうが害が無い
    core.warning(
      `本番の Bot の版を確かめられないので、変更があるものとして扱います: ${error.message}`,
    );
  }
  core.setOutput('fingerprint', fingerprint);
  core.setOutput('changed', String(changed));
};

module.exports = { compareBot, fingerprintBot };
