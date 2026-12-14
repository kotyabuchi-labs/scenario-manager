# シナリオの登録・取り込みをモックに合わせる

## Context

画面モック「画面モック（フロストトーン）」（https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92、ボード ScenarioNew / ScenarioImport、あわせて DialogsScenario の「登録の入口」）に合わせて、次の2画面の見た目と構造を作り直す。機能は原則として足さない。モックにあって実装に無いものは「モックにあるが実装に無い」の節に挙げ、作るかどうかの判断材料を付ける。

- シナリオの登録 `/scenarios/new`（`src/app/(main)/scenarios/new/`）
- 配布ページからの取り込み `/scenarios/import`（`src/app/(main)/scenarios/import/`。BOOTH・TALTO の URL を解析して登録フォームに入れる）

どちらも旧デザインのまま（`PageHeader` と白いカード1枚、スライダー、丸のラジオ）。セッション作成（`/sessions/new`）は同じ「作成・入力の画面」の型（左に目次、本体に節、右にプレビュー、下に送信の帯）で刷新済みなので、その作りを土台にする。

モックは PC（1920px）だけを描いている。スマホ（390px）・読み込み中・解析中・エラーは、刷新済みのセッション作成の慣習に合わせる。

### モックと今の実装の差（画面ごと）

#### 登録（ScenarioNew）

| 部位 | モック | 今の実装 | 対応 |
|---|---|---|---|
| 外枠 | 左パネル 312（「一覧に戻る」・見出し「シナリオを登録」・入力の目次4行・「配布ページから読み込む」のカード）＋右の面（節4つ＋右に固定のプレビュー 300＋下端の送信の帯） | `PageHeader`（戻る・h1・右に「URLからインポート」）＋中央寄せの白いカード1枚 | 作り直す。セッション作成と同じ外枠 |
| 見出し | 左パネルの h2「シナリオを登録」。h1 が無い | `PageHeader` の h1「シナリオを登録」 | 左パネルの見出しを h1 にする（E2E `fixed-routes` が h1 を見ている。セッション作成と同じ） |
| 目次 | 基本（必須あり）・概要とタグ・プレイ条件・配布（任意）。済みは塗りのチェック、未は枠 | 無し | `SectionToc appearance="progress"` |
| 節「基本」 | 左にサムネイル（220×150・「画像を選ぶ」・「JPEG・PNG・WebP・GIF、5MBまで」）、右にシナリオ名（必須）、その下にゲームシステム（必須・選択欄）と作者名を2列。下にハンドアウト形式（必須・説明つき3枚のカード） | 画像（正方形のドロップ領域・「600×600pxに自動リサイズ」）、右に名前・システム・HO（丸のラジオ・必須印なし・既定「なし」）・作者を縦に積む | 並べ替え。HO は `RadioGroup variant="card"` |
| 節「概要とタグ」 | 概要＋「56 / 2000」。タグは並びが変わらないトグル（選ぶとチェックの印） | 概要（文字数なし）。タグは選んだものが先頭に移り、× で外す | 文字数を出す。タグは並びを固定した `Chip`（`aria-pressed`） |
| 節「プレイ条件」 | 人数・時間をそれぞれ数値入力2つ＋「〜」＋単位 | スライダー（人数 1〜10、時間 1〜48） | `NumberInput` に置き換える |
| 節「配布」 | 配布URLだけ | 配布URL＋BOOTH/TALTO の URL を入れると誘導の帯（`role="note"`・「インポートへ移動」） | 誘導の帯は残す（モックに無いが既存の機能）。見た目だけ合わせる |
| プレビュー | 「一覧での見え方」のカード＋「登録後も詳細画面から編集できます。」 | 無し | 新規。一覧のカード `ScenarioCard` をリンクにしない形で使う。注記の文言は変える（M5） |
| 送信の帯 | 状態の文（「必須項目はすべて入力済みです」）・キャンセル（一覧へのリンク）・「登録する」（チェックの印） | 区切り線の下にキャンセル（`router.back()`）・登録する | 作り直す |
| 取り込みへの導線 | 左パネルのカード「配布ページから読み込む」＋「URL から読み込む」 | ヘッダー右のリンク「URLからインポート」 | 左パネルへ移す |
| 読み込み中 | （無し） | `PageHeaderSkeleton`＋旧フォームの形 | 新しい外枠の形に作り直す |

#### 取り込み（ScenarioImport）

| 部位 | モック | 今の実装 | 対応 |
|---|---|---|---|
| 外枠 | 左パネル（「シナリオ登録に戻る」・h2「配布ページから読み込む」・手順3つ（`aria-current="step"`）・「読み込めるサイト」のカード）＋右の面 | `PageHeader`（戻る→`/scenarios`・h1「URLからシナリオをインポート」）＋カード | 作り直す（登録と同じ外枠） |
| 1. URL を貼る | 幅 720 のカード。h1「配布ページの URL を貼ってください」と説明、「シナリオURL」、入力と「読み込む」を横並び、補足（エラー時はエラー）、区切りの下に「配布ページがないシナリオは、手で入力して登録します。」＋「手で入力する」 | h2「URLからシナリオ情報をインポート」・「対応サイト: Booth, TALTO」・入力・「手動で入力する場合はこちら」「取り込む」 | 作り直す（文言は J1・J2） |
| 解析中・自動解析の失敗 | 描かれていない | スピナー「URLを解析中...」、`?url=` の自動解析が失敗したときの帯（`data-testid="auto-parse-error"`、フォーカスを移す） | 残し、見た目だけ合わせる |
| 2. 確かめる: 状態の帯 | 「6項目を読み込みました。残りの N 項目を選ぶと登録できます。」（`role="status"`） | 「インポート元: Booth」＋「配布ページを見る」 | 帯を作る。数は読み込めた項目から数える |
| 2. 自分で選ぶ項目 | 「必須」のバッジ。システム（チップの radio 6つ）＋推定の文（「ページの本文に…とありました」）、HO（説明つき3枚） | 「手動入力」の中に Select と丸のラジオ（既定「なし」） | 節を作る（システムの部品は J9、推定の文は M2） |
| 2. 読み込んだ項目 | 名前（全幅）・作者・人数・時間（数値入力）・概要。それぞれに「読み込み」のバッジ。「直してから登録できます」 | 名前（直せる）・作者（信頼度が高いと readOnly と鍵）・人数/時間（信頼度が高いと readOnly の文字、そうでなければスライダー） | 節を作る。すべて直せる（J6）。概要は読み込まない（M1） |
| 2. サムネイル・概要・タグ | 概要とサムネイルは「読み込む」扱い。タグは無い | 手動入力（画像・概要・タグ）＋著作権の注記 | J7 |
| 2. 右の列 | 「読み込んだページ」のカード（サムネイル・BOOTH の印・ページの題名・URL・「配布ページを開く」）＋「配布URLとして、このページのURLも一緒に登録します。」 | 上の帯に出所とリンク | 右の列に移す（サムネイルは M3） |
| 2. 送信の帯 | 左に「URLを入れ直す」、右に状態の文と「この内容で登録」（未選択の間は `aria-disabled`、押すと文が赤） | 「戻る」・「登録する」 | 作り直す |
| 3. 登録した | 同じ面で「シナリオを登録しました」＋「シナリオを見る」「続けて読み込む」 | トースト＋詳細へ遷移 | J8 |

#### 部品ごと

| 部品 | モック | 今の実装 | 方針 |
|---|---|---|---|
| 入力欄 | `.field` 高さ48・地が一段暗い・フォーカスで枠 | `Input` 既定 | `Input size="form" focusStyle="field"`（セッション作成と同じ） |
| 1つを選ぶ | `.opt role="radio"` | `Radio`（丸）/ `Select` | HO は `RadioGroup variant="card" orientation="horizontal"`、システムは `Select`（J9） |
| タグ | `.opt aria-pressed`＋チェックの印 | `Chip selected removable`、選択が先頭へ移る | `Chip`（`aria-pressed`）。並びは固定（J13） |
| 人数・時間 | `input type="number"` ×2 | `Slider` | `NumberInput`（Ark。`aria-label` で名前を付ける） |
| サムネイル | 破線の箱＋画像アイコン | `FileUpload compact square` | `FileUpload` を使う。今の形で 220×150 にできなければ、`FileUpload` にバリアントを足す（`react-rules.md`） |
| 目次 | `.row`（済み/未） | 無し | `SectionToc appearance="progress"` |
| 手順 | `ol > li aria-current="step"` | 無し | 画面だけの部品 `ImportSteps`（`SignupSteps` は横並び・2段の専用部品なので共通にしない） |
| 必須の印 | 「必須」12px・エラーの色 | `FormField required` | `FormField required requiredText="必須"` |
| 「読み込み」「必須」のバッジ | 緑（`#d9eadf`）・桃（`#f3dde6`） | 無し | 既存の `Badge` / `Pill` のトーンから同じ色を使う（推測: `Badge` の `success` と `recruiting` が当たる。Storybook で確かめる） |
| 戻るリンク | 矢印＋「一覧に戻る」 | `PageHeader` の戻る | `browseCompactBackLink`（セッション作成と同じ） |
| 送信の帯 | 面の下端に固定 | フォームの下 | 共通の外枠の送信の帯（Batch 1） |
| プレビューのカード | 一覧のカード | 無し | `ScenarioCard` をリンクにしない形で使う（J11） |

## 決定事項

推奨案で決めたもの。変えたい点があれば指摘してもらう。判断が要るものは次の「要ユーザー判断」に分けた。

| 項目 | 方針 | 理由 |
|------|------|------|
| 外枠 | セッション作成の作り（`TwoPaneLayout` の `shell`・`twoPaneGrid`、`BrowsePanel` の `surface({ layout: 'detail' })`、`ScrollArea`、右に固定のプレビュー、下端の送信の帯）をそのまま使う。2列に切り替わる幅も同じ（コンテナクエリ 1072px） | `consistency.md` の「作成・入力の画面」。同じ型の画面を同じ作りにする |
| 見出しのレベル | 左パネルの見出しを h1。節は h2。取り込みの URL のカードの見出しは h2 | 1ページに h1 は1つ（axe・E2E）。取り込みは手順が変わっても h1 を変えない |
| 入力欄の大きさ | `Input`・`Textarea`・`Select`・`NumberInput` は `size="form"`・`focusStyle="field"` | セッション作成と同じ |
| ハンドアウト形式 | `RadioGroup variant="card" orientation="horizontal"`。説明はモックの文（なし: ハンドアウトを使わない / 公開: 全員が同じ内容を読む / 秘匿: PLごとに秘密がある）を部品の定数に置く | モックどおり。セッション作成の参加種別と同じ部品 |
| 人数・時間の入力 | `NumberInput` を2つ（「〜」と単位は `aria-hidden`）。人数は 1〜20（スキーマと同じ）、時間は時間単位の整数で 1〜48（今のスライダーと同じ上限）。DB とスキーマは分のまま。フォームの値は分のまま持ち、表示と入力のときに時間へ換算する | スキーマ・adapter・テストを変えずに済む |
| 目次の完了の印 | 「基本」は「必須」と出し、名前・システム・HO がそろえば済み。ほかの節は「任意」と出し、チェックは付けない | セッション作成で決めた慣習（任意の節にチェックが付くと誤解されやすい） |
| 配布URLの誘導の帯 | 残す（`role="note"`・`aria-live="polite"`、300ms のデバウンス）。置き場所は「配布」の節の中、見た目は左パネルのカードと同じ面 | 既存の機能（`import-url-detection.md`）。E2E がある |
| 送信の帯（登録） | 状態の文（未入力の必須があれば「シナリオ名・ゲームシステム・ハンドアウト形式を入力してください」のように足りないものを並べる。そろえば「必須項目はすべて入力済みです」）、「キャンセル」（`/scenarios` へのリンク）、「登録する」 | モックどおり。セッション作成は `Link` で一覧へ戻る |
| 押せない「登録する」 | 必須が足りない間は `aria-disabled` と状態の文で理由を示す。押されたら `handleSubmit` の検証を走らせて欄ごとのエラーを出し、状態の文をエラーの色にする | `consistency.md`「押せない状態は `aria-disabled` と理由の文で」。プロフィール設定と同じ。モックの「押すと文が赤」 |
| 送信後 | 今のまま（トースト「シナリオを登録しました」→ `/scenarios/[id]`） | 機能を変えない（取り込みの完了画面は J8） |
| 取り込みの手順 | `ImportSteps`（`ol aria-label="手順"`、今の手順に `aria-current="step"`、済みは印と読み上げ用の「（済み）」）を取り込みの `_components/` に作る。スマホでは隠す | モックどおり。スマホでは目次と同じく隠し、本体の見出しで今の手順を示す |
| 取り込みの出所 | 右の列のカード（サイトの印・読み込んだ題名（`parsedData.title` の値そのまま）・URL・「配布ページを開く」（新しいタブ））。サイト名はモックどおり「BOOTH」「TALTO」 | モックどおり。左の入力欄の名前は直せるので、元の題名は右に残す |
| 読み込んだ項目の数 | シナリオ名・作者名・プレイ人数・プレイ時間の4項目のうち、値が取れたものを数える（純粋な関数とテスト） | 今のデータで出せる。モックの「6」は概要とサムネイルを含む数（M1） |
| 読み込んだ項目は直せる | 名前・作者・人数・時間は、信頼度にかかわらずすべて直せる（readOnly をやめる）。読み込んだ元の値は右の列の「読み込んだページ」のカードに残す。直した欄は「読み込み」のバッジを「直した」に変え、欄の横の「元に戻す」で読み込んだ値に戻せる | 2026-12-04 ユーザー判断（J6 を B に）。パーサーは書き方の揺れで読み間違えうる。手で登録すれば同じ項目を自由に入れられるので、取り込みだけ直せなくしても守りにならない |
| 概要は読み込まない | 取り込みは事実の項目（名前・作者・人数・時間）だけ。概要は手で書く | 2026-12-04 ユーザー判断（一旦 A）。導入文は短くても著作物に当たりうる。保存と表示は複製・公衆送信に当たり、引用・30条の4・47条の5 のどれも通りにくい。BOOTH・TALTO の規約も未確認。案 B（冒頭の抜粋と出典）・C（下書きと確認と削除の窓口）・D（作者の許可）は、規約を調べてから改めて検討する |
| 著作権の注記 | 残す（取り込みの任意の節の下）。文言は今のまま | `scenario-auto-import.md` の方針。法的な理由 |
| `?url=` の自動解析 | 今のまま（`nuqs` の `searchParams.ts`、失敗時の帯とフォーカス） | 既存の機能。E2E Tier3 がある |
| Story のタイトル | `Pages/Scenarios/作成`・`Pages/Scenarios/インポート`（今の読み込み中の Story と同じ機能名）。共有の入力部品は `Pages/Scenarios/共通/Components/<部品名>` | `react-rules.md`。既存の Story ID を変えない |
| 使われなくなるもの | `src/components/blocks/PageHeader/**`、`src/components/elements/radio/**`、`src/hooks/useRangeInputs.ts`、`src/app/(main)/scenarios/_styles/pageLayout.ts`、`scenarios/new/styles.ts`、`scenarios/import/styles.ts`、`ImportScenarioForm.tsx` を削除する。`MainLayoutContent.stories.tsx` の `PageHeader` は中身の例を別の要素に置き換える | `engineering-principles.md` 原則1。どれもこの2画面だけが使っている（`PageHeader` は製品コードでは2画面だけ、ほかは Story 1つ） |
| 残すもの | `Slider`（`FilterPanel` が使う）、`Chip`、`FileUpload`、`useImageUpload`、`isImportableUrl` | ほかでも使う、またはこの計画で使い続ける |
| スキーマ | 変えない（HO の初期値は J4、URL の検証は J10 で決める）。登録と取り込みのスキーマの重複（`optionalNumberString`・画像の検証）はこの計画では整理しない | 見た目と構造の刷新の範囲外 |
| DB | マイグレーションは要らない | 列も RPC も増えない。HO・人数・時間の初期値はフォームの値だけの話 |
| アニメーション | 新しく足さない。`prefers-reduced-motion` で止めない | プロジェクトの方針 |
| Storybook の確認 | `storybook build`・`test:storybook` は回さない。各 Batch の Story の確認は、起動中の Storybook（6006）にヘッドレスの Playwright で play を流して行う | 起動中の Storybook のキャッシュを壊すため（運用の決まり） |

## 要ユーザー判断

**2026-12-04 決定**: J1〜J5・J7〜J13 は推奨どおり A。J6 は B（すべて直せる。上の決定事項）。以下は判断の記録として残す。

| # | 論点 | 選択肢 | 推奨と理由 | 影響 |
|---|---|---|---|---|
| J1 | 用語「インポート / 取り込む」と「読み込む」 | A: モックどおり画面は「読み込む」（左パネルの見出し・ボタン「読み込む」・誘導の帯「URLから読み込む」）。登録の入口のダイアログ（`ScenarioRegisterDialog`）の「URLからインポート」も「URLから読み込む」にし、モック DialogsScenario も直す。B: 画面だけモックどおりにし、ダイアログはモックどおり「URLからインポート」のまま。C: 今の「インポート / 取り込む」を残す | **A**。同じ行き先が「URL から読み込む」と「URLからインポート」に分かれると、`consistency.md`（同じ意味は同じ表示）に反する。ボードどうしがそもそも食い違っている | A は `metadata.title`（取り込み）が「配布ページから読み込む」になり、`import.spec.ts` の `toHaveTitle`、`import-redirect.spec.ts` の region 名、`DesktopHeader.test.tsx` のリンク名、`ScenarioRegisterDialog.stories.tsx`、誘導の帯の文言（`scenario-new-banner.spec.ts`）を直す |
| J2 | 「手で入力する」と「手動で入力」 | A: 「手動で入力する」に統一（取り込みのボタンとダイアログ）。B: モックどおり「手で入力する」 | **A**。ダイアログの「手動で入力」と意味が同じで、言葉をそろえる | `fixed-routes.spec.ts` の `'手動で入力する場合はこちら'`、`import-page.ts` の `/手動で入力/`（A なら正規表現はそのまま通る） |
| J3 | 取り込みの左上の戻るリンク | A: 「一覧に戻る」→ `/scenarios`。B: モックどおり「シナリオ登録に戻る」→ `/scenarios/new` | **A**。`consistency.md` の作成・入力の画面は「一覧に戻る」。手動入力への導線は URL のカードの中にある | なし（今も `/scenarios`） |
| J4 | ハンドアウト形式の初期値 | A: 両画面とも未選択から（必須として選ばせる）。B: 両画面とも今の「なし」 | **A**。モックは取り込みで「自分で選ぶ必須項目」として未選択から始めている。「なし」が黙って入ると、秘匿HOのシナリオが「HOなし」で登録されうる | フォームの既定値だけ。スキーマはそのまま（未選択なら「ハンドアウト形式を選択してください」） |
| J5 | 人数・時間の初期値 | A: 空（未設定）から。B: 今の値（人数 1〜4、時間 1〜3時間）を入れておく | **A**。今は、人数はスライダーに 1〜4 と見えていても触らなければ保存されず、時間は触らなくても 1〜3時間が保存される。どちらも入力した値ではない。数値入力なら空が「未設定」をそのまま表せる | 一覧のカードは未設定で「-」になる（`formatPlaytime`・`formatPlayerCount`）。取り込みは読み込んだ値があればそれを入れる |
| J7 | 取り込みで、サムネイル・概要・タグを入れる欄 | A: 残す（3つ目の節「自分で書く項目（任意）」に、サムネイル・シナリオ概要・タグと著作権の注記）。B: モックどおり外す | **A**。外すと、取り込みからはタグや画像を付けて登録できなくなる（詳細画面にシナリオの編集機能は無い）。機能を減らさない | 節が1つ増える（モックに無い） |
| J8 | 取り込みの完了画面（3. 登録した） | A: 作らない。今のトースト＋詳細へ遷移のまま。手順の「3 登録」は送信中に現在地にする。B: モックどおり同じ面で完了を出し、「シナリオを見る」「続けて読み込む」を置く | **A**。登録画面は詳細へ遷移する。取り込みだけ完了画面にすると振る舞いが分かれる。B は機能の追加 | B は完了の部品・Story・E2E が増える（1 Batch 程度） |
| J9 | 取り込みのゲームシステムを選ぶ部品 | A: 登録画面と同じ `Select`。B: モックどおりチップの radio | **A**。システムの数は DB 次第で増え、チップでは並びきらない（推測: 今の件数は未確認。seed が無い）。登録のモックは選択欄で、同じ項目の部品がボードで食い違っている | B は件数が多いと節が長くなる |
| J10 | URL の欄でドメインを先に確かめる | A: `urlInputSchema` に `isImportableUrl` の検証を足し、モックの文「BOOTH か TALTO のページの URL を入力してください」を出す。B: 今のまま（サーバーが「対応サイト: booth.pm, talto.cc」を返す） | **A**。対応外の URL で解析のレート制限（1分5回）を使わずに済み、文言もモックと合う。既存の関数を使うだけで新しい仕組みは要らない | `type="url"` のブラウザ検証はそのまま（E2E の `validationMessage` の確認は通る） |
| J11 | 「一覧での見え方」のカード | A: 一覧の `ScenarioCard` を、リンクにしない形で使う（作者・HO は出ない。一覧のカードに無いため）。B: モックどおり作者と HO を出すプレビュー専用のカード | **A**。セッション作成の「募集での見え方」が本物のカードを使っているのと同じ考え。B だと「一覧での見え方」が一覧と食い違う | A は `ScenarioCard` にリンクにしない表示を足す（Batch 3） |
| J12 | 作成画面の外枠のスタイルを共通にするか | A: `sessions/new/styles.ts` と `_components/styles.ts` の作成画面の型（外枠・左パネル・面・節・プレビュー・送信の帯）を `src/components/blocks/CreationLayout/styles.ts` に移し、3画面で使う。B: シナリオ側にスタイルを書き写す | **A**。使い手が3画面（セッション作成・シナリオ登録・取り込み）になる。`react-rules.md` の「2つ目の画面で必要になった時点で blocks へ」 | セッション作成の import 先が変わる（見た目は変わらない）。Batch 1 |
| J13 | 選んだタグのチェックの印 | A: 付けない（`Chip` のまま）。B: `Chip` に「選ぶと印」を足す | **A**。`Chip` は募集の絞り込み・スケジュール提出でも使っており、全部の見た目が変わる。モックの印は1ボードだけ | B は `chip` レシピの変更と関係する Story の確認 |

## モックにあるが実装に無い

| # | もの | 判断材料 | 推奨 |
|---|---|---|---|
| M1 | 取り込みで概要とサムネイルを自動で読み込む（「6項目を読み込みました」の6、「サムネイルも読み込み」、「概要・サムネイルを読み取り」の説明文） | `scenario-auto-import.md` で、転載（複製権・公衆送信権）のリスクから「概要文・画像は取り込まない」と決めている。パーサー（`ParsedScenario`）にも項目が無い | 作らない。モックの説明文と数を直す（`mock-design` スキルで ScenarioImport を直す） |
| M2 | ゲームシステムの推定（「ページの本文に「クトゥルフ神話TRPG」とありました」） | パーサーで本文からシステム名を辞書照合する処理が要る。BOOTH は自由記述で、精度は中程度と見込む（推測） | 今回は作らない。欲しければ別の Issue |
| M3 | 右の列の配布ページのサムネイル | 画像を取得・表示する処理が要る。M1 と同じ方針に当たる | 作らない。カードは画像なしの形にする |
| M4 | 取り込みの完了画面と「続けて読み込む」 | J8 | J8 の推奨どおり作らない |
| M5 | 「登録後も詳細画面から編集できます。」（登録のプレビュー下）、「詳細ページからタグやレビューを足せます。」（取り込みの完了） | シナリオの編集機能もタグを足す機能も無い（詳細画面にあるのはお気に入り・遊んだ・レビュー）。このまま出すと誤った案内になる | 文言を変える。登録のプレビュー下は「シナリオ一覧ではこのように表示されます。」（推測の文案）。モックも直す |
| M6 | プレビューの作者・HO | J11 | J11 の推奨どおり出さない |
| M7 | 選んだシステムの色を、サムネイル未設定の箱の地にする | 見た目だけだが、選んだ値によって色が変わる新しい動き | 作らない（箱は中立の地）。一覧のカードの未設定の色付けは、`ScenarioCard` の既存の表示に任せる |
| M8 | ヘッダーの簡易通知（ベル） | 全画面共通のヘッダーの話で、この2画面の範囲外 | 別の計画（通知 Issue #21） |
| M9 | スマホのモック | 無い | セッション作成の慣習に合わせる（下の「スマホ」） |

## スマホ（390px）の形

- 1列。左パネル（戻る・h1・カード）→ 本体の順に縦に積む。目次と取り込みの手順は隠す（セッション作成の `creationToc` と同じ）。
- 登録: 節 → プレビュー → 送信の帯（フォームの末尾。下のナビと重ねない）。基本の節はサムネイルを上、入力欄を下にする。システムと作者は1列。HO の3枚は縦に並べる（`RadioGroup` の card・horizontal は `sm` 未満で縦）。
- 取り込み: URL のカードは幅いっぱい。入力と「読み込む」は縦に積む。確かめる段階は 節 → 読み込んだページ → 送信の帯。
- 読めるサイトのカードと登録の「配布ページから読み込む」のカードは、スマホでも左パネルの位置（本体の上）に出す。

## 壊れそうなテスト（文言・ロールに頼っている箇所）

| ファイル | 頼っているもの | 変わる条件 | 対応する Batch |
|---|---|---|---|
| `e2e/auth/fixed-routes.spec.ts` | `/scenarios/new` の h1「シナリオを登録」（level 1・exact）、取り込みのリンク「手動で入力する場合はこちら」（exact）、ダイアログのリンク「手動で入力」 | h1 を左パネルへ移す（名前は保つ）。リンクの文言（J2） | 4・10 |
| `e2e/redirect.spec.ts` | 未ログインの `/scenarios/new` の region 名「シナリオ登録」（`metadata.title` → `LoginRequired`） | `metadata.title` を変えない限り通る | 4（確認だけ） |
| `e2e/scenarios/import-redirect.spec.ts` | region 名「シナリオをインポート」（`metadata.title`） | J1 で題名を変えると壊れる | 10 |
| `e2e/auth/scenario-new-banner.spec.ts` | `#distributeUrl`、`getByRole('note')`、文「インポートから登録してください」、リンク「インポートへ移動」、遷移先 `/scenarios/import?url=...` | 入力欄の id を保つ。文言は J1 | 5 |
| `e2e/pages/import-page.ts` | `#url`、ボタン「取り込む」、リンク `/手動で入力/`、文「対応サイト: Booth, TALTO」、`#url ~ [role="alert"]`、`data-testid="auto-parse-error"`、文「URLを解析中...」、文 `/インポート元:/`、`#name`・`#author`・`#description`、ボタン「戻る」「登録する」 | ボタン「読み込む」（J1）、対応サイトは左パネルの一覧、出所は右の列の「BOOTH」、「URLを入れ直す」「この内容で登録」 | 10 |
| `e2e/auth/import.spec.ts` | 題名 `/シナリオをインポート/`、見出し `/URLからシナリオをインポート/`、「URLを入力してください」、`type="url"` のブラウザ検証、axe（`main`）。Tier2（`E2E_LIVE_IMPORT=1` のときだけ）は `sourceBanner` に「Booth」「TALTO」、`#name` が readOnly | readOnly をやめるので、Tier2 の「`#name` に readonly」の確認は消す（今の実装ともすでに合っていない） | 10 |
| `e2e/auth.setup.ts` | `/scenarios/import` を開くだけ | 変わらない | — |
| `src/app/(main)/_components/DesktopHeader/DesktopHeader.test.tsx` | ダイアログのリンク名「手動で入力」「URLからインポート」と href | J1 の A なら「URLから読み込む」に直す | 11 |
| `src/app/(main)/scenarios/new/loading.test.tsx`・`import/loading.test.tsx` | `role="status"` の名前「シナリオ登録を読み込み中」「シナリオインポートを読み込み中」 | 名前を保てば通る（J1 の A でも読み込み中の名前は変えない） | 4・6 |
| `.storybook/tests/pages.spec.ts` | `pages-sessions-作成--filled` の目次の印・プレビューのカード・入力欄の高さ 48px、各ページの見出しの大きさ | Batch 1 の切り出しでセッション作成の見た目がずれたら壊れる | 1（回帰の確認）・5・9（シナリオの2画面を足す） |
| `src/app/(main)/sessions/new/_components/SessionForm.test.tsx` ほかセッション作成の Story | 外枠のクラス（間接的） | Batch 1 の切り出し | 1 |
| `src/app/(main)/scenarios/_components/ScenarioCard.test.tsx` | カードがリンクであること | リンクにしない表示を足す | 3 |

---

## 前提条件

- 環境: ブランチ `feature/ui-redesign-scenarios`。実装は Codex ハーネス（`codex-harness.md`）で回す。Storybook は起動中の 6006 を使い、起動・停止・`storybook build`・`test:storybook` はしない。
- データ: DB の変更なし。ライブの取り込み E2E（Tier2）は `E2E_LIVE_IMPORT=1` と `E2E_TEST_BOOTH_URL` などがあるときだけ走る。
- 事前実装: 「要ユーザー判断」の J1〜J13 は決定済み（2026-12-04）。
- 確認の手順（全 Batch 共通）:
  - lint は対象のパスを指定した `pnpm exec biome check --write <paths>`（入れ子の worktree の `biome.json` で `pnpm check` 全体が壊れるため）。
  - 型は `pnpm typecheck`。
  - vitest は `--maxWorkers=2`。
  - Story は、起動中の Storybook にヘッドレスの Playwright で play を流して確かめる（スクリプトは `node_modules/.cache/<dir>` に置き、終わったら消す）。

---

## Batch 1: 作成画面の外枠をセッション作成から切り出す

J12 が A の場合。セッション作成の見た目は変えず、スタイルの置き場だけを移す。見込み: 14ファイル、差分 約300行（ほぼ移動）。

### Step 1-1. 共通の置き場を作る

- 新規 `src/components/blocks/CreationLayout/styles.ts`・`index.ts`。
- `src/app/(main)/sessions/new/styles.ts` の `creationShell`・`creationGrid`・`creationSidebar`・`creationToc`・`creationTitle`・`creationHint`・`creationHintTitle`・`creationHintDescription`・`creationWorkspaceSurface`・`creationWorkspace`・`creationScrollArea`・`creationScrollViewport`・`creationSections`・`creationPreview`・`creationPreviewTitle`・`creationPreviewNote`・`creationSubmitBar`・`creationSubmitNote` を移す。
- `sessions/new/_components/styles.ts` の `section`・`sectionHeading`・`descriptionCount` を `creationSection`・`creationSectionHeading`・`creationFieldCount` の名前で移す。
- 中身は変えない。`css()` には値を直接書いたまま移す（`styling-rules.md`: 別ファイルの値を `css()` に渡さない。クラス名の文字列を import して `cx` で使うのは問題ない）。
- セッション固有の `creationSkeletonRoles` は `sessions/new/styles.ts` に残す。

### Step 1-2. セッション作成の参照を付け替える

- 対象: `sessions/new/_components/{SessionForm,SessionCreationSidebar,SessionCreationSidebar.stories,SessionSubmitBar,SessionRecruitmentPreview,BasicInfoSection,OtherSection}.tsx`、`ParticipantsSection/ParticipantsSection.tsx`、`ScenarioSelectSection/ScenarioSelectSection.tsx`、`sessions/new/loading.tsx`。
- 再エクスポートで旧名を残さず、使う側の import を直す（原則1）。

### Review Checkpoint: Batch 1

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/sessions/new"` 通過
- [x] セッション作成の Story（`pages-sessions-作成--*`）の play がヘッドレスで通過し、入力欄の高さ・目次・プレビューの見た目が変わっていない
- [x] `pnpm test:e2e e2e/auth/session-create.spec.ts` 通過
- [x] `/review-diff` 実行（ファイル数 > 5）
- [x] 指摘修正
- [x] コミット: `refactor(ui): 作成画面の外枠と節のスタイルを共通の置き場に移す`

## Batch 2: 登録と取り込みで共有する入力部品

見込み: 13ファイル、約450行。

### Step 2-1. 時間の換算

- 新規 `src/app/(main)/scenarios/playtimeUnits.ts`: 分→時間（表示用）、時間→分（保存用）、秒→分（取り込み用。今の `ImportScenarioForm` の「秒を時間に丸め、1〜48 に収める」を同じ結果になるよう移す）。
- テスト `src/app/(main)/scenarios/__tests__/playtimeUnits.test.ts`（端の値: 0・null・48 を超える・端数の丸め）。

### Step 2-2. 部品

`src/app/(main)/scenarios/_components/ScenarioFormFields/` に作る。RHF には依存させず、値と `onChange`・`error` を受ける部品にする（登録と取り込みでフォームの型が違うため）。

- `HandoutTypeField.tsx`: `FormField`（fieldset、`required`・`requiredText="必須"`）＋ `RadioGroup variant="card" orientation="horizontal"`。説明の文を定数で持つ。
- `TagToggleField.tsx`: fieldset/legend「タグ」＋ `Chip`（`aria-pressed`）。並びは `tags` の順のまま。
- `PlayRangeField.tsx`: fieldset/legend（「プレイ人数」「プレイ時間」）＋ `NumberInput` ×2（`aria-label`「最小プレイ人数」「最大プレイ人数」「最小プレイ時間（時間）」「最大プレイ時間（時間）」。Ark の `id` は上書きしない）＋「〜」＋単位。min・max の両方のエラーを受ける。
- `ScenarioThumbnailField.tsx`: `FileUpload`（形式・5MB）、プレビューと「外す」、補足「JPEG・PNG・WebP・GIF、5MBまで」。リサイズは呼ぶ側の `useImageUpload` のまま。今の `FileUpload` の形で 220×150 にできなければ `FileUpload` にバリアントを足す。その場合は1〜2ファイル増えるので、この部品を Batch 3 に回す。
- `styles.ts`・`index.ts`。
- Story（`Pages/Scenarios/共通/Components/<部品名>`）: 4つ。未選択・選択済み・エラー・プレビューあり（Thumbnail）。
- テスト `PlayRangeField.test.tsx`: 空の入力が `null`、時間の換算。

### Review Checkpoint: Batch 2

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios/_components/ScenarioFormFields" "src/app/(main)/scenarios/__tests__"` 通過
- [x] 4部品の Story を PC とスマホで確認（ヘッドレスの play と見た目）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `feat(scenarios): 登録と取り込みで使う入力欄の部品を作る`

## Batch 3: 登録画面の節とプレビュー

見込み: 11ファイル、約450行。この段階では旧フォームが動いたまま（新しい節はまだ使わない）。

### Step 3-1. 節の定義と節の部品

- 新規 `src/app/(main)/scenarios/new/creationSections.ts`: `basic`（基本）・`overview`（概要とタグ）・`play`（プレイ条件）・`distribute`（配布）。
- `new/_components/` に新規。どれも `useFormContext<ScenarioFormInput>` を使い、`errors` を props で受ける（`testing-patterns.md` §5: エラーを渡し忘れない）。
  - `BasicSection.tsx`: サムネイル（`ScenarioThumbnailField`）・シナリオ名（`#name`）・ゲームシステム（`Select`、`aria-label` を付ける）・作者名（`#author`）・`HandoutTypeField`。
  - `OverviewSection.tsx`: 概要（`#description`）＋文字数 `N / 2000`（`aria-describedby`）、`TagToggleField`。
  - `PlayConditionSection.tsx`: `PlayRangeField` ×2（`Controller` で分⇔時間）。
  - `DistributionSection.tsx`: 配布URL（`#distributeUrl`、リンクのアイコン）、誘導の帯（`role="note"`。文言は J1。リンクの href は `/scenarios/import?url=...` のまま）。
- `new/_components/styles.ts`: 新しい節のスタイルを足す。旧フォームのスタイルは Batch 4 で消す。

### Step 3-2. 一覧での見え方

- `src/app/(main)/scenarios/_components/ScenarioCard.tsx`: リンクにしない表示（例: `href` を渡さないときは `<article>` で描き、お気に入りの印を出さない）を足す。スタイルは同じ `styles.ts` の `cva` のバリアントで表す（使う側で上書きしない）。
- `ScenarioCard.stories.tsx` に「プレビュー」の Story、`ScenarioCard.test.tsx` にリンクにならないことのテストを足す。
- 新規 `new/_components/ScenarioListPreview.tsx`: `useWatch` で名前・システム（`systems` から名前と色）・人数・時間・タグ（`tags` から）・画像のプレビュー URL を集め、`ScenarioCard` に渡す。名前が空なら「シナリオ名」、システム未選択なら「ゲームシステム」を仮に出す（推測の文案）。注記は M5。
- `next/image` に `blob:` の URL を渡すと自動で `unoptimized` になる（推測。Next.js の画像の実装による）。Storybook と dev で、選んだ画像がプレビューに出ることを確かめる。出なければ `ScenarioCard` の `Image` に `unoptimized` を条件で渡す。

### Review Checkpoint: Batch 3

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios/_components"` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `feat(scenarios): 登録画面の節と一覧での見え方を作る`

## Batch 4: 登録画面を組み立てる

見込み: 8ファイル、約450行（旧フォーム 473行の置き換えを含む）。

### Step 4-1. フォームと左パネル・送信の帯

- `new/_components/ScenarioForm.tsx` を作り直す: `FormProvider`、`CreationLayout` の外枠、`ScrollArea`（`viewportRef` を目次へ渡す）、節4つ、`ScenarioListPreview`、`ScenarioSubmitBar`。送信の処理（画像のアップロード → `createScenarioAction` → トースト → 詳細へ）は今のまま移す。初期値は J4・J5 に従う。`form` は `aria-labelledby` で h1 とつなぐ。
- 新規 `ScenarioCreationSidebar.tsx`: 「一覧に戻る」（`/scenarios`）、h1「シナリオを登録」、`SectionToc appearance="progress"`（基本は「必須」と完了の判定、ほかは「任意」）、カード「配布ページから読み込む」＋説明＋ボタン（`/scenarios/import` へのリンク。文言は J1）。
- 新規 `ScenarioSubmitBar.tsx`: 状態の文（`output`）、「キャンセル」（`Button asChild` ＋ `Link href="/scenarios"`）、「登録する」（`aria-disabled`、`loading`、チェックのアイコン）。
- `_components/index.ts` の export を整える。

### Step 4-2. ページ・読み込み中・旧スタイルの削除

- `new/page.tsx`: `PageHeader` と外側の `div` をやめ、`ScenarioForm` だけを返す（認証・データ取得・`metadata` はそのまま）。
- `new/styles.ts` を削除。`_components/styles.ts` から旧フォームのスタイル（`form_*`・`skeleton_radioOptions`）を消す。
- `new/loading.tsx` を新しい外枠の形に作り直す（左パネル・節4つ・プレビュー・送信の帯）。`SkeletonStatus` の名前「シナリオ登録を読み込み中」は保つ。

### Review Checkpoint: Batch 4

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios/new"` 通過
- [x] `pnpm test:e2e e2e/auth/fixed-routes.spec.ts e2e/redirect.spec.ts` 通過
- [x] dev で 1920 と 390 を確認
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `feat(scenarios): シナリオの登録画面をモックに合わせる`

## Batch 5: 登録画面の Story・テスト・E2E

見込み: 11ファイル、約500行。

### Step 5-1. Story

- 新規 `new/ScenarioNewPage.stories.tsx`（`Pages/Scenarios/作成`、`PageStoryFrame`、`viewport desktop1920`）。状態: 空・空（スマホ）・入力済み・入力済み（スマホ）・入力エラー（必須なしで送信）・送信中・登録失敗（`mocked(createScenarioAction).mockResolvedValue(err(...))`）・誘導の帯（配布URLに BOOTH）・未ログイン（`LoginRequired`）。システムとタグは `scenarios/_components/ScenarioListPanel/fixtures.ts` を使う。
- 部品の Story（`Pages/Scenarios/作成/Components/<部品名>`）: `ScenarioCreationSidebar`・`ScenarioSubmitBar`・`ScenarioListPreview`・`BasicSection`・`OverviewSection`・`PlayConditionSection`・`DistributionSection`。

### Step 5-2. テスト

- 新規 `new/_components/ScenarioForm.test.tsx`（`composeStories`、`vi.mock('../actions')`）: 必須のエラーと状態の文、`aria-disabled` の切り替え、目次の完了、入力がプレビューに映る、配布URLが BOOTH のとき帯が出る（偽のタイマー）、送信で `createScenarioAction` に分単位の時間が渡る、「キャンセル」の href。
- `.storybook/tests/pages.spec.ts` に `pages-scenarios-作成--default`／`--mobile` の見出しの確認を足す（このファイルの実行は `test:storybook` を回せるときにまとめて行う）。

### Step 5-3. E2E

- `e2e/auth/scenario-new-banner.spec.ts`: 文言を J1 に合わせる。
- `e2e/auth/fixed-routes.spec.ts`: h1 の確認が通ることを確かめる（変えない見込み）。

### Review Checkpoint: Batch 5

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios"` 通過
- [x] 登録画面の全 Story の play がヘッドレスで通過
- [x] `pnpm test:e2e e2e/auth/scenario-new-banner.spec.ts e2e/auth/fixed-routes.spec.ts e2e/redirect.spec.ts` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `test(scenarios): 登録画面の Story とテストを足し、E2E の文言を合わせる`

## Batch 6: 取り込みの外枠と URL の入力

見込み: 10ファイル、約400行。この段階では、確かめる段階は旧フォーム（`ImportScenarioForm`）を新しい外枠の中に出す（Batch 8 で置き換える）。

### Step 6-1. 左パネルと手順

- 新規 `import/_components/ImportSidebar.tsx`: 「一覧に戻る」（J3）、h1（J1。A なら「配布ページから読み込む」）、`ImportSteps`、カード「読み込めるサイト」（BOOTH: booth.pm の商品ページ / TALTO: talto.cc のシナリオページ、「ゲームシステムとハンドアウト形式は配布ページから判別できないため、読み込んだあとに自分で選びます。」）。サイトの頭文字の印は `aria-hidden`。
- 新規 `import/_components/ImportSteps.tsx`: `step: 'url' | 'review' | 'submitting'`。

### Step 6-2. URL の入力

- `UrlInputStep.tsx` を作り直す: 幅 720 のカード、h2、説明、`FormField`（`id="url"`、`hint`、`error`）、入力と「読み込む」を横並び（スマホは縦）、区切りの下に手動入力への案内とリンク（J2）。解析中の表示と自動解析の失敗の帯（`role="alert"`・`tabIndex=-1`・`data-testid="auto-parse-error"`）を保つ。
- J10 が A なら `import/_components/schema.ts` の `urlInputSchema` に `isImportableUrl` の `refine` を足す。テストは `import/__tests__/schema.test.ts` を新しく作る。
- `ImportPageContent.tsx`: `CreationLayout` の外枠・左パネル・本体の面を持ち、段階で中身を切り替える。

### Step 6-3. ページ・読み込み中・削除

- `import/page.tsx`: `PageHeader` をやめる。`metadata` は J1 に従う。
- `import/styles.ts` と `scenarios/_styles/pageLayout.ts` を削除。
- `import/loading.tsx` を新しい外枠の形にする（`SkeletonStatus` の名前は保つ）。

### Review Checkpoint: Batch 6

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios/import"` 通過
- [x] `pnpm test:e2e e2e/scenarios/import-redirect.spec.ts` 通過（J1 で題名を変えた場合は、ここで直す）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `feat(scenarios): 取り込みの外枠と URL の入力をモックに合わせる`

## Batch 7: 取り込みの確かめる段階（節と計算）

見込み: 6ファイル、約450行。

### Step 7-1. 計算を純粋な関数にする

- 新規 `import/importReview.ts`:
  - `toImportDefaults(parsed)`: フォームの初期値（名前・作者・人数・時間を分に換算、`distributeUrl`・`sourceType`・`sourceUrl`。HO は J4、システムは未選択）。
  - `countReadItems(parsed)`: 4項目のうち値が取れた数。
  - `getEditedFields(parsed, values)`: 読み込んだ値から直した項目（「直した」のバッジと「元に戻す」に使う）。
  - `getMissingChoices(values)`: 未選択の「ゲームシステム」「ハンドアウト形式」と状態の文（「ゲームシステムとハンドアウト形式を選んでください」／「登録するとシナリオ一覧に並びます」）。
- テスト `import/__tests__/importReview.test.ts`（BOOTH の高信頼・TALTO で人数だけ・すべて null）。

### Step 7-2. 節の部品

- `ImportRequiredSection.tsx`: 見出し「自分で選ぶ項目」＋「必須」のバッジ。ゲームシステム（J9）、`HandoutTypeField`。
- `ImportReadSection.tsx`: 見出し「読み込んだ項目」＋補足。名前（全幅、`#name`）・作者（`#author`）・`PlayRangeField` ×2。すべて直せる。値を読み込めた欄のラベルに「読み込み」のバッジを付け、直したら「直した」に変えて「元に戻す」を出す。補足は「読み間違いがあれば直してから登録できます」。
- `ImportOptionalSection.tsx`（J7 が A の場合）: 「自分で書く項目（任意）」。`ScenarioThumbnailField`・概要（`#description`、文字数）・`TagToggleField`・著作権の注記。
- `import/_components/styles.ts` に新しいスタイルを足す（旧スタイルは Batch 8 で消す）。

### Review Checkpoint: Batch 7

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios/import"` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `feat(scenarios): 取り込みで確かめる項目の節を作る`

## Batch 8: 取り込みの確かめる段階を組み立て、旧部品を消す

見込み: 12ファイル、約450行（削除を含む）。

### Step 8-1. 組み立て

- 新規 `ImportSourceAside.tsx`: h2「読み込んだページ」、カード（サイトの印・題名・URL（`word-break`）・「配布ページを開く」（`target="_blank"`、`rel="noopener noreferrer"`、外部リンクの印））、注記「配布URLとして、このページのURLも一緒に登録します。」。
- 新規 `ImportSubmitBar.tsx`: 左に「URLを入れ直す」（`onBack`）、右に状態の文（`id` を付けて `aria-describedby`）と「この内容で登録」（`aria-disabled`、`loading`）。押せない間に押したら状態の文をエラーの色にする。
- 新規 `ImportReviewForm.tsx`: `FormProvider`、上端の `role="status"` の帯（「N項目を読み込みました。」＋残り）、節、右の列、送信の帯。送信の処理は今の `ImportScenarioForm` から移す。`form aria-label="読み込んだ内容を確かめる"`。
- `ImportPageContent.tsx`: `ImportReviewForm` に差し替える。送信中は手順を「登録」にする（J8 が A の場合）。

### Step 8-2. 削除

- `ImportScenarioForm.tsx`、`import/_components/styles.ts` の旧スタイル（`form_*`・`urlStep_*` の旧分）。
- `src/components/elements/radio/**`（`radio.tsx`・`styles.ts`・`index.ts`・`radio.stories.tsx`・`radio.test.tsx`）と `src/hooks/useRangeInputs.ts`。この Batch で使う所がなくなる。消す前に `grep` で確かめる。

### Review Checkpoint: Batch 8

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios" src/components/elements` 通過
- [x] dev で `?url=` の自動解析と、手で URL を入れたときの流れを確認（外部サイトにアクセスする。Storybook のモックで代えてもよい）→ 部品の Story で確認。段階をまたぐ流れとフォーカスの移動は Batch 9 のページ Story の play で確かめる
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `feat(scenarios): 取り込みで確かめる段階をモックに合わせ、使わなくなった部品を消す`

## Batch 9: 取り込みの Story

見込み: 9ファイル、約450行。

### Step 9-1. ページ全体

- 新規 `import/ScenarioImportPage.stories.tsx`（`Pages/Scenarios/インポート`）: URL入力・URL入力（スマホ）・対応外の URL（J10）・解析中・自動解析の失敗（`initialUrl` ＋ `mocked(parseScenarioUrlAction).mockResolvedValue(err(...))`）・確かめる（BOOTH・高信頼）・確かめる（TALTO・人数と時間なし）・確かめる（スマホ）・未選択で登録を押した・登録失敗・未ログイン。確かめる段階には `play` で URL を入れて「読み込む」を押して入る（`__mocks__/actions.ts` を使う。必要なら `parseScenarioUrlAction` のモックの返す値を Story ごとに変える）。

### Step 9-2. 部品

- `Pages/Scenarios/インポート/Components/<部品名>`: `ImportSidebar`・`ImportSteps`・`UrlInputStep`・`ImportRequiredSection`・`ImportReadSection`・`ImportOptionalSection`・`ImportSourceAside`・`ImportSubmitBar`。

### Review Checkpoint: Batch 9

- [x] biome・`pnpm typecheck` 通過
- [x] 全 Story の play がヘッドレスで通過し、PC とスマホで見た目を確認、axe（`color-contrast` を除く）でダイアログ外を含め違反が無い
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `docs(storybook): 取り込みの画面と部品の Story を足す`

## Batch 10: 取り込みのテストと E2E

見込み: 7ファイル、約350行。

### Step 10-1. 単体テスト

- 新規 `import/_components/ImportReviewForm.test.tsx`（`composeStories`）: 帯の数、直すと「直した」に変わり「元に戻す」で戻る、未選択の状態の文と `aria-disabled`、送信で `createImportedScenarioAction` に `sourceType`・`sourceUrl`・`distributeUrl`・分単位の時間が渡る、「URLを入れ直す」で URL の段階に戻る。
- 新規 `import/_components/UrlInputStep.test.tsx`: 空の URL のエラー、対応外の URL（J10）、手動入力のリンク。

### Step 10-2. E2E

- `e2e/pages/import-page.ts`: ボタン・リンク・対応サイト・出所・戻る・登録のロケーターを新しい名前に合わせる。出所は右の列（`complementary`「読み込んだページ」）の中で探す。
- `e2e/auth/import.spec.ts`: 題名・見出し・対応サイトの確認を直す。Tier2 の「`#name` に readonly」の確認を消し、読み込んだ値が欄に入ることを確かめる形にする（すべて直せる）。
- `e2e/auth/fixed-routes.spec.ts`: 手動入力のリンク名（J2）。
- `e2e/scenarios/import-redirect.spec.ts`: region 名（J1）。
- `.storybook/tests/pages.spec.ts` に `pages-scenarios-インポート--default`／`--mobile` の見出しの確認を足す。

### Review Checkpoint: Batch 10

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios/import"` 通過
- [x] `pnpm test:e2e e2e/auth/import.spec.ts e2e/auth/fixed-routes.spec.ts e2e/scenarios/import-redirect.spec.ts e2e/redirect.spec.ts` 通過
- [x] （任意）`E2E_LIVE_IMPORT=1` と URL の環境変数を付けて Tier2 を流す
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] コミット: `test(scenarios): 取り込みのテストを足し、E2E のロケーターを新しい画面に合わせる`

## Batch 11: 片付けと全体の確認

見込み: 11ファイル、約150行（ほぼ削除）。

### Step 11-1. `PageHeader` の削除

- `src/components/blocks/PageHeader/**`（7ファイル）を削除。
- `src/app/(main)/_components/MainLayoutContent/MainLayoutContent.stories.tsx` の中身の例を、`PageHeader` ではない要素（見出しと段落など）に置き換える。

### Step 11-2. 登録の入口のダイアログの言葉（J1 が A の場合）

- `src/components/blocks/ScenarioRegisterDialog/ScenarioRegisterDialog.tsx`（と Story）のリンク名を「URLから読み込む」にする。`DesktopHeader.test.tsx` を直す。
- モック DialogsScenario・ScenarioImport・ScenarioNew の文言（J1・J2・M1・M5）を `mock-design` スキルで直す。モックの修正は別の作業として扱い、ここではやることを記録するだけ。

### Step 11-3. 全体の確認

- `pnpm vitest --maxWorkers=2` を全体で流す。
- `pnpm test:e2e` を全体で流す（シナリオ・セッション作成）。

### Review Checkpoint: Batch 11

- [x] biome・`pnpm typecheck` 通過
- [x] `pnpm vitest --maxWorkers=2` 全体が通過
- [x] 2画面とセッション作成の全 Story の play がヘッドレスで通過
- [x] `pnpm test:e2e` 通過
- [x] `/review-diff` 実行（最終 Batch のため必須）
- [x] 指摘修正
- [x] コミット: `chore(ui): 使わなくなったページ見出しの部品を消し、登録の入口の言葉をそろえる`

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/components/blocks/CreationLayout/{styles,index}.ts` | 作成・入力の画面の外枠と節のスタイル（J12） |
| `src/app/(main)/scenarios/playtimeUnits.ts`・`__tests__/playtimeUnits.test.ts` | 分・時間・秒の換算 |
| `src/app/(main)/scenarios/_components/ScenarioFormFields/{HandoutTypeField,TagToggleField,PlayRangeField,ScenarioThumbnailField}.tsx`・`styles.ts`・`index.ts`・各 `.stories.tsx`・`PlayRangeField.test.tsx` | 登録と取り込みで共有する入力欄 |
| `src/app/(main)/scenarios/new/creationSections.ts` | 登録の節の id と名前 |
| `src/app/(main)/scenarios/new/_components/{BasicSection,OverviewSection,PlayConditionSection,DistributionSection,ScenarioListPreview,ScenarioCreationSidebar,ScenarioSubmitBar}.tsx`・各 `.stories.tsx` | 登録画面の部品 |
| `src/app/(main)/scenarios/new/ScenarioNewPage.stories.tsx`・`_components/ScenarioForm.test.tsx` | 登録のページ Story・テスト |
| `src/app/(main)/scenarios/import/importReview.ts`・`__tests__/importReview.test.ts` | 取り込みの初期値・数・未選択 |
| `src/app/(main)/scenarios/import/_components/{ImportSidebar,ImportSteps,ImportReviewForm,ImportRequiredSection,ImportReadSection,ImportOptionalSection,ImportSourceAside,ImportSubmitBar}.tsx`・各 `.stories.tsx` | 取り込みの部品 |
| `src/app/(main)/scenarios/import/ScenarioImportPage.stories.tsx`・`_components/{ImportReviewForm,UrlInputStep}.test.tsx`・`__tests__/schema.test.ts`（J10） | 取り込みのページ Story・テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/app/(main)/sessions/new/{styles.ts,loading.tsx}`・`_components/{styles.ts,SessionForm,SessionCreationSidebar,SessionCreationSidebar.stories,SessionSubmitBar,SessionRecruitmentPreview,BasicInfoSection,OtherSection}.tsx`・`ParticipantsSection/ParticipantsSection.tsx`・`ScenarioSelectSection/ScenarioSelectSection.tsx` | 共通の外枠のスタイルへ import を付け替える（見た目は変えない） |
| `src/app/(main)/scenarios/_components/{ScenarioCard.tsx,styles.ts,ScenarioCard.stories.tsx,ScenarioCard.test.tsx}` | リンクにしない表示を足す |
| `src/app/(main)/scenarios/new/{page,loading}.tsx`・`_components/{ScenarioForm.tsx,styles.ts,index.ts}` | 作り直す |
| `src/app/(main)/scenarios/import/{page,loading}.tsx`・`_components/{ImportPageContent,UrlInputStep}.tsx`・`_components/{styles,schema,index}.ts` | 作り直す（schema は J10） |
| `src/app/(main)/_components/MainLayoutContent/MainLayoutContent.stories.tsx` | `PageHeader` の代わりの例 |
| `src/components/blocks/ScenarioRegisterDialog/{ScenarioRegisterDialog.tsx,ScenarioRegisterDialog.stories.tsx}`・`src/app/(main)/_components/DesktopHeader/DesktopHeader.test.tsx` | J1 が A のときだけ |
| `e2e/pages/import-page.ts`・`e2e/auth/{import,fixed-routes,scenario-new-banner}.spec.ts`・`e2e/scenarios/import-redirect.spec.ts` | 文言・ロケーターの追随 |
| `.storybook/tests/pages.spec.ts` | シナリオの2画面を足す |

### 削除ファイル

| ファイル | 理由 |
|---------|------|
| `src/components/blocks/PageHeader/**` | 使う画面がなくなる |
| `src/components/elements/radio/**` | この2画面だけが使っていた |
| `src/hooks/useRangeInputs.ts` | スライダーをやめる |
| `src/app/(main)/scenarios/_styles/pageLayout.ts`・`new/styles.ts`・`import/styles.ts` | 外枠を共通の部品にする |
| `src/app/(main)/scenarios/import/_components/ImportScenarioForm.tsx` | `ImportReviewForm` に置き換える |

## 検証方法

### 自動テスト

```bash
pnpm exec biome check --write "src/app/(main)/scenarios" "src/app/(main)/sessions/new" src/components
pnpm typecheck
pnpm vitest --maxWorkers=2 "src/app/(main)/scenarios" "src/app/(main)/sessions/new" src/components
pnpm test:e2e e2e/auth/scenario-new-banner.spec.ts e2e/auth/fixed-routes.spec.ts e2e/auth/import.spec.ts e2e/auth/session-create.spec.ts e2e/redirect.spec.ts e2e/scenarios/import-redirect.spec.ts
# 任意（外部サイトにアクセスする）
E2E_LIVE_IMPORT=1 E2E_TEST_BOOTH_URL=... E2E_TEST_TALTO_URL=... pnpm test:e2e e2e/auth/import.spec.ts
```

Story の play は、起動中の Storybook にヘッドレスの Playwright で流して確かめる。`.storybook/tests/pages.spec.ts` は `test:storybook`（`storybook build` を伴う）でしか流れないため、回せるときにまとめて流す。

DB のマイグレーションは無い。

### 手動テスト

PC（1920×1080）

- [ ] 登録: モック ScenarioNew と見比べる（左パネル 312、節の順、HO の3枚、数値入力、プレビューが右に固定、送信の帯が下端に固定）
- [ ] 登録: 目次を押すと節へ移り、スクロールで現在地が変わる。必須をそろえると「基本」に済みの印が付く
- [ ] 登録: 入力がプレビューに映る（名前・システムの色・人数・時間・タグ・選んだ画像）
- [ ] 登録: 必須が足りないと「登録する」が `aria-disabled` になり、押すと欄のエラーと赤い状態の文が出る
- [ ] 登録: 配布URLに BOOTH の URL を入れると誘導の帯が出て、取り込みへ URL ごと移る
- [ ] 登録: 画像を選んで登録すると詳細へ移り、一覧のカードに画像が出る（人数・時間を空にしたときは「-」）
- [ ] 取り込み: モック ScenarioImport と見比べる（左の手順の現在地、URL のカード、確かめる段階の3節と右の列、送信の帯）
- [ ] 取り込み: 対応外の URL・空の URL・登録済みの URL でエラーが出る。`?url=` の自動解析の成功と失敗（帯にフォーカスが移る）
- [ ] 取り込み: BOOTH と TALTO の実 URL で、読み込めた項目の数と「読み込み」のバッジが合っている。直すと「直した」になり、「元に戻す」で戻る
- [ ] 取り込み: 未選択のまま「この内容で登録」を押すと文が赤くなる。選ぶと押せる。「URLを入れ直す」で URL の段階に戻る
- [ ] キーボードだけで両画面を最後まで操作でき、フォーカスの輪郭が見える

スマホ（390×844）

- [ ] 両画面が1列になり、目次・手順が隠れる。左パネルのカードは本体の上に出る
- [ ] 登録: サムネイル → 入力欄の順、HO の3枚が縦。プレビューは節の後、送信の帯はフォームの末尾で、下のナビと重ならない
- [ ] 取り込み: 入力と「読み込む」が縦に積まれる。確かめる段階は 節 → 読み込んだページ → 送信の帯
- [ ] 横にはみ出さない（長い URL・長いシナリオ名）
