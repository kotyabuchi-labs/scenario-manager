/**
 * import の向きの決まり（`pnpm check:deps`）。決まりの元は `.claude/rules/react-rules.md` の「コンポーネントの責務」。
 * 決める前からあった違反は `.dependency-cruiser-known-violations.json` に記録し、増えることだけを止める。
 * 型だけの import は実行時の依存にならないので、どの決まりも対象にしない。
 */
const runtimeOnly = { dependencyTypesNot: ['type-only'] };
const DATA_ACCESS = [
  '^src/app/.*[aA]dapter\\.ts$',
  '^src/lib/supabase/server\\.ts$',
];

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'no-circular',
      comment:
        '循環 import は、読み込む順番しだいで値が undefined になる。両方が使うものを別のファイルに分ける。',
      severity: 'error',
      from: {},
      to: { circular: true, viaOnly: runtimeOnly },
    },
    {
      name: 'elements-not-to-blocks',
      comment:
        'elements は業務に依存しない基本部品。複合部品（blocks）を使うなら、その部品を blocks に置く。',
      severity: 'error',
      from: { path: '^src/components/elements/' },
      to: { path: '^src/components/blocks/', ...runtimeOnly },
    },
    {
      name: 'components-not-to-app',
      comment:
        '共通部品は画面のファイルに依存しない。両方が使うものは src/lib か共通部品の側に置き、画面だけのものは props で渡す。',
      severity: 'error',
      from: { path: '^src/components/' },
      to: { path: '^src/app/', ...runtimeOnly },
    },
    {
      name: 'ui-not-to-data-access',
      comment:
        '部品とフックの中で DB を読み書きしない。取得は viewModel.ts、更新は actions.ts から行う。',
      severity: 'error',
      from: {
        path: '^src/(components|hooks)/|^src/app/.*(_components|hooks)/|/use[A-Z][^/]*\\.tsx?$',
        pathNot: '(/actions|/viewModel|[aA]dapter)\\.ts$',
      },
      to: { path: DATA_ACCESS, ...runtimeOnly },
    },
    {
      name: 'page-not-to-adapter',
      comment:
        'page.tsx は viewModel.ts を呼んで描画するだけにし、adapter や DB のクライアントを直接使わない。',
      severity: 'error',
      from: { path: '^src/app/.*page\\.tsx$' },
      to: { path: DATA_ACCESS, ...runtimeOnly },
    },
    {
      name: 'server-not-to-next',
      comment:
        'src/server は Next.js を外したあとも動く API。next/* と @opennextjs/* を直接使わない。Cookie や Cloudflare の機能は src/lib を通す。',
      severity: 'error',
      from: { path: '^src/server/' },
      to: { path: '(^|node_modules/)(next|@opennextjs/[^/]+)/' },
    },
    {
      name: 'api-client-only-in-lib',
      comment:
        'API の呼び出し口は src/lib/api/client.ts の1つだけにする。別に作ると、テストと Storybook の差し替えから外れ、本物の通信をする。',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/lib/api/' },
      to: { path: 'node_modules/hono/dist/client/', ...runtimeOnly },
    },
    {
      name: 'router-only-in-spa',
      comment:
        '画面の移動は next/link と next/navigation を使う（移した画面では src/spa/next が代わりをする）。直接使うと、Next.js で動く画面とテストで壊れる。',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/spa/' },
      to: { path: 'node_modules/@tanstack/react-router/' },
    },
    {
      name: 'spa-only-from-vite',
      comment:
        'src/spa は画面を動かす土台で、部品や画面からは使わない。両方が使うものは src/lib に置く。',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/spa/' },
      to: { path: '^src/spa/' },
    },
    {
      name: 'moved-screen-not-to-server',
      comment:
        '移した画面はブラウザーで動く。データは API を通して読み（readData）、Next.js のサーバーの機能は使わない。',
      severity: 'error',
      from: { path: '\\.spa\\.tsx$' },
      to: {
        path: [
          '(^|node_modules/)next/(headers|cache|server|image|script|font)',
          '/viewModel\\.ts$',
          ...DATA_ACCESS,
        ],
        ...runtimeOnly,
      },
    },
  ],
  options: {
    doNotFollow: { path: ['node_modules', '^styled-system/'] },
    exclude: {
      path: ['\\.(test|stories)\\.tsx?$', '/__tests__/', '/__mocks__/'],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
};
