# 利用規約 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92（ボード「利用規約」。入口は「サービスについて」「ランディング」「ログインの案内」「アプリ設定」）
- 関連する計画: なし

## 1. 目的

利用者が、シナプレ管理くんを使うときの条件、してはいけないこと、困ったときの求め方を、いつでも確かめられるようにする。Discord のアプリの認証に要る「サービス利用規約へのリンク」と、登録されたシナリオの権利者が掲載の削除を求める窓口（Issue #25）を兼ねる。

## 2. 利用者と権限

ログインの有無によらず、だれでも読める。

```criteria
- id: terms.access.guest-can-view
  kind: behavior
  status: active
  statement: 未ログインの利用者が利用規約（/terms）を開くと、ログインの案内のダイアログを出さずに、見出し「利用規約」と本文が表示される
```

## 3. 範囲

### 対象

- 利用規約のページ（`/terms`）と、そこへの導線
- 権利者が掲載の削除を求める方法の案内

### 範囲外

- 情報の取扱い（[requirements-privacy.md](requirements-privacy.md)）。問い合わせ先は同じものを使う
- アプリの中の通報の画面。問い合わせで受ける（Issue #25）
- シナリオの登録の画面に出す注意書き（[requirements-scenarios-new.md](requirements-scenarios-new.md) の `scenarios.new.submit.terms-note`）

## 4. 利用者の流れ

1. ログインの案内・初回の登録・シナリオの登録で、続けると利用規約に同意したものとみなされると知り、必要なら新しいタブで読む
2. 「サービスについて」（どの画面でもクイック操作から開ける）・アプリ設定・トップのフッターから、いつでも開ける
3. 退会したいときは、アプリ設定から退会する（[requirements-settings-withdrawal.md](requirements-settings-withdrawal.md)）。掲載の削除を求めたいときと、自分で退会の操作ができないときは、ページの問い合わせ先にメールを送る

## 5. 機能要件

### 5.1 書いてあること

本文の正本は `src/app/(main)/terms/_components/content.ts`。利用の条件や機能の約束（料金、Bot がすること、退会の方法など）が変わる変更では、同じ変更の中で本文と日付を直す。

```criteria
- id: terms.content.sections
  kind: behavior
  status: active
  statement: 利用規約を開くと、「本規約への同意」「利用資格およびアカウント」「本サービスの内容および料金」「Discord Botの利用」「登録情報の取扱い」「禁止事項」「権利侵害のお申し出」「利用者間のやり取り」「登録情報の削除および利用の制限」「本サービスの変更、停止および終了」「退会」「保証および責任の範囲」「本規約の変更」「準拠法および管轄」「お問い合わせ窓口」の節がこの順に表示される
- id: terms.content.consent-scenes
  kind: behavior
  status: active
  statement: 「本規約への同意」の節に、ログイン、利用登録またはシナリオの登録の画面で手続を続けると、規約に同意することになると表示される
- id: terms.content.login-accounts
  kind: behavior
  status: active
  statement: 「利用資格およびアカウント」の節に、DiscordかGoogleのアカウントでログインして利用登録を行うと使えることが表示される
- id: terms.content.age
  kind: behavior
  status: active
  statement: 「利用資格およびアカウント」の節に、13歳未満は利用できないことと、未成年者は法定代理人の同意を得て利用することが表示される
- id: terms.content.copyright
  kind: behavior
  status: active
  statement: 「禁止事項」の節に、権利者の許諾を得ずに文章や画像などの著作物を登録してはならないことが表示される
- id: terms.content.rights
  kind: behavior
  status: active
  statement: 「本サービスの内容および料金」の節に、掲載されている文章や画像などの権利が運営者または各権利者に帰属することと、自分が権利を持つ場合と法令で認められる場合を除いて、許諾なくサービスの外で使ってはならないことが表示される
- id: terms.content.takedown
  kind: behavior
  status: active
  statement: 「権利侵害のお申し出」の節に、掲載の削除などを問い合わせ窓口に申し出られることと、申し出に書く内容が表示される
- id: terms.content.withdrawal
  kind: behavior
  status: active
  statement: 「退会」の節に、アプリ設定からいつでも退会できること、取り消せないこと、ほかに主催者がいない終わっていないセッションは中止になり、ほかのセッションからは外れること、操作できない人は問い合わせ窓口に連絡できることが表示される
- id: terms.content.liability
  kind: behavior
  status: active
  statement: 「保証および責任の範囲」の節に、重大な過失を除く過失による賠償は通常の損害に限り1人合計3,000円を上限とすることと、故意または重大な過失による損害と、人の生命または身体の侵害による損害にはその限定を適用しないことが表示される
- id: terms.content.bot-deletion
  kind: behavior
  status: active
  statement: 「Discord Botの利用」の節に、終了または中止したセッション用のチャンネルが、お知らせから7日が経過した後に自動で削除されることが表示される
- id: terms.content.contact-mail
  kind: behavior
  status: active
  statement: 「お問い合わせ窓口」の節に問い合わせ先のメールアドレスが表示され、押すとその宛先でメールを書き始められる
```

### 5.2 導線

```criteria
- id: terms.entry.landing-footer
  kind: behavior
  status: active
  statement: トップのフッターに「利用規約」のリンクが表示され、リンク先は利用規約のページである
- id: terms.entry.about
  kind: behavior
  status: active
  statement: 「サービスについて」のページに「利用規約を見る」のリンクが表示され、リンク先は利用規約のページである
- id: terms.entry.settings
  kind: behavior
  status: active
  statement: アプリ設定のアカウントの欄の下に「利用規約」のリンクが表示され、リンク先は利用規約のページである
- id: terms.entry.login-prompt
  kind: behavior
  status: active
  statement: 「ログイン / 新規登録」の案内を開くと、ログイン方法を選ぶ前に、続けると利用規約に同意したものとみなされる旨と「利用規約」のリンクが見え、押すと新しいタブで利用規約のページが開く
- id: terms.entry.signup
  kind: behavior
  status: active
  statement: 初回の登録の1手順目を開くと、「次へ」のすぐ上に、続けると利用規約に同意したものとみなされる旨と「利用規約」のリンクが見え、押すと新しいタブで利用規約のページが開き、元のタブの入力した内容は残る
- id: terms.entry.unregistered-read
  kind: behavior
  status: active
  statement: 初回の登録を終えていない人が利用規約のページを開くと、プロフィール設定のダイアログは開かず、本文を読める
```

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

なし。固定の文章だけを表示し、データを読まない。

## 8. 非機能要件

なし。

## 9. 決定事項

```decisions
- id: terms.decision.path
  status: accepted
  decision: 置き場所は /terms にする
  reason: Discord の開発者ポータルに登録する URL なので、短く変わらないものにするため（Issue 25 の方針、2026-12-25）
- id: terms.decision.formal-wording
  status: accepted
  decision: 本文は、プライバシーポリシーと同じ改まった言葉使いで書き、画面の形も同じにする
  reason: 利用者との契約の内容を示す文書であり、privacy.decision.formal-wording と同じ理由が当てはまるため
- id: terms.decision.consent-by-continuing
  status: accepted
  decision: 同意のチェック欄は置かず、ログインの案内と初回の登録の1手順目では、押すボタンのすぐ上に、続けると利用規約に同意したものとみなされると表示する。シナリオの登録でも、ボタンの近くの注意書きで同じことを示す（2026-12-25 ユーザー判断）
  reason: 民法第548条の2第1項は、定型約款を契約の内容とする旨をあらかじめ相手方に表示していた場合も、合意したものとみなすため。初回の登録は必ず通るので、案内を開かずにログインした人にも表示される。シナリオの登録でも示すのは、規約より前に登録を終えた人は先の2つを見ないため
  rejected:
    - チェック欄を必須にする: 同意は確かになるが、登録の手順が1つ増える
- id: terms.decision.rights-in-terms
  status: accepted
  decision: 掲載されている画像や文章の権利の帰属と、外で使うときに権利者の許諾が要ることは、サービス自体の権利の条項にまとめて書き、画面の画像ごとには注意書きを出さない。法令で認められる使い方は除く
  reason: 著作物の利用に許諾が要ることは法律で決まっており、ほかのサービスでもよくある「各権利者に帰属する」の条項で足りるため（2026-12-25 ユーザー判断）。法令で認められる使い方まで禁じると、利用者の権利を不当に狭めるため
- id: terms.decision.entry-from-about
  status: accepted
  decision: ログイン後のふだんの画面からの入口は、クイック操作の「サービスについて」のページと、アプリ設定の下に置く。プライバシーポリシーも同じ場所に並べる
  reason: 規約はときどき確かめるもので、いつも見える所に並べると邪魔になる（2026-12-25 にユーザーが、クイック操作に並べた画面を見て判断）。「サービスについて」はどの画面からも開ける
  rejected:
    - クイック操作のいちばん下に2つのリンクを並べる: ふだんの操作の中で邪魔になる
    - 全画面の下にフッターを置く: 一覧と詳細を並べる画面は画面の高さに収めて中だけを送るので、フッターを置く場所が無い
- id: terms.decision.takedown-by-mail
  status: accepted
  decision: 権利者からの申し出は、プライバシーポリシーと同じ問い合わせ先のメールで受け、通報の画面は作らない
  reason: 権利者はログインできるとは限らず、申し出には連絡先が書かれるため（Issue 25 の方針、2026-12-25）
- id: terms.decision.limited-liability
  status: accepted
  decision: 責任を負わないと言い切らず、重大な過失を除く過失のときは逸失利益と特別の損害を除いた通常の損害に限って1人合計3,000円まで賠償し、故意と重大な過失による損害と、人の生命・身体の損害は限定しないと書く
  reason: 個人の運営なので負担を抑えたいというユーザーの希望（2026-12-25）による。消費者契約法第8条第1項は、責任をすべて免除する条項と、故意・重大な過失の責任の一部を免除する条項を無効とし、同条第3項は、重大な過失を除く過失だけに当てはまると明らかにしていない限定を無効とするため、有効な形はこれに限られる。生命・身体の損害を除くのは、軽い過失でも賠償を制限すると同法第10条で無効になりうると、消費者庁の逐条解説（事例10-6）が述べているため。金額の理由は terms.decision.liability-cap-amount に書く
  rejected:
    - 一切の責任を負わないと書く: 無効になり、上限も効かなくなる
- id: terms.decision.liability-cap-amount
  status: accepted
  decision: 賠償の上限は、利用者1人につき合計3,000円にする（2026-12-25 ユーザー決定）
  reason: >-
    個人の運営なので負担を抑えたいというユーザーの希望と、条項を無効にされにくくすることの釣り合いを取った。
    上限が低すぎると、全部の免除と同じとみられて消費者契約法第10条などで条項ごと無効になり、上限なしになるおそれがある。いくらなら足りるかのはっきりした線引きは見つからなかった。
    情報漏えいの裁判例の下のほうに近い額を目安にした。ベネッセの事件は1人3,300円、Yahoo!BB の事件は1人5,500円（https://scan.netsecurity.ne.jp/article/2025/11/11/53993.html の解説による）。
    ほかのサービスが無料の利用者に置く上限は1,000円か1万円が多く、3,000円はその間になる（3,000円ちょうどの例は見つからなかった）。
    例は2026-12-25に各規約を要約で読んだもので、原文の全体は確かめていない。
    1,000円は OshiVista（https://cosoado-lab.com/OshiVista/terms）と kaune（支払いが無い人。https://keichapp.com/app/kaune/terms/）。
    1万円はウチシスナビ（https://uchisys-navi.com/terms）とサーコミュニケーション（https://surc.online/apps/terms/）。
    利用料や支払い額を上限にし、無料なら実質0円になるのは kawagame（https://kawagame.com/disclaimer/）と encer（https://shiwake.encer.co.jp/terms）。
    見直すのは、有料の機能を設けるとき、扱う個人情報が増えるとき、上限の有効性や漏えいの賠償額についての裁判例・法律が変わったとき。
  rejected:
    - 5,000円にする（はじめの案）。裁判例により近く無効とされにくいが、運営者の負担が増える
    - 1,000円にする。負担は最も小さいが、低すぎて条項ごと無効とされるおそれが高まる
    - 利用料を上限にする。無料なので実質0円になり、全部の免除とみなされるおそれがある
- id: terms.decision.no-advance-notice
  status: accepted
  decision: 変更・停止・終了と、規約違反への措置は予告なく行えるとし、終了のお知らせは可能な範囲、措置の理由は事後に伝えるとする
  reason: 日数を約束すると、守れないときに運営者の違反になるため（負担を抑えたいというユーザーの希望、2026-12-25）
- id: terms.decision.takedown-inquiry
  status: accepted
  decision: 権利侵害の申し出を受けたときは、登録した利用者に照会し、7日のうちに反対が無ければ削除することがあると書く
  reason: 情報流通プラットフォーム対処法第3条第2項が、この手順で削除した場合に、登録した人への賠償の責任を負わないと定めているため
- id: terms.decision.jurisdiction-by-law
  status: accepted
  decision: 裁判所を1か所に限る定めを置かず、法令の定めに従うと書く
  reason: 消費者との専属的合意管轄は、消費者団体から不当だと指摘された例があり裁判例も分かれているため
- id: terms.decision.change-notice
  status: accepted
  decision: 規約を変えるときは、効力が発生する日を定めて、その日までにサービス上に載せる。不利益になる変更は、内容に応じた期間をおく（日数は約束しない）
  reason: 民法第548条の4が、効力の発生する時期を定めて、変更する旨・内容・時期を周知することを求めているため
```

## 10. 未決定事項

- 既に登録を終えた利用者は、ログインの案内を開かないと同意の表示を見ない。リリースのときに、規約を定めたことをどう知らせるか（ユーザーの判断待ち）
