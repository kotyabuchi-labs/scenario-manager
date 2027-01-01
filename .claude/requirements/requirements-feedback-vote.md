# フィードバックへの投票 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: home-feedback-mock-redesign（6a40b053）

## 1. 目的

同じ要望を何度も投稿してもらう代わりに、既にある投稿へ票を入れてもらい、要望を1か所に集める。運営は票数を、対応の優先度を決める材料にする。

## 2. 利用者と権限

フィードバックを見られる利用者（閲覧の権限）は [requirements-feedback.md](requirements-feedback.md) の 2 に従う。表は概要で、約束の正本は下の criteria。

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
  statement: 利用者（運営を含む）が票数を直接書き換えようとすると拒否され、票数は変わらない
- id: feedback.vote.access.closed-rejected
  kind: authorization
  status: active
  statement: 利用者が、状態が完了・対応しない・重複の投稿に票を追加または削除しようとすると、DB を直接呼んだ場合も拒否され、票は変わらない
- id: feedback.vote.access.guest-cannot-read
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでは、誰がどの投稿に投票したかを読めない
```

## 3. 範囲

### 対象

- 一覧のカードと詳細の見出しにある投票ボタン
- 票の追加・取り消しと票数の表示
- 一覧の「投票数順」の並び（既定の並び順）
- 投稿や利用者を削除したときの票の扱い
- 投稿を統合したときの票の引き継ぎ

### 範囲外

- フィードバックの閲覧の権限（[requirements-feedback.md](requirements-feedback.md) の 2）
- 投票した人への通知（[requirements-notifications.md](requirements-notifications.md) で作らないと決めている）
- 管理の画面の集計（[requirements-feedback.md](requirements-feedback.md) の `feedback.admin.dashboard`）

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
  statement: 状態が新規・検討中・対応予定・対応中の投稿では、一覧のカードと詳細の見出しに、票数と、その利用者が投票済みかどうかを示す投票ボタンが表示される
- id: feedback.vote.display.closed-count-only
  kind: behavior
  status: active
  statement: 状態が完了・対応しない・重複の投稿では、一覧のカードと詳細の見出しに、投票ボタンの代わりに押せない票数だけが表示される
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

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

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

失敗の表示は、利用者が対処できる理由はその文言、それ以外は固定の文言にする（[requirements-feedback.md](requirements-feedback.md) の `feedback.decision.error-message-policy`）。

```criteria
- id: feedback.vote.error.reverts
  kind: behavior
  status: active
  statement: 投票ボタンを押して投票の操作が失敗すると、票数と選択状態が押す前の値に戻り、画面のほかの部分はそのまま表示される
- id: feedback.vote.error.toast-login
  kind: behavior
  status: retired
  statement: ログインの期限が切れたまま投票ボタンを押して失敗すると、トーストで「ログインが必要です」と表示される
- id: feedback.vote.error.toast-closed
  kind: behavior
  status: active
  statement: 画面を開いたあとに状態が完了・対応しない・重複に変わった投稿で投票ボタンを押すと、票数が押す前の値に戻り、トーストで「この投稿への投票は終了しました」と表示され、投票ボタンが押せない票数に変わる
- id: feedback.vote.error.toast-other
  kind: behavior
  status: retired
  statement: ログインと投票の終了以外の理由（DB や通信の失敗）で投票の操作が失敗すると、トーストで「投票できませんでした。時間をおいてもう一度お試しください。」と表示される
  conditions:
    - id: server-failed
      expectation: サーバーが DB の失敗を返したとき、トーストで知らせる
    - id: no-response
      expectation: 通信の失敗で応答が返らないとき、同じ文言をトーストで知らせる
- id: feedback.vote.error.toast-failed
  kind: behavior
  status: active
  statement: ログインと投票の終了以外の理由でサーバーが投票の操作の失敗を返すと、トーストで「投票できませんでした」と表示される
- id: feedback.vote.error.answer-lost
  kind: behavior
  status: active
  statement: 投票の操作で、通信が途切れてサーバーの応答を受け取れないと、押したあとの表示のまま同じ操作を裏で送り直し、済んでいれば押したあとの票数と選択状態を続ける。送り直しても投票と取り消しが裏返らない
- id: feedback.vote.error.no-answer
  kind: behavior
  status: active
  statement: 投票の操作を送り直しても応答を受け取れないと、票数と選択状態が押す前の値に戻り、トーストで「サーバーに接続できず、投票できたか確認できませんでした」と表示され、もう一度押せる
```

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
- id: feedback.decision.vote-target-state
  status: accepted
  decision: 投票の操作は「反転する」ではなく「投票している・していない」の目的の状態をサーバーに送る
  reason: 応答が途切れて裏で送り直しても、投票と取り消しが裏返らないようにするため
  rejected:
    - 押すたびに反転する: 1回目が済んでいるときの送り直しで、票が元に戻る
- id: feedback.decision.vote-failure-toast
  status: accepted
  decision: 投票に失敗したら、票数と選択状態を押す前に戻し、トーストで理由を出す。ログインが切れていたときは、トーストの代わりにログインの案内を開く（[requirements-common-login-expired.md](requirements-common-login-expired.md)）。画面全体をエラー表示にしない
  reason: 押した利用者に、何が失敗したか・もう一度押せばよいかを伝えるため。一覧のカードはボタンの近くに文を置く余地が無いため、トーストにする
  rejected:
    - 画面全体をエラー表示にする: 何が失敗したのか分からず、一覧の表示も失う
    - ボタンの近くに理由を出す: 一覧のカードに置き場所が無い
- id: feedback.decision.vote-closed-count-only
  status: accepted
  decision: 状態が完了・対応しない・重複の投稿には投票できないようにし、票数だけを見せる。既に入っている票は数として残す
  reason: 対応が終わった声に票を入れても優先度の材料にならないため。重複は統合先に票を集めたいため
  rejected:
    - 今のまま投票できる: 終わった声に票が集まり、票数が優先度の材料として役に立たなくなる
    - 対応しないの投稿だけ投票できる: 判断を見直す材料はコメントで集められる
- id: feedback.decision.vote-own-post-allowed
  status: accepted
  decision: 投稿者も自分の投稿に投票できる
  reason: 投稿者もその要望を支持している。どの投稿でも増えるのは最大1票なので、票数の比較は歪まない
  rejected:
    - 自分の投稿には投票できない: 投稿者だけ支持を示せず、守る価値に比べて制約が増える
```

## 10. 未決定事項

なし