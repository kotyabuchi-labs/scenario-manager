# 共通エラーハンドリング 要件定義書

- 状態: 確定
- 画面モック: なし
- 関連する計画: common-criteria-shared-test-evidence（fc7555b6）、resend-in-background（dafbdf5a）

## 1. 目的

利用者が操作の成否と失敗の理由を理解し、入力や作業を失わずに次の操作を選べるようにする。障害を未ログイン・権限不足・データなし・保存成功などと誤認させず、データの整合性を守る。

本書は全機能の共通要件の正本とする。機能固有の文言・復旧の導線・公開範囲・処理の単位は各機能の要件定義書に置く。個別要件に明記された例外を優先する。

## 2. 利用者と権限

```criteria
- id: common.error.authorization-unknown
  kind: authorization
  status: active
  scope: [server-read, server-write, background]
  statement: 権限の確認に必要な認証またはデータの取得に失敗した場合、サーバーは確認できていない権限を必要とする操作を実行しない
- id: common.error.visibility-unknown
  kind: authorization
  status: active
  scope: [server-read, background]
  statement: 閲覧権限を確認できない利用者に対して、その権限を必要とする情報を返さない
```

## 3. 範囲

### 対象

- 認証・認可・入力検証・DB・外部サービス・通信・競合による失敗と正常なデータなしの判定
- 画面、Server Action、アプリの HTTP API、バックグラウンドの副作用
- 読み取り・更新のエラー表示、状態の保持、再試行、ログ

### 範囲外

- 機能ごとの公開範囲、入力制限、操作の可否、画面配置
- 外部サービス自体の障害の復旧や稼働率の保証

## 4. 利用者の流れ

1. 利用者が画面を開いたり操作したりする。
2. 取得または更新が成功すれば結果が表示される。
3. 失敗した場合は、その理由と取れる行動が表示される。更新の応答が届かなかったときは、アプリが裏で結果を確かめる。

## 5. 機能要件

### 5.1 画面の状態

```criteria
- id: common.error.read-empty-distinction
  kind: behavior
  status: active
  scope: [screen, screen-operation]
  statement: 一覧・件数・選択状態の取得に失敗した場合、取得に成功して0件・未選択だった場合と異なる表示になる
- id: common.error.read-retry
  kind: behavior
  status: active
  scope: [screen, screen-operation]
  statement: 画面に必要な情報の取得に一時的な障害で失敗した場合、取得できなかったことと再試行の導線が表示される
- id: common.error.partial-read
  kind: behavior
  status: active
  scope: [screen]
  statement: 互いに独立した表示区画の一部の取得に失敗しても、取得に成功した区画は表示される
- id: common.error.refresh-preserve
  kind: behavior
  status: active
  scope: [screen, screen-operation]
  statement: 一覧の再取得や続きを読み込む操作に失敗した場合、既に表示していたデータは残り、今回の取得に失敗したことが表示される
- id: common.error.input-preserve
  kind: behavior
  status: active
  scope: [screen-operation]
  statement: 入力を伴う操作に失敗した場合、利用者が送信した入力内容は保持される
- id: common.error.optimistic-rollback
  kind: behavior
  status: active
  scope: [screen-operation]
  statement: 楽観的に表示を変更した操作が失敗したと確認できた場合、仮の変更が取り除かれ、最後に確認できた保存済みの状態に戻る
- id: common.error.pending-submit
  kind: behavior
  status: active
  scope: [screen-operation]
  statement: 更新操作の応答を待っている間は、同じ操作を重ねて送信できない
- id: common.error.unknown-outcome-ui
  kind: behavior
  status: retired
  scope: [screen-operation]
  statement: 更新を送った後に通信が途切れ、保存結果を確認できない場合は、結果を確認できなかったことと保存状態を確認し直す導線が表示される
- id: common.error.answer-lost-ui
  kind: behavior
  status: active
  scope: [screen-operation]
  statement: 更新を送った後に通信が途切れて応答を受け取れない場合は、待っている間の表示のまま裏で結果を確かめ、それでも分からなければ、結果を確認できなかったことが表示され、同じ操作をもう一度実行できる
```

## 6. 業務ルールと不変条件

```criteria
- id: common.error.precondition-read
  kind: invariant
  status: active
  scope: [server-write, background]
  statement: 更新の前提となる存在・状態・重複・回数の確認が障害でできず、同じ条件を更新時に別の確実な仕組みでも確認できない場合、その更新によるデータの変更は発生しない
- id: common.error.atomic-operation
  kind: invariant
  status: active
  scope: [server-write, background]
  statement: 一つの業務操作としてまとめて完了すべきデータの書き込みで途中の処理に失敗した場合、業務操作の一部だけが保存された状態にならない
- id: common.error.retry-duplicate
  kind: invariant
  status: active
  scope: [server-write, background]
  statement: 保存結果を確認できない操作を再試行しても、同じ操作に起因する作成・加算・通知などが重複して記録されない
- id: common.error.destructive-compensation
  kind: invariant
  status: active
  scope: [server-write, background]
  statement: データの参照や保存結果を障害で確認できない場合、失敗時の後片付けによって利用者の保存済みデータが失われることはない
```

## 7. 入力の検証とエラー時の振る舞い

失敗の理由は次の分類で扱う。HTTP の応答と操作の戻り値は、呼び出し側が理由を判別できる形とする。画面への文言は各機能で定めた文言を用いる。

| 理由 | アプリの HTTP API の応答 | 画面の扱い |
|------|----------------|------------|
| 入力の誤り | 400 | 入力の修正を促す |
| 未ログイン・セッション失効 | 401 | ログインが必要な操作ではログインを促す |
| 認証済みだが利用者情報が未登録 | 403 | 利用者情報の登録・確認を促す |
| 権限不足 | 403（存在を非公開にする対象は404） | 権限に応じた案内 |
| 対象の不存在 | 404 | 見つからないことを知らせる |
| 重複・状態の競合 | 409 | 理由と入力修正または最新状態の確認を促す |
| 回数の上限 | 429 | いつまた操作できるかを知らせる |
| 一時的な認証・DB・外部サービス・通信障害 | 503 | できなかったことを知らせ、やり直せる状態にする |
| その他の内部処理の失敗 | 500 | できなかったことを知らせ、やり直せる状態にする |

```criteria
- id: common.error.api-invalid-input
  kind: constraint
  status: active
  scope: [http-api]
  statement: アプリの HTTP API が不正な入力を受け付けない場合、400を返す
- id: common.error.api-unauthenticated
  kind: constraint
  status: active
  scope: [http-api]
  statement: ログインを必要とするアプリの HTTP API でセッションが存在しないか失効していると確認できた場合、401を返す
- id: common.error.api-unregistered
  kind: constraint
  status: active
  scope: [http-api]
  statement: 登録済みの利用者を必要とするアプリの HTTP API で認証済みの本人に対応する利用者情報が存在しないと確認できた場合、403と未登録の理由を返す
- id: common.error.api-forbidden
  kind: constraint
  status: active
  scope: [http-api]
  statement: アプリの HTTP API で権限不足が確認できた場合、403を返す。ただし対象の存在を非公開にする個別要件がある場合は404を返す
- id: common.error.api-not-found
  kind: constraint
  status: active
  scope: [http-api]
  statement: 対象の取得を伴うアプリの HTTP API で対象が存在しないと確認できた場合、404を返す
- id: common.error.api-conflict
  kind: constraint
  status: active
  scope: [http-api]
  statement: アプリの HTTP API で要求された変更が重複または現在の状態との競合によって受け付けられない場合、409を返す
- id: common.error.api-rate-limit
  kind: constraint
  status: active
  scope: [http-api]
  statement: アプリの HTTP API で回数の上限に達していると確認できた場合、429を返す
- id: common.error.api-unavailable
  kind: constraint
  status: active
  scope: [http-api]
  statement: アプリの HTTP API が一時的な認証・DB・外部サービス・通信の失敗で処理を完了できない場合、503を返す
- id: common.error.api-internal
  kind: constraint
  status: active
  scope: [http-api]
  statement: アプリの HTTP API がその他の内部処理の失敗で処理を完了できない場合、500を返す
- id: common.error.auth-distinction
  kind: constraint
  status: active
  scope: [server-read, server-write]
  statement: 認証と利用者情報を取得するサーバーの処理は、未ログイン・認証の問い合わせ失敗・利用者情報の不存在・利用者情報の問い合わせ失敗を判別できる結果にする
- id: common.error.action-reason
  kind: constraint
  status: active
  scope: [server-write]
  statement: 画面から呼び出す更新操作が失敗した場合、サーバーの応答から利用者が対処できる失敗理由と内部の失敗理由を判別できる
- id: common.error.read-result
  kind: constraint
  status: active
  scope: [server-read]
  statement: サーバーでデータの読み取りに失敗した場合、呼び出し元が読み取りの失敗と、読み取りに成功して該当するデータが無かった場合とを判別できる
- id: common.error.write-result
  kind: constraint
  status: active
  scope: [server-write, background]
  statement: 更新操作において完了に必要な処理のいずれかに失敗した場合、サーバーは操作全体の成功を返さない
- id: common.error.zero-affected
  kind: constraint
  status: active
  scope: [server-write]
  statement: 特定の対象への更新・削除を求めた操作で該当する変更が行われなかった場合、その操作が既に目的の状態に達していて成功とする個別要件があるときを除き、サーバーは失敗を返す
- id: common.error.login-prompt
  kind: behavior
  status: active
  scope: [screen, screen-operation]
  statement: ログインを必要とする画面で認証または利用者情報の問い合わせに一時的に失敗した場合、ログインの案内の代わりに取得の失敗と再試行が表示される
- id: common.error.unregistered-prompt
  kind: behavior
  status: active
  scope: [screen, screen-operation]
  statement: ログイン済みで利用者情報が存在しないと確認できた場合、利用者情報の登録や確認に進める案内が表示される
- id: common.error.safe-message
  kind: behavior
  status: retired
  scope: [screen, screen-operation]
  statement: 内部の失敗で操作できない場合、画面には失敗したことと時間をおいて再試行する案内が表示され、DB・外部サービス・サーバーの生のエラー文は表示されない
- id: common.error.failure-message
  kind: behavior
  status: active
  scope: [screen, screen-operation]
  statement: 内部の失敗で操作できない場合、画面には何ができなかったかが表示され、DB・外部サービス・サーバーの生のエラー文は表示されない
```

## 8. 非機能要件

```criteria
- id: common.error.safe-response
  kind: constraint
  status: active
  scope: [http-api, server-read, server-write]
  statement: 内部の失敗に対する利用者向けのサーバー応答に、内部のエラー文、スタック、認証情報、内部の接続先は含まれない
- id: common.error.diagnostic-log
  kind: constraint
  status: active
  scope: [server-read, server-write, background]
  statement: 内部の失敗で処理を中断した場合、運用者が失敗した操作と失敗理由を判別できる記録が残り、記録に認証情報や秘密の値は含まれない
- id: common.error.announce
  kind: constraint
  status: active
  scope: [screen, screen-operation]
  statement: 操作に失敗して出たエラーの文は、表示されたことが支援技術に通知される
```

## 9. 決定事項

```decisions
- id: common.decision.error-classification
  status: accepted
  decision: 取得の失敗、存在しないこと、権限が無いこと、未ログインを判別できる形で各層に伝える
  reason: 失敗を空のデータや未ログインに変換すると、利用者に異なる原因と解決手段を案内してしまうため
- id: common.decision.error-ui-recovery
  status: accepted
  decision: 独立した情報は表示を続け、失敗した情報だけを取得し直せるようにする。操作の失敗時は入力を保ち、確認済みの保存状態に合わせる
  reason: 障害で作業中の入力や取得済みの情報を失わせないため
- id: common.decision.error-write-consistency
  status: accepted
  decision: 更新に必要な前提を確認できない場合は実行を止め、同じ業務操作の書き込みを一つの成功または失敗として扱う。結果が不明な場合は保存状態を確認してから再試行する
  reason: 失敗した操作を通したり、保存済みのデータを再度作ったり消したりすることを防ぐため
- id: common.decision.error-http-status
  status: accepted
  decision: HTTP API の失敗理由をステータスと利用者向けの理由で伝える。権限不足の際の存在の秘匿は個別の公開範囲の規則に従う
  reason: サーバーと画面で失敗理由を共通に判別でき、再試行できる障害と利用者による修正を区別するため
- id: common.decision.error-safe-message
  status: accepted
  decision: 利用者が対処できる理由はその理由を伝え、内部の失敗は利用者向けの固定文言で知らせる。運用者向けには原因を調べられる記録を残す
  reason: 利用者が次の行動を選択でき、内部の情報を公開せずに障害を調査できるため
- id: common.decision.error-next-action
  status: accepted
  decision: 失敗の文は「（対象）を（操作）できませんでした」で止め、次にすることはボタンや画面の状態で見せる（入力を残して送信をもう一度押せる、表示を元に戻す、「再試行」を出す）。「時間をおいて、もう一度お試しください」のような文は付けない。文を足すのは、回数の上限でいつまた使えるか、Discord の返信で何ができていないかのように、画面を見ても分からないことだけにする
  reason: 「時間をおいて」では、どれだけ待つのかも、待てば直るのかも分からないため（2027-01-01 ユーザー判断）
- id: common.decision.error-answer-lost
  status: accepted
  decision: 更新を送ったあとに通信が途切れて応答を受け取れないときは、送信中の表示のまま、同じ操作をアプリが裏で送り直して確かめる（途切れてから最長10秒）。済んでいればサーバーが成功を返すので、いつもの成功の表示になる。送り直しても応答が無いときだけ「サーバーに接続できず、（対象）を（操作）できたか確認できませんでした」と出し、入力は残して、もう一度送れるようにする。次に送るときも送り直しとして扱い、二重に登録しない。送り直した通信が切れずに止まっている間は、知らせを出しても送信ボタンは待ち表示のままで、通信が切れてから押せる（Server Action は途中で止められないため）
  reason: 一覧に戻って探してもらうのは、分かりづらく手間がかかるため（2027-01-01 ユーザー判断）。応答が届かなくても済んでいることがあるので、できなかったとは言い切らない
  rejected:
    - 「一覧を確かめる」のボタンや「ページを再読み込みして確かめてください」の文で、利用者に確かめてもらう: 一覧にはほかのものも並んでいて、できたかどうかが分かりづらい
    - 送り直さずに、対象の1件を読み取って送った内容と比べる: 保存できていなかったときに、利用者がもう一度押すことになる。操作ごとに読み取りの口も増える
- id: common.decision.error-id-taken
  status: accepted
  decision: 新しく登録するものの ID は、送る前に画面側で決める。同じ ID が既にあって断られたときは、DB が断った制約の名前と行の持ち主で見分ける。同じ ID の本人の行があれば送り直しとして成功にし、本人の行でなければ新しい ID で1回やり直して、利用者には知らせない
  reason: 応答が途切れたあとに送り直しても、1件だけ登録されるようにするため。ID の重なりを「投稿済み」「登録済み」と取り違えないため（2027-01-01 ユーザー判断）
```

## 10. 未決定事項

なし。
