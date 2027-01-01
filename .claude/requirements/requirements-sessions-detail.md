# セッション詳細 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: session-flow（6a40b053）、sessions-mock-redesign（9f8dc1de）、dialogs-mock-redesign（800056d8）、session-member-changes（0038a83d）、session-reschedule（2b5e9b20）

## 1. 目的

セッションに関わる情報（シナリオ・日程・参加者・会場のリンク・キャラシ・経緯）を、Discord やメモ帳に散らさず1つの画面にまとめる。参加者は開催までに要るものを確かめ、主催者（作成者と GM）は募集から完了までの進行をこの画面で動かす。

## 2. 利用者と権限

「主催者」はセッションの作成者と GM を指す（定義は [requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2）。作成者と GM は別の利用者でありうる。セッション詳細を見られる利用者（閲覧の権限）は [requirements-sessions.md](requirements-sessions.md) の ## 2 に従う。参加の申請・承認・辞退の権限は [requirements-sessions-participation.md](requirements-sessions-participation.md) の 2。表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン・参加が確定していない人 | 公開されている情報を見る | 会場・ツールのリンクを見る、主催者の操作、キャラシの登録 |
| 確定した参加者 | 会場・ツールのリンクを見る、自分のキャラシの URL を登録・変更する | 他人のキャラシの変更、主催者の操作 |
| 主催者 | 基本情報・GMメモ・リンクの編集、募集の締め切り、取り消し、完了 | — |

```criteria
- id: sessions.detail.access.edit-hidden
  kind: behavior
  status: active
  statement: 主催者でない利用者のセッション詳細には、基本情報の編集の入口が表示されない
- id: sessions.detail.access.link-controls-hidden
  kind: behavior
  status: active
  statement: 主催者でない利用者のセッション詳細には、リンクの追加・編集・削除の操作が表示されない
- id: sessions.detail.access.progress-hidden
  kind: behavior
  status: active
  statement: 主催者でない利用者のセッション詳細には、進行状況の欄が表示されない
- id: sessions.detail.access.menu-hidden
  kind: behavior
  status: active
  statement: 主催者でない利用者のセッション詳細には、「セッションの操作」のメニューが表示されない
- id: sessions.detail.access.info-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者が基本情報を更新すると、「この操作を行う権限がありません」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.memo-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者が GMメモを更新すると、「この操作を行う権限がありません」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.link-add-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者がリンクを追加すると、「この操作を行う権限がありません」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.link-edit-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者がリンクを変更すると、「この操作を行う権限がありません」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.link-delete-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者がリンクを削除すると、「この操作を行う権限がありません」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.phase-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者がフェーズを変更すると、「この操作を行う権限がありません」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.cancel-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者がセッションを取り消すと、「この操作を行う権限がありません」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.complete-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者がセッションを完了にすると、「この操作を行う権限がありません」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.info-requires-login
  kind: authorization
  status: active
  statement: 未ログインの呼び出しで基本情報の更新を実行すると「ログインが必要です」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.memo-requires-login
  kind: authorization
  status: active
  statement: 未ログインの呼び出しでGMメモの更新を実行すると「ログインが必要です」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.link-requires-login
  kind: authorization
  status: active
  statement: 未ログインの呼び出しでリンクの追加・変更・削除のどれかを実行すると「ログインが必要です」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.phase-requires-login
  kind: authorization
  status: active
  statement: 未ログインの呼び出しでフェーズの変更を実行すると「ログインが必要です」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.cancel-requires-login
  kind: authorization
  status: active
  statement: 未ログインの呼び出しでセッションの取り消しを実行すると「ログインが必要です」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.complete-requires-login
  kind: authorization
  status: active
  statement: 未ログインの呼び出しでセッションの完了を実行すると「ログインが必要です」のエラーを返し、セッションは変わらない
- id: sessions.detail.access.memo-manager-only-display
  kind: behavior
  status: active
  statement: GMメモの欄と目次の「GMメモ」は、主催者にだけ表示される
- id: sessions.detail.access.sheet-url-visibility
  kind: behavior
  status: active
  statement: 参加者のキャラシの URL へのリンクは、主催者と本人にだけ表示され、ほかの利用者にはキャラシがあるかどうかだけが表示される
- id: sessions.detail.access.pending-visibility
  kind: behavior
  status: active
  statement: 申請中の利用者の申請の出来事は、タイムラインでは主催者と本人にだけ表示される
- id: sessions.detail.access.sheet-own-only
  kind: authorization
  status: active
  statement: 利用者がキャラシの URL を更新できるのは、自分が確定した参加者であるセッションの、自分の分だけ。申請中や参加していないセッションでは「このセッションに参加していません」のエラーになり、URL は変わらない
- id: sessions.detail.access.memo-db
  kind: authorization
  status: active
  statement: GMメモは、どの経路で読み出しても主催者にだけ値が返り、主催者でない利用者と未ログインの利用者には返らない
- id: sessions.detail.access.cancel-reason-db
  kind: authorization
  status: active
  statement: 取り消しの理由は、どの経路で読み出しても主催者にだけ値が返り、主催者でない利用者と未ログインの利用者には返らない
- id: sessions.detail.access.completion-note-db
  kind: authorization
  status: active
  statement: 完了メモは、どの経路で読み出しても主催者にだけ値が返り、主催者でない利用者と未ログインの利用者には返らない
- id: sessions.detail.access.sheet-url-db
  kind: authorization
  status: active
  statement: 参加者のキャラシの URL は、どの経路で読み出しても主催者とその参加者本人にだけ値が返り、ほかの利用者と未ログインの利用者には返らない
- id: sessions.detail.links.non-member-hidden
  kind: behavior
  status: retired
  statement: 主催者でも参加が確定した人でもない利用者（未ログイン・申請中を含む）のセッション詳細には、リンクは表示されず、「リンクは参加が確定した人にだけ表示されます」が表示される
- id: sessions.detail.links.members-only-badge
  kind: behavior
  status: active
  statement: 主催者でも参加が確定した人でもない利用者（未ログイン・申請中を含む）のセッション詳細には、リンクは表示されず、「参加者だけに表示」の札が表示される
- id: sessions.detail.links.non-member-unreadable
  kind: authorization
  status: active
  statement: 主催者でも参加が確定した人でもない利用者は、データベースの API を直接呼んでもセッションのリンクを読めない
```

## 3. 範囲

### 対象

- セッション詳細（`/sessions/[id]`）の表示: 見出し・進行状況・数字の概要・基本情報・募集内容・参加者・会場とツール・GMメモ・タイムライン・目次・開催までのカード・操作カード
- 主催者の操作: 基本情報の編集（シナリオの変更を含む）、GMメモ、リンクの追加・編集・削除、募集の締め切り、セッションの取り消し、完了
- 参加者のキャラシの URL の登録・変更

### 範囲外

- 参加申請・申請の取り消し・承認・拒否・辞退（[requirements-sessions-participation.md](requirements-sessions-participation.md)）
- キャラシの登録を促す操作（[requirements-notifications.md](requirements-notifications.md) の 5.4・7・8）
- 日程の調整・確定とスケジュールの提出（[requirements-sessions-schedule.md](requirements-sessions-schedule.md)）。この画面では、そこへ移る導線だけを扱う
- セッション一覧と2ペインの切り替え（セッション一覧の要件定義書）
- 終わったセッションの履歴の詳細（セッション履歴の要件定義書）
- PC（HO）番号の割り当て（[requirements-sessions-pc-numbers.md](requirements-sessions-pc-numbers.md)）
- Discord のチャンネルの構成（[requirements-sessions-channel-template.md](requirements-sessions-channel-template.md)）

## 4. 利用者の流れ

主催者:

1. セッションを作ると、募集中の詳細が開く
2. 申請を承認し、「募集を締め切る」で準備中に進める
3. 日程を確定し、会場のリンク（Discord・ココフォリア）を足す。GMメモに進行の覚え書きを残す
4. キャラシが揃っているかを、参加者の欄と開催までのカードで確かめる
5. 確定した日程の開始時刻を過ぎると、セッションは自動で進行中になる
6. 遊び終えたら「セッションを完了にする」で完了にする
   - 開催できなくなったら、「セッションの操作」から取り消す

参加者:

1. 開催までの日数・日時・会場のリンクを確かめる
2. 参加者の欄で自分のキャラシの URL を登録する

## 5. 機能要件

### 5.1 見出しと概要

```criteria
- id: sessions.detail.view.heading
  kind: behavior
  status: active
  statement: セッション詳細の最上位の見出し（レベル1）はセッション名である
- id: sessions.detail.view.phase-badge
  kind: behavior
  status: active
  statement: セッション詳細の見出しの領域に、今のフェーズのバッジが表示される
- id: sessions.detail.view.beginner-badge
  kind: behavior
  status: active
  statement: 初心者歓迎のセッションの詳細では、見出しの領域に「初心者歓迎」が表示される
- id: sessions.detail.view.scenario-link
  kind: behavior
  status: retired
  statement: シナリオが決まっているセッションの詳細では、見出しの領域にシナリオの詳細へのリンクが表示される
- id: sessions.detail.view.basic-info-scenario-link
  kind: behavior
  status: active
  statement: シナリオが決まっているセッションの詳細では、基本情報のシナリオ名がシナリオの詳細へのリンクになる
- id: sessions.detail.view.host-chip
  kind: behavior
  status: active
  statement: 主催者には見出しの近くに「あなたが主催」が表示され、ほかの利用者には表示されない
- id: sessions.detail.view.stats
  kind: behavior
  status: active
  statement: 見出しの下に、開催日・時間・参加者の数・想定時間が表示される
- id: sessions.detail.view.stats-capacity
  kind: behavior
  status: active
  statement: 参加上限があるセッションでは、参加者の数が「確定数 / 上限人」の形で表示される
- id: sessions.detail.view.date-undecided
  kind: behavior
  status: active
  statement: 開催日が決まっていないセッションでは、開催日が「未定」と表示される
- id: sessions.detail.view.time-undecided
  kind: behavior
  status: active
  statement: 時間が決まっていないセッションでは、時間が「未定」と表示される
- id: sessions.detail.view.next-schedule
  kind: behavior
  status: active
  statement: 確定した日程が複数あるときは、日本時間の今日以降でいちばん近い日程を、開催日と開催までのカードに使う
- id: sessions.detail.view.toc
  kind: behavior
  status: active
  statement: 目次には、基本情報・募集内容（募集文があるとき）・参加者・会場・ツール・GMメモ（主催者のとき）・タイムラインが、本文と同じ順に並ぶ
- id: sessions.detail.view.countdown
  kind: behavior
  status: active
  statement: 募集中と準備中のセッションでは、開催までのカードに開催までの日数（当日は「今日」、日程が無ければ「未定」）・日時・確定した参加者の数が表示され、日程が過ぎたセッションと、進行中・完了・中止のセッションでは表示されない
- id: sessions.detail.view.countdown-sheets
  kind: behavior
  status: active
  statement: 開催までのカードの「キャラシ提出 〜 / 〜人」（確定したプレイヤーのうちキャラシを登録した人数）は、主催者にだけ表示される
- id: sessions.detail.view.not-found
  kind: behavior
  status: active
  statement: 存在しないセッションの詳細を開くと、見つからないことを示すページが表示される
- id: sessions.detail.view.load-error
  kind: behavior
  status: retired
  statement: セッションの取得に失敗すると、「セッションの取得に失敗しました」と再試行のボタンが表示される
- id: sessions.detail.view.load-failed
  kind: behavior
  status: active
  statement: セッションの取得に失敗すると、「セッションを取得できませんでした」と再試行のボタンが表示される
```

### 5.2 基本情報と募集内容

```criteria
- id: sessions.detail.info.items
  kind: behavior
  status: active
  statement: 基本情報には、シナリオ・システム・最大人数（上限0なら「制限なし」、それ以外は「〜人（PL）」）・公開範囲・GM・作成日が、名前と値の組で表示され、決まっていない項目は「未設定」と表示される
- id: sessions.detail.info.description
  kind: behavior
  status: active
  statement: 募集文があるセッションでは、「募集内容」の欄に募集文が表示される
- id: sessions.detail.info.edit
  kind: behavior
  status: active
  statement: 主催者が基本情報の「編集」から、セッション名・募集文・参加上限・初心者歓迎・公開範囲を変えて保存すると、サーバーの応答を待たずに表示が変わる
- id: sessions.detail.info.max-switch
  kind: behavior
  status: active
  statement: 基本情報の編集の「参加上限」のスイッチをオフにして保存すると上限の無いセッションになり、オンにすると人数の欄が表示されて1〜20人で決められる
- id: sessions.detail.info.edit-persists
  kind: behavior
  status: active
  statement: 基本情報を保存したあとに再読み込みしても、変えた値が表示される
- id: sessions.detail.info.scenario-change
  kind: behavior
  status: active
  statement: 募集中と準備中のセッションでは、主催者が基本情報の編集でシナリオを検索して選び直すか、解除して保存できる
- id: sessions.detail.info.scenario-change-hidden
  kind: behavior
  status: active
  statement: 進行中・完了・中止のセッションでは、主催者の基本情報の編集にシナリオを変える入口が表示されない
```

### 5.3 参加者

```criteria
- id: sessions.detail.members.confirmed-only
  kind: behavior
  status: active
  statement: 参加者の欄には確定した参加者だけが、GM・プレイヤー・観戦者の順に並び、作成者には主催の印が付く
- id: sessions.detail.members.count-and-vacancy
  kind: behavior
  status: active
  statement: 参加者の欄の見出しの横に「確定数 / 上限人」（上限0なら「確定数人」）が表示され、上限に満たない数だけ空き席が並ぶ
- id: sessions.detail.members.empty
  kind: behavior
  status: active
  statement: 確定した参加者がいなくて空き席も無いときは、「まだ参加者はいません」が表示される
- id: sessions.detail.members.sheet-status
  kind: behavior
  status: active
  statement: 参加者のカードには、プレイヤーならキャラシの状態（登録済みは「キャラシあり」、未登録は主催者と本人には「キャラシ未提出」、それ以外には「キャラシなし」）、GM と観戦者なら「キャラシ不要」が表示される
```

### 5.4 キャラシの登録

```criteria
- id: sessions.detail.sheet.edit
  kind: behavior
  status: active
  statement: GM でない確定した参加者は、参加者の欄の自分のカードで「登録」（登録済みなら編集のボタン）を押すと URL の入力欄が開き、URL を入れて「保存」を押すと、サーバーの応答を待たずにキャラシの表示が変わる
- id: sessions.detail.sheet.edit-persists
  kind: behavior
  status: active
  statement: キャラシの URL を保存したあとに主催者がセッション詳細を開くと、その参加者のカードにキャラシへのリンクが表示される
- id: sessions.detail.sheet.clear
  kind: behavior
  status: active
  statement: キャラシの URL の入力欄を空にして保存すると、キャラシは未登録に戻る
- id: sessions.detail.sheet.cancel
  kind: behavior
  status: active
  statement: キャラシの URL の入力中に「キャンセル」を押すと、入力欄が閉じ、URL は変わらない
```

### 5.5 会場・ツールのリンク

```criteria
- id: sessions.detail.links.list
  kind: behavior
  status: retired
  statement: 会場・ツールの欄には、セッションのリンクがラベル（無ければリンクの種類の名前）とともに表示され、リンクが無ければ「リンクはまだ追加されていません」が表示される
- id: sessions.detail.links.member-list
  kind: behavior
  status: active
  statement: 主催者と参加が確定した人の会場・ツールの欄には、セッションのリンクがラベル（無ければリンクの種類の名前）とともに表示され、リンクが無ければ「リンクはまだ追加されていません」が表示される
- id: sessions.detail.links.add
  kind: behavior
  status: active
  statement: 主催者が「リンクを追加」から種類（Discord・ココフォリア・その他）・URL・任意のラベルを入れて追加すると、サーバーの応答を待たずに欄にリンクが加わり、ダイアログが閉じる
- id: sessions.detail.links.edit
  kind: behavior
  status: active
  statement: 主催者がリンクの編集から値を変えて「更新」を押すと、サーバーの応答を待たずに欄のリンクが変わる
- id: sessions.detail.links.delete-confirm
  kind: behavior
  status: active
  statement: 主催者がリンクの削除のボタンを押すと「〜を削除しますか？」の確認が開き、「キャンセル」なら残り、「削除する」なら欄から消える
- id: sessions.detail.links.persists
  kind: behavior
  status: active
  statement: リンクを追加・変更・削除したあとに参加者がセッション詳細を開くと、変えたあとのリンクが表示される
- id: sessions.detail.links.resend-single
  kind: behavior
  status: active
  statement: リンクの追加の結果が分からないまま、入力を変えずにもう一度「追加」を押すと同じ追加の送り直しになり、入力を変えて押すと新しい追加になる
```

### 5.6 GMメモ

```criteria
- id: sessions.detail.memo.edit
  kind: behavior
  status: active
  statement: 主催者が GMメモの編集で文を書いて保存すると、サーバーの応答を待たずに欄の文が変わり、入力中は文字数が「〜 / 2000」で表示される
- id: sessions.detail.memo.persists
  kind: behavior
  status: active
  statement: GMメモを保存したあとに再読み込みしても、保存した文が表示される
```

### 5.7 進行（募集の締め切り・進行中・日程調整の入口）

```criteria
- id: sessions.detail.phase.stepper
  kind: behavior
  status: active
  statement: 主催者のセッション詳細には、進行状況の欄に「募集中・準備中・進行中・完了」が並び、今の段が示される
- id: sessions.detail.phase.close-recruiting
  kind: behavior
  status: active
  statement: 募集中のセッションで主催者が「募集を締め切る」を押すと確認が開き、「締め切る」を押すと準備中に変わり、「募集を締め切りました。準備フェーズに移行しました」が表示される
- id: sessions.detail.phase.close-recruiting-persists
  kind: behavior
  status: active
  statement: 募集を締め切ったあとに再読み込みしても、フェーズは準備中で、ほかの利用者には「参加申請」のボタンが表示されない
- id: sessions.detail.phase.reopen-entry
  kind: behavior
  status: active
  statement: 準備中のセッションの主催者には、「セッションの操作」のメニューに「募集を再開する」が表示される
- id: sessions.detail.phase.reopen-recruiting
  kind: behavior
  status: active
  statement: 「募集を再開する」を押すと確認が開き、「再開する」を押すと募集中に変わり、「募集を再開しました」が表示される
- id: sessions.detail.phase.reopen-full-note
  kind: behavior
  status: retired
  statement: プレイヤーの席が埋まっているセッションで「募集を再開する」の確認を開くと、プレイヤーの席が埋まっていて、新しく迎えるには参加上限数を増やす必要があることが表示される
- id: sessions.detail.phase.reopen-full
  kind: behavior
  status: active
  statement: プレイヤーの席が埋まっているセッションで「募集を再開する」の確認を開くと、「満席 4 / 4」のように確定した人数と上限が表示され、「参加上限を変更」を押すと、確認が閉じて基本情報の編集が開き、参加上限の人数にフォーカスが移る
- id: sessions.detail.phase.reopen-persists
  kind: behavior
  status: active
  statement: 募集を再開したあとに、参加していないログイン済みの利用者がそのセッションの詳細を開くと「参加申請」が表示される
- id: sessions.detail.phase.schedule-links
  kind: behavior
  status: active
  statement: 主催者には、募集中なら「スケジュールを提出」（提出済みなら「スケジュールを更新」）、準備中で日程の調整中なら「日程を確定する」、準備中で日程が確定していれば「確定日程を編集」の導線が表示される
- id: sessions.detail.phase.participant-schedule-link
  kind: behavior
  status: active
  statement: 日程の調整中で、進行中・完了・中止でないセッションでは、確定した参加者の操作カードに「スケジュールを提出」（提出済みなら「スケジュールを更新」）の導線が表示される
- id: sessions.detail.phase.pending-schedule-link
  kind: behavior
  status: planned
  statement: 日程の調整中で、進行中・完了・中止でないセッションでは、申請中の利用者の操作カードにも「スケジュールを提出」（提出済みなら「スケジュールを更新」）の導線が表示される
- id: sessions.detail.phase.no-manual-start
  kind: behavior
  status: active
  statement: 準備中のセッションの主催者に、進行中へ手で進める操作は表示されない
- id: sessions.detail.phase.in-progress-complete
  kind: behavior
  status: active
  statement: 進行中のセッションの主催者には、「進行状況」の欄に「セッションを完了にする」が表示される
- id: sessions.detail.phase.no-actions-when-ended
  kind: behavior
  status: active
  statement: 完了か中止のセッションの詳細には、主催者にフェーズを進める操作と「セッションを取り消す」が表示されない
```

### 5.8 セッションの取り消し（中止）

```criteria
- id: sessions.detail.cancel.entry
  kind: behavior
  status: active
  statement: 完了・中止でないセッションの主催者には、「セッションの操作」のメニューに「セッションを取り消す」が表示される
- id: sessions.detail.cancel.confirm-text
  kind: behavior
  status: active
  statement: 「セッションを取り消す」を押すと確認のダイアログが開き、「取り消す」と入力するまで「セッションを取り消す」のボタンは実行できない
- id: sessions.detail.cancel.done
  kind: behavior
  status: active
  statement: 確認のダイアログで「取り消す」と入力し、任意で理由を書いて実行すると、セッションのフェーズが中止に変わる
```

### 5.9 完了

完了にできるのは進行中のセッションだけ（`sessions.detail.rule.phase-transitions-reopen`）。完了しても通知は送らない（`sessions.decision.detail-no-complete-notification`）。ダイアログに書く結果と振り返りは [requirements-sessions-recap.md](requirements-sessions-recap.md) が持つ。

```criteria
- id: sessions.detail.complete.done
  kind: behavior
  status: retired
  statement: 主催者が完了のダイアログで任意の完了メモを書いて「完了する」を押すと、「セッションが完了しました」が表示され、セッションのフェーズが完了に変わる
- id: sessions.detail.complete.confirmed
  kind: behavior
  status: active
  statement: 主催者が完了のダイアログで「完了する」を押すと、「セッションが完了しました」が表示され、セッションのフェーズが完了に変わる
- id: sessions.detail.complete.review-link
  kind: behavior
  status: active
  statement: シナリオの決まっているセッションを完了にすると、完了の表示に「レビューを書く」と「あとで」が表示される。「レビューを書く」を押すと、そのセッションの履歴の詳細の「シナリオのレビュー」の節に移る。シナリオの決まっていないセッションでは「レビューを書く」は表示されない
- id: sessions.detail.complete.no-unimplemented-steps
  kind: behavior
  status: active
  statement: 完了のダイアログには、完了したときに行わない処理（参加者のステータスの更新・経験点の配布・セッションログのアーカイブ）が表示されない
```

### 5.10 タイムライン

```criteria
- id: sessions.detail.timeline.events
  kind: behavior
  status: active
  statement: タイムラインには、セッションの作成・参加の申請・参加の承認・日程の確定・完了の出来事が、起きた日時の新しい順に並ぶ
- id: sessions.detail.timeline.created-last
  kind: behavior
  status: active
  statement: セッションの作成と同じ日時の出来事があるときは、セッションの作成をいちばん下に表示する
- id: sessions.detail.timeline.empty
  kind: behavior
  status: retired
  statement: 出来事が無いときは、タイムラインに「まだイベントはありません」が表示される
- id: sessions.detail.timeline.empty-named
  kind: behavior
  status: active
  statement: 出来事が無いときは、タイムラインに「まだ記録はありません」が表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.detail.info.scenario-change-phase
  kind: invariant
  status: active
  statement: 募集中でも準備中でもないセッションでシナリオを変える保存は、サーバーが「このフェーズではシナリオを変更できません」のエラーで受け付けず、シナリオは変わらない
- id: sessions.detail.info.max-not-below-confirmed
  kind: invariant
  status: active
  statement: 参加上限を、確定したプレイヤーの数より少なく変える保存は、「参加上限を現在の参加者数以下に設定できません」のエラーで受け付けず、上限は変わらない
- id: sessions.detail.info.seat-follows-max
  kind: invariant
  status: active
  statement: 参加上限を変えると、プレイヤーの残りの席は「新しい上限 − 確定したプレイヤーの数」になる
- id: sessions.detail.cancel.rule-completed
  kind: invariant
  status: active
  statement: 完了したセッションの取り消しは「完了済みのセッションはキャンセルできません」のエラーになり、セッションは変わらない
- id: sessions.detail.cancel.rule-cancelled
  kind: invariant
  status: active
  statement: 中止したセッションの取り消しは「このセッションは既にキャンセル済みです」のエラーになり、セッションは変わらない
- id: sessions.detail.rule.phase-transitions
  kind: invariant
  status: retired
  statement: フェーズは、募集中から準備中、準備中から進行中、進行中から完了へ進み、確定した日程の開始時刻を過ぎたときに限って募集中から進行中へも進む。中止には完了と中止を除くどのフェーズからも変えられる。それ以外の変更はサーバーが受け付けず、フェーズは変わらない
- id: sessions.detail.rule.phase-transitions-reopen
  kind: invariant
  status: active
  statement: フェーズは、募集中から準備中、準備中から進行中、進行中から完了へ進み、確定した日程の開始時刻を過ぎたとき（`sessions.detail.rule.auto-start`）に限って募集中から進行中へも進む。戻れるのは、募集の再開による準備中から募集中と、日程の再調整（`sessions.schedule.rule.reschedule-phase`）だけで、中止には完了と中止を除くどのフェーズからも変えられる。それ以外の変更はサーバーが受け付けず、フェーズは変わらない
- id: sessions.detail.rule.reopen-keeps
  kind: invariant
  status: active
  statement: 募集を再開しても、確定した参加者・承認待ちの申請・確定した日程・提出されたスケジュールは変わらない
- id: sessions.detail.rule.auto-start
  kind: invariant
  status: active
  statement: 募集中か準備中のセッションは、確定した日程のうちいちばん早い開始時刻を過ぎると、主催者が操作しなくても進行中になる。日程が確定していないセッションは進行中にならない（再調整で日程を残したときは `sessions.schedule.rule.reschedule-no-auto-start`）
- id: sessions.detail.complete.participant-status
  kind: invariant
  status: planned
  statement: 主催者がセッションを完了にすると、確定した参加者それぞれの参加が参加済みの状態になる
- id: sessions.detail.complete.experience
  kind: invariant
  status: planned
  statement: 主催者がセッションを完了にすると、確定したプレイヤーに経験点が配られる
- id: sessions.detail.complete.archive-log
  kind: invariant
  status: planned
  statement: 主催者がセッションを完了にすると、セッションのログが保存され、完了したあとも参加者が読み出せる
- id: sessions.detail.rule.stale-update
  kind: invariant
  status: active
  statement: 基本情報の保存・フェーズの変更・完了は、画面を開いたあとにほかでセッションが更新されていると受け付けられず、セッションは変わらない
- id: sessions.detail.rule.resend-settled
  kind: invariant
  status: active
  statement: 基本情報の保存・フェーズの変更・完了・取り消し・キャラシの登録を促す通知の送り直しは、前に送ったものが済んでいれば成功が返り、セッションは二重に変わらない。前に送ったものが済んでいなければ、ほかで更新されたセッションへの送り直しは受け付けられない
- id: sessions.detail.rule.link-resend-single
  kind: invariant
  status: active
  statement: 同じ ID のリンクの追加を何度送っても、リンクは1件だけで、成功が返る。同じ ID のリンクがほかのセッションのものなら、そのリンクは変わらず、ID の重なりとして拒否される
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| セッション名 | 必須、100文字まで | 「セッション名を入力してください」「セッション名は100文字以内で入力してください」 |
| 募集文 | 必須、500文字まで | 「募集文を入力してください」「募集文は500文字以内で入力してください」 |
| 参加上限 | オフ（上限なし）か、1〜20の整数 | 「参加上限は1人以上で入力してください」など |
| リンクの URL | 必須、http:// か https:// で始まる URL | 「有効なURLを入力してください」「http:// または https:// で始まるURLを入力してください」 |
| リンクのラベル | 任意、100文字まで | 「ラベルは100文字以内で入力してください」 |
| GMメモ | 任意、2000文字まで | 「メモは2000文字以内で入力してください」 |
| キャラシの URL | 任意（空で登録の解除）、http:// か https:// で始まる URL | リンクの URL と同じ |
| 取り消しの理由 | 任意、500文字まで | 「取り消し理由は500文字以内で入力してください」 |

フォームの送信でログインが切れていたときは、入力を残してログインの案内を開く（[requirements-common-login-expired.md](requirements-common-login-expired.md)）。ほかの失敗は次のとおり。

| 操作 | 失敗したときの画面 |
|------|-------------------|
| 基本情報の保存 | 表示を元に戻し、編集の欄にエラーを出す |
| GMメモ・キャラシの保存 | 入力欄を開いたまま入力を保ち、エラーを出す |
| リンクの追加・編集 | ダイアログを開いたまま入力を保ち、エラーを出す。欄の表示は元に戻す |
| リンクの削除 | 確認のダイアログにエラーを出し、リンクを欄に戻す |
| 募集の締め切り・再開・取り消し・完了 | ダイアログの中にエラーを出す |

```criteria
- id: sessions.detail.input.limit-name
  kind: constraint
  status: active
  statement: セッション名は1〜100文字で、空か100文字を超えた入力の保存はサーバーが受け付けず、セッションは変わらない
- id: sessions.detail.input.limit-description
  kind: constraint
  status: active
  statement: 募集文は1〜500文字で、空か500文字を超えた入力の保存はサーバーが受け付けず、セッションは変わらない
- id: sessions.detail.input.limit-max
  kind: constraint
  status: active
  statement: 参加上限は0（上限なし）〜20の整数で、範囲の外か整数でない値の保存はサーバーが受け付けず、セッションは変わらない
- id: sessions.detail.input.limit-link-label
  kind: constraint
  status: active
  statement: リンクのラベルは100文字まで。100文字を超えた入力の保存はサーバーが受け付けず、セッションは変わらない
- id: sessions.detail.input.limit-memo
  kind: constraint
  status: active
  statement: GMメモは2000文字まで。2000文字を超えた入力の保存はサーバーが受け付けず、セッションは変わらない
- id: sessions.detail.input.limit-cancel-reason
  kind: constraint
  status: active
  statement: 取り消しの理由は500文字まで。500文字を超えた入力の保存はサーバーが受け付けず、セッションは変わらない
- id: sessions.detail.input.limit-completion-note
  kind: constraint
  status: retired
  statement: 完了メモは1000文字まで。1000文字を超えた入力の保存はサーバーが受け付けず、セッションは変わらない
- id: sessions.detail.input.url-scheme
  kind: constraint
  status: active
  statement: リンクとキャラシの URL は http:// か https:// で始まる URL だけを受け付け、それ以外の保存はサーバーが受け付けない
- id: sessions.detail.error.info-reverts
  kind: behavior
  status: active
  statement: 基本情報の保存がログインが切れていたこと以外の理由で失敗すると、表示は保存前の値に戻り、エラーが表示される
- id: sessions.detail.error.memo-keeps-input
  kind: behavior
  status: active
  statement: GMメモの保存がログインが切れていたこと以外の理由で失敗すると、入力欄は開いたまま書いた文を保ち、エラーが表示される
- id: sessions.detail.error.sheet-keeps-input
  kind: behavior
  status: active
  statement: キャラシの URL の保存がログインが切れていたこと以外の理由で失敗すると、入力欄は開いたまま入れた URL を保ち、エラーが表示される
- id: sessions.detail.error.link-add-keeps-input
  kind: behavior
  status: active
  statement: リンクの追加がログインが切れていたこと以外の理由で失敗すると、ダイアログは開いたまま入力を保ってエラーを表示し、欄に仮に加えたリンクは消える
- id: sessions.detail.error.link-edit-keeps-input
  kind: behavior
  status: active
  statement: リンクの編集がログインが切れていたこと以外の理由で失敗すると、ダイアログは開いたまま入力を保ってエラーを表示し、欄のリンクは編集前の表示に戻る
- id: sessions.detail.error.link-delete-restores
  kind: behavior
  status: active
  statement: リンクの削除が失敗すると、確認のダイアログにエラーが表示され、リンクは欄に戻る
- id: sessions.detail.error.stale-message
  kind: behavior
  status: retired
  statement: 基本情報の保存・フェーズの変更・完了が、ほかでセッションが更新されていたために受け付けられなかったときは、「ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください」が表示される
- id: sessions.detail.error.phase-conflict
  kind: behavior
  status: active
  statement: フェーズの変更・完了が、ほかでセッションが更新されていたために受け付けられなかったときは、「ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください」が表示される
- id: sessions.detail.error.info-conflict
  kind: behavior
  status: active
  statement: 基本情報の保存が、ほかでセッションが更新されていたために受け付けられなかったときは、入力を保ったまま「ほかの人が先に編集したため、基本情報を保存できませんでした」が表示され、「保存」の代わりに「最新の内容を読み込む」が表示される
- id: sessions.detail.error.info-conflict-reload
  kind: behavior
  status: active
  statement: 「最新の内容を読み込む」を押すと「変更を保存せずに読み込みますか？」の確認が開き、「キャンセル」なら入力が残り、「読み込む」なら編集が閉じて最新の内容が表示される
- id: sessions.detail.error.answer-lost
  kind: behavior
  status: active
  statement: 基本情報・GMメモ・リンク・キャラシの URL の保存、リンクの削除、フェーズの変更、完了、取り消し、キャラシの登録を促す操作を送ったあとに通信が途切れてサーバーの応答を受け取れないと、画面は送信中の表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: sessions.detail.error.no-answer
  kind: behavior
  status: active
  statement: 上の操作を送り直しても応答を受け取れないと、入力を保ったまま「サーバーに接続できず、基本情報を保存できたか確認できませんでした」のように、どの操作の結果が分からないかが表示され、もう一度送れる
- id: sessions.detail.error.transition-message
  kind: behavior
  status: active
  statement: 今のフェーズでは許されないフェーズの変更が受け付けられなかったときは、「今の状態ではこの操作はできません」が表示される
- id: sessions.detail.error.dialogs
  kind: behavior
  status: active
  statement: 募集の締め切り、またはログインが切れていたこと以外の理由でセッションの取り消し・完了が失敗すると、ダイアログは開いたままエラーを表示する
- id: sessions.detail.error.reopen-dialog
  kind: behavior
  status: active
  statement: 募集の再開が失敗すると、確認は開いたままエラーを表示し、フェーズは準備中のまま表示される
- id: sessions.detail.error.viewer-reason
  kind: behavior
  status: retired
  statement: セッション詳細での保存・変更の操作が、認証または利用者情報の取得の失敗によって受け付けられなかったときは、エラーとして「利用者を確認できませんでした。時間をおいて再度お試しください」が表示される
- id: sessions.detail.error.viewer-unconfirmed
  kind: behavior
  status: active
  statement: セッション詳細での保存・変更の操作が、認証または利用者情報の取得の失敗によって受け付けられなかったときは、エラーとして「利用者を確認できませんでした」が表示される
```

## 8. 非機能要件

```criteria
- id: sessions.detail.a11y.sections
  kind: constraint
  status: active
  statement: 本文の各欄（基本情報・募集内容・参加者・会場・ツール・GMメモ・タイムライン）はレベル2の見出しを持ち、見出しで名前の付いた区画として読み上げられる
- id: sessions.detail.a11y.stepper-current
  kind: constraint
  status: active
  statement: 進行状況の欄では、今の段に aria-current が付き、済んだ段はチェックの印で示される
- id: sessions.detail.a11y.link-buttons
  kind: constraint
  status: active
  statement: リンクの編集と削除のボタンのアクセシブル名は「〜を編集」「〜を削除」で、どのリンクのボタンかが分かる
- id: sessions.detail.a11y.link-delete-focus
  kind: constraint
  status: active
  statement: リンクの削除の確認が開くと、フォーカスは「キャンセル」に置かれる
```

## 9. 決定事項

```decisions
- id: sessions.decision.detail-single-page
  status: accepted
  decision: セッションの情報と主催者の操作は、詳細の1画面にまとめ、基本情報・GMメモ・キャラシはその場で編集する（別の編集画面に移らない）
  reason: 旧要件の「セッション詳細ページに一元管理」。移動を減らし、編集中も他の欄を見られる
- id: sessions.decision.detail-manager
  status: accepted
  decision: 主催者の操作ができるのは、セッションの作成者と GM の両方にする
  reason: 作成者が GM でないセッション（GM を募集する卓）があるため、どちらにも管理を任せる
- id: sessions.decision.detail-sheet-visibility
  status: accepted
  decision: キャラシの URL は主催者と本人にだけ見せ、ほかの人には「キャラシあり / なし」だけを見せる。「キャラシ未提出」の目立つ表示と提出数は主催者と本人にだけ出す
  reason: キャラシは PL ごとの秘匿情報を含みうる。未提出を他の参加者に晒さない（2026-12 のモックの改修でユーザーが決めた）
- id: sessions.decision.detail-sheet-keeper
  status: accepted
  decision: GM にはキャラシの登録の入口を出さない。観戦者は登録できる
  reason: GM はキャラシを使わない。観戦者は見学用の情報を置くことがある。GM の登録をサーバーで止めることまではしない（受け入れたリスク）。申請中の人の登録は、承認前に主催者へ情報を送れてしまうので、2026-12-19 にユーザーが決めてサーバーでも止める
- id: sessions.decision.detail-cancel-typed
  status: accepted
  decision: セッションの取り消しは、確認のダイアログで「取り消す」と入力させてから実行し、取り消したあとの状態を「中止」と表示する。メニューの項目名は「セッションを取り消す」
  reason: 取り消しは元に戻せず、参加者全員に通知が届く。誤操作を防ぐため入力を求める
- id: sessions.decision.detail-timeline-derived
  status: accepted
  decision: タイムラインは出来事の記録を別に持たず、セッションと参加の日時（作成・申請・承認・日程の確定・完了）から組み立てる
  reason: 記録用の仕組みを足さずに主な経緯を示せる。拒否・取り消し・辞退は記録が残らないので出さない
- id: sessions.decision.detail-optimistic-lock
  status: accepted
  decision: 基本情報の保存・フェーズの変更・完了は、画面を開いたときの更新日時と比べ、ほかで更新されていれば失敗させる
  reason: 作成者と GM の2人が同時に編集しうる。後から保存した側が気づかずに上書きするのを防ぐ
- id: sessions.decision.detail-info-conflict
  status: accepted
  decision: 基本情報の保存がほかの人の編集とぶつかったときは、「保存」を「最新の内容を読み込む」に替え、確認のあとに編集を閉じて最新の内容を表示する
  reason: 版が古いままでは、もう一度「保存」を押しても必ず断られる。入力は書き写せるように、読み込むまで残す（2027-01-01 のモックの承認に含まれる）
- id: sessions.decision.detail-reopen
  status: accepted
  decision: 準備中のセッションは、主催者が募集中に戻せる。参加者・申請・日程はそのまま残す。通知は送らない
  reason: 締め切ったあとに欠員が出ると、補充する手段が無かった（Issue 385）。戻しても参加者の側ですることは変わらないので知らせない
  rejected:
    - 準備中でも申請を受け付ける: 締め切りの意味が無くなり、募集の一覧と食い違う
    - 進行中からも募集中に戻せるようにする: 確定した日程の開始が過ぎているので、すぐに進行中へ戻る。当日の代役は参加者の直接の追加で加える
- id: sessions.decision.detail-auto-start
  status: accepted
  decision: 募集中と準備中から進行中へは、確定した日程の開始時刻を過ぎたら自動で進め、手で進める操作は出さない。日程が複数あるときは、いちばん早い開始時刻で進める
  reason: 2026-12-19 にユーザーが決めた。完了に進むには進行中を経る必要がある。開始の操作を足すより、日程から決めるほうが主催者の手間が無い。募集中も含めるのは、締め切りを忘れたまま当日を迎えても完了に進めるようにするため
  rejected:
    - 開始のボタンを足す: 主催者が押し忘れると完了に進めない
    - 進行中の段をやめる: 開催中であることを一覧や詳細で示せなくなる
    - 準備中だけを自動で進める: 募集を締め切り忘れると完了に進めない
- id: sessions.decision.detail-auto-start-schedule
  status: accepted
  decision: 進行中へは DB の定期処理（pg_cron）で10分ごとに進める
  reason: 期限切れの通知の削除で同じ仕組みを使っており、DB の中で完結する。日程の開始時刻は必ず毎時0分か30分なので、開始とほぼ同時に進む
  rejected:
    - 画面を開いたときに進める: 開く人の権限では書き換えられず、誰も開かなければ一覧や検索の状態が古いまま残る
    - Discord の Bot の定期処理で進める: 状態の約束が Bot の稼働とデプロイに左右される
- id: sessions.decision.detail-no-complete-notification
  status: accepted
  decision: セッションを完了にしても通知は送らない
  reason: 2026-12-19 にユーザーが決めた。参加者は遊び終えたことを知っており、知らせる要が無い
  rejected:
    - 参加者に完了を知らせる: 遊んだ当人に同じことを伝えるだけになる
- id: sessions.decision.detail-private-fields-db
  status: accepted
  decision: 主催者だけ・主催者と本人だけに見せる値（GMメモ・取り消しの理由・完了メモ・キャラシの URL）は、画面で隠すだけでなく、DB の読み出しでも返さない
  reason: 2026-12-19 にユーザーが決めた。画面で隠すだけでは、API を直接呼べば読めてしまう
  rejected:
    - 画面で隠すだけにする: 直接の呼び出しで読めてしまう
- id: sessions.decision.detail-completion-note-removed
  status: accepted
  decision: 完了のダイアログの完了メモの約束（`sessions.detail.complete.done`・`sessions.detail.input.limit-completion-note`）をやめ、結果と振り返りに替える
  reason: "`sessions.decision.recap-replaces-completion-note`（requirements-sessions-recap.md）のとおり"
- id: sessions.decision.detail-error-messages
  status: accepted
  decision: 競合と許されない遷移のエラーは、利用者が次に何をすればよいか分かる日本語の文で出す。内部の値（フェーズの英字の名前など）は出さない
  reason: 2026-12-19 にユーザーが決めた。英語の文やフェーズの内部の名前では、利用者が次に何をすればよいか分からない
- id: sessions.decision.detail-scenario-decided-notice
  status: accepted
  decision: シナリオを後から決めたときと、決まっていたシナリオを変えたときに、確定した参加者と申請中の利用者に通知する。通知にはシナリオ名だけを出す。シナリオを解除して未定に戻したときは通知しない
  reason: 2026-12-19 にユーザーが決めた（旧要件 session-flow §5.3 の「シナリオ確定は全参加者に通知」を、変更にも広げた）。申請中の人もシナリオで参加を判断するため、中止の通知と同じ範囲に届ける。ネタバレを避けるため、概要は載せない
  rejected:
    - 通知しない: 未定のまま申請した人が、決まったことに気づけない
    - 解除でも通知する: 解除は選び直す途中で起きることが多く、次のシナリオを設定すればその通知が届く。短い間に同じ卓から2通届く
- id: sessions.decision.detail-links-members-only
  status: accepted
  decision: 会場・ツールのリンクは、種類によらず、主催者と参加が確定した人だけが読める。画面とサーバーに加え、DB の行の権限でも絞る。募集の詳細の「ツール」は、リンクを読めない人には作成時の「使用ツール」の値を表示する。参加の行を別のセッションや別の利用者へ付け替える操作は、管理者にも認めない（付け替えで参加確定者になり、リンクを読めてしまうため）
  reason: 2026-12-23 に利用者が決めた。Discord の招待などを参加者以外に渡さないため。「その他」のリンクにも非公開のものが入るので、種類では分けない
- id: sessions.decision.detail-dropped-old-features
  status: accepted
  decision: 旧要件にあった会場のリンクの「コピー」ボタンと、観戦者の人数の上限は作らない。リンク集の「Googleカレンダーに追加」は[requirements-sessions-schedule.md](requirements-sessions-schedule.md)に任せる
  reason: 2026-12-19 にユーザーが決めた。コピーはリンクを開けば足りる。観戦者は人数で卓が壊れない（sessions.decision.participation-seat-player-only）。カレンダーへの追加は日程の話題
- id: sessions.decision.detail-cancel-keeps-availability
  status: accepted
  decision: セッションを中止しても、参加者が提出したスケジュールは消さない
  reason: 2026-12-19 にユーザーが決めた。中止したセッションは履歴に残るので、どの日程で調整していたかも残してよい。旧要件 session-flow §3.6.1 の「日程調整の回答はすべて削除」はやめる
  rejected:
    - 中止でスケジュールを消す: 消しても利用者には見えず、履歴の手がかりが減るだけ
- id: sessions.decision.detail-complete-steps
  status: accepted
  decision: 完了のダイアログには、実際に行う処理だけを書く。参加者のステータスの更新・経験点の配布・ログのアーカイブは、作るまで表示から消し、planned の約束として残す
  reason: 2026-12-19 にユーザーが決めた。行わない処理を並べると、主催者に誤った期待を持たせる
  rejected:
    - 表示を残す: 行わない処理を行うと伝えてしまう
- id: sessions.decision.detail-ui-over-text
  status: accepted
  decision: リンクを見られる人・満席・参加上限の有無は、説明文ではなく札とスイッチで示す
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。「0 = 制限なし」のように値の意味を覚えさせず、状態がそのまま見えるようにする
```

## 10. 未決定事項

| 項目 | 選択肢 | 決める時期 |
|------|-------|-----------|
| 完了したときの3つの処理（参加済みの状態・経験点・ログ）の中身 | 経験点の単位と配り方、ログに残すもの、参加済みの状態が何に使われるか | それぞれの機能の要件定義のとき |
