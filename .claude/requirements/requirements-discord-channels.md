# セッション用チャンネルの構成 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （SessionChannelMissingMembers）
- 関連する計画: なし

## 1. 目的

Discord Bot がセッション用に作るチャンネルを、GM が選んだテンプレートどおりに作り、参加者や PC 番号が変わっても、見てよい人だけが見られる状態を保つ。

## 2. 利用者と権限

「進行役」の定義は [requirements-sessions-pc-numbers.md](requirements-sessions-pc-numbers.md) の ## 2、テンプレートの中身は [requirements-profile-channel-templates.md](requirements-profile-channel-templates.md) が持つ。表は概要で、約束の正本は下の criteria。

| チャンネルの権限 | 進行役 | 対象の PL | 対象でない PL | 観戦者 |
|--------|------|------|------|------|
| PL が「編集」 | 投稿できる | 投稿できる | 見えない | 観戦者の権限による |
| PL が「閲覧」 | 投稿できる | 見るだけ | 見えない | 観戦者の権限による |
| PL が「非表示」 | 投稿できる | 見えない | 見えない | 観戦者の権限による |

```criteria
- id: discord.channels.access.template-own-only
  kind: authorization
  status: active
  statement: 他人のテンプレートを指定してチャンネルを作ろうとすると、テンプレートが見つからないことが返り、カテゴリもチャンネルも作られない
- id: discord.channels.access.outsiders
  kind: authorization
  status: active
  statement: 作られるどのチャンネルも、セッションに参加していないサーバーの一般のメンバーには見えない権限になる
- id: discord.channels.access.everyone
  kind: authorization
  status: active
  statement: PL全員と観戦者が「編集」のチャンネルでは、進行役・確定した PL・確定した観戦者に、閲覧と投稿（ボイスは接続と発言）が許可される
- id: discord.channels.access.write
  kind: authorization
  status: active
  statement: PL が「編集」、観戦者が「非表示」のチャンネルでは、進行役と対象の PL にだけ閲覧と投稿（ボイスは接続と発言）が許可され、対象でない PL と観戦者には許可されない
- id: discord.channels.access.read
  kind: authorization
  status: active
  statement: PL が「閲覧」、観戦者が「非表示」のチャンネルでは、対象の PL に閲覧だけが許可され、投稿できるのは進行役だけになる
  conditions:
    - id: text
      expectation: テキストチャンネルでは、対象の PL の投稿・スレッドの作成・スレッドでの投稿が拒否される
    - id: voice
      expectation: ボイスチャンネルでは、対象の PL は入れるが、発言・画面の配信・チャンネル内のチャットへの投稿が拒否される
- id: discord.channels.access.by-role
  kind: authorization
  status: active
  statement: PL と観戦者の権限は互いに影響せず、進行役はどの組み合わせでも投稿できる
  conditions:
    - id: spectators-read
      expectation: 観戦者が「閲覧」のチャンネルでは、PL が「編集」でも、観戦者には閲覧だけが許可され、投稿は拒否される
    - id: spectators-only
      expectation: PL が「非表示」、観戦者が「編集」か「閲覧」のチャンネルは、PL には見えない
    - id: keepers-only
      expectation: PL と観戦者の両方が「非表示」のチャンネルは、進行役だけに見える
- id: discord.channels.access.playing-creator
  kind: authorization
  status: active
  statement: GM がいるセッションにプレイヤーとして参加している作成者は、ほかの PL と同じく、自分が対象のチャンネルだけを見られる
```

## 3. 範囲

### 対象

- `/channels` でのテンプレートの選択と、テンプレートに沿ったチャンネルの作成
- チャンネルに入れない人がいるときの、作成前の確認
- 作成後の、参加者・GM・PC 番号の変化に合わせた権限の付け替え
- チャンネルの数が多いときの、同期と削除

### 範囲外

- 作成に失敗したときの復旧（[requirements-discord.md](requirements-discord.md) の ## 6）
- 削除までの日数と時間帯、カテゴリの名前の付け方
- アプリからチャンネルを作ること（[requirements-sessions-channel-create.md](requirements-sessions-channel-create.md)）

## 4. 利用者の流れ

1. 進行役が Discord で `/channels` を実行し、セッションを選ぶ。テンプレートを省くと、セッションに選ばれている構成になる
2. チャンネルに入れない人（サーバーに参加していないか、Discord を連携していない人）がいれば、名前を見て、そのまま作るかやめるかを選ぶ
3. テンプレートどおりのチャンネルが、見てよい人の権限付きで作られる
4. 参加者・GM・PC 番号が変わると、定期の処理で権限が付け替わる

## 5. 機能要件

```criteria
- id: discord.channels.select.choices
  kind: behavior
  status: active
  statement: 「/channels」のテンプレートの欄には、既定の3種と、実行した人の自分のテンプレートが候補として出て、入力した文字で名前を絞り込める
- id: discord.channels.select.default
  kind: behavior
  status: retired
  statement: テンプレートを選ばずに「/channels」を実行すると、標準の構成で作られる
- id: discord.channels.select.unavailable
  kind: behavior
  status: active
  statement: 候補を選んだあとに消されたテンプレートで実行すると、チャンネルは作られず、テンプレートを選び直すことを促す返信が実行した人にだけ届く
- id: discord.channels.create.as-template
  kind: behavior
  status: active
  statement: 自分のテンプレートで作ると、テンプレートの並び順どおりに、その名前と種類のチャンネルが作られる
- id: discord.channels.create.per-player
  kind: behavior
  status: active
  statement: PLの数だけ作るチャンネルは、確定したプレイヤーと空いている席の合計（8を超えるか制限なしなら8）だけ、名前の後ろに1からの番号を付けて作られる
- id: discord.channels.missing.confirm
  kind: behavior
  status: active
  statement: 確定した参加者と主催者の中に、実行したサーバーに参加していない人かDiscordを連携していない人がいるときに「/channels」を実行すると、チャンネルは作られず、セッションの名前と日程、その人たちの名前、作るかどうかを選ぶボタンが、実行した人にだけ表示される
  conditions:
    - id: not-in-server
      expectation: サーバーに参加していない人の名前が「サーバー未参加」として表示される
    - id: unlinked
      expectation: Discordを連携していない人の名前が「Discord未連携」として表示される
- id: discord.channels.missing.all-present
  kind: behavior
  status: active
  statement: 確定した参加者と主催者の全員がDiscordを連携し、実行したサーバーに参加していて、参加の確認とチャンネルの作成が1回の処理に収まるときに「/channels」を実行すると、確認を挟まずにチャンネルが作られる
- id: discord.channels.missing.too-many
  kind: behavior
  status: active
  statement: 全員が入れるが、参加者とチャンネルが多くて参加の確認と作成が1回の処理に収まらないときに「/channels」を実行すると、セッションの名前と日程と、作るかどうかを選ぶボタンが表示され、「このまま作成」を押すと作られる。作る処理で参加を確かめきれなかった人の名前は、結果の返信に「このあと確認」として表示される
- id: discord.channels.missing.proceed
  kind: behavior
  status: active
  statement: 確認で「このまま作成」を押すと、実行したときに選んだテンプレート（選ばなかったときは、セッションに選ばれている構成）でチャンネルが作られ、作った時点でまだ入れない人の名前が結果の返信に表示される
- id: discord.channels.missing.cancel
  kind: behavior
  status: active
  statement: 確認で「キャンセル」を押すと、チャンネルは作られず、作成しなかったことが表示される
- id: discord.channels.missing.joined-later
  kind: behavior
  status: active
  statement: チャンネルを作ったあとに、入れなかった人がサーバーに参加するかDiscordを連携すると、定期の処理のあと、その人は役割とPC番号に応じたチャンネルに入れるようになる
  conditions:
    - id: joined
      expectation: サーバーに参加していなかった人が参加すると、次の定期の処理で権限が付く
    - id: linked
      expectation: Discordを連携していなかった人が連携すると、次の定期の処理で権限が付く
```

## 6. 業務ルールと不変条件

```criteria
- id: discord.channels.rule.number-mapping
  kind: invariant
  status: active
  statement: 番号を割り当てられた PL はその番号の、割り当てていない PL は参加が確定した順に空いている番号の担当になり、同じセッションの番号ごとのチャンネルと「特定のPC」のチャンネルは、すべて同じ対応に従う
- id: discord.channels.rule.keep-unassigned
  kind: invariant
  status: active
  statement: 番号を割り当てていない PL は、チャンネルが作られたときに入った番号を、その番号がほかの PL に割り当てられるまで使い続ける
- id: discord.channels.rule.number-out-of-range
  kind: invariant
  status: active
  statement: 「特定のPC」に、担当の PL がいない番号が含まれていても、その番号は無視され、ほかの番号の PL と進行役だけが対象になる
- id: discord.channels.sync.number-change
  kind: invariant
  status: active
  statement: 作成後に PC 番号を変えると、定期の処理のあと、担当でなくなった PL はそのチャンネルを見られなくなり、新しい担当の PL が見られるようになる
- id: discord.channels.sync.revoke-first
  kind: invariant
  status: active
  statement: 担当が入れ替わるとき、見られなくなる人の権限を外してから、新しい人に権限を付ける
- id: discord.channels.sync.converges
  kind: invariant
  status: active
  statement: 25個のチャンネルがあるセッションで GM が交代しても、1回の処理に収まらない分は次の処理が続きから行い、すべてのチャンネルの権限がそろう
- id: discord.channels.delete.converges
  kind: invariant
  status: active
  statement: 25個のチャンネルがあり15人が参加したセッションでも、1回の処理に収まらない分は次の処理が続きから行い、すべてのチャンネルとカテゴリが削除される
- id: discord.channels.delete.notice-channel
  kind: invariant
  status: active
  statement: 削除のお知らせは、残っているチャンネルの中で、PL全員が見られる最初のテキストチャンネルに、無ければ最初のテキストチャンネルに書かれる
- id: discord.channels.rule.existing-records
  kind: invariant
  status: active
  statement: テンプレートの編集機能を出す前に作られたチャンネルも、出したあとに、それまでと同じ権限で同期と削除が続く
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: discord.channels.error.bot-permissions
  kind: behavior
  status: active
  statement: 閲覧だけのチャンネルを作るのに要る権限が Bot に無くて作成に失敗すると、スレッドの作成と投稿を含む、Bot に付ける権限の名前が返信に表示される
- id: discord.channels.error.template-load
  kind: behavior
  status: retired
  statement: 選んだテンプレートを読み込めずに作成できなかったとき、標準の構成で代わりに作らず、時間をおいて試すことを促す返信が届く
- id: discord.channels.error.template-load-reply
  kind: behavior
  status: active
  statement: 選んだテンプレートを読み込めずに作成できなかったとき、標準の構成で代わりに作らず、チャンネルを作成できなかったことを知らせる返信が届く
- id: discord.channels.missing.check-failed
  kind: behavior
  status: active
  statement: サーバーに参加しているかを確かめられなかったとき、チャンネルは作られず、作成されていないことを知らせる返信が届く
```

## 8. 非機能要件

```criteria
- id: discord.channels.limit.max-size
  kind: constraint
  status: active
  statement: 25個のチャンネルになるテンプレートと、確認が要る参加者が10人以上いるセッションの組み合わせでも、作成と結果の返信が1回の処理の外部への呼び出しの上限（50回）に収まる
```

## 9. 決定事項

```decisions
- id: discord.decision.channels-session-template
  status: accepted
  decision: テンプレートを選ばずに実行したときは、標準ではなくセッションに選ばれている構成を使う（sessions.channel-template.rule.used-by-default）
  reason: 準備の画面で決めた構成を、Discord で選び直さずに使えるようにする（2026-12-31 の要望）
- id: discord.decision.channels-missing-confirm
  status: accepted
  decision: 入れない人がいるときは作る前に名前を示して確認し、そのまま作ることもできるようにする。サーバー未参加とDiscord未連携を同じ確認で扱う
  reason: 作ったあとで人数だけを知らせる形では、誰を招待すればよいか分からない（ユーザーの要望 2027-01-01）。あとから参加・連携すれば定期の処理で権限が付くので、そろうまで作れなくする必要は無い
- id: discord.decision.channels-missing-two-steps
  status: accepted
  decision: 参加の確認と作成が外部への呼び出しの上限（1回50回）に収まらないときは、確認だけをして、作成はボタンを押したときの処理で行う。作る処理で確かめきれない人は、サーバー未参加とは書かずに分けて示し、権限は定期の処理で付ける
  reason: 参加の確認は1人1回の呼び出しが要り、25個のチャンネルを作る処理では8人までしか確かめられない。確かめていない人を未参加と書くと、参加している人を招待し直すことになる
- id: discord.decision.channels-number-map
  status: accepted
  decision: 番号と PL の対応をセッションに1つだけ作り、すべてのチャンネルがそれを見る
  reason: チャンネルの組ごとに割り当てると、番号ごとのチャンネルが2組以上あるときに、2組目に PL が入らない
- id: discord.decision.channels-read-only-threads
  status: accepted
  decision: 閲覧だけの権限では、投稿に加えてスレッドの作成とスレッドでの投稿も拒否する。リアクションはサーバーの設定に任せる
  reason: Discord では投稿を拒否しても、スレッドの作成と投稿は別の権限で許される。リアクションは読んだ合図に使える
- id: discord.decision.channels-snapshot
  status: accepted
  decision: 作成したときの構成をセッションの記録に写し、その後の同期と削除は記録だけを見る
  reason: テンプレートを直したり消したりしても、作成済みのチャンネルに影響させない（Issue 40）
- id: discord.decision.channels-spectators
  status: superseded
  supersededBy: discord.decision.channels-access-by-role
  decision: 観戦者が見られるのは「全員」のチャンネルだけにし、観戦者だけ閲覧のみにする権限は作らない
  reason: 要望が無く、あとから足せる（Issue 40、2026-12-25 の決定）
- id: discord.decision.channels-access-by-role
  status: accepted
  decision: PL と観戦者の権限を別々に持ち、それぞれ投稿・閲覧・非表示のどれにもできる。進行役はいつも投稿できる
  reason: テンプレートの画面で PL と観戦者を別々に選べるようにした（ユーザー指示 2027-01-01、profile.decision.channel-templates-access-by-role）
- id: discord.decision.channels-resume
  status: accepted
  decision: 同期と削除は、1回の処理でできるところまで進め、残りを次の処理で続ける
  reason: 全部を1回で行えるときだけ動く作りでは、チャンネルと参加者が多いと、いつまでも始まらない
- id: discord.decision.channels-closed-revoke-only
  status: accepted
  decision: 終了・中止したあとは、見られる人でなくなった人の権限を外すだけにし、残っている人の権限の変更・権限の追加・カテゴリの名前の変更はしない
  reason: チャンネルは削除まで7日以上残り、退会した人（settings.withdrawal.rule.discord-stops）がその間も読めてしまうため。残っている人には、ログを保存できる状態を変えずに残す
```

## 10. 未決定事項

なし。
