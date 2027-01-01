# フォロー 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （DialogsFollow・UserDetail・RecruitMain）
- 関連する計画: session-visibility（2df36e59）

## 1. 目的

いつも遊ぶ主催者の募集を見逃さないようにする。主催者は、募集を自分のフォロワーだけに見せられる。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。フォロワーのみのセッションを見られる範囲は [requirements-sessions.md](requirements-sessions.md) の 2 が持つ。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | — | フォローする、誰が誰をフォローしているかを見る |
| ログイン済み | ほかの利用者をフォローする・やめる、自分のフォロー中とフォロワーを見る、自分のフォロワーを外す | 自分をフォローする、他人のフォローを変える、他人どうしのフォローを見る |

```criteria
- id: users.follow.access.login-required
  kind: authorization
  status: active
  statement: 未ログインの利用者がフォローの操作を直接呼んでも拒否され、フォローは増えない
- id: users.follow.access.own-only
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、ほかの利用者になり代わってフォローする・フォローをやめる操作を直接呼んでも拒否され、フォローは変わらない
- id: users.follow.access.private-relations
  kind: authorization
  status: active
  statement: ある利用者が別の利用者をフォローしていることは、その2人のほかの利用者（未ログインを含む）がどの経路で読み出しても1件も返らない
- id: users.follow.access.button-hidden-self
  kind: behavior
  status: active
  statement: 自分の利用者のページには「フォローする」が表示されない
- id: users.follow.access.guest-button
  kind: behavior
  status: active
  statement: 未ログインの利用者が利用者のページで「フォローする」を押すと、ログインの案内が開く
```

## 3. 範囲

### 対象

- 利用者をフォローする・やめる操作
- 自分のフォロー中とフォロワーの一覧、フォロワーを外す操作
- フォロー中の主催者の募集だけに絞る操作

### 範囲外

- フォロワーのみのセッションを見られる範囲（[requirements-sessions.md](requirements-sessions.md)）
- フォローの承認、利用者のブロック、フォローされたときと募集が出たときの通知

## 4. 利用者の流れ

1. 利用者が、募集の主催者のページを開いて「フォローする」を押す
2. 募集の一覧で「フォロー中の主催者」に絞ると、フォロワーのみの募集も含めて並ぶ
3. 主催者は、マイページからフォロワーを確かめ、見せたくない人を外す

## 5. 機能要件

### 5.1 フォローする・やめる

```criteria
- id: users.follow.toggle.on
  kind: behavior
  status: active
  statement: ログイン済みの利用者がほかの利用者のページで「フォローする」を押すと、サーバーの応答を待たずに「フォロー中」に変わる
- id: users.follow.toggle.off
  kind: behavior
  status: active
  statement: 「フォロー中」を押すと、サーバーの応答を待たずに「フォローする」に戻る
- id: users.follow.toggle.persists
  kind: behavior
  status: active
  statement: フォローしたあとに再読み込みしても、その利用者のページは「フォロー中」のまま表示される
```

### 5.2 フォロー中とフォロワーの一覧

```criteria
- id: users.follow.list.own
  kind: behavior
  status: active
  statement: 自分の利用者のページに「フォロー中」と「フォロワー」の人数が表示され、押すとその人たちの一覧が新しい順に開く
- id: users.follow.list.others-hidden
  kind: behavior
  status: active
  statement: ほかの利用者のページには、フォロー中とフォロワーの人数も一覧も表示されない
- id: users.follow.list.empty
  kind: behavior
  status: active
  statement: フォロワーがいない利用者が一覧を開くと「まだフォロワーはいません」、フォロー中の人がいなければ「まだ誰もフォローしていません」と表示される
- id: users.follow.list.remove-follower
  kind: behavior
  status: active
  statement: フォロワーの一覧で、その人のメニューの「フォロワーから外す」を押して確認すると、その人が一覧から消え、再読み込みしても戻らない
```

### 5.3 フォロー中の主催者の募集

```criteria
- id: users.follow.recruitments.filter
  kind: behavior
  status: active
  statement: ログイン済みの利用者が募集の一覧で「フォロー中の主催者」に絞ると、フォローしている人が主催する募集中のセッションのうち、全体公開とフォロワーのみのものが並ぶ
- id: users.follow.recruitments.filter-guest
  kind: behavior
  status: active
  statement: 未ログインの利用者の募集の一覧には「フォロー中の主催者」の絞り込みが表示されない
- id: users.follow.recruitments.profile
  kind: behavior
  status: active
  statement: フォロワーが GM の利用者のページを開くと、「主催中の募集」に、その人が GM のフォロワーのみの募集も並び、カードに「フォロワーのみ」と表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: users.follow.rule.unique
  kind: invariant
  status: active
  statement: 同じ利用者を同時に2回フォローしても、フォローは1件だけになる
- id: users.follow.rule.no-self
  kind: invariant
  status: active
  statement: 自分自身へのフォローは、どの経路から作ろうとしても作られない
- id: users.follow.rule.already-done
  kind: invariant
  status: active
  statement: フォロー済みの人のフォロー、フォローしていない人のフォローの解除、フォロワーでない人を外す操作は、フォローを変えずに成功する
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: users.follow.error.toggle-failed
  kind: behavior
  status: active
  statement: フォローする・やめる操作に失敗すると、押す前の表示に戻り、失敗したことが表示される
- id: users.follow.error.remove-failed
  kind: behavior
  status: active
  statement: フォロワーを外す操作に失敗すると、その人は一覧に残り、失敗したことが表示される
- id: users.follow.error.answer-lost
  kind: behavior
  status: active
  statement: フォローする・やめる・フォロワーを外す操作で、通信が途切れてサーバーの応答を受け取れないと、画面は送信中の表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: users.follow.error.toggle-no-answer
  kind: behavior
  status: active
  statement: フォローする・やめる操作を送り直しても応答を受け取れないと、押す前の表示に戻り、画面上部のメッセージで「サーバーに接続できず、フォローを変更できたか確認できませんでした」と表示される
- id: users.follow.error.remove-no-answer
  kind: behavior
  status: active
  statement: フォロワーを外す操作を送り直しても応答を受け取れないと、その人は一覧に残り、確認の中に「サーバーに接続できず、フォロワーを外せたか確認できませんでした」と表示される
```

## 8. 非機能要件

```criteria
- id: users.follow.a11y.toggle-state
  kind: constraint
  status: active
  statement: フォローのボタンは、相手の表示名と、フォロー中かどうかが支援技術に伝わる
```

## 9. 決定事項

```decisions
- id: users.decision.follow-open
  status: accepted
  decision: フォローに相手の承認は要らない。フォローされた人は、フォロワーを外せる
  reason: フォロワーのみは募集を見つけてもらうための範囲で、声をかけた相手だけに見せたいときは URL を知っている人だけを使う。承認を挟むと、主催者が申請を処理するまで募集が届かない
  rejected:
    - 承認制にする: 参加申請とは別に、もう1つ承認の作業が増える
- id: users.decision.follow-private
  status: accepted
  decision: 誰が誰をフォローしているかと、その人数は、本人たちにだけ見せる
  reason: 交友関係や人気の比べ合いを、募集を探す場所に持ち込まない
- id: users.decision.follow-recruitments-filter
  status: accepted
  decision: フォロワーのみの募集は、通常の検索結果には混ぜず、「フォロー中の主催者」に絞ったときと主催者のページに出す
  reason: 通常の検索は、同じ条件の URL なら誰が開いても同じ結果にする（sessions.decision.access-search-public-only）
```

## 10. 未決定事項

| 論点 | 選択肢 | 決める時期 |
|------|-------|-----------|
| 外したフォロワーがもう一度フォローするのを止めるか | ブロックの機能を作る / 止めない | 困った例が出たとき |
| フォロー中の主催者が募集を出したときに通知するか | 通知する / 一覧で見つけてもらう | フォローが使われ始めてから |
