// 実行時に作業ツリー・index・HEAD の src/・docs/ を fs や git で読むテストを宣言する。
// 版管理外の実入力（styled-system/ など）も related に渡す。fs で読むテストを足すときはこの一覧に載せる。
// 静的な検査では、相対パスの定数や非テストモジュール内の process.cwd() を追跡しない。
// 宣言の取りこぼしは CI の全件実行で拾う。
import { isNil } from 'ramda';
import ts from 'typescript';

import { posix } from 'node:path';

/**
 * 作業ツリー・index・HEAD の src/ または docs/ を読むテスト。
 * 版管理外の実入力は related に渡すため、styled-system/ などを fs で読むテストもここに載せる。
 */
export const SOURCE_READING_TESTS: readonly { file: string; reason: string }[] =
  [
    {
      file: 'scripts/e2e/ciCli.test.ts',
      reason:
        'ci.ts を子プロセスで起動する。子プロセスにはテストのモックが効かず、ci.ts の依存として src/ のモジュールを読み込む。',
    },
    {
      file: 'scripts/e2e/criteriaLinks.test.ts',
      reason:
        '実リポジトリのテスト分類と criteria のリンクを照合するために src/ のテストを読む。',
    },
    {
      file: 'scripts/e2e/discordBotDeploy.test.ts',
      reason:
        'wrangler を子プロセスで起動し、src/workers/discord-bot とその依存を束ねる。',
    },
    {
      file: 'scripts/e2e/extractors/surfaceLinkButton.test.ts',
      reason:
        'src/ のリンクボタンの実装を読み、抽出器が props を解決できることを確かめる。',
    },
    {
      file: 'scripts/e2e/extractors/surfaceStyleContext.test.ts',
      reason:
        'src/lib/create-style-context.tsx を読み、抽出器の認定用の写しと実行時の構文が一致することを確かめる。',
    },
    {
      file: 'scripts/e2e/extractors/surfaces.test.ts',
      reason:
        'src/components/elements/button/button.tsx を抽出器への入力に使う。',
    },
    {
      file: 'scripts/e2e/mockCopy.test.ts',
      reason:
        'docs/designs/mocks の部品をすべて読み、理由の無い説明文が無いことを確かめる。',
    },
    {
      file: 'scripts/e2e/nextE2eConfig.test.ts',
      reason:
        'src/ のファイルの一覧を読み、E2E のビルドの対象が typecheck の対象に入ることを確かめる。',
    },
    {
      file: 'scripts/e2e/sessionFixtures.test.ts',
      reason: 'セッション fixture が依存する src/ のモジュールを読む。',
    },
    {
      file: 'scripts/e2e/sharedSeedPrepare.test.ts',
      reason:
        'e2e/fixtures/sharedSeedPrepare が依存する src/ のモジュールを読む。',
    },
    {
      file: 'scripts/e2e/testClassification.test.ts',
      reason:
        'src/ の実際のテストを走査し、分類をコミット済みの目録と照合する。',
    },
    {
      file: 'scripts/e2e/unitDatabaseGuard.test.ts',
      reason:
        'vitest.setup.ts 経由で src/lib/supabase と src/__tests__ のモックを登録する。',
    },
  ];

// fs の記録とソースの確認で、以下のテストが作業中の src/・docs/ を読まないことを確認した（2026-12）。
/** リポジトリのルートを参照し、宣言対象の src/・docs/ を読まないテスト。 */
export const REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE: readonly {
  file: string;
  reason: string;
}[] = [
  {
    file: 'scripts/e2e/ciWorkflow.test.ts',
    reason: '.github のワークフローとローカルの Action を読む。',
  },
  {
    file: 'scripts/e2e/criteria.test.ts',
    reason: '.claude/requirements の判定対象ファイルを読む。',
  },
  {
    file: 'scripts/e2e/discoveryGuard.test.ts',
    reason:
      'リポジトリを子プロセスの作業ディレクトリにして scripts/e2e/discoveryGuard.cjs をロードする。',
  },
  {
    file: 'scripts/e2e/e2eToolsSourceReaders.test.ts',
    reason: 'scripts/e2e の対象テストのソースを静的な検査のために読む。',
  },
  {
    file: 'scripts/e2e/environmentCommands.test.ts',
    reason:
      'リポジトリのパスをコマンドの作業ディレクトリに渡し、入力ファイルは読まない。',
  },
  {
    file: 'scripts/e2e/extractors/dependencies.test.ts',
    reason:
      'node_modules の TypeScript 標準 lib と @types/react の宣言を読む。',
  },
  {
    file: 'scripts/e2e/extractors/surfaceDecorativeIcons.test.ts',
    reason: 'node_modules/@phosphor-icons/react の配布ファイルを読む。',
  },
  {
    file: 'scripts/e2e/fixtureManifest.test.ts',
    reason:
      'e2e/fixtures の実装と test-results 内の一時 fixture の journal を読む。',
  },
  {
    file: 'scripts/e2e/notificationInboxFixture.test.ts',
    reason:
      'e2e/fixtures の連携の記録を書く関数をモックし、ファイルは読まない。',
  },
  {
    file: 'scripts/e2e/pr-artifacts/visual-diff/publishWorkflow.test.ts',
    reason: '.github/workflows/pr-visual-diff.yml の公開の処理を読む。',
  },
  {
    file: 'scripts/e2e/qualityChanged.test.ts',
    reason: '固定コマンドを照合するためにルート直下の package.json を読む。',
  },
  {
    file: 'scripts/e2e/reqViewerAudit.test.ts',
    reason:
      'Vitest の実行記録に使う架空の絶対パスを組み立てるために作業ディレクトリを参照する。ソースは読まない。',
  },
  {
    file: 'scripts/e2e/runChangedVerification.test.ts',
    reason:
      'リポジトリのパスを合成した入力 fingerprint に記録し、入力ファイルは読まない。',
  },
  {
    file: 'scripts/e2e/runnerSelection.test.ts',
    reason:
      '生成した Vitest 設定が一時リポジトリの db-test-files.json とテストを読む。',
  },
  {
    file: 'scripts/e2e/sharedSeedContext.test.ts',
    reason:
      'e2e/fixtures の実装と test-results 内の一時 fixture の状態を読む。',
  },
  {
    file: 'scripts/e2e/sharedSeedProjectRun.test.ts',
    reason:
      'e2e/fixtures のモジュールをモックし、一時実行のログと資格情報ファイルの存在を確かめる。',
  },
  {
    file: 'scripts/e2e/sharedSeedSessionCleanup.test.ts',
    reason:
      'e2e/fixtures のクリーンアップの実装と test-results 内の一時 fixture の記録を読む。',
  },
  {
    file: 'scripts/e2e/sharedSeedSetup.test.ts',
    reason:
      'e2e/fixtures のモジュールをモックし、e2e/isolatedRuntime の URL を使う。src/ と docs/ は読まない。',
  },
  {
    file: 'scripts/e2e/storybookTestServer.test.ts',
    reason:
      'リポジトリの test-results に一時の Playwright 設定を書き、@playwright/test を解決して子プロセスで起動する。',
  },
  {
    file: 'scripts/e2e/storybookVerificationCli.test.ts',
    reason: 'node_modules の Vite・Storybook CLI とパッケージの情報を読む。',
  },
];

const TOOLS_DIRECTORY = 'scripts/e2e';
const ROOT_CWD_CALL = /\bprocess\s*\.\s*cwd\s*\(/u;
const RELATIVE_MODULE_PATH = /^\.{1,2}(?:\/|$)/u;
const VITEST_MODULE_METHODS = new Set(['mock', 'importActual', 'doMock']);

const leavesToolsDirectory = (file: string, path: string) => {
  const target = posix.isAbsolute(path)
    ? path
    : posix.join(posix.dirname(file), path);
  return (
    target !== TOOLS_DIRECTORY && !target.startsWith(`${TOOLS_DIRECTORY}/`)
  );
};

const readLiteralPath = (argument: ts.Expression): string | undefined => {
  if (ts.isStringLiteralLike(argument)) return argument.text;
  if (!ts.isTemplateExpression(argument)) return undefined;
  let path = argument.head.text;
  for (const { expression, literal } of argument.templateSpans) {
    const value = readLiteralPath(expression);
    if (isNil(value)) return undefined;
    path += value + literal.text;
  }
  return path;
};

const isImportMetaUrl = (node: ts.Expression) =>
  ts.isPropertyAccessExpression(node) &&
  node.name.text === 'url' &&
  ts.isMetaProperty(node.expression) &&
  node.expression.keywordToken === ts.SyntaxKind.ImportKeyword;

const loadsModule = (callee: ts.Expression) =>
  callee.kind === ts.SyntaxKind.ImportKeyword ||
  (ts.isPropertyAccessExpression(callee) &&
    ts.isIdentifier(callee.expression) &&
    callee.expression.text === 'vi' &&
    VITEST_MODULE_METHODS.has(callee.name.text));

/** テストがリポジトリのルートを基準にする書き方を検出する。 */
export const findRepositoryRootAccess = (
  file: string,
  source: string,
): boolean => {
  // 一時ファイルに書き出して実行する設定の cwd 参照も対象にする。
  if (ROOT_CWD_CALL.test(source)) return true;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
  const visit = (node: ts.Node): true | undefined => {
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
      const [argument, base] = node.arguments ?? [];
      if (
        node.expression.text === 'URL' &&
        !isNil(argument) &&
        !isNil(base) &&
        isImportMetaUrl(base) &&
        (ts.isStringLiteralLike(argument) || ts.isTemplateExpression(argument))
      ) {
        const path = readLiteralPath(argument);
        // 式を解決できないテンプレートは参照先の宣言を求める。
        if (isNil(path) || leavesToolsDirectory(file, path)) return true;
      }
    }
    if (ts.isCallExpression(node) && loadsModule(node.expression)) {
      const [argument] = node.arguments;
      if (
        !isNil(argument) &&
        ts.isStringLiteralLike(argument) &&
        RELATIVE_MODULE_PATH.test(argument.text) &&
        leavesToolsDirectory(file, argument.text)
      )
        return true;
    }
    return ts.forEachChild(node, visit);
  };
  return visit(tree) === true;
};
