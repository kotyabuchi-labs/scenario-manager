# シナリオのプレイ動画 要件定義書

- 状態: 検討中
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: なし

## 1. 目的

シナリオを遊ぶかどうか迷っている利用者や、遊び終えて振り返りたい利用者に、そのシナリオを実際に遊んだセッションの録画（プレイ動画）を見せる。動画のサムネイルはネタバレになりうるので、登録した人が「ネタバレあり」にした動画は、見る人が自分で開くまで隠す。

シナリオ詳細の画面全体の約束は [requirements-scenarios-detail.md](requirements-scenarios-detail.md) に書く。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。動画を読める範囲は、動画が紐づいたセッションを読める範囲に合わせる（セッションの閲覧の権限は [requirements-sessions.md](requirements-sessions.md) の `sessions.access.*`）。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | 公開のセッションの動画を見る | 動画を登録する |
| ログイン済み（MEMBER） | 読めるセッションの動画を見る。完了したセッションの参加者（GM を含む）なら、そのセッションの動画を登録する（planned） | 参加していないセッションの動画を登録する |
| 運営（MODERATOR） | MEMBER と同じ | MEMBER と同じ |

```criteria
- id: scenarios.video.access.follows-session
  kind: behavior
  status: active
  statement: シナリオ詳細のプレイ動画には、紐づいたセッションを閲覧者が読める動画だけが表示される。読めないセッションの動画は表示されない
- id: scenarios.video.access.read-follows-session
  kind: authorization
  status: active
  statement: 紐づいたセッションを読めない利用者は、DB を直接呼んでもその動画を読めない
- id: scenarios.video.access.register-entry
  kind: behavior
  status: planned
  statement: このシナリオの完了したセッションに参加者（GM を含む）として参加していたログイン済みの利用者にだけ、プレイ動画の節に「動画を登録」が表示される
- id: scenarios.video.access.register-participant-only
  kind: authorization
  status: planned
  statement: 完了したセッションの参加者（GM を含む）でない利用者が、そのセッションの動画を登録しようとすると、DB を直接呼んだ場合も拒否され、動画は保存されない
```

## 3. 範囲

### 対象

- シナリオ詳細のプレイ動画の節: 一覧・ネタバレの隠し方・空のときの表示
- プレイ動画の登録（planned。Issue #20）

### 範囲外

- セッションの閲覧の権限（[requirements-sessions.md](requirements-sessions.md)）
- 動画の登録を参加者に知らせる通知（[requirements-notifications.md](requirements-notifications.md) の範囲外に「動画リンクの登録といっしょに作る」とある）
- 終わったセッションの画面からの登録の導線（セッションの履歴の文書）

## 4. 利用者の流れ

見る人:

1. シナリオ詳細のプレイ動画の節で、新しい順に並んだ動画を見る
2. ネタバレありの動画は、サムネイルの代わりに「ネタバレ表示」が出ているので、見てよければ押して開く
   - 見出しの横の「ネタバレ表示」のスイッチで、全部のネタバレありの動画をまとめて開く・隠す
3. 動画のサムネイルかタイトルを押し、動画を別タブで開く

登録する人（planned）:

1. 完了したセッションの参加者が、シナリオ詳細の「動画を登録」を押す
2. 動画の URL を入れ、サムネイルがネタバレになるなら「ネタバレあり」にして登録する

## 5. 機能要件

### 5.1 動画の一覧

```criteria
- id: scenarios.video.list.order
  kind: behavior
  status: active
  statement: プレイ動画は、登録が新しい順に最大20件表示される
- id: scenarios.video.list.row
  kind: behavior
  status: active
  statement: 各動画の行に、サムネイル（YouTube の動画はその動画のサムネイル、それ以外は再生の印）と、登録した利用者のニックネーム（その利用者の詳細へのリンク）が表示される
- id: scenarios.video.list.open
  kind: behavior
  status: active
  statement: 動画の行のサムネイルかタイトルを押すと、その動画が別タブで開く
- id: scenarios.video.list.title
  kind: behavior
  status: planned
  statement: 各動画の行に、その動画の配信先でのタイトルが表示される
- id: scenarios.video.list.empty
  kind: behavior
  status: active
  statement: 表示できる動画が無いシナリオでは「まだプレイ動画がありません」が表示される
- id: scenarios.video.list.load-failed
  kind: behavior
  status: retired
  statement: プレイ動画の読み込みに失敗すると、プレイ動画の節に「読み込めませんでした」と表示され、0件のときの表示は出さない
- id: scenarios.video.list.load-failed-named
  kind: behavior
  status: active
  statement: プレイ動画の読み込みに失敗すると、プレイ動画の節に「プレイ動画を読み込めませんでした」と表示され、0件のときの表示は出さない
- id: scenarios.video.list.platform
  kind: behavior
  status: active
  statement: YouTube とニコニコ動画の動画の行には、配信元の名前（「YouTube」「ニコニコ動画」）が表示される
```

### 5.2 ネタバレ

```criteria
- id: scenarios.video.spoiler.covered
  kind: behavior
  status: active
  statement: 登録した人がネタバレありにした動画は、サムネイルの代わりに「ネタバレ表示」のボタンが表示され、サムネイルの部分は動画へのリンクにならない。ネタバレなしの動画は最初からサムネイルが表示される
- id: scenarios.video.spoiler.reveal-one
  kind: behavior
  status: active
  statement: ネタバレありの動画の「ネタバレ表示」を押すと、その動画のサムネイルが表示されて動画へのリンクになる。ほかのネタバレありの動画は隠れたまま
- id: scenarios.video.spoiler.switch
  kind: behavior
  status: active
  statement: ネタバレありの動画が1件以上あるとき、見出しの横に「ネタバレ表示」のスイッチが表示される。全部のネタバレありの動画が開いていればオン、そうでなければオフで、オンにすると全部を開き、オフにすると全部を隠す。ネタバレありの動画が無いときはスイッチを表示しない
- id: scenarios.video.spoiler.not-persisted
  kind: behavior
  status: active
  statement: ネタバレありの動画を開いたあとにページを再読み込みすると、その動画はまた隠れた状態で表示される
```

### 5.3 登録

```criteria
- id: scenarios.video.register.form
  kind: behavior
  status: planned
  statement: 「動画を登録」を押すと、動画の URL と、紐づけるセッション（自分が参加した、このシナリオの完了したセッション）と、ネタバレありかどうかを入力するフォームが開く
- id: scenarios.video.register.shows
  kind: behavior
  status: planned
  statement: 動画を登録すると、ページを移動しなくてもプレイ動画の一覧の先頭に表示され、再読み込みしても表示される
- id: scenarios.video.register.duplicate-message
  kind: behavior
  status: planned
  statement: 既に登録されている URL を登録しようとすると「この動画は既に登録されています」と表示され、登録されない
```

## 6. 業務ルールと不変条件

```criteria
- id: scenarios.video.unique-url
  kind: invariant
  status: active
  statement: 同じ URL の動画は、シナリオ・セッションをまたいで1件まで。どの経路から2件目を保存しようとしても保存されない
- id: scenarios.video.cascade.scenario-deleted
  kind: invariant
  status: active
  statement: シナリオを削除すると、そのシナリオの動画もすべて削除される
- id: scenarios.video.cascade.session-deleted
  kind: invariant
  status: active
  statement: 動画が紐づいたセッションを削除すると、その動画も削除される
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は 5.3 の `scenarios.video.register.duplicate-message`（planned）。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 動画の URL | 登録されていない URL | 「この動画は既に登録されています」を出し、登録しない |

## 8. 非機能要件

```criteria
- id: scenarios.video.a11y.spoiler-button-name
  kind: constraint
  status: active
  statement: 「ネタバレ表示」のボタンのアクセシブル名は「ネタバレ表示（{登録した利用者のニックネーム}の投稿、{一覧での順番}件目）」
- id: scenarios.video.a11y.link-name
  kind: constraint
  status: active
  statement: 動画のサムネイルとタイトルのリンクのアクセシブル名には、登録した利用者のニックネームと一覧での順番が「（{ニックネーム}の投稿、{順番}件目）」の形で含まれる
```

## 9. 決定事項

```decisions
- id: scenarios.decision.video-follow-session-visibility
  status: accepted
  decision: 動画を読める範囲は、動画が紐づいたセッションを読める範囲に合わせる
  reason: 公開範囲を絞ったセッションの録画が、セッションを読めない人に見えてしまわないようにするため（2026-12-19 のユーザーの判断）
  rejected:
    - 誰でも見える（以前の DB の設定）: 公開範囲を絞ったセッションの動画まで見える
- id: scenarios.decision.video-register-participants
  status: accepted
  decision: 動画を登録できるのは、このシナリオの完了したセッションの参加者（GM を含む）だけにし、動画は必ずセッションに紐づける
  reason: 動画はセッションの記録として扱い、ネタバレの設定も登録した参加者が責任を持つため
  rejected:
    - プレイ済みにした人なら誰でも: セッションと紐づかない動画が増え、公開範囲を判断できない
- id: scenarios.decision.video-register-later
  status: accepted
  decision: 動画の登録は後回しにし（planned）、登録を参加者に知らせる通知と一緒に作る
  reason: "優先度が低く（Issue #20）、通知の文書でも動画の登録と一緒に作ると決めているため"
- id: scenarios.decision.video-real-title
  status: accepted
  decision: 動画の行には、配信先での動画のタイトルを出す形にする（planned）。今のプラットフォーム名の表示は代わりの表示で、約束にしない
  reason: どの回・どの配信の動画かを、開く前に見分けられるようにするため。画面モックも本物のタイトルを出している
- id: scenarios.decision.video-spoiler-cover
  status: accepted
  decision: ネタバレありの動画は、サムネイルをぼかす代わりに、サムネイルの部分を「ネタバレ表示」のボタンで覆い、開くまで動画へのリンクにしない。開いた状態は保存しない
  reason: 開くまでサムネイルを一切見せず、ネタバレを避けたい人が不意に見ることを防ぐため。2026-12-19 に今の形をユーザーに示し、変えない判断になった
  rejected:
    - サムネイルを強めにぼかす（旧 v1 §10.6）: ぼかしでも色や構図が見える
- id: scenarios.decision.video-limit
  status: accepted
  decision: シナリオ詳細に出す動画は新しい順に20件までとし、続きの読み込みは作らない
  reason: 登録の機能がまだ無く、20件を超える見込みが無いため。2026-12-19 に今の形をユーザーに示し、変えない判断になった
- id: scenarios.decision.video-no-date-icon
  status: accepted
  decision: 動画の行に、動画の投稿日とプラットフォームのアイコンは出さない
  reason: 動画の実際のタイトル（scenarios.video.list.title、planned）を出せば見分けられるため（2026-12-19 のユーザーの判断）
  rejected:
    - 投稿日とアイコンを出す（旧 v1 §9）: 実際のタイトルで見分けられるので要らない
```

## 10. 未決定事項

| 項目 | 選択肢 | 決める時期 |
|------|-------|-----------|
| 動画の登録に失敗したとき（通信・権限・DB の失敗）の表示 | レビューの保存の失敗（`scenarios.review.error.save-failed`）と同じ形／登録のフォームに合わせた別の形 | 動画の登録（Issue #20）の画面を作るとき |
| 同じ動画とみなす URL の基準（`scenarios.video.unique-url` は今は文字列の一致） | 文字列の一致のまま／登録のときに URL を正規化する（`youtu.be` と `youtube.com/watch`、末尾のスラッシュ、トラッキング用のクエリ） | 動画の登録（Issue #20）の画面を作るとき |
