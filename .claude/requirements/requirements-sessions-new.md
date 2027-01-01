# セッション作成（招待した GM・失敗時の振る舞い） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: なし

## 1. 目的

セッションを作成するとき、必要なデータが足りない状態で操作を進めたり、入力した内容や招待した人を失ったりしないようにする。

## 2. 利用者と権限

操作・閲覧の権限は各機能の公開範囲と [共通要件](requirements-common.md) に従う。

## 3. 範囲

### 対象

セッション作成画面と、参加者・シナリオの検索、登録の失敗。GM として招待した人の扱い。

### 範囲外

通常の作成手順と入力の項目は [旧セッション進行要件](requirements-session-flow.md) を参照する。セッションの公開範囲は [セッションの共通要件](requirements-sessions.md) が持つ。Discord のチャンネル構成を選ぶ欄は [セッションのチャンネル構成](requirements-sessions-channel-template.md) が持つ。

## 4. 利用者の流れ

作成画面を開き、システム・参加者・シナリオを確認して入力する。読み取りが失敗した場合はその情報を取り直す。保存が失敗しても入力は残る。

## 5. 機能要件

失敗時の振る舞いは ## 7 が正本。

```criteria
- id: sessions.new.preview.organizer-name
  kind: behavior
  status: active
  statement: 作成画面の「募集での見え方」には、作成者が GM なら作成者の名前が、作成者が GM でなければ招待の並びで最初の GM の名前が、GM がいなければ作成者の名前が表示される
- id: sessions.new.preview.unlisted
  kind: behavior
  status: active
  statement: 全体公開かフォロワーのみでシナリオを選んでいない間は、「募集での見え方」に「募集一覧に非表示・シナリオ未設定」の札が表示され、シナリオを選ぶと消える
- id: sessions.new.schedule.mode
  kind: behavior
  status: active
  statement: 作成画面の「開催日時」は「スケジュール調整」と「日時を指定」から選べ、開いたときは「スケジュール調整」で、日時の欄は「日時を指定」を選んだときにだけ表示される
- id: sessions.new.schedule.keep-dates
  kind: behavior
  status: active
  statement: 「日時を指定」で入れた日時は、「スケジュール調整」に切り替えても消えず、「日時を指定」に戻すとまた表示される。「スケジュール調整」のまま作成すると、入れた日時は保存されない
- id: sessions.new.scenario.latest
  kind: behavior
  status: active
  statement: シナリオを選ぶ画面を開くと、検索する前から、登録の新しいシナリオが「新着シナリオ」として並ぶ
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.new.rule.invited-keeper
  kind: invariant
  status: retired
  statement: 作成者が GM 以外の枠で参加するセッションを、GM として招待した人を入れて作ると、招待の並びで最初の GM がそのセッションの GM になり、主催者として扱われる
- id: sessions.new.rule.invited-keepers-manage
  kind: invariant
  status: active
  statement: GM として招待した人を入れてセッションを作ると、招待した GM は全員が主催者として扱われる。作成者が GM でなければ、招待の並びで最初の GM がそのセッションの GM になる
- id: sessions.new.rule.filter-failure
  kind: invariant
  status: active
  statement: メンバーの未プレイ・所持・GM可能などの絞り込みを指定したシナリオ検索では、絞り込みに必要な情報の取得を失敗した場合に、絞り込めた結果として返すシナリオはない
- id: sessions.new.rule.resend-single
  kind: invariant
  status: active
  statement: 同じ ID の作成を何度送っても、セッションは1件だけで、成功が返る。同じ ID のセッションがほかの利用者の作ったものなら、そのセッションは変わらず、ID の重なりとして拒否される
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: sessions.new.error.required-data
  kind: behavior
  status: active
  statement: セッション作成画面を開き、本人の利用者情報またはゲームシステムの一覧を取得できない場合、作成フォームの代わりに取得に失敗したことと再試行が表示される
- id: sessions.new.error.member-search
  kind: behavior
  status: active
  statement: 作成画面で参加者の検索に失敗すると、検索欄の近くに「利用者を検索できませんでした」と再試行できる案内が表示される
- id: sessions.new.error.scenario-search
  kind: behavior
  status: active
  statement: 作成画面でシナリオの検索に失敗すると、検索の結果を表示する区画に「シナリオを検索できませんでした」と再試行できる案内が表示される
- id: sessions.new.error.smart-filter
  kind: behavior
  status: active
  statement: 未プレイ・所持・GM可能なシナリオを条件に検索して、条件の判定に必要な参加者のシナリオ情報を取得できなかった場合、条件を確認できなかった旨と再試行が表示される
- id: sessions.new.error.save
  kind: behavior
  status: active
  statement: セッションの作成に失敗した場合、作成画面に留まり、入力した内容と選んだ参加者・シナリオを保って、作成できなかった旨が表示される
- id: sessions.new.error.answer-lost
  kind: behavior
  status: active
  statement: セッションの作成を送ったあとに通信が途切れてサーバーの応答を受け取れないと、画面は「作成中...」のまま同じ作成を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: sessions.new.error.no-answer
  kind: behavior
  status: active
  statement: 作成を送り直しても応答を受け取れないと、入力を保ったまま「サーバーに接続できず、セッションを作成できたか確認できませんでした」と表示される。入力を変えずにもう一度「セッションを作成」を押すと同じ作成の送り直しになり、入力を変えると新しい作成になる
```

## 8. 非機能要件

なし。

## 9. 決定事項

エラーの共通の判断は [共通エラーハンドリング](requirements-common.md) を参照する。

```decisions
- id: sessions.decision.new-invited-keeper
  status: superseded
  supersededBy: sessions.decision.new-invited-keepers-equal
  decision: 作成のときに GM として招待した人を、セッションの GM（主催者）として登録する。GM を2人以上招待したときは、招待の並びで最初の人を GM にし、ほかの人は GM の枠の参加者のままにする
  reason: 2026-12-24 にユーザーが決めた。招待した GM が申請を承認できず、申請や辞退の通知も届かなかった
  rejected:
    - 参加者としてだけ登録する: GM として招いた人が、申請の承認も日程の確定もできない
- id: sessions.decision.new-invited-keepers-equal
  status: accepted
  decision: 作成のときに GM として招待した人は、2人以上いても全員をセッションの主催者にする。一覧などに1人だけ出す GM は、招待の並びで最初の人にする
  reason: 2026-12-26 にユーザーが、2人目以降の GM も GM と同じ権限にすると決めた。同じ GM の枠なのに、申請の承認や日程の確定ができる人とできない人がいた
- id: sessions.decision.new-schedule-mode
  status: accepted
  decision: 開催日時はスイッチではなくタブの「スケジュール調整」「日時を指定」で選び、切り替えても入れた日時を消さない
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。2つの進め方が並んで見えるので説明が要らない。切り替えで入力が消えると、見比べただけで入れ直しになる
```

## 10. 未決定事項

なし。
