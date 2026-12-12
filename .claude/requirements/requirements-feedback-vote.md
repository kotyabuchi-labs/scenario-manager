# フィードバックへの投票 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: docs/plans/done/home-feedback-mock-redesign.md

## 1. 目的

同じ要望を何度も投稿してもらう代わりに、既にある投稿へ票を入れてもらい、要望を1か所に集める。運営は票数を、対応の優先度を決める材料にする。

## 2. 利用者と権限

フィードバックを見られる利用者（閲覧の権限）は `requirements-feedback.md` 6.1 に従う。表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし | 投票する |
| ログイン済み（MEMBER） | 自分の票を入れる・取り消す | 他人の票を入れる・消す、票数を直接書き換える |
| 運営（MODERATOR） | MEMBER と同じ | MEMBER と同じ |

```criteria
- id: feedback.vote.access.guest-hidden
  kind: behavior
  status: active
  statement: 未ログインの利用者には、一覧と詳細のどちらにも投票ボタンが表示されない
- id: feedback.vote.access.action-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで投票の操作を実行すると「ログインが必要です」のエラーを返し、票は記録されない
- id: feedback.vote.access.own-vote-only
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、他の利用者の票として票を追加しようとすると拒否され、票は記録されない
- id: feedback.vote.access.others-vote-not-removable
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、他の利用者の票を削除しようとすると拒否され、その票は残る
- id: feedback.vote.access.count-not-writable
  kind: authorization
  status: active
  statement: 利用者が票数を直接書き換えようとすると拒否され、票数は変わらない
```

## 3. 範囲

### 対象

- 一覧のカードと詳細の見出しにある投票ボタン
- 票の追加・取り消しと票数の表示
- 一覧の「投票数順」の並び（既定の並び順）
- 投稿や利用者を削除したときの票の扱い
- 投稿を統合したときの票の引き継ぎ

### 範囲外

- フィードバックの閲覧の権限（`requirements-feedback.md` 6.1）
- 投票した人への通知（`requirements-feedback.md` 5.2 で Phase 2 後期に回している。`requirements-notifications.md` も同じ扱い）
- 運営ダッシュボードの「総投票」の集計（`requirements-feedback.md` 4.2）

## 4. 利用者の流れ

ログイン済みの利用者:

1. 一覧（`/feedback`）でカードを見て、左端の票数を確かめる
2. 同じ要望があれば、カードか詳細の投票ボタンを押す
   - 未投票なら票が入る
   - 投票済みなら票が取り消される
3. 一覧は既定で「投票数順」に並び、票の多い要望から見られる

運営:

1. 一覧を「投票数順」で見て、票の多い要望から対応を検討する
2. 同じ要望の投稿を統合すると、統合元の票が統合先に移る

## 5. 機能要件

### 5.1 投票と取り消し

```criteria
- id: feedback.vote.toggle.add
  kind: behavior
  status: active
  statement: 未投票の利用者が投票ボタンを押すと、票数が1増えて表示され、ボタンが選択済みになる
- id: feedback.vote.toggle.add-persists
  kind: behavior
  status: active
  statement: 投票したあとにページを再読み込みしても、増えた票数と選択済みのボタンが表示される
- id: feedback.vote.toggle.remove
  kind: behavior
  status: active
  statement: 投票済みの利用者が投票ボタンを押すと、票数が1減って表示され、ボタンが未選択になる
- id: feedback.vote.toggle.remove-persists
  kind: behavior
  status: active
  statement: 投票を取り消したあとにページを再読み込みしても、減った票数と未選択のボタンが表示される
- id: feedback.vote.toggle.immediate
  kind: behavior
  status: active
  statement: 投票ボタンを押すと、サーバーの応答を待たずに票数と選択状態が変わる
- id: feedback.vote.toggle.no-double-submit
  kind: behavior
  status: active
  statement: 投票ボタンを押してからサーバーの応答が返るまでに、もう一度押しても投票の操作は送られない
```

### 5.2 一覧と詳細の表示

```criteria
- id: feedback.vote.display.both-places
  kind: behavior
  status: active
  statement: 一覧の各カードと詳細の見出しに、票数と、その利用者が投票済みかどうかを示す投票ボタンが表示される
- id: feedback.vote.display.list-follows-detail
  kind: behavior
  status: active
  statement: 詳細で投票または取り消しをすると、ページを移動しなくても、一覧の同じ投稿の票数と選択状態が同じ値になる
- id: feedback.vote.display.button-outside-link
  kind: behavior
  status: active
  statement: 一覧のカードで投票ボタンを押しても、詳細へは移動しない
```

### 5.3 並び順

```criteria
- id: feedback.vote.sort.default
  kind: behavior
  status: active
  statement: 並び順を指定せずに一覧を開くと、「投票数順」で並ぶ
- id: feedback.vote.sort.by-count
  kind: behavior
  status: active
  statement: 一覧を「投票数順」にすると、票数の多い順に並ぶ。票数が同じ投稿は、新しく投稿されたものが先に並ぶ
```

### 5.4 統合での引き継ぎ

```criteria
- id: feedback.vote.merge.transfer
  kind: behavior
  status: planned
  statement: 運営が投稿Aを投稿Bに統合すると、Aに投票していてBに投票していない利用者の票がBに移り、Aの票は無くなる。両方に投票していた利用者の票はBに1票だけ残る
```

## 6. 業務ルールと不変条件

```criteria
- id: feedback.vote.one-per-user
  kind: invariant
  status: active
  statement: 同じ利用者が同じ投稿に持つ票は1票まで。どの経路から2票目を作ろうとしても作られない
- id: feedback.vote.count-matches-votes
  kind: invariant
  status: active
  statement: 投稿の票数は、その投稿に付いている票の件数と一致し、0未満にならない
- id: feedback.vote.cascade.feedback-deleted
  kind: invariant
  status: active
  statement: 投稿を削除すると、その投稿への票もすべて削除される
- id: feedback.vote.cascade.user-deleted
  kind: invariant
  status: active
  statement: 利用者を削除すると、その利用者の票がすべて削除される
```

## 7. 入力の検証とエラー時の振る舞い

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 投稿の ID | ULID の形式 | エラーを返し、票は記録しない |

```criteria
- id: feedback.vote.validation.invalid-id
  kind: behavior
  status: active
  statement: ULID の形式でない投稿の ID で投票の操作を実行すると「無効なフィードバックIDです」のエラーを返し、票は記録されない
```

投票に失敗したときに画面で何を見せるかは未決定（10. 未決定事項）。

## 8. 非機能要件

```criteria
- id: feedback.vote.a11y.pressed-state
  kind: constraint
  status: active
  statement: 投票ボタンのアクセシブル名は投票の有無にかかわらず「投票する」で、投票済みかどうかは aria-pressed の true と false で伝える
- id: feedback.vote.a11y.count-announced
  kind: constraint
  status: active
  statement: 票数が変わると、スクリーンリーダーに新しい票数が読み上げられる（aria-live="polite"）
- id: feedback.vote.a11y.pending-keeps-focus
  kind: constraint
  status: active
  statement: 送信中の投票ボタンは aria-disabled="true" になり、キーボードのフォーカスはボタンに残る
- id: feedback.vote.a11y.target-size
  kind: constraint
  status: active
  statement: 投票ボタンの押せる範囲は、一覧・詳細とも幅・高さとも44px以上
```

## 9. 決定事項

```decisions
- id: feedback.decision.vote-toggle-button
  status: accepted
  decision: 投票と取り消しは同じ1つのボタンで切り替える
  reason: 票を入れた利用者が、同じ場所でそのまま取り消せるようにするため
- id: feedback.decision.vote-count-by-trigger
  status: accepted
  decision: 票数は feedback_votes の追加・削除を受けて DB のトリガーで増減させ、アプリでは更新しない
  reason: アプリで数え直すと、同時に投票されたときに票数がずれるため
  rejected:
    - アプリ層で票数を更新する: 同時投票で競合し、票数がずれる
- id: feedback.decision.vote-no-rate-limit
  status: accepted
  decision: 投票には回数の制限を設けない
  reason: 1人1票の制約だけで、票を水増しできないため
- id: feedback.decision.vote-button-outside-link
  status: accepted
  decision: 一覧のカードはタイトルだけをリンクにし、投票ボタンをリンクの外に置く
  reason: リンクの中にボタンを入れると操作要素が入れ子になり、支援技術で正しく扱えないため
  rejected:
    - カード全体をリンクにして中に投票ボタンを置く: 操作要素の入れ子になる
- id: feedback.decision.vote-pending-aria-disabled
  status: accepted
  decision: 送信中は disabled ではなく aria-disabled にし、押下だけを無視する
  reason: disabled にするとキーボードで操作している利用者のフォーカスが外れるため
```

## 10. 未決定事項

| 項目 | 選択肢 | 決める時期 |
|------|-------|-----------|
| 投票に失敗したときの表示 | (a) 票数を元に戻し、ボタンの近くかトーストで理由を出す (b) 画面全体をエラー表示にする（今の実装。フィードバックにエラー境界が無いため） | 次に投票に手を入れるとき |
| 状態が「完了」「対応しない」「重複」の投稿への投票 | (a) 今のまま投票できる (b) 投票ボタンを無効にする (c) 票数だけ見せる | 統合（5.4）を実装するとき |
| 自分の投稿への投票 | (a) 今のまま投票できる (b) 自分の投稿には投票できない | 次に投票に手を入れるとき |
| 誰がどの投稿に投票したかの公開範囲 | (a) 今のまま DB 上は未ログインでも読める（画面では出していない） (b) DB の読み取りもログイン済みに限る (c) 本人の票だけ読める | フィードバックの RLS を見直すとき |
