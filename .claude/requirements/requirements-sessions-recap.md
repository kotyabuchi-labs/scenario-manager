# 終わったセッションの振り返り 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: session-recap（4130a71f）

## 1. 目的

遊び終わったあと、主催者が結果と感想・次回への申し送りを残し、いっしょに遊んだ人がいつでも読み返せるようにする。今は Discord に流れて見つからなくなる。

## 2. 利用者と権限

「主催者」は作成者と GM（定義は [requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2）。「参加者」は参加が確定した PL と観戦者。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 主催者 | 結果と振り返りを書く・直す・消す・読む | — |
| 参加者 | 結果と振り返りを読む | 書く・直す |
| それ以外（未ログイン・申請中を含む） | — | 結果と振り返りを読む |

```criteria
- id: sessions.recap.access.viewers
  kind: behavior
  status: active
  statement: 完了したセッションの履歴の詳細で、結果と振り返りは主催者と参加が確定した PL・観戦者に表示され、それ以外の利用者には「振り返り」の節が表示されない
- id: sessions.recap.access.edit-hidden
  kind: behavior
  status: active
  statement: 主催者でない参加者の「振り返り」の節には、書く・編集の操作が表示されない
- id: sessions.recap.access.read-db
  kind: authorization
  status: active
  statement: 結果と振り返りは、どの経路で読み出しても主催者と参加が確定した PL・観戦者にだけ値が返り、申請中・辞退した人・関係のない利用者・未ログインの利用者には返らない
- id: sessions.recap.access.write-manager-only
  kind: authorization
  status: active
  statement: 主催者でないログイン済みの利用者が結果と振り返りを保存すると「この操作を行う権限がありません」のエラーを返し、どちらも変わらない
- id: sessions.recap.access.write-requires-login
  kind: authorization
  status: active
  statement: 未ログインの呼び出しで結果と振り返りを保存すると「ログインが必要です」のエラーを返し、どちらも変わらない
```

## 3. 範囲

### 対象

完了のダイアログでの結果と振り返りの入力、履歴の詳細（`/sessions/history/[id]`）での表示と編集。

### 範囲外

- 完了のダイアログのほかの約束（[requirements-sessions-detail.md](requirements-sessions-detail.md) の 5.9）
- シナリオのレビュー（[requirements-sessions-history.md](requirements-sessions-history.md)）

## 4. 利用者の流れ

1. 主催者が「セッションを完了にする」を押し、結果と振り返りを書いて完了にする。どちらも空のままでも完了できる
2. 参加者が過去のセッションの詳細を開き、結果と振り返りを読む
3. 主催者は、同じ画面であとから書き足す・直す・空にする

## 5. 機能要件

```criteria
- id: sessions.recap.complete.saved
  kind: behavior
  status: active
  statement: 主催者が完了のダイアログで結果と振り返りを書いて「完了する」を押すと、そのセッションの履歴の詳細に、書いた結果と振り返りが表示される
- id: sessions.recap.view.result
  kind: behavior
  status: active
  statement: 結果が書かれているときは「振り返り」の節の先頭に結果が表示され、書かれていないときは本文だけが表示される
- id: sessions.recap.view.body
  kind: behavior
  status: active
  statement: 振り返りが書かれているときは、「振り返り」の節に、改行を保って本文が表示される
- id: sessions.recap.view.empty-participant
  kind: behavior
  status: active
  statement: 結果も振り返りも書かれていないとき、主催者でない参加者の詳細には「振り返り」の節が表示されない
- id: sessions.recap.view.empty-manager
  kind: behavior
  status: active
  statement: 完了したセッションに結果も振り返りも書かれていないとき、主催者の詳細の「振り返り」の節には、書き始めるボタンが表示される
- id: sessions.recap.edit.save
  kind: behavior
  status: active
  statement: 主催者が「振り返り」の節の編集で結果と振り返りを直して保存すると、サーバーの応答を待たずに、節の結果と本文が直した内容に変わる
- id: sessions.recap.edit.persists
  kind: behavior
  status: active
  statement: 保存したあとに再読み込みしても、直した結果と振り返りが表示される
- id: sessions.recap.edit.cancel
  kind: behavior
  status: active
  statement: 編集で「キャンセル」を押すと、保存せずに元の結果と振り返りの表示に戻る
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.recap.rule.completed-only
  kind: invariant
  status: active
  statement: 結果と振り返りを保存できるのは、セッションを完了にするときと、完了したあとだけ。それ以外のフェーズ（中止を含む）での保存は受け付けられず、どちらも変わらない
```

## 7. 入力の検証とエラー時の振る舞い

| 項目 | 条件 | エラー文 |
|------|------|---------|
| 結果 | 任意、30文字まで | 「結果は30文字以内で入力してください」 |
| 振り返り | 任意、2000文字まで | 「振り返りは2000文字以内で入力してください」 |

エラー文は欄のすぐ下に出す。ログインが切れていたときは [requirements-common-login-expired.md](requirements-common-login-expired.md) に従う。

```criteria
- id: sessions.recap.input.limit-result
  kind: constraint
  status: active
  statement: 結果は30文字まで。30文字を超えた入力の保存はサーバーが受け付けず、どちらも変わらない
- id: sessions.recap.input.limit-body
  kind: constraint
  status: active
  statement: 振り返りは2000文字まで。2000文字を超えた入力の保存はサーバーが受け付けず、どちらも変わらない
- id: sessions.recap.input.trim
  kind: constraint
  status: active
  statement: 結果と振り返りは前後の空白を除いて保存され、空白だけの入力は書かれていないものとして扱われる
- id: sessions.recap.input.result-enter
  kind: behavior
  status: active
  statement: 結果の欄で Enter を押すと、送信されずに振り返りの欄へ移る
- id: sessions.recap.error.save
  kind: behavior
  status: active
  statement: 編集の保存がログインが切れていたこと以外の理由で失敗すると、結果と本文の表示は元に戻り、書いた内容を保った入力欄に「振り返りを保存できませんでした」が表示される
- id: sessions.recap.error.no-answer
  kind: behavior
  status: active
  statement: 編集の保存の応答を、裏で送り直しても受け取れないと、書いた内容を保った入力欄に「サーバーに接続できず、振り返りを保存できたか確認できませんでした」が表示され、もう一度送れる
```

## 8. 非機能要件

なし。

## 9. 決定事項

```decisions
- id: sessions.decision.recap-audience
  status: accepted
  decision: 結果と振り返りは、主催者と参加が確定した人（PL・観戦者）だけに見せる
  reason: 振り返りは確定した参加者全員に見せるとユーザーが決めた（2026-12-25、Issue 35）。結果もシナリオの結末が分かるので、同じ範囲にする
  rejected:
    - 結果だけは詳細を見られる全員に見せる: まだ遊んでいない人に結末が伝わる
- id: sessions.decision.recap-result-free-text
  status: accepted
  decision: 結果は、セッション全体に1つの短い自由記述にする
  reason: 結末の種類がシステムによって違い、選択肢では足りない（2026-12-25 にユーザーが決めた）
- id: sessions.decision.recap-result-in-section
  status: accepted
  decision: 結果は数値の行ではなく、「振り返り」の節の先頭に出す
  reason: 直す場所と表示の場所がそろい、見せる相手の札も1つで済む。長い結果でも折れて崩れない
  rejected:
    - 数値の行に「結果」を足す: 直す場所と離れ、長い結果がスマホで3〜4行に折れる
- id: sessions.decision.recap-no-end-time
  status: accepted
  decision: 実際の終了時刻は記録しない
  reason: 入力の手間に比べ、使い道が予定との差の表示しか無い（2026-12-25 にユーザーが決めた）
- id: sessions.decision.recap-edit-later
  status: accepted
  decision: 完了のダイアログのほかに、履歴の詳細でもあとから書ける・直せるようにする
  reason: 完了した直後は時間が無く、書き忘れや誤字を直せないと残せない
- id: sessions.decision.recap-replaces-completion-note
  status: accepted
  decision: 完了のダイアログの「GMメモ」（完了メモ）の欄をやめ、結果と振り返りだけにする
  reason: 完了メモは保存されるだけで、どの画面にも表示されていなかった（2027-01-02 にユーザーが決めた）。主催者だけの覚え書きは、セッション詳細の GMメモに書ける
  rejected:
    - 完了メモを残す: 3つの欄が並び、何をどこに書けばよいか迷う
- id: sessions.decision.recap-load-failure
  status: accepted
  decision: 結果と振り返りを読み出せないときは、履歴の詳細全体を読み込み失敗にする
  reason: 節だけを隠すと、書かれていないのか読めなかったのかが分からず、主催者が空だと思って上書きしうる
- id: sessions.decision.recap-last-write-wins
  status: accepted
  decision: 主催者が2人で同時に直したときは、あとから保存したほうを残す。編集の競合は検査しない
  reason: 終わったあとに同じ人数で書き合う場面はまれで、あとから何度でも直せる
```

## 10. 未決定事項

なし。
