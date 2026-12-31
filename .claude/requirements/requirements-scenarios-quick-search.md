# シナリオのクイック検索 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92#artboard-ScenarioQuickSearch
- 関連する計画: [scenario-quick-search](../../docs/plans/scenario-quick-search.md)

## 1. 目的

シナリオの名前を思い出した利用者（Discord で話題になったシナリオを確かめたい人、卓の準備中の GM など）が、今いる画面から一覧へ移らずに、名前だけで目当てのシナリオの詳細を開けるようにする。条件を組み合わせて探すのは一覧（[requirements-scenarios-browse.md](requirements-scenarios-browse.md)）の役割で、ここでは扱わない。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | クイック検索を開く、検索する、詳細を開く | なし |
| ログイン済み | 同上 | なし |

```criteria
- id: scenarios.quick-search.access.guest
  kind: behavior
  status: active
  statement: 未ログインの利用者がクイック検索でシナリオ名を入力すると、ログインを求められずに、名前の一致するシナリオが表示される
```

## 3. 範囲

### 対象

- サイドメニューや下のナビのある画面（トップページ以外のすべての画面）からクイック検索を開く操作
- シナリオ名での検索、結果の表示、詳細と一覧への移動

### 範囲外

- 作者・タグ・システム・人数などの条件での検索（[requirements-scenarios-browse.md](requirements-scenarios-browse.md)）
- セッションやユーザーなど、シナリオ以外の検索
- クイック操作のメニューの開閉とほかの項目（[requirements-fab-redesign.md](requirements-fab-redesign.md)）

## 4. 利用者の流れ

1. PC では Ctrl+K（Mac は ⌘K）を押すか、クイック操作のメニューの「シナリオ検索」を押す。スマホではメニューから開く
2. 「シナリオを検索」のダイアログが開き、そのまま名前を入力できる
3. 入力が止まると、名前の一致するシナリオが5件まで並ぶ
   - 目当てのものを押すか、↑↓で選んで Enter を押すと、詳細が開く
   - 6件以上あるときは「すべて見る」で、同じ言葉で検索した一覧へ移る

## 5. 機能要件

### 5.1 開く・閉じる

```criteria
- id: scenarios.quick-search.open.shortcut
  kind: behavior
  status: active
  statement: ほかのダイアログが開いていない画面で Ctrl+K または ⌘K を押すと、「シナリオを検索」のダイアログが開く
  conditions:
    - id: page
      expectation: 入力欄にフォーカスが無いときに押すと、ダイアログが開く
    - id: input
      expectation: 画面の入力欄に入力している途中で押しても、ダイアログが開き、入力欄の内容は変わらない
- id: scenarios.quick-search.open.shortcut-over-dialog
  kind: behavior
  status: active
  statement: ほかのダイアログが開いているときに Ctrl+K または ⌘K を押しても、クイック検索は開かず、開いているダイアログがそのまま残る
- id: scenarios.quick-search.open.menu
  kind: behavior
  status: active
  statement: クイック操作のメニューの「シナリオ検索」を押すと、メニューが閉じて、画面を移らずに「シナリオを検索」のダイアログが開く
  conditions:
    - id: desktop
      expectation: PC の右下のメニューから押すと、ダイアログが開く
    - id: mobile
      expectation: スマホの下のナビの右のメニューから押すと、ダイアログが開く
- id: scenarios.quick-search.open.close
  kind: behavior
  status: active
  statement: 閉じるボタン・Escape・ダイアログの外のどれかを押すと、ダイアログが閉じて元の画面がそのまま残る
- id: scenarios.quick-search.open.reset
  kind: behavior
  status: active
  statement: 検索したあとにダイアログを閉じてもう一度開くと、入力欄は空で、前の結果は表示されない
```

### 5.2 検索と結果

```criteria
- id: scenarios.quick-search.result.incremental
  kind: behavior
  status: active
  statement: シナリオ名の一部を入力すると、Enter を押さなくても、名前の一致するシナリオが新しく登録された順に最大5件表示される
- id: scenarios.quick-search.result.same-matching
  kind: behavior
  status: active
  statement: クイック検索の結果は、一覧の検索欄に同じ言葉を入れたときと同じ基準で一致する。ひらがなとカタカナ、全角と半角、英字の大文字と小文字を区別しない
- id: scenarios.quick-search.result.plain-words
  kind: behavior
  status: active
  statement: 「tags:ホラー」や「-短編」のように一覧の検索欄の書き方で入力しても、条件にはならず、その文字をシナリオ名に含むものが検索される
- id: scenarios.quick-search.result.row
  kind: behavior
  status: active
  statement: 結果の行には、シナリオの画像・システム名・シナリオ名だけが表示され、概要やタグは表示されない
- id: scenarios.quick-search.result.blank
  kind: behavior
  status: active
  statement: 入力欄が空か空白だけのときは、検索は行われず、結果も見つからない知らせも表示されない
- id: scenarios.quick-search.result.searching
  kind: behavior
  status: active
  statement: 前の結果が表示されていないときに検索すると、終わるまで「検索しています」と表示される
- id: scenarios.quick-search.result.latest-only
  kind: behavior
  status: active
  statement: 前の入力の検索が終わる前に入力を変えると、あとから前の検索の結果が届いても表示されず、最後の入力の結果だけが表示される
- id: scenarios.quick-search.result.open-detail
  kind: behavior
  status: active
  statement: 結果のシナリオを押すと、ダイアログが閉じて、そのシナリオの詳細が開く
- id: scenarios.quick-search.result.see-all
  kind: behavior
  status: active
  statement: 一致するシナリオが6件以上あると、結果の下に「「{入力した言葉}」の検索結果をすべて見る」と総件数が表示され、押すとダイアログが閉じて、その言葉をシナリオ名の条件にした一覧が開く
- id: scenarios.quick-search.result.see-all-hidden
  kind: behavior
  status: active
  statement: 一致するシナリオが5件以下のときは、結果をすべて見る行は表示されない
- id: scenarios.quick-search.result.unsaved-changes
  kind: behavior
  status: active
  statement: 保存していない変更がある画面でクイック検索から詳細または一覧へ移ろうとすると、移る前に「保存していない変更があります」の確認が表示され、取りやめると元の画面と入力内容が残る
```

## 6. 業務ルールと不変条件

なし

## 7. 入力の検証とエラー時の振る舞い

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| シナリオ名 | 100文字まで（登録できるシナリオ名の長さと同じ） | それ以上入力できない |

```criteria
- id: scenarios.quick-search.error.not-found
  kind: behavior
  status: active
  statement: 名前の一致するシナリオが無いと、「シナリオが見つかりません。名前を確かめてください。」と表示される
- id: scenarios.quick-search.error.failed
  kind: behavior
  status: active
  statement: 検索に失敗すると、入力した言葉を残したまま「シナリオを検索できませんでした」と「再試行」ボタンが表示され、見つからないときの知らせは表示されない
- id: scenarios.quick-search.error.retry
  kind: behavior
  status: active
  statement: 検索に失敗したあとに「再試行」を押すと、同じ言葉でもう一度検索され、成功すると結果が表示される
- id: scenarios.quick-search.limit.length
  kind: constraint
  status: active
  statement: クイック検索の入力欄には100文字まで入力できる
```

## 8. 非機能要件

```criteria
- id: scenarios.quick-search.a11y.initial-focus
  kind: constraint
  status: active
  statement: クイック検索を開くと、フォーカスは入力欄に移る
- id: scenarios.quick-search.a11y.return-focus
  kind: constraint
  status: active
  statement: クイック検索を何も選ばずに閉じると、フォーカスは開く前の場所に戻る。メニューから開いたときは、メニューを開くボタンに戻る
- id: scenarios.quick-search.a11y.keyboard-select
  kind: constraint
  status: active
  statement: 結果が表示されると先頭の行が選ばれた状態になり、フォーカスを入力欄に置いたまま↑↓で行を選び、Enter で選んだ行を開ける
- id: scenarios.quick-search.a11y.enter-while-searching
  kind: constraint
  status: active
  statement: 入力した言葉の検索が終わる前に Enter を押しても、前の言葉の結果は開かれない
- id: scenarios.quick-search.a11y.ime
  kind: constraint
  status: active
  statement: 日本語の変換中に Enter・↑・↓を押しても、行の選択や移動には使われず、変換の操作になる
- id: scenarios.quick-search.a11y.announce
  kind: constraint
  status: active
  statement: 検索が終わると、件数または見つからないことが status として、失敗したことが alert として、スクリーンリーダーに読み上げられる
```

## 9. 決定事項

```decisions
- id: scenarios.decision.quick-search-dialog
  status: accepted
  decision: クイック検索は中央のダイアログで開き、PC は Ctrl+K・⌘K とメニュー、スマホはメニューから同じものを開く
  reason: どの画面からでも同じ操作で開けるようにするため（Issue 327 の決定）
  rejected:
    - 小さなポップオーバーで開く: 開くボタンのそばにしか出せず、キー操作から開くと位置が決まらない
- id: scenarios.decision.quick-search-existing-api
  status: accepted
  decision: 一覧と同じ検索の API を使い、専用の API は作らない
  reason: 一致の基準を一覧とそろえ、同じ検索を2つ保守しないため（Issue 327 の決定）
- id: scenarios.decision.quick-search-name-only
  status: accepted
  decision: 入力はそのままシナリオ名として検索し、一覧の検索欄の書き方は使えないようにする
  reason: 名前を思い出したときにすぐ開くための検索で、条件を組み合わせるのは一覧の役割のため
- id: scenarios.decision.quick-search-row
  status: accepted
  decision: 結果の行は画像・システム名・シナリオ名だけにする
  reason: ネタバレになりうる概要やタグを出さず、名前で選ぶのに要るものだけにするため
- id: scenarios.decision.quick-search-anchored-top
  status: accepted
  decision: ダイアログの上端を固定し、結果の件数で下へ伸び縮みさせる
  reason: 上下の中央に置くと、結果が変わるたびに入力欄が上下に動くため。スマホではキーボードに隠れにくい
```

## 10. 未決定事項

なし
