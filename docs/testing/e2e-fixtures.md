# 専用環境のactor・行fixture

## 所有単位と認証

`run × project × workerIndex × caseId × retry` をjournalのownerにし、caseごとにcreator-only / keeper-only / confirmed-player / outsiderを作る。anonymousは未ログインclientであり、Supabase Authの匿名ユーザーではない。

Auth UUIDを事前生成して予約し、作成後のIDを確認する。アプリ側は別のULIDを持ち、`users.auth_user_id`で紐付ける。利用者clientはanon keyでログインし、`auth.getUser()`・`current_app_user_id()`・fixture owner tagを照合する。service roleは準備と後始末に限る。creatorとkeeperは別ユーザーで、outsiderは参加者集合へ含めない。

Cookieはインストール済み`@supabase/ssr`の生成結果を使い、`storageState(baseURL)`で渡されたlocal hostへ設定する。JWTやpasswordをjournalやactor証跡に含めない。旧`e2e/.auth/user.json`を新fixtureで読まない。

## 接続と秘密値

所有環境のcatalog一致後、stackとworktree lockの生存期間内でのみfixture・build・testを実行する。固定CLIの`status -o json`からURLと必要な鍵だけを取り出し、既存`.env`や共有DB設定へfallbackしない。`connection.private.json`はrun directory内に新規作成し、POSIX modeは0600、Windowsではdirectory ACLにも依存する。

workerは秘密設定と最新manifest/ownerを再照合し、running状態・loopback接続先・port・run/nonceを確認する。鍵のrole確認は取り違え防止であり、JWT署名検証の代替ではない。通常の本人確認はAuth APIと利用者JWTのRPCで実施する。

## 後始末

作成前にIDをjournalへreserveし、成功後にrecordする。記録保存が失敗しても予約済みIDからrollbackできる。削除は現在の行identityとAuth owner tagを照合してexact IDだけに行う。各削除errorと削除後の不在を確認する。

RPCが作ったtime blockは所有session内で収集し、同じcaseの関連userを確認してjournalへ保存する。親削除前にはincoming FKの参照が残っていないことも確認し、未知participant等をCASCADEやSET NULLで巻き込まない。削除済みIDの再出現は残留として報告する。削除失敗・所有不一致・観測/保存失敗はincompleteとし、親への削除を止める。

## 統合テストのR2

R2に画像を置く・読む・消す処理の統合テストは、`src/__tests__/helpers/integrationBucket.ts`のメモリー上のバケットを使う。差し替えは`vitest.integration.verified.setup.ts`が共通で行い（bindingは`FEEDBACK_SCREENSHOTS`）、テストの側では何もしなくてよい。保存先より上の処理（`src/lib/storage`）とDBは実物を通す。

- `storedObjects()`で、残っている画像のキー・中身・形式を確かめる。送ったバイト列と一致するかもここで見る。
- `failNextBucketOperation('delete')`で、次の操作を1回だけ失敗させる。第2引数の回数だけ成功させてから失敗させることもできる。
- 中身と失敗の予約は、同じsetupがテストごとに消す。
- isolatedの環境にはR2が無い。`feedback-element`のfixtureは、画像があることをDBに記録するだけで、画像の実体は置かない。画像の表示はStorybook、認可とバイト列の一致は統合テストで確かめる。

## 本番buildの分離

新経路は固定app port **23100**。初期候補57300から43100へ変更した後、Linuxの既定動的範囲も避けるため23100へ移した。定義は `e2e/isolatedRuntime.ts`、詳細は [ポート方針](./isolated-runtime-ports.md) を参照。既存プロセスを停止せず、実行ごとに空きportを自動選択する方式でもない。

build出力は`.next-e2e/build-<buildId>`、Nextが更新するtsconfigは`test-results/environments/builds/<buildId>/tsconfig.json`へ分離する。isolatedまたはlegacyを含む検証では、Nextの本番ビルドを1回だけ実行し、isolatedとlegacyの各構成で共有する。検証の終わりに所有者が出力とビルド用tsconfigを削除する。Windows上のTurbopackは絶対drive pathのextendsを解決できなかったため、extends/include/excludeはこの設定fileからの相対pathにする。元のtsconfigは無変更。ignoredのnext-env.d.ts生成更新はapp/status.jsonへ記録する。

Next 16.5.1を検査し、子envはallowlistとlocal URL/anon keyで構成する。既存.envの値を取り込まないことは同版の@next/envで回帰検証する。service roleはNextへ渡さない。readinessは起動前port検査に加え、`x-scenario-e2e-build-id`の一致を要求する。失敗・中断でもtestと所有serverの終了を確認してからDBの後始末へ進む。

## 既存suiteの移行台帳

旧25 specの348登録は`legacy-execution.json`でexact key / fingerprintを保持する。初期分類はlocal 319、既存mobile条件skip 9、既存fixme 2、deferred-live 18。setup 1と既にcase登録済みStorybook 8はこの集合に混ぜない。

外部依存は環境変数を空にするだけでは止まらない。固定Booth URLを自動解析するTier 3と、バナーからimport画面へ遷移して解析が始まるcaseも個別に延期する。deferredや既存skipをpassに数えず、データ不足・認証不足・前段失敗による新しいskipは失敗として扱う。local互換runnerと合成seedを接続済みで、上記の実診断から最終受入を進める。
