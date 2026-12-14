// DB・Next request設定を読み込まず、登録だけを専用workerで収集する固定設定。
export default {
  test: {
    name: 'integration',
    pool: 'threads',
    maxWorkers: 1,
    minWorkers: 1,
    fileParallelism: false,
    // 収集はtestの中身を流さず登録だけを読むので、fileごとにworkerを作り直さない。
    // 作り直すとActionの依存をfileの数だけ読み直し、file数に比例して打ち切りの時間に近づく。
    // 副作用の封鎖はworkerに入れるので、1つのworkerで全fileを読んでも効く。
    isolate: false,
    environment: 'node',
    includeTaskLocation: true,
    setupFiles: [],
    globalSetup: [],
    reporters: [],
    retry: 0,
    allowOnly: false,
    passWithNoTests: false,
    watch: false,
    api: false,
    css: false,
    coverage: { enabled: false },
    typecheck: { enabled: false },
    deps: { optimizer: { web: { enabled: false }, ssr: { enabled: false } } },
  },
};
