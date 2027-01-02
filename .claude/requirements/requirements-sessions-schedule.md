# 日程調整 要件定義書

- 状態: 検討中
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （Discord の DM は、2026-12-31 に承認された画像の案のとおり。中身は 5.7）
- 関連する計画: session-availability-confirmation-redesign（6a40b053）、session-reschedule（2b5e9b20）

## 1. 目的

参加者が自分の空いている時間（スケジュール）を出し、主催者がそれを見比べて開催の日時（日程）を決めるまでを、Discord での聞き取りや表計算に頼らずアプリの中で終わらせる。主催者は、全員がそろう時間や観戦者を除けばそろう時間を、おすすめ候補から選べる。

用語は [terminology.md](../rules/terminology.md) に従う。「スケジュール」は参加者1人の空いている時間、「日程」はセッションの開催日時。「主催者」はセッションの作成者と GM を指す（定義は [requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2）。「確定した参加者」は参加の承認を受け、辞退していない参加者（観戦者を含む）を指す。セッションの「日程の調整中」は日程がまだ確定していない状態、「日程が確定済み」は主催者が日程を確定した状態を指す。

## 2. 利用者と権限

セッション詳細から日程調整の画面へ移る導線（ボタンを出す条件）は [requirements-sessions-detail.md](requirements-sessions-detail.md) が持つ。ここでは、画面を直接開いたときと、操作を直接呼んだときの約束を書く。表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし | スケジュールの提出、日程の確定、提出されたスケジュールを見る |
| 確定した参加者でも主催者でもない人 | なし | 同上 |
| 確定した参加者 | 自分のスケジュールを提出する、ほかの確定した参加者と主催者のスケジュールを見る | 他人のスケジュールの変更、日程の確定 |
| 主催者 | 自分のスケジュールを提出する、日程を確定する・確定し直す | 他人のスケジュールの変更 |

```criteria
- id: sessions.schedule.access.submit-page-guest
  kind: behavior
  status: active
  statement: 未ログインの利用者がスケジュールの提出画面を開くと、「スケジュールを提出するにはログインが必要です」とログインへの案内が表示され、提出の欄は表示されない
- id: sessions.schedule.access.confirm-page-guest
  kind: behavior
  status: active
  statement: 未ログインの利用者が日程の確定画面を開くと、「日程を確定するにはログインが必要です」とログインへの案内が表示され、確定の欄は表示されない
- id: sessions.schedule.access.submit-page-redirect
  kind: behavior
  status: active
  statement: 確定した参加者でも主催者でもない利用者が提出画面を開くと、セッション詳細へ移る
- id: sessions.schedule.access.submit-page-phase-redirect
  kind: behavior
  status: active
  statement: 日程が確定済みのセッションか、募集中・準備中でないセッションで提出画面を開くと、セッション詳細へ移る
- id: sessions.schedule.access.confirm-page-redirect
  kind: behavior
  status: active
  statement: 主催者でない利用者が確定画面を開くと、セッション詳細へ移る
- id: sessions.schedule.access.confirm-page-phase-redirect
  kind: behavior
  status: active
  statement: 準備中でないセッションで確定画面を開くと、セッション詳細へ移る
- id: sessions.schedule.access.submit-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでスケジュールの提出の操作を実行すると「ログインが必要です」のエラーを返し、スケジュールは変わらない
- id: sessions.schedule.access.submit-member-only
  kind: authorization
  status: active
  statement: 確定した参加者でも主催者でもない利用者がスケジュールの提出の操作を実行すると「承認済み参加者または主催者のみ提出可能です」のエラーを返し、スケジュールは記録されない
- id: sessions.schedule.access.reschedule-manager-only
  kind: authorization
  status: active
  statement: 主催者でない利用者が日程の再調整を始める操作を実行すると、DB を直接呼んだ場合も拒否され、日程は確定のまま残る
- id: sessions.schedule.access.submit-own-only
  kind: authorization
  status: active
  statement: 利用者が、DB を直接呼んだ場合も含め、他の利用者のスケジュールを追加・変更・削除しようとすると拒否され、他の利用者のスケジュールは変わらない
- id: sessions.schedule.access.submit-phase
  kind: authorization
  status: active
  statement: 日程が確定済みのセッションか、募集中・準備中でないセッションにスケジュールの提出の操作を実行すると「現在のフェーズではスケジュールを提出できません」のエラーを返し、スケジュールは変わらない
- id: sessions.schedule.access.submit-phase-db
  kind: authorization
  status: active
  statement: 日程が確定済みのセッションか、募集中・準備中でないセッションのスケジュールを、DB を直接呼んで追加・変更・削除しようとすると拒否され、スケジュールは変わらない
- id: sessions.schedule.access.confirm-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで日程の確定の操作を実行すると「ログインが必要です」のエラーを返し、日程は変わらない
- id: sessions.schedule.access.confirm-manager-only
  kind: authorization
  status: active
  statement: 主催者でない利用者が日程の確定の操作を実行すると「この操作を行う権限がありません」のエラーを返し、日程は変わらない
- id: sessions.schedule.access.confirm-manager-only-db
  kind: authorization
  status: active
  statement: 主催者でない利用者が、DB を直接呼んで日程を確定・変更・削除しようとすると拒否され、日程は変わらない
- id: sessions.schedule.access.confirm-phase
  kind: authorization
  status: active
  statement: 準備中でないセッションで日程の確定の操作を実行すると「準備中フェーズでのみ日程を確定できます」のエラーを返し、日程は変わらない
- id: sessions.schedule.access.confirm-phase-db
  kind: authorization
  status: active
  statement: 準備中でないセッションの日程を、DB を直接呼んで確定・変更・削除しようとすると拒否され、日程は変わらない
- id: sessions.schedule.access.submissions-read
  kind: authorization
  status: active
  statement: 主催者でも確定した参加者でもない利用者が、DB を直接読んでも、そのセッションに提出されたスケジュールは返らない
- id: sessions.schedule.access.submissions-read-guest
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで DB を直接読んでも、提出されたスケジュールは返らない
```

## 3. 範囲

### 対象

- スケジュールの提出画面（`/sessions/[id]/schedule/availability`）: 自分のスケジュールの追加・削除・保存、ほかの人のスケジュールの表示
- 日程の確定画面（`/sessions/[id]/schedule/confirm`）: 提出の状況、日ごとの集計、おすすめ候補、日程の選択と確定、確定し直し
- おすすめ候補の選び方と並べ方
- 提出と確定の入力の検証と、失敗したときの表示
- 確定した日程を調整中に戻して、スケジュールを集め直す流れ（リスケ。5.6）
- 提出の期限と、未提出の人へのリマインダー（planned）

### 範囲外

- セッション詳細から日程調整の画面へ移る導線と、詳細に出す日程の表示（[requirements-sessions-detail.md](requirements-sessions-detail.md)）
- セッションの作成時に日時を入れて、主催者の最初のスケジュールと開催日時にすること（セッション作成の要件定義書で扱う）
- 日程の調整・確定にかかわる通知（[requirements-notifications.md](requirements-notifications.md)。スケジュールの提出の依頼と、日程の確定の通知）
- 外部のカレンダー（Google カレンダーなど）との連携
- 退会した人のスケジュールの扱い。辞退と違い、終わっていないセッションに提出したものは消す（[requirements-settings-withdrawal.md](requirements-settings-withdrawal.md)）

## 4. 利用者の流れ

確定した参加者（主催者も自分のスケジュールを出すときは同じ）:

1. セッション詳細の導線（[requirements-sessions-detail.md](requirements-sessions-detail.md)）から提出画面を開く
2. カレンダーで日を選び、開始と終了の時刻を選んで「あなたのスケジュール」に時間帯を足す
   - ほかの人の時間帯を押すと、同じ時間帯を自分のスケジュールに足せる。もう一度押すと外れる
3. 「提出を保存」を押す。もう一度開いて直し、保存し直せる（前の提出は置き換わる）

主催者:

1. 参加者を承認して準備中に進めたあと、セッション詳細の導線から確定画面を開く
2. 提出の状況と、カレンダーの日ごとの人数を見て、日を選ぶ。その日の時間帯が参加者ごとに並ぶ
3. おすすめ候補を押して「選択中の日程」に足す。候補に無い時間帯は「日程を追加」から足す
4. 「日程を確定」を押す。準備中の間は確定画面を開き直し、確定し直せる
5. 都合が悪くなったら、当日に流れたときも含めて、日程を調整中に戻し、参加者に出し直してもらってから確定し直す（リスケ）

## 5. 機能要件

### 5.1 スケジュールの提出

```criteria
- id: sessions.schedule.submit.add
  kind: behavior
  status: active
  statement: 提出画面でカレンダーの日を選び、開始と終了の時刻を選んで時間帯を追加すると、「あなたのスケジュール」にその時間帯が加わり、「未保存の変更があります」が表示される
- id: sessions.schedule.submit.remove
  kind: behavior
  status: active
  statement: 「あなたのスケジュール」の時間帯を削除すると、一覧からその時間帯が消え、「未保存の変更があります」が表示される
- id: sessions.schedule.submit.overnight
  kind: behavior
  status: active
  statement: 終了の時刻に翌日の時刻を選ぶと、日をまたぐ1つの時間帯として追加される
- id: sessions.schedule.submit.past-days
  kind: behavior
  status: active
  statement: 提出画面のカレンダーでは、今日より前の日を選べない
- id: sessions.schedule.submit.reminder
  kind: behavior
  status: active
  statement: 日程を調整中のセッションの確定した参加者（観戦者を含む）のうち、スケジュールが未提出の人には、毎日、日本時間20時台に、提出を促す Discord の DM が届く
- id: sessions.schedule.submit.others-visible
  kind: behavior
  status: active
  statement: 「他の人のスケジュール」には、選んだ日について、主催者とほかの確定した参加者が1人ずつ並び、提出した時間帯が表示される。提出していない人には「まだ提出していません」、提出したがその日に時間帯が無い人には「この日は参加できる時間がありません」が表示される
- id: sessions.schedule.submit.copy-other
  kind: behavior
  status: active
  statement: 「他の人のスケジュール」の時間帯を押すと、同じ時間帯が「あなたのスケジュール」に加わって選択済みになり、もう一度押すと外れる
- id: sessions.schedule.submit.save
  kind: behavior
  status: active
  statement: 「提出を保存」を押して保存が終わると、「スケジュールを保存しました。」が表示される
- id: sessions.schedule.submit.submitted-status
  kind: behavior
  status: active
  statement: スケジュールを保存したあとに提出画面を開き直すと、提出の状態に「{保存した月日}に提出済み」が表示される
- id: sessions.schedule.submit.save-persists
  kind: behavior
  status: active
  statement: スケジュールを保存したあとに提出画面を開き直すと、保存した時間帯だけが「あなたのスケジュール」に表示され、前回の保存から消した時間帯は表示されない
- id: sessions.schedule.submit.empty-is-unsubmitted
  kind: behavior
  status: active
  statement: 時間帯をすべて消して保存すると、提出の状態が「未提出」になり、確定画面の提出の状況でも未提出として数えられる
- id: sessions.schedule.submit.save-disabled
  kind: behavior
  status: active
  statement: 保存してから時間帯を変えていない間は「提出を保存」を押せない。保存の応答を待つ間は「保存中...」と表示され、押せない
- id: sessions.schedule.submit.leave-guard
  kind: behavior
  status: active
  statement: 「未保存の変更があります」が表示されている間に提出画面から離れようとすると、ログインが切れて入力を残したとき（common.login-expired.leave）を除き、変更を捨てて離れてよいかの確認が表示され、取りやめると画面と変更はそのまま残る
- id: sessions.schedule.submit.reflected-on-confirm
  kind: behavior
  status: active
  statement: 参加者がスケジュールを保存したあとに主催者が確定画面を開くと、提出の状況・カレンダーの人数・おすすめ候補に、保存した時間帯が使われる
- id: sessions.schedule.submit.mobile-drawer
  kind: behavior
  status: active
  statement: 画面の幅がスマホのときは、「他の人のスケジュール」がボタンで開くドロワーに入り、閉じた状態で提出画面が表示される
```

### 5.2 日程の確定

```criteria
- id: sessions.schedule.confirm.submission-status
  kind: behavior
  status: active
  statement: 確定画面には、主催者と確定した参加者のうちスケジュールを提出した人数と全体の人数が「スケジュールの提出 {提出した人数} / {全体の人数}人」と表示され、未提出の人がいるときはその名前が添えられる
- id: sessions.schedule.confirm.ready-reminder
  kind: behavior
  status: retired
  statement: 日程を調整中のセッションで、確定した参加者の全員がスケジュールを提出しているとき、全員のスケジュールが揃ったことを知らせる Discord の DM が主催者のそれぞれに届き、GM が決まっていないセッションでは作成者に届く
- id: sessions.schedule.confirm.ready-reminder-required
  kind: behavior
  status: active
  statement: 日程を調整中のセッションで、確定した参加者のうち観戦者を除く全員がスケジュールを提出しているとき、観戦者が未提出でも、スケジュールが揃ったことを知らせる Discord の DM が主催者のそれぞれに届き、GM が決まっていないセッションでは作成者に届く
- id: sessions.schedule.confirm.start-notice
  kind: behavior
  status: active
  statement: 日程が確定済みのセッションでは、確定した参加者（観戦者を含む）に、確定した日程ごとに、開始の24時間前から1時間前までのあいだと、最後の1時間のあいだに1通ずつ（日程を確定し直すと数え直す）、開始の日時とセッションへのリンクが入った Discord の DM が届く
- id: sessions.schedule.confirm.calendar-count
  kind: behavior
  status: active
  statement: 確定画面のカレンダーの日には、その日に時間帯を提出した、観戦者を除く参加者と主催者の人数に応じて、1人以上・半数以上・全員の3段階の印が付く
- id: sessions.schedule.confirm.day-timeline
  kind: behavior
  status: active
  statement: 確定画面で日を選ぶと、その日に始まる時間帯が参加者ごとに並び、観戦者を除く参加者と主催者の全員がそろう時間が濃い帯で示される
- id: sessions.schedule.confirm.recommend-toggle
  kind: behavior
  status: active
  statement: おすすめ候補を押すと、その候補の時間帯が「選択中の日程」に加わって候補が選択済みになり、もう一度押すと外れる
- id: sessions.schedule.confirm.recommend-overlap
  kind: behavior
  status: active
  statement: 「選択中の日程」と時間が重なるおすすめ候補を押すと、候補は「選択中の日程」に加わらず、「選択中の日程と時間が重複するため、この候補は追加できません」が表示される
- id: sessions.schedule.confirm.free-add
  kind: behavior
  status: active
  statement: 確定画面の「日程を追加」で日と開始・終了の時刻を選んで追加すると、おすすめ候補に無い時間帯でも「選択中の日程」に加わる
- id: sessions.schedule.confirm.no-candidates
  kind: behavior
  status: retired
  statement: おすすめ候補が1件も無いときは、「スケジュールが不足しています。参加者の提出後におすすめ候補を表示します。」が表示される
- id: sessions.schedule.confirm.submission-progress
  kind: behavior
  status: active
  statement: おすすめ候補が1件も無いときは、スケジュールを提出した人数が「提出 1 / 4人」のように棒グラフと一緒に表示され、全員が提出済みなら「参加できる時間がそろう候補はありません」も表示される
- id: sessions.schedule.confirm.playtime-badge
  kind: behavior
  status: active
  statement: 「選択中の日程」の合計時間について、シナリオの最低プレイ時間以上なら「最低時間達成」、足りなければ「時間不足」、シナリオに最低プレイ時間が無ければ「最低時間未設定」、日程を選んでいなければ「未選択」が表示される
- id: sessions.schedule.confirm.short-allowed
  kind: behavior
  status: active
  statement: 「選択中の日程」の合計時間がシナリオの最低プレイ時間に足りなくても、「日程を確定」を押して確定できる
- id: sessions.schedule.confirm.save
  kind: behavior
  status: active
  statement: 「日程を確定」を押すと、「確定日程を保存しました。」が表示される
- id: sessions.schedule.confirm.save-persists
  kind: behavior
  status: active
  statement: 日程を確定したあとに確定画面を開き直すと、確定した時間帯が「選択中の日程」に選ばれた状態で表示される
- id: sessions.schedule.confirm.replace
  kind: behavior
  status: active
  statement: 確定済みの日程から時間帯を外したり足したりして確定し直したあとに確定画面を開き直すと、確定し直した時間帯だけが「選択中の日程」に選ばれている
- id: sessions.schedule.confirm.detail-reflect
  kind: behavior
  status: active
  statement: 日程を確定したあとにセッション詳細を開くと、確定した時間帯が日程として表示され、日程の調整中ではなく確定済みとして扱われる
- id: sessions.schedule.confirm.leave-guard
  kind: behavior
  status: active
  statement: 「選択中の日程」を変えたまま確定せずに確定画面から離れようとすると、ログインが切れて入力を残したとき（common.login-expired.leave）を除き、変更を捨てて離れてよいかの確認が表示され、取りやめると画面と選択はそのまま残る
- id: sessions.schedule.confirm.button-disabled
  kind: behavior
  status: active
  statement: 「選択中の日程」が0件の間は「日程を確定」を押せない。確定の応答を待つ間は「確定中...」と表示され、押せない
- id: sessions.schedule.confirm.mobile-drawer
  kind: behavior
  status: active
  statement: 画面の幅がスマホのときは、おすすめ候補が「おすすめ ({選んでいる日に時間帯を含む候補の件数})」のボタンで開くドロワーに入る
```

### 5.3 おすすめ候補

おすすめ候補は、主催者と確定した参加者が提出したスケジュールから作る。「必須の人」は観戦者を除く参加者と主催者を指す。

```criteria
- id: sessions.schedule.recommend.members-only
  kind: behavior
  status: active
  statement: おすすめ候補と確定画面の集計（提出の状況・カレンダーの人数・全員がそろう帯）には、主催者と確定した参加者のスケジュールだけを使い、辞退した人・参加を承認されていない人のスケジュールは使わない
- id: sessions.schedule.recommend.withdrawn-shown
  kind: behavior
  status: active
  statement: 辞退した人が提出していたスケジュールは、提出画面の「他の人のスケジュール」と確定画面の参加者ごとの並びで一番下にまとめ、参加していないことを文字で添えて淡い表示にする
- id: sessions.schedule.recommend.groups
  kind: behavior
  status: active
  statement: おすすめ候補は、観戦者を含む全員がそろう候補を先に、必須の人だけがそろう候補をその後に分けて並べる
- id: sessions.schedule.recommend.group-heading
  kind: behavior
  status: retired
  statement: 確定画面のおすすめ候補では、全員がそろう候補の前に「全ユーザー参加できる候補」、必須の人だけがそろう候補の前に「観戦者を除けば参加できる候補」の見出しと「ここから下は観戦者が参加できない候補です」の注記が表示される
- id: sessions.schedule.recommend.group-title
  kind: behavior
  status: active
  statement: 確定画面のおすすめ候補では、全員がそろう候補の前に「全ユーザー参加できる候補」、必須の人だけがそろう候補の前に「観戦者を除けば参加できる候補」の見出しが表示される
- id: sessions.schedule.recommend.single-order
  kind: behavior
  status: active
  statement: 1つの時間帯の候補は、最低プレイ時間を満たすものを先に、その中では長いものを先に、長さが同じなら開始が早いものを先に並べる
- id: sessions.schedule.recommend.combo
  kind: behavior
  status: active
  statement: 2〜4件の時間帯の組み合わせは、合計がシナリオの最低プレイ時間以上になるもの（最低プレイ時間が無ければ制限しない）だけを候補にし、件数が少ない・同じ日に収まる・間が短い・日数が少ない・合計が長い・開始が早い順に並べる
- id: sessions.schedule.recommend.combo-limit
  kind: behavior
  status: active
  statement: 各グループでは1つの時間帯の候補をすべて並べたあとに組み合わせの候補を並べ、組み合わせは、そのグループの1つの時間帯の候補の上位10件から作り、多くても10件まで表示される
- id: sessions.schedule.recommend.reasons
  kind: behavior
  status: active
  statement: おすすめ候補には、当てはまる理由として「1回で最低プレイ時間を満たす」「{件数}件で最低プレイ時間を満たす」「同日で完結」「全ユーザー参加可」または「観戦者を除けば全員参加可」と、共通の時間または合計の時間が表示される
- id: sessions.schedule.recommend.same-day-jst
  kind: behavior
  status: active
  statement: 「同日で完結」は、組み合わせのすべての時間帯が日本時間で同じ日に収まるときにだけ表示される
```

### 5.4 申請中の人の提出

主催者が、申請中の人のスケジュールも見て承認を決められるようにする。

```criteria
- id: sessions.schedule.applicant.submit
  kind: behavior
  status: planned
  statement: 参加を申請中の利用者は、承認される前でも提出画面を開いてスケジュールを保存できる
- id: sessions.schedule.applicant.visible-to-manager
  kind: behavior
  status: planned
  statement: 主催者は、参加の申請を承認するか決める前に、申請中の利用者が提出したスケジュールを見られる
- id: sessions.schedule.applicant.rejected-shown
  kind: behavior
  status: planned
  statement: 参加を承認されなかった人が申請中に提出していたスケジュールは、辞退した人と同じく一番下にまとめ、参加していないことを文字で添えて淡い表示にし、集計とおすすめ候補には使わない
```

### 5.5 提出の期限

未提出の人への知らせ方は [requirements-notifications.md](requirements-notifications.md) で決める。

```criteria
- id: sessions.schedule.deadline.set
  kind: behavior
  status: planned
  statement: 主催者はスケジュールの提出の期限を設定でき、提出画面には期限が表示される
- id: sessions.schedule.deadline.reminder
  kind: behavior
  status: planned
  statement: 期限が近づいても提出していない確定した参加者には、スケジュールの提出を促す通知が届く
```

### 5.6 リスケ（日程の再調整）

確定した日程を調整中に戻して、スケジュールを集め直す流れ。開始時刻を過ぎて自動で進行中になったあとも、流れたセッションを延期できる。再調整の通知は [requirements-notifications.md](requirements-notifications.md) の `notifications.create.schedule-requested-on-reschedule`。

```criteria
- id: sessions.schedule.reschedule.start
  kind: behavior
  status: active
  statement: 主催者が、確定済みの日程について参加者へのメッセージ（任意）を添えて再調整を始めると、セッションは日程の調整中に戻り、確定した参加者が提出画面を開けるようになる
- id: sessions.schedule.reschedule.keep-submissions
  kind: behavior
  status: active
  statement: 再調整を始めても、参加者が前に提出したスケジュールは残り、提出画面を開くと前の時間帯が表示された状態から直せる
- id: sessions.schedule.reschedule.candidates
  kind: behavior
  status: active
  statement: 再調整中に主催者が確定画面を開くと、参加者が出し直したスケジュールからおすすめ候補が作り直され、主催者は日程を確定し直せる
- id: sessions.schedule.reschedule.reminder-missing
  kind: behavior
  status: active
  statement: 再調整中のセッションの確定した参加者のうち、提出した時間帯がすべて過ぎている人には、スケジュールが未提出の人と同じ催促の Discord の DM が届く
- id: sessions.schedule.reschedule.home-todo
  kind: behavior
  status: active
  statement: 再調整中のセッションの確定した参加者のうち、提出した時間帯がすべて過ぎている人のホームの「返事・提出待ち」には、スケジュールが未提出の人と同じ提出待ちとしてそのセッションが入る
- id: sessions.schedule.reschedule.list-action
  kind: behavior
  status: active
  statement: 再調整中のセッションに提出した時間帯がすべて過ぎている参加者・主催者のセッション一覧のカードには、スケジュールが未提出の人と同じ「スケジュールを提出」が表示される
- id: sessions.schedule.reschedule.reminder-ready
  kind: behavior
  status: retired
  statement: 再調整中のセッションで、全員のスケジュールが揃ったことを知らせる Discord の DM（受け取る人は `sessions.schedule.confirm.ready-reminder`）が届くのは、確定した参加者の全員がこれからの時間帯を提出しているときだけになる
- id: sessions.schedule.reschedule.reminder-ready-required
  kind: behavior
  status: active
  statement: 再調整中のセッションで、スケジュールが揃ったことを知らせる Discord の DM（受け取る人は `sessions.schedule.confirm.ready-reminder-required`）が届くのは、確定した参加者のうち観戦者を除く全員がこれからの時間帯を提出しているときだけになる
- id: sessions.schedule.reschedule.entry
  kind: behavior
  status: active
  statement: 日程が確定済みの、募集中・準備中・進行中のセッションの詳細では、主催者に「日程を再調整する」が表示される
- id: sessions.schedule.reschedule.confirm
  kind: behavior
  status: active
  statement: 「日程を再調整する」を押すと、取り消す日程と、任意の「参加者へのメッセージ」の欄と、提出済みのスケジュールを残したまま参加者に見直しを依頼することを示す「日程の再調整」のダイアログが開き、「キャンセル」を押すと日程は確定のまま残る
- id: sessions.schedule.reschedule.played-choice
  kind: behavior
  status: retired
  statement: 開始時刻を過ぎた日程があるセッションで「日程の再調整」のダイアログを開くと、「実際に遊んだ日」に開始時刻を過ぎた日程が並び、残すものを選べる。開いた時点ではどれも選ばれておらず、選ばなかった日程は取り消されることが表示される
- id: sessions.schedule.reschedule.played-dates
  kind: behavior
  status: active
  statement: 開始時刻を過ぎた日程があるセッションで「日程の再調整」のダイアログを開くと、「実際に遊んだ日」に開始時刻を過ぎた日程が並び、残すものを選べる。開いた時点ではどれも選ばれておらず、選んでいない日程には取り消し線と「取り消し」の札が付く
- id: sessions.schedule.reschedule.played-preselected
  kind: behavior
  status: active
  statement: 遊んだ日程を残して再調整を始めたあとに確定画面を開くと、残した日程が「選択中の日程」に選ばれている
- id: sessions.schedule.reschedule.review-guide
  kind: behavior
  status: retired
  statement: 再調整中に、これからの時間帯を提出済みの利用者がスケジュールの提出画面を開くと、日程の再調整中であることと、参加できる日時に変更があれば直して保存することを伝える案内が見出しの横に表示される
- id: sessions.schedule.reschedule.badge
  kind: behavior
  status: active
  statement: 再調整中に確定した参加者がスケジュールの提出画面を開くと、見出しの横に「日程の再調整中」の札が表示される
- id: sessions.schedule.reschedule.future-hint
  kind: behavior
  status: retired
  statement: 再調整中の提出画面で、前に提出した時間帯がすべて過ぎているときは、新しいスケジュールを追加するよう促す案内が表示される
- id: sessions.schedule.reschedule.past-blocks
  kind: behavior
  status: active
  statement: 再調整中の提出画面で、前に提出した時間帯のうち過ぎたものは「終了」の札が付いて淡く表示される
```

### 5.7 Discord の DM の中身

届く人と時刻は 5.1・5.2・5.6 の criteria が持ち、ここでは中身だけを決める。どの DM も、用件とセッション名の本文1行、項目を並べた枠（Embed）、次にすることのボタンでできている。

```criteria
- id: sessions.schedule.dm.start-details
  kind: behavior
  status: active
  statement: 開始を知らせる DM の枠には、日程の開始と終了、開いた時点から見た開始までの時間、シナリオ名、GM の名前が並び、枠の見出しと「セッションを見る」のボタンからセッション詳細が開く
- id: sessions.schedule.dm.submit-details
  kind: behavior
  status: active
  statement: 提出を促す DM の枠には、確定した参加者（観戦者を含む）のうち何人が提出済みか、シナリオ名、GM の名前が並び、枠の見出しからはセッション詳細が、「スケジュールを提出」のボタンからは提出画面が開く
- id: sessions.schedule.dm.ready-details
  kind: behavior
  status: active
  statement: スケジュールが揃ったことを知らせる DM の枠には、観戦者を除く確定した参加者の人数と全員が提出済みであること、シナリオ名、GM の名前が並び、枠の見出しからはセッション詳細が、「日程を確定」のボタンからは確定画面が開く
- id: sessions.schedule.dm.unset
  kind: behavior
  status: active
  statement: シナリオが決まっていないセッションの DM にはシナリオの項目が無く、GM が決まっていなければ GM に「未定」と表示される
- id: sessions.schedule.dm.plain-names
  kind: behavior
  status: active
  statement: セッション名・シナリオ名・GM の名前に Discord の装飾やリンクの記号が入っていても、DM では装飾もリンクもされず、入力したとおりの文字で表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.schedule.slot.thirty-minute-grid
  kind: invariant
  status: active
  statement: スケジュールと日程の時間帯は、DB を直接呼んだ場合も含めどの経路から作っても、開始が終了より前で、開始と終了がどちらも30分単位の時刻になる
- id: sessions.schedule.rule.reschedule-clears-dates
  kind: invariant
  status: active
  statement: 再調整を始めると、遊んだ日程として残したものを除き、確定した日程はすべて無くなる
- id: sessions.schedule.rule.reschedule-phase
  kind: invariant
  status: active
  statement: 日程の再調整は、日程が確定済みの募集中・準備中・進行中のセッションで受け付け、募集中と準備中のフェーズは変わらず、進行中は準備中に戻る
- id: sessions.schedule.rule.reschedule-rejected
  kind: invariant
  status: active
  statement: 完了か中止のセッションと、日程が確定していないセッションでの再調整は「今の状態ではこの操作はできません」のエラーになり、日程とフェーズは変わらない
- id: sessions.schedule.rule.reschedule-no-auto-start
  kind: invariant
  status: active
  statement: 再調整中のセッションは、残した日程の開始時刻が過ぎていても、日程を確定し直すまで進行中にならない
- id: sessions.schedule.rule.reschedule-atomic
  kind: invariant
  status: active
  statement: 再調整の開始では、日程の取り消し・フェーズの変更・参加者への通知の作成が、すべて成功するか、すべて起きないかのどちらかになる
- id: sessions.schedule.rule.resend-settled
  kind: invariant
  status: active
  statement: スケジュールの提出・日程の確定・日程の再調整の送り直しは、前に送ったものが済んでいれば成功が返り、時間帯と日程は変わらない
- id: sessions.schedule.replace.atomic
  kind: invariant
  status: active
  statement: スケジュールの保存と日程の確定は、送った時間帯で全部が置き換わるか、途中で失敗したら何も変わらないかのどちらかになる
- id: sessions.schedule.confirm.date-is-earliest
  kind: invariant
  status: active
  statement: 日程の確定の操作で確定すると、セッションの開催日時は確定した時間帯のうち最も早い開始の日時になり、日程の確定日時が記録される
- id: sessions.schedule.cascade.session-deleted
  kind: invariant
  status: active
  statement: セッションを削除すると、そのセッションに提出されたスケジュールもすべて削除される
- id: sessions.schedule.cascade.user-deleted
  kind: invariant
  status: active
  statement: 利用者を削除すると、その利用者が提出したスケジュールもすべて削除される
- id: sessions.schedule.withdrawn-kept
  kind: invariant
  status: active
  statement: 確定した参加者が辞退しても、その人が提出したスケジュールは削除されずに残る
```

```criteria
- id: sessions.schedule.conflict.confirm
  kind: invariant
  status: active
  statement: 主催者が確定画面を開いてから確定するまでの間に、別の主催者が日程を確定していた場合、後の確定は保存されず、先に確定した日程が残る
- id: sessions.schedule.conflict.submit
  kind: invariant
  status: active
  statement: 同じ利用者が提出画面を開いてから保存するまでの間に、別の画面からそのスケジュールが保存されていた場合、後の保存は記録されず、先に保存したスケジュールが残る
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 時間帯の日時 | タイムゾーン付きの日時の形式 | エラーを返し、保存しない |
| 時間帯の開始と終了 | 開始が終了より前、どちらも30分単位。新しく加える時間帯は、開始が今より後 | エラーを返し、保存しない |
| 1人のスケジュール | 100件まで、時間帯どうしが重ならない（端が接するのは可） | エラーを返し、保存しない |
| 再調整のメッセージ | 任意、200文字まで | 「メッセージは200文字以内で入力してください」。再調整を始めない |
| 確定する日程 | 1件以上20件まで、時間帯どうしが重ならない（端が接するのは可） | エラーを返し、確定しない |

```criteria
- id: sessions.schedule.validation.datetime-format
  kind: constraint
  status: active
  statement: スケジュールの提出と日程の確定で、タイムゾーン付きの日時の形式でない開始・終了を送ると、「開始日時が不正です」または「終了日時が不正です」のエラーを返し、保存しない
- id: sessions.schedule.validation.start-before-end
  kind: constraint
  status: active
  statement: スケジュールの提出と日程の確定で、開始が終了と同じか後の時間帯を送ると、「開始日時は終了日時より前である必要があります」のエラーを返し、保存しない
- id: sessions.schedule.validation.thirty-minute
  kind: constraint
  status: active
  statement: スケジュールの提出と日程の確定で、開始か終了が30分単位でない時間帯を送ると、「日時は30分単位で指定してください」のエラーを返し、保存しない
- id: sessions.schedule.validation.past-rejected
  kind: constraint
  status: active
  statement: スケジュールの提出と日程の確定で、開始が今より前の時間帯を新しく加えて送ると、「過ぎた時間帯は追加できません」のエラーを返し、保存しない
- id: sessions.schedule.validation.past-kept
  kind: behavior
  status: active
  statement: 保存済みのスケジュールや確定済みの日程は、開始が過ぎたあとも、ほかの時間帯を変えて保存し直すときにそのまま残せる
- id: sessions.schedule.validation.submit-max
  kind: constraint
  status: active
  statement: 1人が1回に保存できるスケジュールは100件まで。101件以上を送ると「スケジュールは100件以内にしてください」のエラーを返し、保存しない
- id: sessions.schedule.validation.submit-overlap
  kind: constraint
  status: active
  statement: 時間が重なる時間帯を含むスケジュールを送ると「スケジュール同士が重複しています」のエラーを返し、保存しない。終わりと始まりが接するだけの時間帯は重なりとしない
- id: sessions.schedule.validation.confirm-count
  kind: constraint
  status: active
  statement: 確定する日程は1件以上20件まで。0件を送ると「最低1つの日程を選択してください」、21件以上を送ると「確定日程は20件以内にしてください」のエラーを返し、確定しない
- id: sessions.schedule.validation.confirm-overlap
  kind: constraint
  status: active
  statement: 時間が重なる日程を含めて確定の操作を実行すると「確定日程同士が重複しています」のエラーを返し、確定しない。終わりと始まりが接するだけの日程は重なりとしない
- id: sessions.schedule.validation.reschedule-reason-max
  kind: constraint
  status: active
  statement: 再調整のメッセージは任意で200文字まで。201文字以上のメッセージを送ると、サーバーが受け付けず、日程は確定のまま残る
```

失敗の表示は、利用者が対処できる理由（入力の誤り・権限・フェーズ）はその文言を、DB の読み書きの失敗は固定の文言を出す（`sessions.decision.schedule-error-message`）。

```criteria
- id: sessions.schedule.error.submit-input
  kind: behavior
  status: active
  statement: 提出画面で、開始と終了のどちらかを選ばずに追加すると「開始・終了日時を入力してください」、終了が開始より前なら「終了日時は開始日時より後にしてください」、30分単位でなければ「30分単位で指定してください」が表示され、時間帯は加わらない
- id: sessions.schedule.error.submit-input-overlap
  kind: behavior
  status: active
  statement: 提出画面で、「あなたのスケジュール」の時間帯と重なる時間帯を追加すると「既存のスケジュールと時間が重複しています」が表示され、時間帯は加わらない
- id: sessions.schedule.error.submit-failed
  kind: behavior
  status: active
  statement: スケジュールの保存にログインが切れていたこと以外の理由で失敗すると「スケジュールを保存できませんでした。」に続けて理由が表示され、保存しようとした時間帯は「あなたのスケジュール」に残り、もう一度保存できる
- id: sessions.schedule.error.confirm-input-overlap
  kind: behavior
  status: active
  statement: 確定画面の「日程を追加」で、「選択中の日程」と重なる時間帯を追加すると「選択中の日程と時間が重複しています」が表示され、時間帯は加わらない
- id: sessions.schedule.error.confirm-failed
  kind: behavior
  status: active
  statement: 日程の確定にログインが切れていたこと以外の理由で失敗すると「日程を確定できませんでした。」に続けて理由が表示され、「選択中の日程」は選んだまま残り、もう一度確定できる
- id: sessions.schedule.error.reschedule-failed
  kind: behavior
  status: active
  statement: 再調整の開始に失敗すると、確認は開いたまま、メッセージと選んだ日程を保ってエラーを表示し、日程は確定のまま表示される
- id: sessions.schedule.error.answer-lost
  kind: behavior
  status: active
  statement: スケジュールの保存・日程の確定・日程の再調整を送ったあとに通信が途切れてサーバーの応答を受け取れないと、画面は送信中の表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: sessions.schedule.error.no-answer
  kind: behavior
  status: active
  statement: 上の操作を送り直しても応答を受け取れないと、入力を保ったまま「サーバーに接続できず、スケジュールを保存できたか確認できませんでした」のように、どの操作の結果が分からないかが表示され、もう一度送れる
- id: sessions.schedule.error.conflict
  kind: behavior
  status: active
  statement: 確定または保存が、先にほかの画面で保存された内容とぶつかって受け付けられなかったときは、ほかで先に保存されたことと、開き直して最新の内容を確かめるよう促す文言が表示される
- id: sessions.schedule.error.submit-db-message
  kind: behavior
  status: retired
  statement: スケジュールの保存で、DB の読み書きに失敗したときは「スケジュールを保存できませんでした。時間を置いて再試行してください」が表示され、DB やサーバーの内部のエラー文は表示されない
- id: sessions.schedule.error.submit-failed-message
  kind: behavior
  status: active
  statement: スケジュールの保存で、DB の読み書きに失敗したときは「スケジュールを保存できませんでした」が表示され、DB やサーバーの内部のエラー文は表示されない
- id: sessions.schedule.error.confirm-failure-message
  kind: behavior
  status: retired
  statement: 日程の確定で、DB の読み書きに失敗したときは「日程を保存できませんでした。時間を置いて再試行してください」が理由として表示される
- id: sessions.schedule.error.confirm-failed-message
  kind: behavior
  status: active
  statement: 日程の確定で、DB の読み書きに失敗したときは「日程を確定できませんでした」が表示され、DB やサーバーの内部のエラー文は表示されない
- id: sessions.schedule.error.confirm-db-message
  kind: behavior
  status: retired
  statement: 日程の確定で、セッションの状態を読めなかったときは「日程の状態を確認できませんでした。時間を置いて再試行してください」、保存できなかったときは「日程を保存できませんでした。時間を置いて再試行してください」が理由として表示される
- id: sessions.schedule.error.viewer-check
  kind: behavior
  status: retired
  statement: ログイン済みの利用者がスケジュールの提出画面または日程の確定画面を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションの取得に失敗しました」と再試行のボタンが表示される
- id: sessions.schedule.error.viewer-check-failed
  kind: behavior
  status: active
  statement: ログイン済みの利用者がスケジュールの提出画面または日程の確定画面を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションを取得できませんでした」と再試行のボタンが表示される
- id: sessions.schedule.error.viewer-reason
  kind: behavior
  status: retired
  statement: スケジュールの保存または日程の確定が、認証または利用者情報の取得の失敗によって受け付けられなかったときは、理由として「利用者を確認できませんでした。時間をおいて再度お試しください」が表示される
- id: sessions.schedule.error.viewer-unconfirmed
  kind: behavior
  status: active
  statement: スケジュールの保存または日程の確定が、認証または利用者情報の取得の失敗によって受け付けられなかったときは、理由として「利用者を確認できませんでした」が表示される
```


```criteria
- id: sessions.schedule.error.workspace-load
  kind: behavior
  status: active
  statement: スケジュールの提出または日程の確定の画面で表示に必要な情報を取得できなかった場合、見つからない画面の代わりに取得できなかったことと再試行が表示される
- id: sessions.schedule.error.permission-check
  kind: behavior
  status: active
  statement: スケジュールの提出または日程の確定の画面で操作権限の確認に失敗した場合、セッションの詳細へ移らず、権限を確認できなかった旨と再試行が表示される
```

## 8. 非機能要件

```criteria
- id: sessions.schedule.display.jst
  kind: constraint
  status: active
  statement: 提出画面と確定画面の日付・時刻と、カレンダーの日の区切りは、利用者の端末のタイムゾーンにかかわらず日本時間で表示する
```

```criteria
- id: sessions.schedule.a11y.not-color-only
  kind: constraint
  status: active
  statement: 確定画面のカレンダーの人数の段階と、全員がそろう帯は、色の違いに加えて文字（凡例と、読み上げに使う名前）でも区別できる
- id: sessions.schedule.a11y.keyboard
  kind: constraint
  status: active
  statement: 提出画面と確定画面の操作（日の選択、時間帯の追加と削除、ほかの人の時間帯とおすすめ候補の選択、ドロワーの開閉、保存と確定）は、キーボードだけでできる。ドロワーを開くとフォーカスが中に移り、閉じると開いたボタンに戻る
- id: sessions.schedule.a11y.status-announced
  kind: constraint
  status: active
  statement: 保存・確定の成功と失敗の文言、入力のエラーは、表示されるとスクリーンリーダーに読み上げられる
```

## 9. 決定事項

```decisions
- id: sessions.decision.schedule-ready-reminder-managers
  status: accepted
  decision: 全員のスケジュールが揃ったことを知らせる Discord の DM は、日程を確定できる GM と作成者の両方に送る
  reason: 2026-12-26 にユーザーが、作成者と GM をそろえると決めた。GM だけに送っていたので、GM が決まっていないセッションでは誰にも届かなかった
- id: sessions.decision.schedule-ready-reminder-without-spectators
  status: accepted
  decision: 全員のスケジュールが揃ったことを知らせる Discord の DM は、観戦者を待たずに送る。観戦者が未提出でも、ほかの確定した参加者がそろえば届く
  reason: 観戦者がそろわなくてもセッションは開けるので、主催者は観戦者を待たずに日程を決められる。要件の文は観戦者も含めて数えていて実際の動きと違ったので、2026-12-28 にユーザーが、動きではなく要件の文を直すと決めた
  rejected:
    - 観戦者の提出も待つ: 観戦者が1人出さないだけで主催者に知らせが届かず、日程を決めるのが遅れる
- id: sessions.decision.schedule-dm-spectators
  status: accepted
  decision: スケジュールの提出を促す Discord の DM（初回の調整と再調整）と、開始を知らせる DM（前日と1時間前）は、観戦者にも送る
  reason: 観戦者もスケジュールを出し、当日に見に来るので、届かないのはおかしい（2026-12-28 にユーザーが決めた）。それまでは Bot が観戦者を外していた
- id: sessions.decision.schedule-dm-embed
  status: accepted
  decision: Discord の DM は、本文1行と Embed とリンクのボタンで作る
  reason: 日時や提出状況を項目ごとに見分けられ、次にすることがボタンで分かる。本文を残すと、スマホの通知だけでもどのセッションの何の知らせかが分かる（2026-12-31 にユーザーが承認）
  rejected:
    - Components V2 で組み立てる: 本文と Embed を一緒に使えなくなる。項目を並べるだけなら Embed で足りる
- id: sessions.decision.schedule-time-blocks
  status: accepted
  decision: スケジュールと日程は、日をまたいでよい開始と終了の時間帯で表し、30分単位で選ぶ
  reason: TRPG のセッションは夜から翌日の深夜まで続くことが多く、日ごとのコマ割りでは表せない。30分単位なら選択肢が多すぎず、開催の時刻として十分に細かい
  rejected:
    - 日ごとに○△✕で答える: 何時から何時まで空いているかが分からず、主催者が個別に聞き直すことになる
    - 15分単位: 選ぶ手間が増える割に、開催の時刻として細かさが要らない
- id: sessions.decision.schedule-free-time-not-candidates
  status: accepted
  decision: 主催者が候補の日時を出して参加者が○△✕で答える方式ではなく、参加者が空いている時間を出し、アプリがそろう時間を探す方式にする。候補へのコメントと、回答の即時反映はやめる
  reason: 候補を先に出すと、候補に無い時間でそろう可能性を見落とす。空いている時間を集めれば、全員がそろう時間をアプリが探せる
  rejected:
    - 候補と○△✕の回答（旧資料の 4.3）: 候補の外にある時間を拾えず、候補を出す主催者の手間も大きい
- id: sessions.decision.schedule-submit-replace
  status: accepted
  decision: スケジュールの保存は、その人のスケジュールを送った時間帯で全部置き換える。時間帯を1件ずつ保存しない
  reason: 画面で追加と削除を重ねてから一度に保存する操作に合い、途中まで保存された状態が残らない
- id: sessions.decision.schedule-confirm-multiple
  status: accepted
  decision: 日程は複数の時間帯をまとめて確定でき、確定し直すと全部置き換える。準備中の間は何度でも確定し直せる
  reason: 1回で最低プレイ時間に届かないシナリオを、2〜4回に分けて遊ぶことがあるため
- id: sessions.decision.schedule-confirm-in-preparation
  status: accepted
  decision: 日程を確定できるのは準備中のセッションだけにする。日程が確定したら、再調整を始めるまでスケジュールの提出は受け付けない
  reason: 参加者がそろってから日程を決める流れにする。確定後に集め直す流れ（リスケ）は、通知や参加者への案内を含めて planned として書き、#22 で設計する
- id: sessions.decision.schedule-applicant-submit
  status: accepted
  decision: 参加を申請中の人も、承認される前にスケジュールを提出できるようにする（planned）。それまでは、提出できるのは確定した参加者と主催者だけ
  reason: 主催者が、スケジュールの合う人を見て承認を決められるようにするため
  rejected:
    - 申請の送信と同時にスケジュールを答える（旧資料の 4.2）: 申請の画面が重くなる。提出の画面を申請中の人にも開く方が、確定した参加者と同じ操作で済む
- id: sessions.decision.schedule-deadline
  status: accepted
  decision: 主催者は提出の期限を設定でき、未提出の人にはリマインダーの通知を送る（planned）
  reason: 提出が集まらないと日程を決められず、主催者が個別に催促する手間がかかる
- id: sessions.decision.schedule-spectator-group
  status: accepted
  decision: おすすめ候補は、観戦者を含む全員がそろう候補と、観戦者を除けばそろう候補に分けて並べる
  reason: 観戦者がそろわなくてもセッションは開ける。観戦者の都合だけで候補が消えないようにしつつ、全員がそろう候補を先に見せる
- id: sessions.decision.schedule-free-add
  status: accepted
  decision: 確定画面では、おすすめ候補に加えて、主催者が好きな時間帯を「日程を追加」から足せる
  reason: スケジュールの提出がそろう前や、アプリの外で話がついた日程でも確定できるようにする
  rejected:
    - おすすめ候補からだけ選ぶ（計画書の判断）: 提出が足りないと確定できず、主催者が困る
- id: sessions.decision.schedule-past-dates
  status: accepted
  decision: 開始が今より前の時間帯は、画面で選べないだけでなく、サーバーでも受け付けない
  reason: 過ぎた時間はスケジュールにも日程にもならない。画面を通らない呼び出しで過去の時間帯が入ると、おすすめ候補と開催日時が過去を指してしまう
  rejected:
    - 画面で選べないだけにし、サーバーは受け付ける（計画書の判断）: 過去の時間帯が保存される経路が残る
- id: sessions.decision.schedule-past-kept
  status: accepted
  decision: 既に保存されている時間帯は、過ぎたあとも保存し直すときに残してよい。拒否するのは、過ぎた時間帯を新しく加えるときだけ
  reason: 何日かに分けて遊ぶセッションでは、1日目が過ぎたあとに2日目以降だけを直すことがある。過ぎた分も拒否すると、残りの日程を直せなくなる
  rejected:
    - 過ぎた時間帯が1つでもあれば拒否する: 遊び終えた日程を消さないと、残りの日程を直せない
- id: sessions.decision.schedule-jst
  status: accepted
  decision: 日付と時刻の表示、日の区切り、「同日で完結」の判定は、すべて日本時間で行う
  reason: ほかの画面と同じく日本時間に揃え、端末のタイムゾーンが違う参加者の間で日付がずれないようにする
- id: sessions.decision.schedule-min-playtime-unset
  status: accepted
  decision: シナリオに最低プレイ時間が無いときは、達成とも不足とも扱わず「最低時間未設定」と表示する。おすすめ候補の理由に「最低プレイ時間を満たす」を出さない
  reason: 未設定を達成扱いにすると、主催者が時間を確かめたと誤解する
  rejected:
    - 常に達成扱いにする（計画書の判断）: 実際には確かめていない時間を満たしたように見せてしまう
- id: sessions.decision.schedule-short-allowed
  status: accepted
  decision: 選んだ日程の合計が最低プレイ時間に足りなくても確定できる。足りないことはバッジで示すだけにする
  reason: 最低プレイ時間は目安で、短く遊ぶかどうかは主催者が決める
- id: sessions.decision.schedule-withdrawn-kept
  status: accepted
  decision: 辞退した人のスケジュールは消さずに残し、集計とおすすめ候補からだけ外す。画面では一番下にまとめて淡く表示する。申請中の提出（planned）が入ったら、承認されなかった人のスケジュールも同じに扱う
  reason: 参加に戻ったときに出し直さずに済む。消すと戻せない。画面に出しておくと、主催者が参加に戻す判断の材料になる。淡い表示と文字の添え書きで、集計に入っていないことが分かる
- id: sessions.decision.schedule-conflict-reject
  status: accepted
  decision: 画面を開いてから保存するまでの間に、ほかの画面で同じ日程やスケジュールが保存されていたら、後の操作を競合として止め、開き直すよう促す。画面を開いたときの最後の保存日時を送り、いまの保存日時と違えば競合とする。保存日時を送らない呼び出しは確かめない（この引数を知らない版のアプリが、DB への適用からデプロイまでの間も保存できるようにする）。スケジュールが1件も無いときに開き、その間に別の画面が保存してからすべて消していたときは、開いたときと同じ空の状態なので競合としない
  reason: 作成者と GM が別々に確定すると、片方の判断が黙って消える。止めて知らせれば、確かめてから確定し直せる
  rejected:
    - 後から保存した内容を残す（計画書の判断）: 先に保存した人が気づかないまま、内容が上書きされる
- id: sessions.decision.schedule-leave-guard
  status: accepted
  decision: 提出画面と確定画面で、保存していない変更があるまま離れようとすると確認を出す。アプリの中の移動と、ブラウザーの戻る・進むでは「保存していない変更があります」の確認を出し、「変更を捨てて移動」で離れる。タブを閉じる・再読み込み・別のサイトへの移動では、ブラウザーの標準の確認を出す（文言は変えられない）。戻る・進むは、Navigation API に対応したブラウザーだけで止める
  reason: 時間帯を何件も選んだあとに誤って離れると、選び直す手間が大きい
  rejected:
    - 確認を出さず「未保存の変更があります」の表示だけにする: 表示に気づかずに離れると、入力が黙って消える
- id: sessions.decision.schedule-reschedule-phase
  status: accepted
  decision: 再調整は、募集中・準備中・進行中のどこからでも始められる。進行中から始めると準備中に戻す
  reason: 2026-12-25 に「準備中だけ」と決めたが、開始時刻を過ぎると自動で進行中になるため、当日に流れたセッションを延期できなかった（Issue 387）。募集中でも、日程を決めて作ったセッションの日が合わなくなることがある
  rejected:
    - 準備中だけにする: 当日に流れたセッションは、取り消して作り直すしかない
    - 進行中のまま日程だけを変える: 参加者がスケジュールを出し直せない
- id: sessions.decision.schedule-reschedule-clears
  status: accepted
  decision: 再調整を始めたら、確定した日程だけを消し、参加者が前に提出したスケジュールは残す。何日かに分けて遊ぶセッションのために、開始時刻を過ぎた日程だけは、主催者が選べば遊んだ日程として残せる。はじめはどれも選ばない。決め直したあとの「日程が決まりました」の通知とタイムラインには、遊んだ日ではなく、新しく決まった日程を出す
  reason: 前の日程が残ると、カレンダー・リマインダー・自動の進行が、流れた日程で動く（2026-12-25 にユーザーが決めた）。遊んだ日まで消すと、履歴のプレイ時間が合わなくなる
  rejected:
    - 過ぎた日程を自動で残す: 流れた当日の日程が、遊んだ日として履歴に残る
- id: sessions.decision.schedule-reschedule-reason
  status: accepted
  decision: 再調整のメッセージは任意で、参加者への通知の2行目に出す
  reason: 2026-12-25 にユーザーが決めた。通知を開くだけで事情が分かる
- id: sessions.decision.schedule-error-message
  status: accepted
  decision: 提出と確定の失敗は、利用者が対処できる理由（入力の誤り・権限・セッションの状態）はその文言を、DB の読み書きの失敗は固定の文言を出す
  reason: DB や内部のエラー文は利用者が読んでも対処できず、内部の情報を見せることにもなる。フィードバックの方針（feedback.decision.error-message-policy）と揃える
- id: sessions.decision.schedule-db-guards
  status: accepted
  decision: 誰が・どの状態のセッションで提出・確定できるかは DB でも守る。時間帯の重なり・件数の上限・過ぎた時間帯は、提出と確定の操作（サーバー）で守る
  reason: 権限と状態は、画面を通らない書き込みでも崩れると他人の予定を壊す。重なり・件数・過ぎた時間帯は、崩れても本人の提出か自分が主催するセッションの表示が乱れるだけで、DB に複雑な検査を足す手間に見合わない
- id: sessions.decision.schedule-confirm-single-call
  status: accepted
  decision: 日程の確定では、権限と状態を保存の前に読まず、保存する DB の関数の拒否から理由を選んで出す。過ぎた時間帯を含むときだけ、保存済みの日程を先に読み、断る場合は権限と状態の理由を優先する。状態を読めなかったときの専用の文言はやめ、保存できなかったときの文言にまとめる
  reason: DB の関数が同じことを確かめているので、先に読むと待ち時間が延びるだけになる。状態を読めないことと保存できないことは、どちらももう一度操作するしかなく、分けて伝えても利用者の対処は変わらない
  rejected:
    - 先に読む問い合わせを並行にする: 待ち時間は減るが、同じ確認が2か所に残る
- id: sessions.decision.schedule-ui-over-text
  status: accepted
  decision: 候補が無いときは提出した人数を、再調整中は札を、遊ばなかった日程は取り消し線と札を出し、説明文を置かない
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。何が足りないか、何が消えるかを、その場の表示で示す
```

## 10. 未決定事項

なし
