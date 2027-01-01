# セッションへの参加（申請・承認・辞退） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: session-flow（6a40b053）、applications-mock-redesign（da31e1b6）、dialogs-mock-redesign（800056d8）、session-member-changes（0038a83d）

## 1. 目的

募集中のセッションに、プレイヤーや観戦者として加わりたい人が申請し、主催者（作成者と GM）が相手を見て承認・拒否できるようにする。参加が決まったあとに都合が悪くなった人は、理由を添えて辞退できる。申請・承認・辞退の出来事は、通知で相手に知らせる（通知の約束は [requirements-notifications.md](requirements-notifications.md)）。

## 2. 利用者と権限

「主催者」はセッションの作成者と GM を指す（GM の枠で参加が確定している人は、2人以上いても全員が GM）。GM に外された作成者は、GM がいる間は主催者に含めない（5.5）。作成者と GM は別の利用者でありうる。セッション詳細を見られる利用者（閲覧の権限）は [requirements-sessions.md](requirements-sessions.md) の ## 2 に従う。表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | 募集中のセッションの詳細を見る | 申請する、参加申請の管理画面を開く |
| ログイン済み（参加していない） | 募集中のセッションに申請する | 他人の名義で申請する |
| 申請中の本人 | 自分の申請を取り消す | 自分の申請を承認する |
| 確定した参加者 | 辞退する | 他人を辞退させる |
| 主催者 | 申請を承認・拒否する、参加申請の管理画面を開く、確定した参加者を外す、参加者を直接加える | 自分を外す（辞退する） |

```criteria
- id: sessions.participation.access.guest-apply-prompts-login
  kind: behavior
  status: active
  statement: 未ログインの利用者が募集中のセッション詳細で「参加申請」を押すと、ログインを促す案内が開き、ログイン後に同じセッション詳細へ戻る導線が示される
- id: sessions.participation.access.apply-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで参加申請の操作を実行すると「ログインが必要です」のエラーを返し、申請は記録されない
- id: sessions.participation.access.apply-self-only
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、他の利用者の名義で申請を作ろうとすると拒否され、申請は記録されない
- id: sessions.participation.access.cancel-own-only
  kind: authorization
  status: active
  statement: 申請者本人でない利用者が、他人の申請中の申請を取り消そうとすると拒否され、その申請は申請中のまま残る
- id: sessions.participation.access.review-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもない利用者（申請者本人を含む）が申請の承認を実行すると拒否され、申請は申請中のまま残り、席の数は変わらない
- id: sessions.participation.access.reject-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもない利用者が申請の拒否を実行すると、1件ずつでもまとめてでも拒否され、申請は申請中のまま残る
  conditions:
    - id: single
      expectation: 申請を1件ずつ拒否しようとすると断られ、申請は申請中のまま残る
    - id: bulk
      expectation: 申請をまとめて拒否しようとすると断られ、申請は申請中のまま残る
- id: sessions.participation.access.self-confirm-rejected
  kind: authorization
  status: active
  statement: 利用者が DB を直接呼んで、主催者の承認なしに自分の参加を確定にしようとすると拒否され、参加は変わらない
  conditions:
    - id: pending
      expectation: 自分の申請を確定に変えようとすると拒否され、申請は申請中のまま残る
    - id: withdrawn
      expectation: 自分の辞退した参加を確定に戻そうとすると拒否され、参加は辞退済みのまま残る
    - id: insert
      expectation: 申請せずに、確定した参加を自分で作ろうとすると拒否され、参加は作られない
- id: sessions.participation.access.withdraw-own-only
  kind: authorization
  status: active
  statement: 主催者でも本人でもない利用者が、確定した参加者を辞退させようとすると拒否され、その人の参加は確定のまま残る
- id: sessions.participation.access.remove-manager-only
  kind: authorization
  status: active
  statement: 作成者でも GM でもない利用者が、確定した参加者を外す操作を実行すると「この操作を行う権限がありません」のエラーになり、その人の参加は確定のまま残る
- id: sessions.participation.access.remove-creator-denied
  kind: authorization
  status: retired
  statement: 作成者でない GM が、参加しているセッションの作成者を外そうとすると、DB を直接呼んだ場合も拒否され、作成者の参加は確定のまま残る
- id: sessions.participation.access.remove-self-denied
  kind: authorization
  status: active
  statement: 主催者が自分を参加者から外そうとすると、DB を直接呼んだ場合も拒否され、自分の参加は確定のまま残る
- id: sessions.participation.access.removed-creator-denied
  kind: authorization
  status: active
  statement: GM のいるセッションで、GM に参加者から外された作成者が、セッションの編集・申請の承認・参加者を外す操作・日程の確定をすると、DB を直接呼んだ場合も拒否され、GMメモ・リンク・申請中の参加も読み出せない
- id: sessions.participation.access.co-keeper-manages
  kind: authorization
  status: active
  statement: GM の枠で参加が確定している人は、同じセッションの2人目以降の GM でも、最初の GM と同じく、セッションの編集・申請の承認・参加者を外す操作・日程の確定ができ、GMメモを読み出せる
- id: sessions.participation.access.add-manager-only
  kind: authorization
  status: active
  statement: 主催者でない利用者が、参加者を直接加える操作を実行すると「この操作を行う権限がありません」のエラーになり、参加者は増えない
- id: sessions.participation.access.member-controls-manager-only
  kind: behavior
  status: active
  statement: セッション詳細の参加者の欄にある「参加者を追加」と、参加者のカードの「参加者から外す」は、主催者に表示され、ほかの利用者には表示されない
- id: sessions.participation.access.private-fields-db
  kind: authorization
  status: active
  statement: 申請の一言メッセージと辞退の理由は、どの経路で読み出しても主催者とその申請者本人にだけ値が返り、ほかの利用者と未ログインの利用者には返らない
- id: sessions.participation.access.pending-rows-db
  kind: authorization
  status: active
  statement: 申請中の参加は、どの経路で読み出しても主催者とその申請者本人にだけ返り、ほかの利用者と未ログインの利用者には返らない
- id: sessions.participation.access.unapproved-withdrawal-db
  kind: authorization
  status: active
  statement: 承認される前に申請者が取り下げて辞退済みになった参加は、前に確定していた人が申請し直した分も含めて、どの経路で読み出しても主催者とその申請者本人にだけ返り、ほかの利用者と未ログインの利用者には返らない
- id: sessions.participation.access.applications-page-login
  kind: behavior
  status: active
  statement: 未ログインの利用者が参加申請の管理画面を開くと、申請の一覧を取得せずに、ログインが必要なことを示す案内が表示される
- id: sessions.participation.access.applications-page-manager-only
  kind: behavior
  status: active
  statement: 作成者でも GM でもないログイン済みの利用者が参加申請の管理画面を開くと、そのセッションの詳細に移る
- id: sessions.participation.access.applications-link-manager-only
  kind: behavior
  status: active
  statement: セッション詳細の参加者の欄にある「申請管理」の入口は、主催者にだけ表示される
- id: sessions.participation.access.replaced-keeper-approve-denied
  kind: authorization
  status: active
  statement: GM が置き換わったあと、作成者でない前の GM が申請を承認すると「この操作を行う権限がありません」のエラーになり、申請は申請中のまま残る
- id: sessions.participation.access.replaced-keeper-reject-denied
  kind: authorization
  status: active
  statement: GM が置き換わったあと、作成者でない前の GM が申請を拒否すると「この操作を行う権限がありません」のエラーになり、申請は申請中のまま残る
```

## 3. 範囲

### 対象

- セッション詳細からの参加申請・申請の取り消し・辞退
- 参加申請の管理画面（`/sessions/[id]/applications`）での承認・拒否・絞り込み・並び替え・検索
- 主催者が、確定した参加者を外す操作と、作ったあとのセッションに参加者を直接加える操作
- 申請・承認・辞退・外す・加える操作によるプレイヤーの席の増減

### 範囲外

- 申請・承認・辞退・中止の通知（[requirements-notifications.md](requirements-notifications.md) の 5.3・6）
- 募集の一覧と募集詳細からの申請（募集の要件定義書。担当は別）
- セッション作成時に参加者を指定する操作（セッション作成の要件定義書）
- 日程調整とスケジュールの提出（[requirements-sessions-schedule.md](requirements-sessions-schedule.md)）。辞退した人と交代で外れた前の GM のスケジュールの扱いも、[requirements-sessions-schedule.md](requirements-sessions-schedule.md)の `sessions.schedule.withdrawn-kept`
- PC（HO）番号の割り当て（[requirements-sessions-pc-numbers.md](requirements-sessions-pc-numbers.md)）

参加の枠は GM・プレイヤー・観戦者、参加の状態は申請中・確定・辞退済みの3つ。拒否された申請は記録に残らない（`sessions.participation.rule.reject-allows-reapply`）。

## 4. 利用者の流れ

参加したい人:

1. 募集中のセッション詳細で「参加申請」を押す
2. 参加の枠（プレイヤー・観戦者など）を選び、任意で一言メッセージを書いて「申請を送る」を押す
3. 操作カードが「承認待ち」に変わる
   - 気が変わったら「申請取り消し」で取り消す
4. 承認されると、参加者の欄に自分が出る
5. 都合が悪くなったら、開催の当日でも「辞退する」を押し、理由を書いて辞退する

主催者:

1. 申請の通知、またはセッション詳細の「申請管理」から、参加申請の管理画面を開く
2. 承認待ちの申請を、一言メッセージと申請者のページを見て、承認するか拒否する
   - プレイヤーの席が埋まっていれば、プレイヤーの申請は承認できない
   - GM の枠の申請を承認すると、その人がセッションの GM になる。GM が決まったあとに残った GM の申請も、入れ替わることの警告を確かめたうえで承認でき、承認すると GM が置き換わる
3. 募集を締め切ったあとも残った承認待ちの申請は、準備中のうちに承認・拒否する。まとめて断るときは、理由を添えて一括で拒否する
4. 連絡が取れないなど、続けて参加できない人がいたら、参加者の欄からその人を外す
5. 欠員が出たら、知り合いを「参加者を追加」で直接加えるか、セッション詳細で募集を再開して申請を待つ（再開の約束は [requirements-sessions-detail.md](requirements-sessions-detail.md) の 5.7）

## 5. 機能要件

### 5.1 参加申請

```criteria
- id: sessions.participation.apply.entry
  kind: behavior
  status: active
  statement: 募集中のセッションの詳細では、そのセッションに参加も申請もしていない利用者に「参加申請」のボタンが表示される
- id: sessions.participation.apply.entry-not-recruiting
  kind: behavior
  status: active
  statement: 募集中でないセッションの詳細には、「参加申請」のボタンが表示されない
- id: sessions.participation.apply.seats-left
  kind: behavior
  status: active
  statement: 参加上限のある募集中のセッションでは、参加していない利用者の操作カードに、残りの席が「あと〜人募集中」、残りが無ければ「満席」と表示される
- id: sessions.participation.apply.type-with-keeper
  kind: behavior
  status: active
  statement: GM が決まっているセッションの参加申請のダイアログでは、参加の枠としてプレイヤーと観戦者だけを選べる
- id: sessions.participation.apply.type-without-keeper
  kind: behavior
  status: active
  statement: GM が決まっていないセッションの参加申請のダイアログでは、参加の枠として GM・プレイヤー・観戦者を選べる
- id: sessions.participation.apply.dialog-summary
  kind: behavior
  status: active
  statement: 参加申請のダイアログには、セッションのシナリオ名（決まっているとき）・参加者の人数・日程が表示される
- id: sessions.participation.apply.submit
  kind: behavior
  status: active
  statement: 参加申請のダイアログで枠を選んで「申請を送る」を押すと、ダイアログが閉じ、操作カードが「承認待ち」の表示に変わる
- id: sessions.participation.apply.persists
  kind: behavior
  status: active
  statement: 申請したあとにセッション詳細を再読み込みしても、操作カードは「承認待ち」の表示のまま
- id: sessions.participation.apply.appears-for-manager
  kind: behavior
  status: active
  statement: 利用者が申請すると、主催者が開いた参加申請の管理画面の「承認待ち」に、その申請が選んだ枠と一言メッセージとともに表示される
- id: sessions.participation.apply.reapply-after-withdraw
  kind: behavior
  status: active
  statement: 辞退した利用者は、そのセッションが募集中で、自分が読み出せるセッションなら、もう一度参加申請できる
```

### 5.2 申請の取り消し

```criteria
- id: sessions.participation.cancel.entry
  kind: behavior
  status: active
  statement: 申請中の本人には、セッション詳細の操作カードに「申請取り消し」のボタンが表示される
- id: sessions.participation.cancel.confirm
  kind: behavior
  status: active
  statement: 「申請取り消し」を押すと確認のダイアログが開き、「申請を取り消す」を押すと申請が取り消され、操作カードが申請前の表示に戻る
- id: sessions.participation.cancel.persists
  kind: behavior
  status: active
  statement: 申請を取り消したあとに再読み込みしても、申請は残っておらず、主催者の参加申請の管理画面にも表示されない
```

### 5.3 承認と拒否（参加申請の管理画面）

```criteria
- id: sessions.participation.review.default-view
  kind: behavior
  status: active
  statement: 参加申請の管理画面を開くと、承認待ちの申請だけが、申請日時の新しい順に並び、件数が表示される
- id: sessions.participation.review.card
  kind: behavior
  status: active
  statement: 参加申請の管理画面の申請のカードには、申請者の表示名（申請者のページへのリンク）・申請日時・選んだ枠・一言メッセージ（あれば）が表示される
- id: sessions.participation.review.filter-status
  kind: behavior
  status: active
  statement: 状態の絞り込みで「すべて」「承認待ち」「承認済み」を選ぶと、その状態の申請だけが表示され、選んだ状態が URL に反映される
- id: sessions.participation.review.search-name
  kind: behavior
  status: active
  statement: 申請者名の検索欄に文字を入れると、ユーザー名か表示名にその文字を含む申請だけが表示される
- id: sessions.participation.review.sort-newest
  kind: behavior
  status: active
  statement: 並び替えで「新しい順」を選ぶと、申請日時の新しい順に並ぶ
- id: sessions.participation.review.sort-oldest
  kind: behavior
  status: active
  statement: 並び替えで「古い順」を選ぶと、申請日時の古い順に並ぶ
- id: sessions.participation.review.sort-name
  kind: behavior
  status: active
  statement: 並び替えで「名前順」を選ぶと、表示名の五十音順に並ぶ
- id: sessions.participation.review.seat-meter
  kind: behavior
  status: active
  statement: 参加申請の管理画面には、プレイヤーの席の使用数と上限、承認済みの観戦者の人数が表示される
- id: sessions.participation.review.approve
  kind: behavior
  status: active
  statement: 主催者が承認待ちの申請の「承認する」を押すと、サーバーの応答を待たずにその申請が承認済みになり、承認待ちの件数と席の使用数が変わる
- id: sessions.participation.review.approve-persists
  kind: behavior
  status: active
  statement: 申請を承認したあとに、申請者がセッション詳細を開くと、参加者の欄に申請者が表示される
- id: sessions.participation.review.reject-confirm
  kind: behavior
  status: active
  statement: 主催者が「拒否する」を押すと、「〜さんの申請を拒否しますか？」の確認ダイアログが開き、「キャンセル」を押すと申請は承認待ちのまま残る
- id: sessions.participation.review.reject
  kind: behavior
  status: active
  statement: 確認ダイアログで「拒否する」を押すと、サーバーの応答を待たずにその申請が一覧と件数から消える
- id: sessions.participation.review.done-notice
  kind: behavior
  status: active
  statement: 承認または拒否が成功すると、「〜さんの申請を承認しました」または「〜さんの申請を拒否しました」が画面に表示され、フォーカスが一覧の見出しに移る
- id: sessions.participation.review.seat-full
  kind: behavior
  status: active
  statement: プレイヤーの席が上限まで埋まると、プレイヤーの申請の「承認する」が押せない状態になり、「プレイヤーの席が埋まっています」が添えて表示される。観戦者の申請は承認できる
- id: sessions.participation.review.empty
  kind: behavior
  status: retired
  statement: 選んだ状態に申請が無いときは「この状態の申請はありません」、検索に一致する申請が無いときは「検索条件に一致する申請はありません」が表示される
- id: sessions.participation.review.empty-by-status
  kind: behavior
  status: active
  statement: 選んだ状態に申請が無いときは状態に応じて「承認待ちの申請はありません」「承認済みの申請はありません」「申請はありません」、検索に一致する申請が無いときは「検索条件に一致する申請はありません」が表示される
- id: sessions.participation.review.bulk-reject
  kind: behavior
  status: active
  statement: 準備中か進行中のセッションの参加申請の管理画面で、主催者が承認待ちの申請をまとめて拒否する操作を選び、確認で理由を書いて実行すると、絞り込みや検索の条件にかかわらず、承認待ちの申請がすべて一覧と件数から消える
- id: sessions.participation.review.bulk-reject-confirm
  kind: behavior
  status: active
  statement: 主催者が承認待ちの申請をまとめて拒否する操作を選ぶと、「承認待ち N 件をすべて拒否しますか？」と理由の欄を示す確認が開き、「キャンセル」を押すと確認が閉じて申請は承認待ちのまま残る
- id: sessions.participation.review.bulk-reject-done
  kind: behavior
  status: active
  statement: 一括拒否が成功すると、「N 件の申請を拒否しました」が画面に表示され、フォーカスが一覧の見出しに移る
- id: sessions.participation.review.keeper-replace-warning
  kind: behavior
  status: active
  statement: GM が決まっているセッションで、主催者が GM の枠の申請の「承認する」を押すと、今の GM の名前と申請者の名前を並べて GM が入れ替わることを示す確認が開く
- id: sessions.participation.review.keeper-replace-cancel
  kind: behavior
  status: active
  statement: GM が入れ替わることを示す確認で「キャンセル」を押すと、確認が閉じ、その申請は承認待ちのまま残り、GM は変わらない
- id: sessions.participation.review.bulk-reject-recruiting-hidden
  kind: behavior
  status: active
  statement: 募集中のセッションの参加申請の管理画面には、承認待ちの申請をまとめて拒否する操作が表示されない
- id: sessions.participation.review.ended-hidden
  kind: behavior
  status: active
  statement: 完了か中止のセッションの参加申請の管理画面には、申請の「承認する」「拒否する」と一括拒否の操作が表示されない
- id: sessions.participation.review.in-progress-shown
  kind: behavior
  status: active
  statement: 進行中のセッションの参加申請の管理画面では、承認待ちの申請のカードに「承認する」「拒否する」が表示される
- id: sessions.participation.review.bulk-reject-in-progress-shown
  kind: behavior
  status: active
  statement: 承認待ちの申請がある進行中のセッションの参加申請の管理画面には、承認待ちの申請をまとめて拒否する操作が表示される
```

### 5.4 辞退

辞退できるのは、完了・中止でないセッションの参加者（`sessions.participation.rule.withdraw-not-ended`）。開催の当日（進行中）でも辞退できる。申請中の人の画面には、辞退ではなく申請の取り消しを出す（5.2）。

```criteria
- id: sessions.participation.withdraw.entry
  kind: behavior
  status: active
  statement: 募集中・準備中・進行中のセッションの詳細では、確定した参加者の操作カードに「辞退する」が表示される
- id: sessions.participation.withdraw.confirm
  kind: behavior
  status: active
  statement: 確定した参加者が「辞退する」を押すと、辞退の理由を入力するダイアログが開き、理由を書いて「辞退する」を押すと、ダイアログが閉じて参加者の欄から本人が外れる
- id: sessions.participation.withdraw.keeper-warning
  kind: behavior
  status: active
  statement: 1人だけの GM が「辞退する」を押すと、辞退のダイアログに「GM がいなくなります」が表示される
- id: sessions.participation.withdraw.keeper-entry
  kind: behavior
  status: active
  statement: 確定した参加者として登録されている GM が、募集中・準備中・進行中のセッションの詳細で「セッションの操作」を開くと「辞退する」が表示され、参加していない作成者には表示されない
- id: sessions.participation.withdraw.creator-entry
  kind: behavior
  status: active
  statement: プレイヤーか観戦者の枠で参加が確定している作成者が、募集中・準備中・進行中のセッションの詳細で「セッションの操作」を開くと「辞退する」が表示される
- id: sessions.participation.withdraw.creator-note
  kind: behavior
  status: active
  statement: 参加が確定している作成者が「辞退する」を押すと、辞退のダイアログに「辞退しても、作成者としてセッションの管理を続けられます。」が表示される
- id: sessions.participation.withdraw.persists
  kind: behavior
  status: active
  statement: 辞退したあとに主催者がセッション詳細を開いても、参加者の欄に辞退した人は表示されない
```

### 5.5 参加者を外す

外せるのは、完了・中止でないセッションの確定した参加者。外された人への通知は [requirements-notifications.md](requirements-notifications.md) の `notifications.create.participant-removed`。

```criteria
- id: sessions.participation.remove.entry
  kind: behavior
  status: retired
  statement: 募集中・準備中・進行中のセッションの詳細では、主催者に、自分と作成者を除く確定した参加者のカードのメニューに「参加者から外す」が表示される
- id: sessions.participation.remove.entry-others
  kind: behavior
  status: active
  statement: 募集中・準備中・進行中のセッションの詳細では、主催者に、作成者を含む、自分以外の確定した参加者のカードのメニューに「参加者から外す」が表示される
- id: sessions.participation.remove.confirm
  kind: behavior
  status: active
  statement: 「参加者から外す」を押すと、任意の「〜さんへのメッセージ」の欄と、「本人に通知されます」の表示がある「〜さんを参加者から外す」のダイアログが開き、フォーカスはメッセージの欄にあり、「キャンセル」を押すとその人は参加者の欄に残る
- id: sessions.participation.remove.done
  kind: behavior
  status: active
  statement: 確認で「外す」を押して成功すると、確認が閉じ、その人が参加者の欄と人数から消え、「〜さんを参加者から外しました」が表示される
- id: sessions.participation.remove.persists
  kind: behavior
  status: active
  statement: 参加者を外したあとに再読み込みしても、外した人は参加者の欄に表示されない
- id: sessions.participation.remove.keeper-warning
  kind: behavior
  status: retired
  statement: 作成者が GM を外そうとすると、確認に「GMがいなくなります」が表示される
- id: sessions.participation.remove.last-keeper-warning
  kind: behavior
  status: active
  statement: 1人だけの GM を外そうとすると、確認に「GMがいなくなります」が表示され、ほかにも GM がいるときは表示されない
- id: sessions.participation.remove.creator-note
  kind: behavior
  status: active
  statement: 作成者を外そうとすると、確認に「{名前}さんは、GMがいる間はセッションの管理もできなくなります」が表示される
```

### 5.6 参加者を直接加える

申請を待たずに、主催者が利用者を選んで確定した参加者にする。セッションの作成時に参加者を指定するのと同じ扱いで、加えられた人には通知が届く（`notifications.create.participant-added`）。都合が合わなければ、本人が辞退する。

```criteria
- id: sessions.participation.add.entry
  kind: behavior
  status: active
  statement: 募集中・準備中・進行中のセッションの詳細では、主催者に、参加者の欄に「参加者を追加」が表示される
- id: sessions.participation.add.search
  kind: behavior
  status: active
  statement: 「参加者を追加」のダイアログで、ユーザーIDか表示名の一部を2文字以上入れると、一致する利用者が候補に並ぶ
- id: sessions.participation.add.search-empty
  kind: behavior
  status: active
  statement: 「参加者を追加」のダイアログで、入れた文字に一致する利用者がいないと「一致する利用者がいません」が表示される
- id: sessions.participation.add.search-status
  kind: behavior
  status: active
  statement: 「参加者を追加」の候補のうち、確定した参加者には「参加中」、申請中の利用者には「申請中」が添えられ、どちらも選べない
- id: sessions.participation.add.role
  kind: behavior
  status: active
  statement: 候補から利用者を選ぶと、参加の枠としてプレイヤーと観戦者を選べ、GM が決まっていないセッションでは GM も選べる
- id: sessions.participation.add.done
  kind: behavior
  status: retired
  statement: 利用者と枠を選んで「追加する」を押して成功すると、ダイアログが閉じ、その人が参加者の欄に表示され、「〜さんを参加者に追加しました」が表示される
- id: sessions.participation.add.confirm-done
  kind: behavior
  status: active
  statement: 利用者と枠を選んで「参加を確定」を押して成功すると、ダイアログが閉じ、その人が参加者の欄に表示され、「〜さんを参加者に追加しました」が表示される
- id: sessions.participation.add.persists
  kind: behavior
  status: active
  statement: 参加者を追加したあとに追加された人がセッション詳細を開くと、確定した参加者として表示される
- id: sessions.participation.add.seat-full
  kind: behavior
  status: retired
  statement: プレイヤーの席が埋まっているときは、「参加者を追加」のダイアログでプレイヤーの枠を選べず、「プレイヤーの席が埋まっています。基本情報の参加上限数を増やすと追加できます」が表示される
- id: sessions.participation.add.full-badge
  kind: behavior
  status: active
  statement: プレイヤーの席が埋まっているときは、「参加者を追加」のダイアログでプレイヤーの枠を選べず、枠に「満席 4 / 4」のように確定した人数と上限が表示される
- id: sessions.participation.add.raise-max
  kind: behavior
  status: active
  statement: 席が埋まっているときの「参加者を追加」のダイアログで「参加上限を変更」を押すと、ダイアログが閉じ、基本情報の編集が開いて参加上限の人数にフォーカスが移る
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.participation.rule.one-per-user
  kind: invariant
  status: active
  statement: 同じ利用者が同じセッションに持つ参加（申請中・確定・辞退済み）は1件まで。申請中か確定の利用者がもう一度申請すると「すでに申請済みです」のエラーになり、参加は増えない
- id: sessions.participation.rule.apply-recruiting-only
  kind: invariant
  status: active
  statement: 募集中でないセッションへの参加申請は、サーバーが「このセッションは募集を終了しています」のエラーで受け付けない。辞退した人の申請し直しも、DB を直接呼んだ場合も受け付けず、申請は記録されない
- id: sessions.participation.rule.seat-limit
  kind: invariant
  status: active
  statement: 参加上限のあるセッションで、確定したプレイヤーの数は上限を超えない。残りの席が無いときにプレイヤーの申請を承認すると「残りのプレイヤー募集席がありません」のエラーになり、申請は申請中のまま残る
- id: sessions.participation.rule.seat-unlimited
  kind: invariant
  status: active
  statement: 参加上限が0（制限なし）のセッションでは、確定したプレイヤーの数にかかわらず、プレイヤーの申請を承認できる
- id: sessions.participation.rule.seat-concurrent
  kind: invariant
  status: active
  statement: 残りの席が1つのときに、2人のプレイヤーの申請を同時に承認しても、確定するのは1人だけで、もう1人の承認はエラーになる
- id: sessions.participation.rule.seat-only-player
  kind: invariant
  status: active
  statement: 観戦者と GM の承認では、プレイヤーの残りの席は減らない
- id: sessions.participation.rule.seat-returned
  kind: invariant
  status: active
  statement: 確定したプレイヤーが辞退すると、プレイヤーの残りの席が1つ戻る
- id: sessions.participation.rule.cancel-pending-only
  kind: invariant
  status: active
  statement: 確定した参加は申請の取り消しの操作では消せず、「承認済みの申請は取り消せません。辞退してください」のエラーになる。DB を直接呼んだ場合も、確定した参加は消えない
- id: sessions.participation.rule.bulk-reject-phase
  kind: invariant
  status: active
  statement: 承認待ちの申請の一括拒否は、準備中と進行中のセッションで受け付ける
- id: sessions.participation.rule.bulk-reject-phase-rejected
  kind: invariant
  status: active
  statement: 募集中・完了・中止のセッションでの一括拒否は、サーバーが「今の状態ではこの操作はできません」のエラーで受け付けず、申請は申請中のまま残る
- id: sessions.participation.rule.bulk-reject-atomic
  kind: invariant
  status: active
  statement: 一括拒否は、承認待ちの申請の拒否と断られた申請者への通知の作成が、すべて成功するか、すべて起きないかのどちらかになる
- id: sessions.participation.rule.keeper-approval
  kind: invariant
  status: active
  statement: GM の決まっていないセッションで GM の枠の申請を承認すると、その申請者がセッションの GM になり、主催者として扱われる
- id: sessions.participation.rule.keeper-approval-replaces
  kind: invariant
  status: active
  statement: GM の決まっているセッションで GM の枠の申請を承認すると、セッションの GM がその申請者に置き換わる
- id: sessions.participation.rule.keeper-replaced-leaves
  kind: invariant
  status: active
  statement: GM が置き換わると、前の GM が参加者として登録されていれば、その参加は辞退済みになる。GM の枠で参加しているほかの人の参加は変わらない
- id: sessions.participation.rule.keeper-replaced-creator-stays
  kind: invariant
  status: active
  statement: GM が置き換わっても、前の GM がセッションの作成者なら、主催者として扱われ続ける
- id: sessions.participation.rule.approve-seen-role
  kind: invariant
  status: active
  statement: 主催者が参加申請の管理画面を開いたあとに申請の枠が変わると、前の枠のままの画面からの承認は「申請の枠が変わっています。画面を読み込み直して確かめてください」のエラーで受け付けられず、申請は申請中のまま残る
- id: sessions.participation.rule.review-phase
  kind: invariant
  status: active
  statement: 申請の承認と拒否は、募集中・準備中・進行中のセッションで受け付ける
- id: sessions.participation.rule.review-phase-ended-rejected
  kind: invariant
  status: active
  statement: 完了か中止のセッションでの承認と拒否は、サーバーが「今の状態ではこの操作はできません」のエラーで受け付けない。DB を直接呼んだ場合も受け付けず、申請は申請中のまま残る
- id: sessions.participation.rule.pending-kept-on-close
  kind: invariant
  status: active
  statement: 募集を締め切って準備中になっても、承認待ちの申請は消えずに申請中のまま残る
- id: sessions.participation.rule.reject-not-recorded
  kind: invariant
  status: active
  statement: 拒否された申請は記録に残らず、そのセッションの申請と参加のどちらとしても読み出せない
- id: sessions.participation.rule.reject-allows-reapply
  kind: invariant
  status: active
  statement: 申請を拒否された利用者は、そのセッションが募集中で、自分が読み出せるセッションならもう一度申請できる
- id: sessions.participation.rule.withdraw-not-ended
  kind: invariant
  status: active
  statement: 申請中か確定の参加者は、完了・中止でないセッションならどのフェーズでも辞退でき、参加は辞退済みになる
- id: sessions.participation.rule.withdraw-ended-rejected
  kind: invariant
  status: active
  statement: 完了か中止のセッションでの辞退は「このセッションからは辞退できません」のエラーになる。DB を直接呼んだ場合も受け付けず、参加は変わらない
- id: sessions.participation.rule.keeper-withdraw-vacates
  kind: invariant
  status: active
  statement: 1人だけの GM が辞退すると、そのセッションの GM は空になり、GM の枠の申請を承認できる状態に戻る
- id: sessions.participation.rule.remove-leaves
  kind: invariant
  status: active
  statement: 主催者が確定した参加者を外すと、その参加は辞退済みになり、プレイヤーなら残りの席が1つ戻る
- id: sessions.participation.rule.remove-keeper-vacates
  kind: invariant
  status: active
  statement: 作成者が1人だけの GM を外すと、そのセッションの GM は空になり、作成者でない前の GM は主催者として扱われなくなる
- id: sessions.participation.rule.next-keeper
  kind: invariant
  status: active
  statement: セッションの GM が辞退するか外されたとき、ほかに GM の枠で参加が確定している人が残っていれば、その中で最も早く確定した人がセッションの GM になる
- id: sessions.participation.rule.remove-creator-by-keeper
  kind: invariant
  status: active
  statement: GM が、参加が確定している作成者を外すと、作成者の参加は辞退済みになり、作成者は主催者として扱われなくなって、参加申請などの主催者あての通知も届かなくなる
- id: sessions.participation.rule.remove-each-other
  kind: invariant
  status: active
  statement: GM と作成者が同時に互いを参加者から外すと、先に外した1人の操作だけが成功し、もう1人の操作は権限が無いとして拒否される
- id: sessions.participation.rule.removed-creator-withdrawal-notice
  kind: invariant
  status: active
  statement: GM に外された作成者がいるセッションで、1人だけの GM が辞退すると、主催者に戻った作成者に、参加者が辞退した通知が1件作られる
- id: sessions.participation.rule.removed-creator-returns-without-keeper
  kind: invariant
  status: active
  statement: GM に外された作成者は、そのセッションの GM が1人もいなくなると、主催者として扱われる
- id: sessions.participation.rule.removed-creator-returns-on-confirm
  kind: invariant
  status: active
  statement: GM に外された作成者は、参加が再び確定すると、主催者として扱われる
- id: sessions.participation.rule.creator-withdraw-keeps-management
  kind: invariant
  status: active
  statement: 参加が確定している作成者が自分で辞退しても、主催者として扱われ続ける
- id: sessions.participation.rule.remove-ended-rejected
  kind: invariant
  status: active
  statement: 完了か中止のセッションで参加者を外す操作は「今の状態ではこの操作はできません」のエラーになり、参加は変わらない
- id: sessions.participation.rule.remove-allows-reapply
  kind: invariant
  status: active
  statement: 外された利用者は、そのセッションが募集中で、自分が読み出せるセッションならもう一度申請できる
- id: sessions.participation.rule.add-confirmed
  kind: invariant
  status: active
  statement: 主催者が参加していない利用者を加えると、その利用者の参加は申請中を経ずに確定になり、プレイヤーなら残りの席が1つ減る
- id: sessions.participation.rule.add-withdrawn
  kind: invariant
  status: active
  statement: 辞退したか外された利用者を主催者が加えると、参加は増えず、前の参加が確定に戻る
- id: sessions.participation.rule.add-existing-rejected
  kind: invariant
  status: active
  statement: 確定した参加者か申請中の利用者を加える操作はエラーになり、その人の参加の枠と状態は変わらない
- id: sessions.participation.rule.add-seat-limit
  kind: invariant
  status: active
  statement: プレイヤーの残りの席が無いときに利用者をプレイヤーとして加えると「残りのプレイヤー募集席がありません」のエラーになり、参加者は増えない
- id: sessions.participation.rule.add-keeper
  kind: invariant
  status: active
  statement: GM の決まっていないセッションに利用者を GM として加えると、その利用者がセッションの GM になり、主催者として扱われる
- id: sessions.participation.rule.add-keeper-taken
  kind: invariant
  status: active
  statement: GM の決まっているセッションに利用者を GM として加える操作はエラーになり、GM は変わらない
- id: sessions.participation.rule.add-ended-rejected
  kind: invariant
  status: active
  statement: 完了か中止のセッションに参加者を加える操作は「今の状態ではこの操作はできません」のエラーになり、参加者は増えない
- id: sessions.participation.rule.resend-settled
  kind: invariant
  status: active
  statement: 参加申請・申請の取り消し・承認・拒否・一括拒否・辞退・参加者を外す・参加者を加える操作の送り直しは、前に送ったものが済んでいれば成功が返り、参加の状態は変わらない
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 参加の枠 | 選ぶ（必須） | 送信しない |
| 一言メッセージ | 任意、200文字まで | 「一言メッセージは200文字以内で入力してください」 |
| 辞退の理由 | 必須（空白だけは不可）、200文字まで | 「辞退理由を入力してください」「辞退理由は200文字以内で入力してください」 |
| 一括拒否の理由 | 任意、200文字まで | 「拒否の理由は200文字以内で入力してください」 |
| 外す人へのメッセージ | 任意、200文字まで | 「メッセージは200文字以内で入力してください」 |

フォームの送信でログインが切れていたときは、入力を残してログインの案内を開く（[requirements-common-login-expired.md](requirements-common-login-expired.md)）。ほかの失敗は次のとおり。

| 操作 | 失敗したときの画面 |
|------|-------------------|
| 参加申請 | ダイアログを開いたまま、選んだ枠と入力を保ってエラーを出す |
| 申請の取り消し | 確認ダイアログの中にエラーを出す |
| 承認・拒否 | 申請を元の状態に戻し、カードの中にエラーを出す |
| 一括拒否 | 申請を元の状態に戻し、エラーを出す |
| 辞退 | ダイアログを開いたまま、理由の入力を保ってエラーを出す |
| 参加者を外す | 確認を開いたまま、メッセージの入力を保ってエラーを出す |
| 参加者を加える | ダイアログを開いたまま、選んだ利用者と枠を保ってエラーを出す |

```criteria
- id: sessions.participation.input.message-max
  kind: constraint
  status: active
  statement: 参加申請の一言メッセージは200文字まで。201文字のメッセージを付けた申請は、サーバーが受け付けず、申請は記録されない
- id: sessions.participation.input.withdraw-reason-required
  kind: constraint
  status: active
  statement: 辞退の理由は必須で200文字まで。空、空白だけ、201文字以上の理由の辞退は、サーバーが受け付けず、参加は確定のまま残る
- id: sessions.participation.input.withdraw-reason-empty-message
  kind: behavior
  status: active
  statement: 辞退のダイアログで理由を空のまま「辞退する」を押すと、「辞退理由を入力してください」が表示され、辞退は送られない
- id: sessions.participation.input.bulk-reject-reason-max
  kind: constraint
  status: active
  statement: 一括拒否の理由は任意で200文字まで。201文字以上の理由の一括拒否は、サーバーが受け付けず、申請は申請中のまま残る
- id: sessions.participation.input.remove-reason-max
  kind: constraint
  status: active
  statement: 参加者を外すときのメッセージは任意で200文字まで。201文字以上のメッセージで外す操作は、サーバーが受け付けず、参加は確定のまま残る
- id: sessions.participation.error.applications-load
  kind: behavior
  status: active
  statement: 主催者が開いた参加申請の管理画面で申請の一覧の取得に失敗すると、読み込めなかったことを示すエラーと「再試行」が表示される
- id: sessions.participation.error.apply
  kind: behavior
  status: active
  statement: 参加申請がログインが切れていたこと以外の理由で失敗すると、ダイアログは開いたまま、選んだ枠と一言メッセージを保ってエラーを表示する
- id: sessions.participation.error.cancel
  kind: behavior
  status: active
  statement: 申請の取り消しが失敗すると、確認のダイアログの中にエラーを表示し、申請は申請中のまま表示される
- id: sessions.participation.error.review
  kind: behavior
  status: active
  statement: 承認が失敗すると、その申請は承認待ちの表示に戻り、承認待ちの件数と席の使用数も元に戻り、申請のカードにエラーが表示される
- id: sessions.participation.error.reject
  kind: behavior
  status: active
  statement: 拒否が失敗すると、その申請は承認待ちの表示で一覧に戻り、承認待ちの件数も元に戻り、申請のカードにエラーが表示される
- id: sessions.participation.error.bulk-reject
  kind: behavior
  status: active
  statement: 一括拒否がログインが切れていたこと以外の理由で失敗すると、拒否しようとした申請がすべて承認待ちの表示で一覧に戻り、承認待ちの件数も元に戻り、エラーが表示される
- id: sessions.participation.error.withdraw
  kind: behavior
  status: active
  statement: 辞退がログインが切れていたこと以外の理由で失敗すると、ダイアログは開いたまま、入力した理由を保ってエラーを表示する
- id: sessions.participation.error.remove
  kind: behavior
  status: active
  statement: 参加者を外す操作が失敗すると、確認は開いたまま、入力したメッセージを保ってエラーを表示し、その人は参加者の欄に残る
- id: sessions.participation.error.add
  kind: behavior
  status: active
  statement: 参加者を加える操作が失敗すると、ダイアログは開いたまま、選んだ利用者と枠を保ってエラーを表示する
- id: sessions.participation.error.answer-lost
  kind: behavior
  status: active
  statement: 参加申請・申請の取り消し・承認・拒否・一括拒否・辞退・参加者を外す・参加者を加える操作を送ったあとに通信が途切れてサーバーの応答を受け取れないと、画面は応答を待つ表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: sessions.participation.error.no-answer
  kind: behavior
  status: active
  statement: 上の操作を送り直しても応答を受け取れないと、失敗したときと同じく入力や一覧の表示を戻したうえで「サーバーに接続できず、参加を申請できたか確認できませんでした」のように、どの操作の結果が分からないかが表示され、もう一度操作できる
- id: sessions.participation.error.add-search
  kind: behavior
  status: active
  statement: 「参加者を追加」のダイアログで利用者の検索に失敗すると、検索欄の近くに「利用者を検索できませんでした」と再試行できる案内が表示される
- id: sessions.participation.error.viewer-check
  kind: behavior
  status: retired
  statement: ログイン済みの利用者が参加申請の管理画面を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションの取得に失敗しました」と再試行のボタンが表示される
- id: sessions.participation.error.viewer-check-failed
  kind: behavior
  status: active
  statement: ログイン済みの利用者が参加申請の管理画面を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションを取得できませんでした」と再試行のボタンが表示される
- id: sessions.participation.error.viewer-reason
  kind: behavior
  status: retired
  statement: 参加申請・申請の取り消し・承認・拒否・一括拒否・辞退が、認証または利用者情報の取得の失敗によって受け付けられなかったときは、エラーとして「利用者を確認できませんでした。時間をおいて再度お試しください」が表示される
- id: sessions.participation.error.viewer-unconfirmed
  kind: behavior
  status: active
  statement: 参加申請・申請の取り消し・承認・拒否・一括拒否・辞退が、認証または利用者情報の取得の失敗によって受け付けられなかったときは、エラーとして「利用者を確認できませんでした」が表示される
```


```criteria
- id: sessions.participation.error.manager-check
  kind: behavior
  status: active
  statement: 参加申請の管理画面で主催者かどうかの確認に失敗すると、詳細の画面に戻されず、権限を確認できなかった旨と再試行が表示される
```

## 8. 非機能要件

```criteria
- id: sessions.participation.a11y.review-button-names
  kind: constraint
  status: active
  statement: 申請のカードの「承認する」「拒否する」のアクセシブル名は、それぞれ「〜の申請を承認する」「〜の申請を拒否する」で、どの申請者のボタンかが分かる
- id: sessions.participation.a11y.member-menu-names
  kind: constraint
  status: active
  statement: 参加者のカードのメニューを開くボタンのアクセシブル名は「〜の操作」で、どの参加者のメニューかが分かる
- id: sessions.participation.a11y.seat-full-reason
  kind: constraint
  status: active
  statement: 席が埋まって押せない「承認する」は、フォーカスを受け取れたまま aria-disabled で押せないことを伝え、「プレイヤーの席が埋まっています」を説明として読み上げる
- id: sessions.participation.a11y.type-radio
  kind: constraint
  status: active
  statement: 参加申請のダイアログの参加の枠は「参加タイプ」という名前のラジオグループで、各枠の説明が選択肢の説明として読み上げられる
- id: sessions.participation.a11y.bulk-reject-focus
  kind: constraint
  status: active
  statement: 一括拒否の確認が開くと、フォーカスは「キャンセル」にあり、理由の欄には「拒否の理由」というアクセシブル名が付いている
- id: sessions.participation.a11y.keeper-replace-focus
  kind: constraint
  status: active
  statement: GM が入れ替わることを示す確認が開くと、フォーカスは「キャンセル」にある
- id: sessions.participation.a11y.cancel-focus
  kind: constraint
  status: active
  statement: 申請の取り消しの確認が開くと、フォーカスは「戻る」にある
- id: sessions.participation.a11y.withdraw-focus
  kind: constraint
  status: active
  statement: 辞退のダイアログが開くと、フォーカスは辞退の理由の欄にある
- id: sessions.participation.a11y.keeper-warning-described
  kind: constraint
  status: active
  statement: 1人だけの GM が開いた辞退のダイアログでは、「GM がいなくなります」がダイアログの説明として読み上げられる
- id: sessions.participation.a11y.review-error-announced
  kind: constraint
  status: active
  statement: 承認・拒否・一括拒否が失敗したときのエラーは、表示された時点で支援技術に読み上げられる
- id: sessions.participation.a11y.bulk-reject-error-focus
  kind: constraint
  status: active
  statement: 一括拒否が失敗して申請が一覧に戻ると、フォーカスは一覧の見出しに移る
- id: sessions.participation.a11y.review-error-focus
  kind: constraint
  status: active
  statement: 承認か拒否が失敗して申請が一覧に戻ると、フォーカスはその申請のカードに移る
```

## 9. 決定事項

```decisions
- id: sessions.decision.participation-withdraw-status
  status: accepted
  decision: 辞退は参加を消さずに辞退済みの状態にし、理由を残す。辞退した人は、募集中で、セッションを読み出せるなら（`sessions.access.*`）、同じ参加を申請中に戻して申請し直せる
  reason: 主催者が辞退の理由を確かめられるようにするため。参加は利用者ごとに1件なので、再申請は新しく作らず状態を戻す
  rejected:
    - 辞退で参加を消す: 理由が残らず、辞退があったことを主催者が追えない
- id: sessions.decision.participation-withdraw-reason-required
  status: accepted
  decision: 辞退の理由は必須にする（200文字まで）
  reason: 直前の辞退は卓の成立に響くため、GM が事情を知れるようにする。旧要件の「任意」から計画（session-flow.md）で改めた
  rejected:
    - 任意にする: 理由の無い辞退が続くと、GM が次の募集の判断をしにくい
- id: sessions.decision.participation-seat-player-only
  status: accepted
  decision: 参加上限と残りの席は、確定したプレイヤーだけを数える。GM と観戦者は席を使わない
  reason: 卓の上限はプレイヤーの人数で決まる。観戦者は人数に制限を置かない
- id: sessions.decision.participation-seat-in-db
  status: accepted
  decision: 席の増減は DB で、参加の状態が変わったときに同じトランザクションの中で行い、残りの席が足りなければ承認を失敗させる
  reason: 画面やサーバーの確認だけでは、同時の承認で上限を超えうる
- id: sessions.decision.participation-phase-in-db
  status: accepted
  decision: 申請・申請し直し・承認・拒否・辞退を受け付けるセッションの状態と、確定した参加を消せないことは、サーバーの確認に加えて DB でも守る。サーバーの確認は、断る理由を利用者に伝えるために残す
  reason: 2026-12-28 にユーザーが決めた。サーバーの確認だけでは、DB を直接呼ぶ書き込みと、確認のあとに状態が変わった書き込みを防げない
  rejected:
    - サーバーの確認だけにする: 完了したセッションの参加の記録が、あとから変わりうる
- id: sessions.decision.participation-review-optimistic
  status: accepted
  decision: 承認・拒否・一括拒否は、サーバーの応答を待たずに一覧・件数・席の表示に反映し、失敗したら元に戻す。参加申請・申請の取り消し・辞退は、ダイアログを開いたまま応答を待ち、失敗をダイアログの中に出す
  reason: 申請をまとめて処理するときに待たせない（react-rules の楽観的更新）。一括拒否は 2026-12-19 にユーザーが決めた。ダイアログで理由を書く操作は、失敗したときに書いた理由を入力の近くに残すため、応答を待つ
- id: sessions.decision.participation-review-default-filter
  status: accepted
  decision: 参加申請の管理画面は、承認待ちの申請を新しい順に並べて開く。状態・並び順・検索語は URL に持つ
  reason: 主催者が開く目的は、まだ処理していない申請の確認。URL に持つと、通知から開いたあとも条件を保てる
  rejected:
    - ページ送り: 1つのセッションの申請は多くても数十件で、全件を並べても困らない
- id: sessions.decision.participation-reject-confirm
  status: accepted
  decision: 拒否は確認ダイアログを挟み、本文は「拒否したあとで取り消すことはできません。」にする。「申請者に通知が届きます」は書かない
  reason: 拒否は元に戻せない。1件ずつの拒否では通知を作らない（一括拒否だけ通知する。sessions.decision.participation-bulk-reject-notice）ので、通知が届くとは書かない
- id: sessions.decision.participation-keeper-apply
  status: accepted
  decision: GM が決まっていないセッションでは GM の枠の申請を受け付け、承認するとその人を GM にする
  reason: 2026-12-19 にユーザーが決めた。作成者が GM でない卓（GM を募集する卓）を成り立たせるため
  rejected:
    - GM の枠の申請をやめる: GM を募集する卓を作れない
- id: sessions.decision.participation-reject-delete
  status: accepted
  decision: 拒否は申請を消し、記録を残さない。拒否された人は、募集中で、セッションを読み出せるなら（`sessions.access.*`）申請し直せる
  reason: 2026-12-19 にユーザーが決めた。拒否の理由の多くは席や構成の都合で、申請し直しを止める理由が無い
  rejected:
    - 拒否を記録して申請し直しを止める: 都合で断った人が次の機会に申請できない
- id: sessions.decision.participation-review-phase
  status: accepted
  decision: 承認と拒否は募集中・準備中・進行中で受け付け、完了と中止ではサーバーでも止める。締め切ったときに残った申請は自動で拒否せず、主催者が承認・拒否する。まとめて断るための、理由付きの一括拒否を用意する
  reason: 開始時刻を過ぎると自動で進行中になる（sessions.decision.detail-auto-start）ので、進行中で止めると承認待ちの申請を誰も処理できずに残る（2026-12-19 にユーザーが決めた）。完了後に参加者が増えるのは防ぐ。締め切りで自動的に断ると、主催者が補欠として残したい申請まで消える
  rejected:
    - 募集中と準備中だけにする: 自動で進行中になったときに承認待ちの申請が残る
    - 完了後も承認・拒否できる: 終わったセッションに参加者が増える
    - 締め切りで自動的に拒否する: 補欠として残せない
- id: sessions.decision.participation-withdraw-anytime
  status: accepted
  decision: 辞退は完了・中止でないセッションならいつでも（開催の当日の進行中も）受け付け、画面もそれに合わせる
  reason: 2026-12-19 にユーザーが決めた。当日の辞退もありうるため、画面で止めずに理由を残してもらう
  rejected:
    - 募集中・準備中だけにする: 当日の辞退を記録できず、主催者が理由を知れない
- id: sessions.decision.participation-withdraw-keeps-sheet
  status: accepted
  decision: 辞退しても、登録したキャラシの URL は消さない
  reason: 2026-12-19 にユーザーが決めた。辞退の記録は主催者だけが見るもので、キャラシの URL も DB で主催者と本人にしか返さない（sessions.detail.access.sheet-url-db）。旧要件 session-flow §3.6.2 の「キャラシ情報は削除」はやめる
  rejected:
    - 辞退で URL を消す: 再申請したときに登録し直す手間が増える
- id: sessions.decision.participation-applicant-card
  status: accepted
  decision: 申請のカードには、申請者の表示名（申請者のページへのリンク）・申請日時・枠・一言メッセージを出す。自己紹介や参加回数はカードに出さず、申請者のページで見てもらう
  reason: 2026-12-19 にユーザーが決めた。承認済みの画面モック（Applications）の形。旧要件 session-flow §3.4 の承認画面にあった自己紹介・参加履歴・Discord はカードから外す
- id: sessions.decision.participation-bulk-reject-notice
  status: accepted
  decision: 一括拒否のときだけ、断られた申請者に拒否の通知を送り、主催者が書いた理由（任意、200文字まで）を載せる。1件ずつの拒否では通知しない
  reason: 2026-12-19 にユーザーが決めた。理由を付けるのは断られた人に事情を伝えるためで、届かなければ意味が無い。申請の行は拒否で消えるので、理由は通知の側に持たせる（通知の2行目を対象から組み立てる決まりの例外）
  rejected:
    - 理由を必須にする: 一言で済ませたい主催者の手間が増える
    - 理由を主催者の手元にだけ残す: 断られた人に届かない
- id: sessions.decision.participation-keeper-replace
  status: accepted
  decision: GM が決まったあとに残った GM の枠の申請も承認でき、承認すると GM を置き換える。承認の前に、入れ替わることを確認で示す
  reason: 2026-12-19 にユーザーが決めた。GM の交代を、申請と承認の流れの中で行えるようにする
  rejected:
    - GM が決まったら残った GM の申請を承認できなくする: GM を交代する手段が無くなる
- id: sessions.decision.participation-approve-seen-role
  status: accepted
  decision: 承認は、主催者が画面で見ていた申請の枠のときだけ受け付ける。申請の枠は、取り消すか辞退してから申請し直すときだけ選び直せる
  reason: 枠によって承認の結果が違う（GM の枠なら GM が入れ替わる）。確かめた枠と違う枠で承認しないようにする
- id: sessions.decision.participation-keeper-replaced-leaves
  status: accepted
  decision: GM が置き換わったら、前の GM は参加から外れ（辞退済みと同じ状態）、作成者でなければ管理の権限も失う。前の GM に、GM が交代した通知を1件送る
  reason: 2026-12-19 にユーザーが決めた。GM を交代するのは前の GM が抜ける場面が多く、本人が望まない参加を残さない。外れたことは本人に届かないと気づけない
  rejected:
    - 観戦者として残す: 本人が望まない参加が残る
    - プレイヤーとして残す: 席が要り、満席では交代できない
- id: sessions.decision.participation-keeper-replace-confirm
  status: accepted
  decision: GM の交代の確認には、今の GM と申請者の名前を並べ、フォーカスは「キャンセル」に置く。前の GM が提出したスケジュールは、辞退と同じく残す（[requirements-sessions-schedule.md](requirements-sessions-schedule.md) の `sessions.schedule.withdrawn-kept`）
  reason: 2026-12-19 にユーザーが決めた。交代は前の GM を参加から外すので、誰が外れるかを確認の中で示し、誤って押しても何も起きない側から始める
- id: sessions.decision.participation-keeper-withdraw
  status: accepted
  decision: GM も辞退できる。辞退したとき、ほかに GM がいればその人が GM を引き継ぎ、いなければ GM は空になって GM の枠の申請を承認できる状態に戻る。1人だけの GM には、辞退のダイアログで GM がいなくなることを示す
  reason: 2026-12-19 にユーザーが決めた。当日でも辞退を認めた（participation-withdraw-anytime）のに GM だけ抜けられないのは不自然。GM が空になれば、交代の申請を受けられる。入口は、GM には参加者の操作カードが無く、普段使わない操作なので「セッションの操作」のメニューに置く。参加者向けの「GM に連絡を送る」という案内は、GM 本人には当てはまらないので出さない
  rejected:
    - GM には辞退を出さない: GM が抜けるには、ほかの人の GM の申請を待つしかなくなる
- id: sessions.decision.participation-creator-withdraw
  status: accepted
  decision: 参加している作成者も、GM と同じく「セッションの操作」から辞退できる。辞退しても作成者としての管理は続けられ、そのことをダイアログに書く。GM でない作成者には、参加者と同じ「GM に連絡を送る」の案内も出す
  reason: 2026-12-26 にユーザーが、作成者と GM でできることをそろえると決めた。プレイヤーや観戦者として参加している作成者だけ、抜ける入口が無かった
- id: sessions.decision.participation-bulk-reject-atomic
  status: accepted
  decision: 一括拒否は、申請の拒否と通知の作成を DB の関数1回（1つのトランザクション）で行う
  reason: サーバーから1件ずつ呼ぶと、途中で失敗したときに一部の申請だけが消え、通知の有無も食い違う（participation-seat-in-db と同じ考え方）
- id: sessions.decision.participation-bulk-reject-phase
  status: accepted
  decision: 一括拒否は、募集を締め切ったあとの準備中と進行中で受け付ける。募集中は1件ずつ承認・拒否する
  reason: 開始時刻を過ぎると募集中から自動で進行中になるので、準備中だけにすると、残った申請をまとめて断る機会が無いまま開催を迎える（2026-12-19 にユーザーが決めた）。募集中は申請がまだ増えるので、まとめて断ると後から来た申請と扱いがずれる
  rejected:
    - 準備中だけで受け付ける: 募集中から自動で進行中になったセッションでは使えない
- id: sessions.decision.participation-bulk-reject-target
  status: accepted
  decision: 一括拒否の対象は、絞り込みや検索の条件にかかわらず承認待ちの全件にする。確認に件数を出し、フォーカスは「キャンセル」に置く。成功したら件数を示し、フォーカスを一覧の見出しに移す
  reason: 2026-12-19 にユーザーが決めた。対象を画面の絞り込みに合わせると、検索したまま押したときに断る人が変わり、確認の件数を見ないと気づけない
  rejected:
    - 画面に見えている申請だけを対象にする: 断る人が絞り込みの状態で変わる
- id: sessions.decision.participation-remove
  status: accepted
  decision: 主催者は確定した参加者を外せる。外した参加は辞退済みと同じ状態にし、本人にだけ通知する。本人へのメッセージは任意で、書いたときは本人への通知に載せる
  reason: 連絡の取れない人の席を空けないと、欠員を補充できない（Issue 385）。状態を増やさなければ、席・スケジュール・申請し直しの扱いが辞退と同じで済む。必須にすると、連絡の取れない相手に書く手間だけが増える。欄の名前を「理由」にすると、誰が読むのかの説明を添えることになるので、相手の名前を付けた「メッセージ」にする
  rejected:
    - 外した人の申請し直しを止める: 拒否した人と扱いがずれる。望まない申請は主催者が拒否できる
    - 参加の記録ごと消す: 参加に戻したときに、スケジュールとキャラシを出し直すことになる
- id: sessions.decision.participation-remove-creator
  status: superseded
  supersededBy: sessions.decision.participation-managers-equal
  decision: 作成者は誰にも外せない。GM は作成者が外せる
  reason: 作成者は GM でなくても主催者で、外すとセッションの持ち主がいなくなる
- id: sessions.decision.participation-managers-equal
  status: accepted
  decision: 作成者と GM は同じ権限を持ち、GM も参加が確定している作成者を外せる。外された作成者は、GM がいる間は管理の操作もできない。GM の枠で参加している人が2人以上いれば、全員が同じ権限を持ち、互いに外せる
  reason: 2026-12-26 にユーザーが、GM は主催者と同じか、それ以上の権限を持つものとして、差をそろえると決めた。GM が1人もいなくなったら作成者が主催者に戻るので、管理する人のいないセッションはできない
  rejected:
    - 外された作成者も管理を続けられる: 外したはずの人が、申請の承認や日程の変更を続けられる
    - 自分で辞退した作成者からも管理を外す: 参加しない幹事として管理を続ける使い方（sessions.decision.participation-creator-withdraw）ができなくなる
    - 外された作成者にセッションを見えなくする: GM が抜けて主催者に戻ったときに気づけない
- id: sessions.decision.participation-add-direct
  status: accepted
  decision: 作ったあとのセッションにも、主催者が参加者を直接加えられる。加えた人は確定になり、本人の承諾は待たない
  reason: セッションの作成時の指定と同じ扱いにそろえる（Issue 385）。当日の代役は申請と承認を待てない。望まなければ本人が辞退できる
  rejected:
    - 申請してもらうだけにする: 進行中には申請を受け付けないので、当日の代役を加えられない
    - 招待して承諾を待つ: 作成時の指定と扱いがずれ、承諾待ちの状態が増える。招待（`sessions.invite.*`）は募集を知らせるだけで、参加は申請と承認で決める
- id: sessions.decision.participation-add-pending
  status: accepted
  decision: 申請中の人は「参加者を追加」では選べず、参加申請の管理画面で承認する
  reason: 申請で選んだ枠と違う枠で確定させない（participation-approve-seen-role と同じ考え方）
- id: sessions.decision.participation-reapply-visible
  status: accepted
  decision: 辞退した人・拒否された人・外された人は、今もそのセッションを見られるなら申請し直せる。フォロワーのみのセッションでは、フォロワーでなければ見られず、申請し直せない
  reason: 申請できる人を、セッションを見られる人とそろえる（sessions.decision.access-db-enforced）。声をかけ直すなら、主催者が参加者を直接加えられる
  rejected:
    - 辞退した人を関係者として扱い続ける: 抜けたあとの募集の内容まで見え続ける
- id: sessions.decision.participation-unapproved-withdrawal-private
  status: accepted
  decision: 承認される前に取り下げた申請の記録は、申請中の参加と同じく、主催者（作成者と GM）と本人だけが読める。確定したあとの辞退は、そのセッションを見られる人が読める
  reason: 2026-12-26 にユーザーが決めた。申請中は主催者と本人だけに見せていたのに、取り下げるとほかの人にも申請したことが分かってしまう。確定したあとの辞退は、提出済みのスケジュールを「参加していない人」として参加者に見せるのに使う（sessions.decision.schedule-withdrawn-kept）
  rejected:
    - 辞退済みの参加をすべて主催者と本人だけにする: 辞退した人のスケジュールを、ほかの参加者の画面で見分けられなくなる
- id: sessions.decision.participation-dropped-old-features
  status: accepted
  decision: 旧要件の申請のダイアログにあった「あなたのプロフィールが主催者に表示されます」の注意書きは作らない。辞退したセッションが参加予定の一覧から消えることは、予定の一覧の要件定義書に任せる
  reason: 2026-12-19 にユーザーが決めた。主催者は申請のカードから申請者のページに移れるので、注意書きが無くても公開の範囲は変わらない
- id: sessions.decision.participation-full-badge
  status: accepted
  decision: 満席は「満席 4 / 4」の札で示し、その場から参加上限の編集へ移れるようにする。参加者を追加するボタンは「参加を確定」とする
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。押したあとに何が起きるかをボタンの名前で、次にできることをボタンで示すため、申請や承認が要らないことや上限の増やし方の説明文を置かない
```

## 10. 未決定事項

| 項目 | 選択肢 | 決める時期 |
|------|-------|-----------|
| 取り下げと再申請を繰り返したときの申請の通知 | [requirements-notifications.md](requirements-notifications.md) の 10 で扱う | 同左 |
