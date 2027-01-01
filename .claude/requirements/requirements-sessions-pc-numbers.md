# PC 番号の割り当て 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （SessionsDetail の参加者の節）
- 関連する計画: なし

## 1. 目的

秘匿ハンドアウトのあるシナリオでは、誰がどの PC（HO）を担当するかで、Discord の PC 別・密談のチャンネルを見てよい人が変わる。いまは参加が確定した順に自動で決まり、担当を入れ替えるには Discord で権限を直すしかない。GM が PL ごとの PC 番号を選べるようにし、チャンネルの権限をその番号に合わせる。

## 2. 利用者と権限

「主催者」はセッションの作成者と GM を指す（定義は [requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2）。この文書の「進行役」は、主催者のうち、GM がいるセッションにプレイヤーか観戦者として参加が確定している作成者を除いた人を指す。GM がいないセッションでは、作成者が進行役になる。表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 進行役 | 全員の番号を見る、プレイヤーの番号を選ぶ | — |
| 参加が確定したプレイヤー | 自分の番号を見る | 自分の番号を変える、ほかのプレイヤーの番号を見る |
| ほかの利用者（観戦者・申請中・未ログインを含む） | — | 番号を見る、変える |

```criteria
- id: sessions.pc-numbers.access.select-hidden
  kind: behavior
  status: active
  statement: セッション詳細の参加者の欄で、プレイヤーの PC 番号を選ぶ操作は進行役にだけ表示される
- id: sessions.pc-numbers.access.own-shown
  kind: behavior
  status: active
  statement: 番号を割り当てられたプレイヤーがセッション詳細を開くと、自分のカードに「PC2」のように自分の番号が表示され、ほかのプレイヤーのカードには番号が表示されない
- id: sessions.pc-numbers.access.read-db
  kind: authorization
  status: active
  statement: プレイヤーの PC 番号は、どの経路で読み出しても進行役とそのプレイヤー本人にだけ返り、ほかの利用者と未ログインの利用者には、番号も、割り当てがあるかどうかも返らない
- id: sessions.pc-numbers.access.write-only-master
  kind: authorization
  status: active
  statement: 進行役でない利用者が PC 番号を変えようとすると、DB を直接呼んだ場合も拒否され、番号は変わらない
  conditions:
    - id: player
      expectation: プレイヤーが自分の番号を変えようとすると拒否され、番号は変わらない
    - id: playing-creator
      expectation: GM がいるセッションにプレイヤーとして参加している作成者が番号を変えようとすると拒否され、番号は変わらない
    - id: guest
      expectation: 未ログインの呼び出しは拒否され、番号は変わらない
```

## 3. 範囲

### 対象

- セッション詳細の参加者の欄での PC 番号の表示と割り当て
- 割り当てていないプレイヤーの番号の決め方

### 範囲外

- 番号に合わせた Discord のチャンネルの権限（[requirements-discord-channels.md](requirements-discord-channels.md)）
- ハンドアウトの名前や内容をシナリオに登録すること、番号と結び付けること
- 番号を変えたことをプレイヤーに知らせること

## 4. 利用者の流れ

1. GM がセッション詳細の参加者の欄で、プレイヤーごとに PC 番号を選ぶ
   - ほかの人と重なると、両方のカードにエラーが出る。もう片方を選び直すと、まとめて保存される
2. チャンネルを作ると、番号どおりに PC 別・密談のチャンネルの権限が付く
   - 作ったあとに番号を変えると、自動の同期で権限が付け替わる

## 5. 機能要件

```criteria
- id: sessions.pc-numbers.assign.options
  kind: behavior
  status: active
  statement: 進行役がプレイヤーの番号の欄を開くと、「自動」と、PC1 から、確定したプレイヤーと空いている席の合計（8を超えるか制限なしなら8）までの番号が並び、ほかのプレイヤーが担当している番号には「〇〇が担当」と添えられる
- id: sessions.pc-numbers.assign.save
  kind: behavior
  status: active
  statement: 進行役が誰とも重ならない番号を選ぶと、保存のボタンを押さなくても、サーバーの応答を待たずにその番号が表示され、再読み込みしても残っている
  conditions:
    - id: shown-at-once
      expectation: 選ぶと、保存のボタンを押さなくても、サーバーの応答を待たずにその番号が表示される
    - id: persists
      expectation: 選んだ番号が、再読み込みしたセッション詳細でも進行役に表示される
- id: sessions.pc-numbers.assign.clear
  kind: behavior
  status: active
  statement: 進行役が「自動」を選ぶと、その人の番号が外れ、再読み込みしても「自動」のまま表示される
  conditions:
    - id: shown-at-once
      expectation: 「自動」を選ぶと、サーバーの応答を待たずに「自動」と表示される
    - id: persists
      expectation: 外した番号が、再読み込みしたセッション詳細でも「自動」のまま表示される
- id: sessions.pc-numbers.assign.overlap
  kind: behavior
  status: active
  statement: 進行役がほかのプレイヤーと同じ番号を選ぶと、重なっている両方の欄がエラーになり、それぞれのカードに「PC2が〇〇さんと重なっています」と表示され、番号は保存されない
- id: sessions.pc-numbers.assign.overlap-resolved
  kind: behavior
  status: active
  statement: 重なりを選び直して解消すると、エラーが消え、重なっていた間に選んだ番号もまとめて保存される
- id: sessions.pc-numbers.assign.hint
  kind: behavior
  status: retired
  statement: 進行役の参加者の欄に、番号が Discord の PC 別・密談チャンネルの権限を決めること、未割り当ての人は参加が確定した順に空いている番号へ入ること、番号が進行役と本人にだけ見えることが表示される
- id: sessions.pc-numbers.assign.badges
  kind: behavior
  status: active
  statement: 進行役の参加者の欄に、番号が Discord の権限と共通であることを示す「担当PC（Discordの権限と共通）」と、「GMと本人だけに表示」の札が表示される
- id: sessions.pc-numbers.assign.ended
  kind: behavior
  status: active
  statement: 完了か中止のセッションでは、番号を選ぶ操作は表示されず、進行役と本人には割り当て済みの番号が文字で表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.pc-numbers.rule.unique
  kind: invariant
  status: active
  statement: 1つのセッションで同じ番号を持つプレイヤーは1人まで、1人のプレイヤーが持つ番号は1つまでで、同時に保存しても重ならない
- id: sessions.pc-numbers.rule.atomic
  kind: invariant
  status: active
  statement: 2人の番号を入れ替える保存が途中で失敗すると、片方だけが変わることはなく、2人とも元の番号のまま残る
- id: sessions.pc-numbers.rule.confirmed-players-only
  kind: invariant
  status: active
  statement: 番号を持てるのは、参加が確定しているプレイヤーだけで、確定したプレイヤーでなくなると番号が外れて空く
  conditions:
    - id: assign-other-role
      expectation: GM・観戦者・申請中の人・参加していない人に番号を割り当てる保存は受け付けられない
    - id: leave
      expectation: 番号を持つプレイヤーが辞退するか参加者から外されると、その番号は空き、参加し直しても元の番号は戻らない
    - id: becomes-keeper
      expectation: 番号を持つプレイヤーが GM になると、その番号は空く
- id: sessions.pc-numbers.rule.ended-locked
  kind: invariant
  status: active
  statement: 完了か中止のセッションの番号は、DB を直接呼んだ場合も変えられない
- id: sessions.pc-numbers.rule.resend-settled
  kind: invariant
  status: active
  statement: 番号の保存の送り直しは、前に送ったものが済んでいれば成功が返り、番号は変わらない
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: sessions.pc-numbers.input.range
  kind: constraint
  status: active
  statement: PC 番号は1〜8の整数で、範囲の外の番号の保存はサーバーが受け付けず、番号は変わらない
- id: sessions.pc-numbers.error.save-failed
  kind: behavior
  status: active
  statement: 番号の保存に失敗すると、最後に保存した番号の表示に戻り、失敗したことが表示され、もう一度選べる
- id: sessions.pc-numbers.error.conflict
  kind: behavior
  status: active
  statement: 別の進行役が先に番号を変えていて保存が受け付けられないと、いま保存されている番号が表示され、先に変えられたことが表示される
- id: sessions.pc-numbers.error.answer-lost
  kind: behavior
  status: active
  statement: 番号の保存を送ったあとに通信が途切れてサーバーの応答を受け取れないと、選んだ番号の表示のまま同じ保存を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: sessions.pc-numbers.error.no-answer
  kind: behavior
  status: active
  statement: 番号の保存を送り直しても応答を受け取れないと、最後に保存した番号の表示に戻り、「サーバーに接続できず、PC番号を保存できたか確認できませんでした」と表示される
```

## 8. 非機能要件

```criteria
- id: sessions.pc-numbers.a11y.select-name
  kind: constraint
  status: active
  statement: 番号の欄は「〇〇さんが担当するPC」のアクセシブル名を持ち、重なっている間は aria-invalid が true になり、エラーの文言が欄の説明として結び付いて、出たときに支援技術に読み上げられる
```

## 9. 決定事項

```decisions
- id: sessions.decision.pc-numbers-playing-creator
  status: accepted
  decision: GM がいるセッションにプレイヤーか観戦者として参加している作成者は、PC 番号と Discord のチャンネルでは主催者ではなく参加者として扱う。番号を選ぶ・全員の番号を見る・すべてのチャンネルを見ることはできない
  reason: "権限の強さは GM が作成者以上（ユーザー確認 2026-12-28）。作成者に GM より強い権限は持たせない。sessions.decision.participation-managers-equal がそろえたのは、申請の承認や日程の変更など卓を管理する権限で、それは変えない。ここで分けるのは、遊ぶ人に見せるとネタバレになる秘匿の中身だけ"
  rejected:
    - 主催者としてすべてを見せる: 自分が遊ぶシナリオの、ほかの PC の秘匿が見えてしまう
- id: sessions.decision.pc-numbers-not-handouts
  status: accepted
  decision: ハンドアウトの名前ではなく、PC1〜PC8 の番号で扱う
  reason: シナリオにハンドアウトの定義が無く、Discord のチャンネルも番号で分かれている（Issue 40）
- id: sessions.decision.pc-numbers-private
  status: accepted
  decision: 番号は進行役と本人だけに見せる
  reason: 誰がどのハンドアウトを持つかは、ほかのプレイヤーにとってネタバレになる（Issue 40）
- id: sessions.decision.pc-numbers-save-each
  status: accepted
  decision: 番号は選ぶたびに保存し、重なっているときだけ保存しない
  reason: 保存のボタンを押し忘れると、チャンネルの権限が違う人に付く（Issue 40、2026-12-25 の決定）
  rejected:
    - 重なったら自動で入れ替える: 選んでいない人の担当が黙って変わる
- id: sessions.decision.pc-numbers-no-notice
  status: accepted
  decision: 番号を変えてもプレイヤーには知らせない
  reason: 担当は GM が直接伝えるもので、決めている途中の変更まで届くと邪魔になる（Issue 40、2026-12-25 の決定）
- id: sessions.decision.pc-numbers-release-on-leave
  status: accepted
  decision: プレイヤーが抜けたら番号をすぐ空ける。戻っても元の番号には戻さない
  reason: 代わりに入った人が、空いた PC をそのまま引き継げるようにする
- id: sessions.decision.pc-numbers-auto-label
  status: accepted
  decision: 番号を選んでいないプレイヤーの選択肢は「自動」とし、どの番号に入るかは画面に出さない
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。番号は参加が確定した順に空いているところへ入るが、Discord のチャンネルを作ったあとは前に入った番号も引き継ぐため、画面では確かな番号を言えない
```

## 10. 未決定事項

なし。
