# 配布ページから読み込む 要件定義書

- 状態: 確定
- 画面モック: なし
- 関連する計画: scenario-auto-import（6a40b053）、import-url-detection（6a40b053）、scenario-new-import-mock-redesign（507a4c44）

## 1. 目的

この機能はやめた（`scenarios.decision.import-withdrawn`）。以下は、もう一度作るときの手がかりとして、当時の約束を残したもの。

BOOTH・TALTO に配布ページがあるシナリオを、URL を貼るだけで登録できるようにする。配布ページからは事実の情報（シナリオ名・作者・人数・時間）だけを読み込み、読み間違いは登録の前に直せる。配布ページから判別できないゲームシステムとハンドアウト形式は、利用者が選ぶ。登録の約束のうち、ここに書かないものは [requirements-scenarios-new.md](requirements-scenarios-new.md) に従う。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。登録の権限と回数の制限は [requirements-scenarios-new.md](requirements-scenarios-new.md) の 2 と 8 に従う。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし（読み込む画面ではログインを案内する） | URL を読み込む、登録する |
| ログイン済み（MEMBER） | URL を読み込む（1分に5回まで）、読み込んだ内容を直して登録する | BOOTH・TALTO 以外のページを読み込む |
| 運営（MODERATOR） | MEMBER のすべて。回数の制限を受けない | 同上 |

```criteria
- id: scenarios.import.access.guest-login-required
  kind: behavior
  status: retired
  statement: 未ログインの利用者が配布ページから読み込む画面を開くと、フォームの代わりに「シナリオを読み込むにはログインが必要です」と表示される
- id: scenarios.import.access.guest-keeps-url
  kind: behavior
  status: retired
  statement: 未ログインの利用者が読み込む URL を指定した読み込む画面を開いてログインすると、同じ URL を指定した読み込む画面に戻る
- id: scenarios.import.access.parse-requires-login
  kind: authorization
  status: retired
  statement: ログインしていない呼び出しで URL を読み込む操作を実行すると「ログインが必要です」のエラーを返し、配布ページへは取りに行かない
- id: scenarios.import.access.create-requires-login
  kind: authorization
  status: retired
  statement: ログインしていない呼び出しで読み込んだ内容を登録する操作を実行すると「ログインが必要です」のエラーを返し、シナリオは作られない
```

## 3. 範囲

### 対象

- 配布ページから読み込む画面（`/scenarios/import`）の、URL を貼る・確かめる・登録する手順
- URL を指定して開いたときの自動の読み込み
- BOOTH・TALTO から読み込む項目と、読み込みの安全上の制限
- 読み込みの回数の制限
- 利用規約と削除の要請の窓口への案内（planned）

### 範囲外

- 登録の入口のダイアログと、手で入力する登録の画面（[requirements-scenarios-new.md](requirements-scenarios-new.md)）
- BOOTH・TALTO 以外のサイト（今は対応しない。足すときは要件を足す）
- 概要・表紙の画像・ゲームシステム・タグを配布ページから読み込むこと（`scenarios.decision.import-facts-only`）
- 読み込んだ結果のキャッシュ（計画 scenario-auto-import（6a40b053） で見送り）

## 4. 利用者の流れ

ログイン済みの利用者:

1. 「シナリオを登録」のダイアログの「URLから読み込む」、登録の画面の「URLから読み込む」のどれかから、読み込む画面を開く
   - 登録の画面の配布URLの欄の案内から開くと、入れた URL の読み込みがすぐ始まる
2. 配布ページの URL を貼って「読み込む」を押す
   - BOOTH・TALTO 以外の URL なら、配布ページへは取りに行かずに理由が出る
   - 既に登録されている配布ページなら、その旨と、既にあるシナリオへのリンクが出る
3. 「確かめる」の手順で、読み込んだシナリオ名・作者・人数・時間を確かめ、必要なら直す。ゲームシステムとハンドアウト形式を選ぶ。表紙の画像・概要・タグも入れられる
   - 別の URL にするときは「URLを入れ直す」で最初の手順に戻る
4. 「この内容で登録」を押すと、「シナリオを登録しました」と出て、登録したシナリオの詳細に移る。配布URLには読み込んだページの URL が入る

## 5. 機能要件

### 5.1 URL を貼る

```criteria
- id: scenarios.import.url.steps
  kind: behavior
  status: retired
  statement: 読み込む画面に「URL を貼る」「確かめる」「登録」の手順が並び、今の手順が示される。済んだ手順には済みの印が付く
- id: scenarios.import.url.sites
  kind: behavior
  status: retired
  statement: 読み込む画面の「読み込めるサイト」に、BOOTH と TALTO が表示される
- id: scenarios.import.url.parsing
  kind: behavior
  status: retired
  statement: 「読み込む」を押してから結果が返るまで、URL の欄と「読み込む」は使えず、ボタンは「解析中...」と表示される
- id: scenarios.import.url.success
  kind: behavior
  status: retired
  statement: BOOTH か TALTO の配布ページの URL を貼って「読み込む」を押すと、「確かめる」の手順に移り、読み込めた項目の数が「N項目を読み込みました。」と表示される
- id: scenarios.import.url.manual-link
  kind: behavior
  status: retired
  statement: 読み込む画面の「手動で入力する場合はこちら」を押すと、登録の画面に移る
- id: scenarios.import.url.query-auto
  kind: behavior
  status: retired
  statement: 読み込む URL を指定して読み込む画面を開くと、その URL が欄に入り、押さなくても読み込みが始まる
- id: scenarios.import.url.query-failed
  kind: behavior
  status: retired
  statement: URL を指定して開いた読み込みに失敗すると、失敗の理由が表示され、その URL は欄に残る
```

### 5.2 確かめる

```criteria
- id: scenarios.import.review.read-fields
  kind: behavior
  status: retired
  statement: 配布ページから読み込めたシナリオ名・作者名・プレイ人数・プレイ時間が、「読み込んだ項目」の欄に入っている
- id: scenarios.import.review.unread-empty
  kind: behavior
  status: retired
  statement: 配布ページから読み込めなかった項目は、欄が空で、「読み込み」の印が付かない
- id: scenarios.import.review.read-mark
  kind: behavior
  status: retired
  statement: 読み込めた項目には「読み込み」の印が付き、値を変えると印が「直した」に変わって「元に戻す」が表示される
- id: scenarios.import.review.revert
  kind: behavior
  status: retired
  statement: 「元に戻す」を押すと、その項目が読み込んだ値に戻り、印が「読み込み」に戻る
- id: scenarios.import.review.all-editable
  kind: behavior
  status: retired
  statement: 読み込んだ項目は、どのサイトから読み込んだものでもすべて直せる
- id: scenarios.import.review.choices-unselected
  kind: behavior
  status: retired
  statement: 「確かめる」の手順に移った直後、ゲームシステムとハンドアウト形式はどれも選ばれておらず、「残りの2項目を選ぶと登録できます。」と表示される
- id: scenarios.import.review.optional-empty
  kind: behavior
  status: retired
  statement: 「確かめる」の手順に移った直後、表紙の画像・概要・タグは入っておらず、利用者が入れられる
- id: scenarios.import.review.source
  kind: behavior
  status: retired
  statement: 「読み込んだページ」に、サイト名・ページの題名・URL と「配布ページを開く」が表示され、押すと配布ページが新しいタブで開く
- id: scenarios.import.review.retry-url
  kind: behavior
  status: retired
  statement: 「URLを入れ直す」を押すと、読み込んだ内容を捨てて「URL を貼る」の手順に戻る
```

### 5.3 登録する

```criteria
- id: scenarios.import.submit.success
  kind: behavior
  status: retired
  statement: ゲームシステムとハンドアウト形式を選んで「この内容で登録」を押すと、「シナリオを登録しました」と表示され、登録したシナリオの詳細に移る
- id: scenarios.import.submit.persisted
  kind: behavior
  status: retired
  statement: 登録したシナリオの詳細に、確かめる手順で直したあとの値と、選んだゲームシステム・ハンドアウト形式が表示される
- id: scenarios.import.submit.distribute-url
  kind: behavior
  status: retired
  statement: 読み込んで登録したシナリオの詳細の配布URLは、読み込んだページの URL になる
- id: scenarios.import.submit.choices-required
  kind: behavior
  status: retired
  statement: ゲームシステムかハンドアウト形式を選ばずに「この内容で登録」を押すと、その欄の下に理由が表示され、シナリオは作られない
- id: scenarios.import.submit.no-double-submit
  kind: behavior
  status: retired
  statement: 「この内容で登録」を押してから応答が返るまで、ボタンは「登録中...」になって押せず、「URLを入れ直す」も押せず、シナリオは1件しか作られない
```

### 5.4 利用規約と削除の要請

読み込んだ情報の権利者が掲載に気づいて対応を求められるようにする（計画 scenario-auto-import（6a40b053） の「利用規約・通報機能」）。利用規約のページと、権利者からの掲載の削除の求めは [requirements-terms.md](requirements-terms.md) が正本。表紙の画像の権利の確認は [requirements-scenarios-new.md](requirements-scenarios-new.md) の `scenarios.new.submit.image-rights-confirm`。

```criteria
- id: scenarios.import.rights.copyright-note
  kind: behavior
  status: retired
  statement: 「確かめる」の手順に、「タイトル・作者名・プレイ人数・時間は事実情報として自動取得しています。概要文や画像は著作権保護のため手動入力としています。掲載内容に問題がある場合はお知らせください。」と表示される
- id: scenarios.import.rights.terms-link
  kind: behavior
  status: retired
  statement: 読み込む画面の著作権の注記に、利用規約へのリンクが表示され、押すと利用規約の「著作権者の許諾なく画像・文章を登録しない」の項が表示される
- id: scenarios.import.rights.takedown-contact
  kind: behavior
  status: retired
  statement: 読み込む画面の著作権の注記に、権利者が掲載の削除を求める窓口が表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: scenarios.import.rule.source-recorded
  kind: invariant
  status: retired
  statement: 読み込んで登録したシナリオには、読み込んだサイト（BOOTH か TALTO）とページの URL と読み込んだ日時が記録され、手で入力して登録したシナリオは手入力として記録される
```

重複したシナリオを作らない約束（DB で守るもの）は、登録の経路によらないので [requirements-scenarios-new.md](requirements-scenarios-new.md) の 6 に置く。

## 7. 入力の検証とエラー時の振る舞い

表は概要で、約束の正本は下の criteria。読み込んだあとの各項目の上限は [requirements-scenarios-new.md](requirements-scenarios-new.md) の 7 と同じ。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| シナリオURL | 必須、https、BOOTH（booth.pm）か TALTO（talto.cc）のページ | 欄の下に理由を出し、配布ページへは取りに行かない。サーバーも受け付けない |
| ゲームシステム・ハンドアウト形式 | 必須 | 欄の下に理由を出す。サーバーも受け付けない |
| そのほかの項目 | 登録の画面と同じ | 登録の画面と同じ |

```criteria
- id: scenarios.import.validation.url-required
  kind: behavior
  status: retired
  statement: URL の欄を空のまま「読み込む」を押すと、欄の下に「URLを入力してください」が表示され、読み込みは始まらない
- id: scenarios.import.validation.url-unsupported
  kind: behavior
  status: retired
  statement: BOOTH・TALTO 以外の URL を入れて「読み込む」を押すと、欄の下に「BOOTH か TALTO のページの URL を入力してください」が表示され、読み込みは始まらない
- id: scenarios.import.validation.url-allowed-hosts
  kind: constraint
  status: retired
  statement: https でない URL、BOOTH・TALTO 以外のホスト、内部のアドレス（localhost・プライベートの IP）を読み込む操作を実行すると、サーバーは受け付けず、そのアドレスへは取りに行かない
- id: scenarios.import.validation.same-limits-as-new
  kind: constraint
  status: retired
  statement: 読み込んだ内容を登録する操作でも、シナリオ名・作者名・概要・プレイ人数・プレイ時間・表紙の画像の上限と最小 ≦ 最大は登録の画面と同じで、超えた値はサーバーが受け付けず、シナリオは作られない
- id: scenarios.import.error.parse-failed
  kind: behavior
  status: retired
  statement: 配布ページへの通信・相手のサイトの応答・ページの読み取りのどれかに失敗したとき（BOOTH・TALTO のどちらでも）、URL を欄に残したまま「ページを読み込めませんでした。URLを確認するか、手動で入力してください」と表示され、もう一度「読み込む」を押せる
- id: scenarios.import.error.save-failed
  kind: behavior
  status: retired
  statement: DB の失敗でシナリオを保存できなかったとき、入力を保ったまま「シナリオの作成に失敗しました」と表示され、もう一度「この内容で登録」を押せる
- id: scenarios.import.validation.already-registered
  kind: behavior
  status: retired
  statement: 既にシナリオの配布URLになっているページの URL を読み込むと、「このURLのシナリオは既に登録されています」と、既にあるシナリオの詳細へのリンクが表示され、「確かめる」の手順には移らない
- id: scenarios.import.validation.already-registered-no-fetch
  kind: constraint
  status: retired
  statement: 既にシナリオの配布URLになっている URL を読み込む操作を実行すると、サーバーは配布ページへ取りに行かずにエラーを返す
- id: scenarios.import.validation.duplicate-on-submit
  kind: behavior
  status: retired
  statement: 読み込んでから登録するまでの間に、同じ配布URLか、同じゲームシステムに同じ名前のシナリオが登録されたとき、「この内容で登録」を押すと入力を保ったまま理由と既にあるシナリオの詳細へのリンクが表示され、シナリオは作られない
- id: scenarios.import.validation.duplicate-on-submit-server
  kind: constraint
  status: retired
  statement: 読み込んだ内容を登録する操作でも、同じ配布URLのシナリオか、同じゲームシステムに同じ名前のシナリオが既にあると、サーバーは受け付けず、シナリオは作られない
- id: scenarios.import.error.limit-reached
  kind: behavior
  status: retired
  statement: 読み込みか登録の回数の上限に達して受け付けられなかったとき、「しばらく時間をおいてから再度お試しください」と表示され、上限の数値と残りの回数は表示されない
```

重複したときの文言は、登録の画面と同じ（[requirements-scenarios-new.md](requirements-scenarios-new.md) の `scenarios.new.validation.duplicate-name`・`scenarios.new.validation.duplicate-url`）。

## 8. 非機能要件

```criteria
- id: scenarios.import.limit.parse-per-minute
  kind: constraint
  status: retired
  statement: 運営以外の利用者が URL を読み込めるのは1分に5回まで。6回目はサーバーが受け付けず、配布ページへは取りに行かない
- id: scenarios.import.fetch.timeout
  kind: constraint
  status: retired
  statement: 配布ページが10秒以内に応答しないとき、読み込みを打ち切って失敗として返す
- id: scenarios.import.fetch.size-limit
  kind: constraint
  status: retired
  statement: 大きさの宣言が5MBを超える応答は読まずに、宣言が無い応答は読んだ量が5MBに達した時点で読むのをやめて、読み込みを失敗として返す
- id: scenarios.import.fetch.no-redirect-outside
  kind: constraint
  status: retired
  statement: 配布ページの応答が BOOTH・TALTO 以外のホストへのリダイレクトのとき、その先へは取りに行かない
- id: scenarios.import.a11y.step-announced
  kind: constraint
  status: retired
  statement: 手順が変わると「手順：確かめる」のように今の手順が読み上げられ、新しい手順の見出しにフォーカスが移る
- id: scenarios.import.a11y.auto-parse-error-focus
  kind: constraint
  status: retired
  statement: URL を指定して開いた読み込みに失敗すると、失敗の理由が読み上げられ、その表示にフォーカスが移る
```

## 9. 決定事項

```decisions
- id: scenarios.decision.import-facts-only
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 配布ページから読み込むのは、シナリオ名・作者・プレイ人数・プレイ時間の事実の情報だけにする。概要と表紙の画像は読み込まず、利用者が入れる
  reason: 概要文や画像は著作物で、配布ページから写すと権利の問題になりうるため（計画 scenario-auto-import（6a40b053））
  rejected:
    - 概要の冒頭だけを読み込む、要約して入れる（scenario-new-import-mock-redesign の案 B・C・D）: 各サイトの規約を確かめるまで見送る
- id: scenarios.decision.import-sites
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 読み込めるのは BOOTH と TALTO の https のページだけにする
  reason: TRPG のシナリオの配布で使われる主なサイトで、ページの形が安定しているため
- id: scenarios.decision.import-all-editable
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 読み込んだ項目は、読み取りの確かさにかかわらずすべて直せるようにし、読み込んだ値かどうかを印で示す
  reason: 読み取りが確かな項目でも配布ページ側の誤りがありうるため（2026-12-04 ユーザー判断。J6）
  rejected:
    - 確かに読み取れた項目は直せないようにする（計画 scenario-auto-import（6a40b053） の当初の案）: 配布ページの誤りを直せない
- id: scenarios.decision.import-choose-system
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: ゲームシステムとハンドアウト形式は配布ページから推定せず、未選択から利用者が選ぶ
  reason: 配布ページの書き方がまちまちで推定を誤りやすく、誤ったまま登録されるのを防ぐため
- id: scenarios.decision.import-distribute-url
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 読み込んで登録するシナリオの配布URLには、読み込んだページの URL を入れ、確かめる手順では変えられないようにする
  reason: 読み込んだ情報の出所を配布ページとして示し、権利者がたどれるようにするため
- id: scenarios.decision.import-client-domain-check
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: URL のドメインは、読み込みを始める前にブラウザでも確かめる
  reason: 対応していない URL で待たせずに理由を出せるため。サーバーでも同じ確認をする（計画 import-url-detection（6a40b053））
- id: scenarios.decision.import-no-done-screen
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 読み込んで登録したあとの流れは、手で入力する登録と同じ（`scenarios.decision.new-after-submit`）。読み込み用の完了の画面は作らない
  reason: 登録のあとの流れを2つの入口でそろえるため（J8）
  rejected:
    - 完了の画面と「続けて読み込む」（画面モックの案）: 続けて何件も読み込む使い方は少なく、詳細で確かめる方が多い
- id: scenarios.decision.import-fetch-safety
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 配布ページを取りに行くときは、許したホスト以外へ行かない、10秒で打ち切る、5MB までしか読まない、名乗りの User-Agent を付ける
  reason: 利用者が渡した URL をサーバーが取りに行くので、内部のアドレスや大きな応答を悪用されないようにするため（計画 scenario-auto-import（6a40b053））
- id: scenarios.decision.import-fetch-strict
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 許したホストかどうかはリダイレクトの先でも確かめ、5MB の上限は応答の大きさの宣言が無くても読んだ量で守る
  reason: 入口の URL だけを確かめても、リダイレクトや大きさを宣言しない応答で制限をすり抜けられるため（2026-12-19 ユーザー判断）
  rejected:
    - 今の実装の範囲（入口の URL の確認と、宣言された大きさの確認）だけを約束にする: 決めた方針の抜け道が残る
- id: scenarios.decision.import-error-message
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 配布ページの読み込みに失敗したときは、通信・相手のサイト・読み取りのどこで失敗しても同じ日本語の文言を出し、URL を欄に残す。対応していない URL・既に登録済み・回数の上限は、それぞれの理由を出す
  reason: 内部の英語のエラーをそのまま見せても利用者は対処できず、手で入力する道を示す方が役に立つため（2026-12-19 ユーザー判断）
- id: scenarios.decision.import-duplicate-link
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 既に登録されている配布ページを読み込んだときや、登録の時点で重複したときは、既にあるシナリオの詳細へのリンクを出す。登録の時点でも重複を確かめ直す
  reason: 登録しようとした人が既にあるシナリオをそのまま使えるようにするため。読み込みから登録までの間に別の人が登録することがあるため（2026-12-19 ユーザー判断）
- id: scenarios.decision.import-rights
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 利用規約への案内・削除の要請の窓口・表紙の画像の権利の確認は、決まっているが後で作る（planned）
  reason: 利用規約のページと、BOOTH・TALTO の運営元への事前の連絡が済んでから一緒に出すため（2026-12-19 ユーザー判断）
- id: scenarios.decision.import-withdrawn
  status: accepted
  decision: 配布ページから読み込む機能（画面・取得の処理・入口）をやめる。URL の転送や、機能を切り替える設定は置かない
  reason: 課金を始める予定があり、BOOTH は共通利用規約（14条3項）がサービスの外での営利の利用を禁じ、TALTO の読み込みは公開されていない API に頼っているため。許諾の問い合わせは GitHub の Issue（#25）で扱う。機能が最後にあったコミットは 0465dd1e77eb5f58c81053e06435d9bf5969ba12（2026-12 ユーザー判断）
  rejected:
    - 設定で隠してコードを残す、画面だけを消して取得の処理を残す: 使わないコードが残る
    - 許諾が取れるまで続ける: 課金の開始と同時に規約上のリスクを抱える
```

## 10. 未決定事項

なし
