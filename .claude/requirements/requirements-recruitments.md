# 募集（取得に失敗したときの一覧・詳細の左の一覧の絞り込み） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: issue-221-current-user-reasons（ee5653eb）

## 1. 目的

公開されている募集を探す人が、検索の失敗を募集なしと取り違えたり、見ている人を確認できないだけの障害で募集を見られなくなったりすることを防ぐ。

募集の詳細を読みながら次の募集を探す人が、左の一覧の条件を、詳細を隠さずにまとめて決め直せるようにする。

## 2. 利用者と権限

募集を見られる範囲は [requirements-sessions.md](requirements-sessions.md) の 2 が持つ。

## 3. 範囲

### 対象

- 募集の検索結果の取得に失敗したときの表示
- 見ている人を確認できないときの、募集の一覧の表示
- 募集の詳細を開いたときに左に出る縮めた一覧の「絞り込み」（一覧の領域の幅が 1072px 以上のとき）
- 募集のカードに出す主催の名前
- 開催日で絞ったときに、日程が未定の募集の件数を知らせる表示

### 範囲外

- 募集の一覧の通常の表示と検索（左の常設の絞り込みと、狭い画面の絞り込みのシートを含む）: [requirements-v1.md](requirements-v1.md)
- 募集の詳細: [requirements-sessions.md](requirements-sessions.md) の 7、参加申請は [requirements-sessions-participation.md](requirements-sessions-participation.md)

## 4. 利用者の流れ

1. 募集の一覧を開き、検索条件を指定して募集を探す。失敗した検索は同じ条件で再試行する
2. 気になる募集の詳細を開く。左に縮めた一覧、右に詳細が並ぶ
3. 左の一覧の「絞り込み」を押し、左の列に重なったダイアログで条件を選ぶ
   - 「この条件で表示」を押すと、選んだ条件の結果が左の一覧に出る
   - 押さずに閉じると、元の条件のまま一覧に戻る

## 5. 機能要件

失敗したときの振る舞いは ## 7 が正本。

### 5.1 詳細の左の一覧の絞り込み

```criteria
- id: recruitments.compact.filter.open
  kind: behavior
  status: active
  statement: 募集の詳細の左の縮めた一覧で「絞り込み」を押すと、絞り込みのダイアログが左の列に重なって開き、右の詳細は隠れずに操作できる
- id: recruitments.compact.filter.draft
  kind: behavior
  status: active
  statement: 縮めた一覧の「絞り込み」で開いたダイアログで状態・ゲームシステム・開催日・キーワードを変えても、「この条件で表示」を押すまで一覧の結果と URL は変わらない
- id: recruitments.compact.filter.apply
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログで条件を変えて「この条件で表示」を押すと、変えた条件がまとめて一覧の結果と URL に反映され、ダイアログが閉じる
- id: recruitments.compact.filter.enter-applies
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログのキーワード欄で Enter を押すと、「この条件で表示」を押したときと同じく、変えた条件がまとめて反映され、ダイアログが閉じる
- id: recruitments.compact.filter.close-discards
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログで条件を変え、「この条件で表示」を押さずに Esc か閉じるボタンで閉じると、一覧の結果は変わらず、開き直したダイアログには変える前の条件が表示される
- id: recruitments.compact.filter.outside-keeps
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログを開いたまま、右の詳細の余白や入力欄などダイアログの外を押しても、ダイアログは閉じず、変えた条件が残る
- id: recruitments.compact.filter.discard
  kind: behavior
  status: retired
  statement: 縮めた一覧の絞り込みのダイアログで条件を変え、「この条件で表示」を押さずに Esc・閉じるボタン・ダイアログの外側を押す操作のどれかで閉じると、一覧の結果は変わらず、開き直したダイアログには変える前の条件が表示される
- id: recruitments.compact.filter.reset
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログで「リセット」を押すと、ダイアログの中の条件がすべて既定に戻り、一覧の結果は「この条件で表示」を押すまで変わらない
```

### 5.2 募集のカード

作成画面の「募集での見え方」も同じカードを使う（`sessions.new.preview.organizer-name`）。

```criteria
- id: recruitments.card.organizer-name
  kind: behavior
  status: active
  statement: 募集の検索結果のカードには、GM が決まっている募集では GM の名前が、GM が決まっていない募集では作成者の名前が表示される
```

### 5.3 開催日で絞った一覧

```criteria
- id: recruitments.list.undated-count
  kind: behavior
  status: active
  statement: 開催日を指定した募集の一覧では、ほかの条件に合っていて日程が未定の募集があれば、結果の上に「日程が未定の募集3件は表示されていません」のように件数が表示される。開催日を指定していなければ表示されない
```

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: recruitments.error.search
  kind: behavior
  status: retired
  statement: 募集の検索に失敗すると、検索条件を保ったまま募集の取得に失敗したことと再試行が表示され、募集なしの表示は出ない
- id: recruitments.error.search-retry
  kind: behavior
  status: active
  statement: 募集の検索に一時的な障害で失敗すると、検索条件を保ったまま募集の取得に失敗したことと再試行が表示され、募集なしと0件の表示は出ない
- id: recruitments.error.search-invalid
  kind: behavior
  status: active
  statement: 受け付けられない検索条件（201文字以上のキーワード、開始が終了より後の開催日など）の付いた URL で募集の一覧か縮めた一覧を開くと、検索条件の見直しを促す案内が表示され、再試行・募集なし・0件の表示は出ない。絞り込みを開くと、キーワードの長さか開催日の範囲が誤っている欄にエラーが表示される
  conditions:
    - id: list
      expectation: 募集の一覧で、条件の見直しを促す案内と、絞り込みの誤っている欄のエラーが表示され、再試行・募集なし・0件の表示は出ない
    - id: compact
      expectation: 縮めた一覧で、条件の見直しを促す案内と、絞り込みの誤っている欄のエラーが表示され、再試行・募集なし・0件の表示は出ない
- id: recruitments.list.validation.keyword-too-long
  kind: behavior
  status: active
  statement: 募集の一覧の絞り込みのキーワード欄に201文字以上を入れて Enter を押すと、欄に「キーワードは200文字以内で入力してください」と表示され、入力した文字が残り、一覧の結果と URL は変わらない
- id: recruitments.list.viewer-check-keeps
  kind: behavior
  status: active
  statement: 募集の一覧を開いたとき、見ている人の認証または利用者情報の取得に失敗しても、公開されている募集の一覧が表示される
- id: recruitments.compact.validation.date-range
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログで、開催日の終了だけを選ぶか、開始を終了より後にして「この条件で表示」を押すと、開催日の欄に範囲のエラーが表示され、ダイアログは閉じず、一覧の結果は変わらない
- id: recruitments.compact.validation.keyword-too-long
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログで、キーワード欄に201文字以上を入れて「この条件で表示」か Enter を押すと、欄に「キーワードは200文字以内で入力してください」と表示され、ダイアログは閉じず、変えた条件が残り、一覧の結果は変わらない
- id: recruitments.compact.validation.query-too-long
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログで、URL にしたときの長さが 8000 文字を超える条件にして「この条件で表示」を押すと、「検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。」と表示され、ダイアログは閉じず、変えた条件が残り、一覧の結果は変わらない
```

## 8. 非機能要件

```criteria
- id: recruitments.compact.a11y.filter-close-focus
  kind: constraint
  status: active
  statement: 縮めた一覧の絞り込みのダイアログを、Esc・閉じるボタン・「この条件で表示」のどれかで閉じると、フォーカスは「絞り込み」のボタンに戻る
- id: recruitments.compact.a11y.filter-focus-return
  kind: constraint
  status: retired
  statement: 縮めた一覧の絞り込みのダイアログを、Esc・閉じるボタン・「この条件で表示」・外側の余白を押す操作のどれかで閉じると、フォーカスは「絞り込み」のボタンに戻る
- id: recruitments.compact.a11y.filter-tab-out
  kind: constraint
  status: active
  statement: 縮めた一覧の絞り込みのダイアログは、Tab キーでフォーカスがダイアログの外へ出ても閉じず、変えた条件が残る
```

## 9. 決定事項

見ている人を確認できないときの判断は [requirements-auth-viewer.md](requirements-auth-viewer.md) の `auth.decision.viewer-public-page-error` にある。

```decisions
- id: recruitments.decision.compact-filter-draft
  status: accepted
  decision: 縮めた一覧の絞り込みは、シナリオ詳細と同じく、左の列に重ねる非モーダルのダイアログで選び、「この条件で表示」でまとめて反映する。募集の一覧の絞り込みは押した時点で反映する
  reason: 縮めた一覧は詳細と並んでいて結果の変化が見えにくく、まとめて決めてから反映した方が分かりやすいため（scenarios.decision.browse-compact-dialog-draft と同じ理由）。同じ場所の同じ操作が画面によって違うと迷う
  rejected:
    - 一覧のページと同じモーダルのシートを使い、選んだそばから反映する: 詳細が隠れ、シナリオ詳細の同じ操作と動きが食い違う
- id: recruitments.decision.compact-filter-enter
  status: accepted
  decision: ダイアログのキーワード欄で Enter を押したら、キーワードだけでなく、変えた条件をまとめて反映してダイアログを閉じる
  reason: ダイアログの中の条件は1つのまとまりとして決めるもので、キーワードだけ先に反映すると、どこまで反映したかが分からなくなるため
- id: recruitments.decision.compact-filter-outside-focus
  status: superseded
  decision: ダイアログの外側の入力欄・ボタン・リンクを押して閉じたときは、フォーカスを「絞り込み」に戻さず、押した先に置く
  reason: 右の詳細の参加申請のメッセージ欄などを押したのに、フォーカスが左の一覧へ移ると入力できないため
  supersededBy: recruitments.decision.compact-filter-outside-keeps
- id: recruitments.decision.compact-filter-outside-keeps
  status: accepted
  decision: 縮めた一覧の絞り込みのダイアログは、外側を押しても閉じない。閉じるのは Esc・閉じるボタン・「この条件で表示」だけにする。シナリオ詳細も同じ（scenarios.browse.two-pane.filter-outside-keeps）
  reason: 左の列の一覧を絞り込みに置き換えて見せるもので、本質的には手前に浮くダイアログではないため（2026-12-23 ユーザーの判断）
  rejected:
    - 外側を押すと閉じる: 右の詳細を読もうとして押しただけで、選んだ条件が消える
- id: recruitments.decision.card-organizer-name
  status: accepted
  decision: 募集のカードに出す名前は GM にし、GM が決まっていないときだけ作成者にする
  reason: 2026-12-26 にユーザーが、作成者と GM をそろえると決めた。利用者のページの「主催中の募集」と、フォロワーのみの募集を見られる人（sessions.decision.access-follower-of）は GM を基準にしていて、カードの名前だけが作成者だった
  rejected:
    - 作成者と GM の両方を出す: 名前が2つ並ぶと、誰の卓かが分かりにくい
- id: recruitments.decision.keyword-limit
  status: accepted
  decision: キーワードの上限は200文字とし、超えたまま反映しようとしたら、文字を切り捨てずに欄のエラーで知らせる。条件の誤りで取得できないときは、再試行ではなく条件の見直しを案内する
  reason: 同じ条件で再試行しても必ず失敗するため（common の「入力の誤りは入力の修正を促す」）。切り捨てると、貼り付けた文と違う条件で検索したことに気づけない
- id: recruitments.decision.undated-count
  status: accepted
  decision: 開催日で絞ると日程が未定の募集は結果に入らないことを、常に出す説明文ではなく、絞ったときにだけ件数で知らせる
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。絞っていないときに読む必要のない文を減らし、外れた募集があるかどうかがその場で分かる
```

## 10. 未決定事項

なし。
