# 専用E2E環境の復元と所有権

## 診断用の実行

Docker Desktopを起動し、Supabase CLI 2.75.0がPATHから利用できる状態で実行する。

```powershell
supabase --version
docker info --format '{{.ServerVersion}}'
pnpm exec tsx scripts/e2e/environmentProbe.ts
```

これは**migration復元の診断コマンド**であり、完成したE2E品質ゲートではない。catalogの取得と、その内容が必要な仕様を満たすことの検証を区別する。接続成功やcatalog取得だけではBatch 7完了にならない。

診断はAPI 27321 / DB 27322 / shadow 27320を使う。定義は `e2e/isolatedRuntime.ts`、選定根拠と衝突時の調査は [ポート方針](./isolated-runtime-ports.md) を参照。他worktreeと重複すれば起動を拒否する。入力生成・ロックのAPIは別port集合を受け取るが、診断CLIの既定portを勝手に空きportへ変更しない。既存開発環境の5432x系portは専用環境の入力schemaで拒否する。

## 入力と接続の境界

- `test-results/environments/run-<12桁runId>`を新規作成し、`supabase/migrations/*.sql`とGitで追跡した`supabase/seed.sql`だけをコピーする。既存runは再利用しない。
- configは固定CLI用の最小設定から生成する。元の`.env`、`.temp`、project-ref、クラウドデータはコピーしない。
- config・migration名/bytes・seedのSHA-256を記録する。seedは合成したシステム1件のみ。ユーザー・Auth・ケース固有行は後続Batchのfixtureが作る。
- Docker接続は検査済みのlocal unix socket / Windows named pipeへ固定する。remote TCP daemonは拒否する。
- Supabase・DB URL・クラウド資格情報・実験flag・Git overrideの環境変数は子プロセスへ引き継がない。shell文字列を介さず引数配列でCLIを実行する。
- PATHのScoop shimはpath-only記録からnative CLI実体へ解決する。script wrapper・引数付きshim・循環は拒否する。中断callbackだけでは終了と判断せず、childのcloseを待つ。停止猶予後も終了しなければ所有childにだけSIGKILLを送り、終了未確認の間はlockを保持する。
- 起動前に所有markerとconfig hashを照合する。DB参照は所有journalに記録したDB containerの完全IDを用いる。

manifestの`127.0.0.1`は接続先の制約であり、ネットワーク隔離そのものではない。CLI 2.75.0はDocker公開portのHostIPを明示しないため、公開interfaceはDocker側設定に従う。runnerはネットワーク隔離を保証したと扱わない。

## ロック・所有権・後始末

OSの物理temp配下にworktree / project / port単位の排他ファイルを`wx`で作る。projectとportの予約は別repo間でも共通。portはIPv4/IPv6の実interfaceでもbind確認し、使用中プロセスは停止しない。root・入力・出力・lock directoryのjunction/symlinkは拒否する。

起動前にはproject labelだけでなく、全container/network/volumeの名前も読み、同じ`_<projectId>`で終わる既存資源を拒否する。CLIが無labelの同名network/volumeを再利用する経路を防ぐためであり、名前による所有推定・削除はしない。

manifestにrunId、worktree/repo/commit、CLI版、入力hash、port、local接続先、状態、観測した資源の完全ID・生成日時・project label・image IDを記録する。runtime記録はDocker版/socketと取得したlockのidentityを持つ。秘密値はmanifestへ含めない。

停止はjournalと現在の資源・leaseを照合し、さらに削除直前にもidentityを確認する。対象はcontainer→network→volumeの順。存在確認に失敗したものを「もう消えた」と判断せず、削除後の不在を別途確認する。`stop --all`、Docker全件prune、portのkillは使わない。

起動・検査の失敗や通常のキャンセルでもfinallyで所有資源の後始末を試みる。CLIが自ら後始末して観測時点に存在しない場合、journalの資源配列は空になり得る。未知資源や所有情報の不一致、観測失敗、journal保存失敗があれば自動回収を進めず、lockを残して失敗する。

`stopped`は後始末の完了であり、テスト成功ではない。過去の`failure`を保持する。SIGKILL・OS終了ではfinallyを保証できないため、残ったlockをPIDや古いmtimeだけで回収しない。Windowsで`pnpm.cmd`経由のCtrl+Cがプロセスツリーを終了させる場合も同じ。プログラムからの協調キャンセルには`probeEnvironment(root, signal)`を使う。復旧にはmanifest、owner、lock identityと実資源の再照合が必要。自動復旧コマンドはまだない。

## 順番待ちキュー

固定ポートと Docker を使う実行は、同じ PC・同じユーザーの worktree 間で到着順に1件ずつ進む（`scripts/e2e/gateQueue.ts`）。`quality:changed` はコマンドの開始時（比較元の確認後、入力を固定する前）に並ぶ。前段の lint・型・unit・e2e-tools も、別の実行と重なると CPU を取り合って時間切れになるため。そのほかの実行は `probeEnvironment` の環境 lock 取得の直前と、Storybook 検証の起動前で並ぶ。process 内では最初の1回だけ並ぶ。順番は process の終了まで持ち、段の終わりや shadow の2回の検証の合間では手放さない。

- 置き場所は OS temp の `scenario-manager-gate-queue-v1/`。札は `seq-<連番>.json` を `wx` で作り、先頭の札の持ち主が決まった名前の「実行中」待受（Windows は名前付きパイプ、Linux は abstract socket）を取れたときだけ進む。OS が同じ名前の待受を1つしか許さず、持ち主が死ぬと解放するので、2つが同時に進まない。`active.json` は表示用の記録。
- 札の持ち主は process の間、名前付きパイプ（Windows）か abstract socket（Linux）で待ち受ける。待っている側はすぐ前の持ち主へつないだまま待ち、接続が切れたら並びを読み直す。持ち主が強制終了されても OS が接続を切るため、PID や時刻では判断しない。つなげず ENOENT・ECONNREFUSED になった札だけを、中身を再照合してから消す。
- 順番が来ても環境 lock が残っていれば、15秒ごとに取り直す。待っている間は `blocked` に持ち主と待ち始めた時刻を記録し、lock が取れたら消す。持ち主の pid が動いていれば待ち続ける。持ち主がいない状態が5分、pid のない古い lock などで生死が分からない状態が90分続けば、`ENVIRONMENT_LOCK_STALLED` で終わる。表示された worktree・pid・runId を手がかりに、上の手順で manifest、owner、実資源と lock の所有を照合する。lock は確かめてから手動で回収する。
- `pnpm gate:queue` で一時停止の有無・実行中の段と経過・待機中の順番を表示する。`pnpm gate:queue --json` では `health` と最後の心拍の時刻も読める。順番を持つ実行は `status-<札ID>.json` の `updatedAt` を30秒ごとに更新する。心拍が3分を超えて途絶えると、一覧に `stalled` と出る（環境 lock 待ちなら `blocked` を表示する）。心拍を書かない古い版は時刻の古さで判定しない。
- `--json` の `active.steps` に、その実行の全体の段と状態（`pending`・`running`・`passed`・`failed`、始まった・終わった時刻）が並ぶ。`quality:changed` は品質検査の4段と選択を最初に載せ、検証の段（`integration`・`isolated`・`app`・`storybook`）は選択の後に、流すものだけを足す。shadow で全件を流し直すときは、検証の段がもう一度足される。表示用で、合否の照合には使わない。
- 前の実行の心拍が10分以上途絶えると、待っている実行は自分の札を外し、`GATE_QUEUE_STALLED` で終わる。表示された worktree・pid・最後の心拍・段を `pnpm gate:queue --json` と持ち主の実行ログで確かめる。ほかのセッションの process は止めず、持ち主に状況を伝える。待つのを自分でやめるときは Ctrl+C。
- `pnpm gate:queue pause` で新しい実行を始めないようにし（実行中のものは最後まで続ける）、`pnpm gate:queue resume` で再開する。PC を別の用途に使いたいときに使う。

## CI でのイメージの取得

CI の Supabase を使う job は、環境を起動する前に `scripts/ci/pull-supabase-images.sh` で5つのイメージを取る。ghcr.io と public.ecr.aws を替えながら4回まで取り直し、失敗の理由をログに出す。どちらから取っても、CLI が探す名前（[イメージの取得元](#イメージの取得元)）を付ける。取得できなければ、この step で job が落ちる。この step が通ったあとに起動で落ちたら、[起動に失敗したときの原因](#起動に失敗したときの原因)の分類を見る。イメージの一覧は `scripts/lib/supabase-images.sh` にあり、下のクラウド用のスクリプトと共有する。

## クラウドのコンテナで回す

Claude Code on the web のコンテナでも、`bash scripts/cloud/prepare-docker-gate.sh` を一度実行すれば、`test:integration:local`・`test:e2e:legacy:local` などの Docker を使う段を回せる。PC では使わない。

- スクリプトは、専用 Supabase が使う5つのイメージ（postgres・kong・postgrest・gotrue・storage-api）を Google の Docker Hub ミラー `mirror.gcr.io` から取り、CLI が探す `ghcr.io/supabase/<名前>` の名前を付け直す。CLI は手元にあるイメージを pull しない。版は固定した CLI 版（`environmentSchema.ts`）の公式 Dockerfile から読む。postgres が 5.4GB あり、取得は1分半ほど。
- ほかに、dockerd の起動、Supabase CLI の `~/.local/bin` への導入、Playwright が期待する版の名前でコンテナ同梱の Chromium を `~/.cache/ms-playwright` にリンクする（runner は `PLAYWRIGHT_BROWSERS_PATH` を子プロセスへ渡さないため）。
- Node は CI と同じ 24.12.0 を nodejs.org から取り、`PATH` の先頭に置く。
- 2026-12-14 にクラウドで `test:integration:local`（34件）と `test:e2e:legacy:local --project chromium` が成功した。

## 証跡と秘密値

初回失敗run: `19dde0ee35aa`。manifestの後始末結果は`complete`、残留container/network/volumeは0、lockも解放済み。CLIによる自動後始末後の観測のため、この失敗runに実稼働imageの証明はない。

Windowsのコンソール中断run `ec388f20b189`では、プロセスツリーが終了してcontainer 2 / network 1 / volume 1が残った。該当CLIプロセスがいないこと、runのlease・資源identity・lockのinode/hashを再照合して手動回収した。回収後は残留0、5 lock解放済み。これは自動後始末の成功ではなく、強制終了時の制限と手動復旧の検証記録。

外部AbortSignalを15秒後に送る協調中断run `d2b43b8bc50d`は、DB起動中のcontainer 2 / network 1 / volume 1を記録・削除し、後始末`complete`・残留0を確認した。migration replayは失敗、catalogは未到達として報告しており、環境復元の成功回数には含めない。

レビューでchildの終了待ちとnative CLI実体の解決を修正後、run `248addee4e6b`でも協調中断を再検証した。cleanup complete、Docker資源0に加え、OSの該当CLIプロセス0・占有lock0を別途確認した。最終の基盤テストは36 files / 679件成功、lint・型検査成功。レビューは全6観点OK（未解消0）で、記録は`docs/reviews/diff-review-2026-11-04-7.md`。

run directoryには`manifest.json`、`owner.json`、`runtime.json`、`replay.json`を保存する。CLIの標準出力/標準エラーは資格情報を含み得るため、`start.private.log`へ保存し、チャットや公開artifactへそのまま出さない。`test-results/`全体はGit対象外。POSIXでは秘密logの作成modeを0600に指定し、WindowsではdirectoryのACLにも依存する。

### イメージの取得元

専用 Supabase のイメージは `ghcr.io/supabase` から取る（`environmentProbe.ts` の `IMAGE_REGISTRY` を、起動のコマンドにだけ `SUPABASE_INTERNAL_IMAGE_REGISTRY` として渡す）。CI とクラウドの準備スクリプトは、同じ値を読んで、先に取ったイメージの名前を合わせる。CLI の既定の `public.ecr.aws` は、CI の共用 IP で匿名取得の上限に当たり、イメージの無い1回目の起動が時々失敗した（2026-12-24 に `image-pull` / `rate-limited` と確認）。どちらも Supabase が同じイメージを配る公式の配布元で、使う5つの digest が一致することを確かめてある。`supabase/setup-cli` も CI で同じ値を設定するが、子プロセスには許可した環境変数しか渡さないので届かない。

### 起動に失敗したときの原因

`supabase start` が失敗すると、`start.private.log` を固定名だけの原因に分類し（`scripts/e2e/environmentStartFailure.ts`）、`replay.json` の `startFailure` に残す。CI では、失敗したジョブのログの末尾にある `"status":"failed"` の JSON の行と `failure.json` が `CI_ENVIRONMENT_START_FAILED` になり、`environmentFailures` に stage・失敗した段階（`phase`）・分類（`start`）が入る。CLI の出力そのものは、伏せ字にしても出さない。

`phase` は `preflight`（起動前の資源の確認）→ `start`（`supabase start`）→ `observe-resources`・`record-resources`・`check-connection`・`mark-running`（起動した資源の照合と接続の確認）のどこで止まったかを示す。分類の `start` が付くのは、`supabase start` が失敗してそのログを読めたときだけ。付いていなければ `phase` で段階を絞り、`pnpm e2e:environment:check` で手元に再現して、終了時に表示される run の記録を見る。

| 項目（`start` の中） | 読み方 |
|---|---|
| `step` | CLI がどこまで進んだか。`prepare`（イメージのまとめ取得まで）→ `database` → `schema` → `migrations` → `seed` → `services` → `health-checks` |
| `reason` | 最終エラーの種類。`image-pull`・`container-health`（健康確認を通らなかった。起動中のまま・不健全・停止）・`container-start`・`container-exit`・`database-connection`・`sql`・`docker-api`。`not-finished` は後片付けまで進まずに CLI が終わった（runner の制限時間30分や出力の上限による打ち切りを含む。`[ci-timing]` の所要時間で見分ける）、`unknown` はどれにも当たらない |
| `detail` | 直接の原因。取得や接続は `rate-limited`（レジストリの上限超過）・`denied`（拒否）・`server-error`（相手の 5xx）・`dns`（名前解決）・`timeout`・`network`（切断・到達不能）、runner は `docker-unreachable`・`no-space`・`port-in-use`・`killed`（強制終了。メモリ不足など）、コンテナの状態は `starting`・`unhealthy`・`exited`。`unknown` はどれにも当たらない |
| `services` | 最終エラーが指すサービス。取り直しを尽くした `image-pull` では、最後の取り直しの表示にあるイメージから読む |
| `pullRetries` | イメージを1つずつ取り直した回数。CLI のまとめ取得の中の再試行は、ログに出ないので数えられない |

- 原因は、CLI が最後に出すエラーだけで決める。途中に出るコンテナのログは、認証情報を含みうるうえ、原因とは限らないため使わない。
- 文言は CLI 2.75.0 のソースに合わせている。CLI の版を上げるときは照合し直す。`unknown` が出たら、同じ失敗を手元で再現して `start.private.log` の文言を確かめ、分類を足す。
- 起動しなかった段のテストは実行されていないので、成功として扱わない。`failure.json` の保持は7日なので、分類を Issue に控えてから、CI の全ジョブを流し直す。
- 1回の分類だけでは再試行や時間の延長を足さない。控えた分類が続いていることを確かめてから、その原因に合う対策を選ぶ。
