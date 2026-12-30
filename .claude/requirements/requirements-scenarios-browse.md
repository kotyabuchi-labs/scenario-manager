# シナリオ一覧・検索 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: scenario-search-redesign（6a40b053）、search-layout-redesign-plan（6a40b053）、remove-intercepting-routes（6a40b053）

## 1. 目的

TRPG のシナリオを探している利用者（週末に卓を立てる GM、初心者向けを探す PL など）が、「4人で3時間くらいのクトゥルフ」「ホラーのタグが付いたもの」「あの名前のシナリオ」のような探し方のどれからでも、少ない入力で目当てのシナリオにたどり着けるようにする。条件は検索欄に文字でも、左の絞り込みの操作でも指定でき、URL で共有できる。ログインした利用者は、自分のお気に入り・プレイ記録でも絞り込める。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。シナリオ1件の詳細を見る権限と、お気に入りを保存する権限は [requirements-scenarios-detail.md](requirements-scenarios-detail.md) の 2 に従う。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | 一覧を見る、検索・絞り込み・並び替え・もっと見る、詳細を開く | 分類（お気に入り・プレイ済み・未プレイ）で絞り込む、お気に入りにする（どちらもログインを案内する） |
| ログイン済み（MEMBER） | 未ログインのすべて、自分のお気に入り・プレイ記録で絞り込む、カードからお気に入りにする | 他の利用者のお気に入り・プレイ記録で絞り込む |

```criteria
- id: scenarios.browse.access.guest-can-browse
  kind: behavior
  status: active
  statement: 未ログインの利用者が一覧を開くと、ログインを求められずにシナリオのカードが表示される
- id: scenarios.browse.access.guest-category-prompts-login
  kind: behavior
  status: active
  statement: 未ログインの利用者が分類の「お気に入り」「プレイ済み」「未プレイ」のどれかを押すと、「お気に入りやプレイ記録で絞り込むにはログインが必要です。」とログインの案内が開き、分類は「すべて」のまま変わらない
- id: scenarios.browse.access.guest-category-counts
  kind: behavior
  status: active
  statement: 未ログインの利用者が一覧を開くと、分類の件数は「すべて」にだけ表示され、「お気に入り」「プレイ済み」「未プレイ」には表示されない
- id: scenarios.browse.access.guest-category-url
  kind: behavior
  status: retired
  statement: 未ログインの利用者が分類の条件を含む一覧の URL を開くと、シナリオは表示されず、「ログインするとお気に入りやプレイ記録で絞り込めます」と「ログイン」ボタンが表示される
- id: scenarios.browse.access.guest-category-login
  kind: behavior
  status: active
  statement: 未ログインの利用者が分類の条件を含む一覧の URL を開くと、シナリオは表示されず、条件がお気に入りなら「お気に入りで絞り込むにはログインが必要です」、プレイ済み・未プレイなら「プレイ記録で絞り込むにはログインが必要です」と、「ログイン」ボタンが表示される
- id: scenarios.browse.access.guest-favorite-prompts-login
  kind: behavior
  status: active
  statement: 未ログインの利用者が一覧のカードのお気に入りボタンを押すと、「お気に入りに追加するにはログインが必要です。」とログインの案内が開き、ボタンの選択状態は変わらない
- id: scenarios.browse.access.login-returns-to-list
  kind: behavior
  status: active
  statement: 未ログインの利用者が一覧で分類またはカードのお気に入りボタンを押し、開いた案内からログインすると、押す前と同じ条件・並び順の一覧に戻る
- id: scenarios.browse.access.guest-category-returns-nothing
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで、分類（含める・除く）を指定してシナリオを検索すると、条件にかかわらずシナリオは1件も返らない
- id: scenarios.browse.access.category-own-records-only
  kind: authorization
  status: active
  statement: 利用者Aでログインした呼び出しで分類の「お気に入り」を指定して検索すると、利用者Bだけがお気に入りにしているシナリオは結果に含まれない
```

## 3. 範囲

### 対象

- 一覧（`/scenarios`）のカード・件数・もっと見る・読み込み中・0件・取得失敗の表示
- 検索欄（キーワードと `キー:値` の構文、除外、補完、「検索の書き方」）
- 左の絞り込み（分類・人数・時間・システム・タグ）と、狭い幅の絞り込みのシート
- 並び替え
- 検索条件と URL の同期、詳細へのリンクへの引き継ぎ、一覧に戻ったときの復元
- 詳細を開いたときの2ペインの切り替え、縮めた一覧（適用中の条件のチップ・絞り込みのダイアログ・「一覧に戻る」）
- 一覧のカードのお気に入りボタンの見え方と、一覧への反映
- 一覧に出るシナリオの範囲（公開範囲での絞り込み）

### 範囲外

- シナリオ1件の詳細の中身と、詳細を開いたときの見出しへのフォーカス（[requirements-scenarios-detail.md](requirements-scenarios-detail.md)）
- お気に入りの保存の約束（本人だけが保存できる・1利用者1シナリオ1件・再読み込みで残る・失敗したときの表示）。[requirements-scenarios-detail.md](requirements-scenarios-detail.md) の `scenarios.detail.favorite.*`・`scenarios.detail.error.favorite-reverts`
- 0件のときの「シナリオを登録する」から先のシナリオの登録（[requirements-scenarios-new.md](requirements-scenarios-new.md)）
- ホームや FAB のクイック検索（[requirements-fab-redesign.md](requirements-fab-redesign.md)）
- セッション作成でシナリオを選ぶときの検索（[requirements-session-flow.md](requirements-session-flow.md)）

## 4. 利用者の流れ

シナリオを探す利用者:

1. 一覧（`/scenarios`）を開く。条件なしでは、登録されたシナリオが新着順に20件並ぶ
2. 探し方に応じて条件を足す
   - 左の絞り込みで、人数・時間の範囲、システム、タグを選ぶ（押した時点で結果が変わる）
   - 検索欄に名前の一部や `tags:ホラー players:4` のような条件を書き、Enter で検索する
   - タグやシステムを2回押す、または検索欄で先頭に `-` を付けると、それを除く
3. 並び順を変える、または「もっと見る」で続きを読み込む
4. カードのシナリオ名を押して詳細を開く
   - 一覧の領域の幅が 1072px 以上なら、左に縮めた一覧、右に詳細が並ぶ。左の一覧から別のシナリオを開いたり、条件を変えたりできる
   - 一覧の領域の幅が狭いと詳細だけが出る。「一覧に戻る」かブラウザの「戻る」で、同じ条件・同じスクロール位置の一覧に戻る
5. 条件の入った URL を共有すると、相手も同じ条件の一覧を開ける

ログイン済みの利用者:

1. 分類で「お気に入り」「プレイ済み」「未プレイ」を選び、自分の記録で絞り込む
2. 気になったシナリオは、カードのハートでお気に入りにする

## 5. 機能要件

### 5.1 一覧の表示

```criteria
- id: scenarios.browse.list.card-content
  kind: behavior
  status: active
  statement: 一覧のカードには、シナリオ名・システム・プレイ人数・プレイ時間・タグが表示され、平均評価は表示されない
- id: scenarios.browse.list.total-count
  kind: behavior
  status: active
  statement: 一覧には、読み込んだ件数ではなく、条件に一致するシナリオの総件数が表示される
- id: scenarios.browse.list.first-page
  kind: behavior
  status: active
  statement: 条件に一致するシナリオが21件以上あるとき、一覧を開くと最初に20件のカードが表示され、その下に「もっと見る」ボタンが表示される
- id: scenarios.browse.list.load-more
  kind: behavior
  status: active
  statement: 「もっと見る」を押すと、表示中のカードを残したまま、続きの最大20件のカードが下に足される
- id: scenarios.browse.list.load-more-ends
  kind: behavior
  status: active
  statement: 条件に一致するシナリオをすべて表示すると、「もっと見る」ボタンは表示されない
- id: scenarios.browse.list.open-detail
  kind: behavior
  status: active
  statement: カードのシナリオ名を押すと、そのシナリオの詳細が開く
- id: scenarios.browse.list.initial-loading
  kind: behavior
  status: active
  statement: 表示できる結果がまだ無い状態で取得している間は、カードの代わりに読み込み中の枠が表示される
- id: scenarios.browse.list.refetch-keeps-results
  kind: behavior
  status: active
  statement: 条件や並び順を変えて結果を取り直している間は、前の結果のカードが表示されたまま「検索中」と表示される
- id: scenarios.browse.list.empty
  kind: behavior
  status: active
  statement: 条件に一致するシナリオが無いと、「条件に一致するシナリオが見つかりませんでした」と、「条件をリセット」「シナリオを登録する」のボタンが表示される
- id: scenarios.browse.list.empty-reset
  kind: behavior
  status: active
  statement: 0件の表示で「条件をリセット」を押すと、検索欄と絞り込みの条件がすべて外れ、条件なしの一覧が表示される
- id: scenarios.browse.list.empty-register
  kind: behavior
  status: retired
  statement: 0件の表示で「シナリオを登録する」を押すと、「シナリオを登録」のダイアログが開く
- id: scenarios.browse.list.empty-register-to-form
  kind: behavior
  status: active
  statement: 0件の表示で「シナリオを登録する」を押すと、登録の画面に移る
```

### 5.2 検索欄

検索欄の書き方の正本は、画面の「検索の書き方」。下はそのうち結果に関わる約束。

```criteria
- id: scenarios.browse.keyword.enter-to-search
  kind: behavior
  status: active
  statement: 検索欄に入力している間は結果も URL も変わらず、Enter を押すと入力した条件で検索される
- id: scenarios.browse.keyword.name-partial
  kind: behavior
  status: active
  statement: 検索欄にキーの付かない言葉を入れて検索すると、シナリオ名にその言葉を含むシナリオだけが表示される。英字の大文字と小文字は区別しない
- id: scenarios.browse.keyword.words-all
  kind: behavior
  status: active
  statement: 検索欄に空白で区切った複数の言葉を入れて検索すると、シナリオ名にそれぞれの言葉をすべて含むシナリオが、言葉の順番や間の文字にかかわらず表示される
- id: scenarios.browse.keyword.replaces-conditions
  kind: behavior
  status: active
  statement: 検索欄で検索すると、検索欄に書いた内容で条件全体が置き換わり、左の絞り込みで選んでいて検索欄に書かれていない条件は外れる
- id: scenarios.browse.keyword.key-syntax
  kind: behavior
  status: active
  statement: 検索欄に author・tags（tag）・system（systems）・players・time・is のキーを `キー:値` の形で書いて検索すると、左の絞り込みで同じ条件を選んだときと同じシナリオが表示される
- id: scenarios.browse.keyword.syncs-panel
  kind: behavior
  status: active
  statement: 検索欄でタグ・システム・人数・時間・分類を指定して検索すると、左の絞り込みがその条件を選んだ状態に変わる
- id: scenarios.browse.keyword.quoted-value
  kind: behavior
  status: active
  statement: 空白やカンマを含むタグ名・システム名・作者名は、`"` で囲んで書くと1つの名前として検索される
- id: scenarios.browse.keyword.invalid-as-word
  kind: behavior
  status: active
  statement: 知らないキー、範囲として読めない players・time の値（最小が最大より大きいものを含む）、fav・played・unplayed 以外の is の値は、エラーにならず、書いたままの言葉としてシナリオ名の検索に使われる
- id: scenarios.browse.keyword.later-wins
  kind: behavior
  status: active
  statement: 検索欄で author・players・time・is を2回以上書いて検索すると、後に書いた指定だけが使われる
- id: scenarios.browse.keyword.list-accumulates
  kind: behavior
  status: active
  statement: 検索欄で tags・system を2回以上書いて検索すると、書いたタグ・システムをすべて合わせた条件になる（tags:A tags:B は tags:A,B と同じ）
- id: scenarios.browse.keyword.include-exclude-later-wins
  kind: behavior
  status: active
  statement: 検索欄で同じタグ・システムを含める指定と除く指定を両方書いて検索すると、後に書いた方の指定が使われる
- id: scenarios.browse.keyword.exclude
  kind: behavior
  status: active
  statement: 検索欄で言葉・author・tags・system・is の先頭に `-` を付けて検索すると、それに当てはまるシナリオが結果から除かれる
- id: scenarios.browse.keyword.unknown-name-included
  kind: behavior
  status: active
  statement: 登録されていないタグ名・システム名を含める条件にして検索すると、結果は0件になり、検索欄の下に「タグ『{名前}』は見つかりません」（システムは「システム『{名前}』は見つかりません」）と表示される
- id: scenarios.browse.keyword.unknown-name-excluded
  kind: behavior
  status: active
  statement: 登録されていないタグ名・システム名を除く条件にして検索すると、検索欄の下に見つからないことが表示され、結果はその条件が無いときと同じシナリオが表示される
- id: scenarios.browse.keyword.normalized-name
  kind: behavior
  status: active
  statement: シナリオ名の検索では、ひらがなとカタカナ、全角と半角の英数字・カナを区別しない。「くとぅるふ」で「クトゥルフ」を含むシナリオが、「ＣｏＣ」で「CoC」を含むシナリオが表示される
- id: scenarios.browse.keyword.normalized-key-values
  kind: behavior
  status: active
  statement: 検索欄に書く作者・タグ・システムの名前でも、ひらがなとカタカナ、全角と半角の英数字・カナ、英字の大文字と小文字を区別しない。例えば `tags:ほらー` でタグ「ホラー」のシナリオが、`author:ヤマダ` で作者が「やまだ」のシナリオが表示される
- id: scenarios.browse.keyword.exact-name-first
  kind: behavior
  status: active
  statement: 表記の違いだけの名前を持つタグ・システムが複数あるとき、検索欄に書いた文字と同じ名前のものが条件になる
- id: scenarios.browse.keyword.completion
  kind: behavior
  status: active
  statement: 検索欄に文字を入力すると、カーソル位置の語に合うキーと、タグ・システム・分類の名前の候補が表示され、Tab で選んだ候補に補完される
- id: scenarios.browse.keyword.clear-input
  kind: behavior
  status: active
  statement: 検索欄の「検索欄をクリア」を押すと入力した文字が消え、結果と URL は変わらない
- id: scenarios.browse.keyword.syntax-help
  kind: behavior
  status: retired
  statement: 「検索の書き方」を押すと、使えるキー・除外・引用符・入力中の操作を説明するダイアログが開く
- id: scenarios.browse.keyword.syntax-examples
  kind: behavior
  status: active
  statement: 「検索の書き方」を押すと、書き方の例と、絞り込まれるシナリオを並べた表のダイアログが開く
- id: scenarios.browse.keyword.example-fill
  kind: behavior
  status: active
  statement: 「検索の書き方」の例を押すと、ダイアログが閉じて検索欄の文字がその例に置き換わり、検索欄にフォーカスが移る。結果と URL は、Enter で確定するまで変わらない
```

### 5.3 絞り込み

```criteria
- id: scenarios.browse.filter.system-any
  kind: behavior
  status: active
  statement: システムを複数選ぶと、選んだシステムのどれかのシナリオが表示される
- id: scenarios.browse.filter.tag-all
  kind: behavior
  status: active
  statement: タグを複数選ぶと、選んだタグをすべて持つシナリオだけが表示される
- id: scenarios.browse.filter.players-overlap
  kind: behavior
  status: active
  statement: プレイ人数の範囲を指定すると、シナリオの人数の範囲が指定した範囲と1人でも重なるシナリオが表示される。例えば3〜5人のシナリオは、4〜6人の指定で表示され、6〜8人の指定では表示されない
- id: scenarios.browse.filter.playtime-overlap
  kind: behavior
  status: active
  statement: プレイ時間の範囲を指定すると、シナリオの時間の範囲が指定した範囲と重なるシナリオが表示される
- id: scenarios.browse.filter.unset-range-included
  kind: behavior
  status: active
  statement: 人数または時間の範囲を指定したとき、シナリオに登録されていない側の端は制限なしとして扱う。人数も時間も登録されていないシナリオは、人数・時間の指定にかかわらず表示される
- id: scenarios.browse.filter.lower-only-unbounded
  kind: behavior
  status: active
  statement: 人数または時間の範囲を下限だけ指定すると、上限は制限なしとして扱われる。例えば `players:3-` の指定で、最少25人のシナリオも表示される
- id: scenarios.browse.filter.upper-only-unbounded
  kind: behavior
  status: active
  statement: 人数または時間の範囲を上限だけ指定すると、下限は制限なしとして扱われる。例えば `time:-4` の指定で、最長30分のシナリオも表示される
- id: scenarios.browse.filter.slider-max-unbounded
  kind: behavior
  status: active
  statement: 左の絞り込みのスライダーで上の端を最大（人数は10人+、時間は20時間+）にすると、上限は制限なしとして扱われ、最大を超えるシナリオも表示される。例えば人数を「3〜10人+」にすると、最少12人のシナリオも表示される
- id: scenarios.browse.filter.author-partial
  kind: behavior
  status: active
  statement: 作者を指定すると、作者名に指定した文字を含むシナリオだけが表示され、作者が登録されていないシナリオは表示されない
- id: scenarios.browse.filter.author-excluded-keeps-unset
  kind: behavior
  status: active
  statement: 作者を除く条件を指定すると、作者名に指定した文字を含むシナリオが除かれ、作者が登録されていないシナリオは表示されたまま残る
- id: scenarios.browse.filter.exclude-any
  kind: behavior
  status: active
  statement: タグを除く条件にすると、そのタグを1つでも持つシナリオは、ほかの条件に当てはまっても表示されない
- id: scenarios.browse.filter.category
  kind: behavior
  status: active
  statement: ログイン済みの利用者が分類の「お気に入り」を選ぶとお気に入りにしたシナリオ、「プレイ済み」を選ぶとプレイ済みにしたシナリオ、「未プレイ」を選ぶとプレイ済みにしていないシナリオだけが表示される
- id: scenarios.browse.filter.category-counts
  kind: behavior
  status: active
  statement: ログイン済みの利用者には、分類の「すべて」「お気に入り」「プレイ済み」「未プレイ」それぞれに件数が表示される
- id: scenarios.browse.filter.panel-immediate
  kind: behavior
  status: active
  statement: 左の絞り込みでシステム・タグ・分類を押すと、確定のボタンを押さずに結果と URL が変わる
- id: scenarios.browse.filter.slider-on-release
  kind: behavior
  status: active
  statement: 左の絞り込みの人数・時間のスライダーは、動かしている間は結果を変えず、動かし終えた時点で結果と URL が変わる
- id: scenarios.browse.filter.three-state
  kind: behavior
  status: active
  statement: 左の絞り込みのシステム・タグは、押すたびに「指定なし」「含む」「除外」の順に切り替わり、「除外」のものには「除外」と表示される
- id: scenarios.browse.filter.panel-syncs-keyword
  kind: behavior
  status: active
  statement: 左の絞り込みで条件を変えると、検索欄の文字がその条件を表す `キー:値` の形に書き換わる
- id: scenarios.browse.filter.clear-all
  kind: behavior
  status: active
  statement: 条件が1つでもあるときに「フィルターをクリア」を押すと、左の絞り込みの条件と検索欄の文字がすべて外れ、条件なしの一覧が表示される
- id: scenarios.browse.filter.narrow-button
  kind: behavior
  status: active
  statement: 一覧の領域の幅が 1072px 未満のときは、左の絞り込みは表示されず、代わりに「絞り込み」ボタンが表示される
- id: scenarios.browse.filter.narrow-sheet-open
  kind: behavior
  status: active
  statement: 一覧の領域の幅が 1072px 未満のときに「絞り込み」ボタンを押すと、左の絞り込みと同じ項目を持つシートが開く
- id: scenarios.browse.filter.narrow-sheet-close
  kind: behavior
  status: active
  statement: 絞り込みのシートの「{件数}件を表示」を押すと、シートが閉じて、選んだ条件の結果が表示される
```

### 5.4 並び替え

```criteria
- id: scenarios.browse.sort.options
  kind: behavior
  status: active
  statement: 並び替えでは「新着順」「古い順」「短時間順」「長時間順」を選べる
- id: scenarios.browse.sort.rating
  kind: behavior
  status: planned
  statement: 並び替えで「高評価順」を選ぶと、レビューの平均評価の高い順に並び、レビューの無いシナリオは最後に並ぶ
- id: scenarios.browse.sort.default
  kind: behavior
  status: active
  statement: 並び順を指定せずに一覧を開くと、新しく登録されたシナリオから順に並ぶ
- id: scenarios.browse.sort.oldest
  kind: behavior
  status: active
  statement: 「古い順」を選ぶと、先に登録されたシナリオから順に並ぶ
- id: scenarios.browse.sort.playtime
  kind: behavior
  status: active
  statement: 「短時間順」を選ぶとプレイ時間の最短（最短が無ければ最長）の短い順に、「長時間順」を選ぶとプレイ時間の最長（最長が無ければ最短）の長い順に並び、プレイ時間が登録されていないシナリオはどちらでも最後に並ぶ
- id: scenarios.browse.sort.tie
  kind: behavior
  status: active
  statement: 並び順の値が同じシナリオは、新しく登録されたものが先に並ぶ
```

### 5.5 URL と一覧への戻り

```criteria
- id: scenarios.browse.url.restores
  kind: behavior
  status: active
  statement: 条件と並び順を変えたあとの一覧の URL を別のタブで開くと、同じ条件・並び順の結果が表示され、検索欄と左の絞り込みにも同じ条件が表示される
- id: scenarios.browse.url.back-restores-conditions
  kind: behavior
  status: active
  statement: 条件または並び順を変えたあとにブラウザの「戻る」を押すと、変える前の条件・並び順の一覧が表示される
- id: scenarios.browse.url.detail-link-keeps-conditions
  kind: behavior
  status: active
  statement: 一覧のカードから開いた詳細の URL には、一覧の条件と並び順が含まれる
- id: scenarios.browse.url.return-restores-position
  kind: behavior
  status: active
  statement: 一覧で「もっと見る」を押してから詳細を開き、ブラウザの「戻る」で一覧に戻ると、読み込んだ分のカードとスクロール位置が戻る
  conditions:
    - id: card-area
      expectation: 一覧の領域が広く、カードの領域だけがスクロールするとき、読み込んだ分のカードとカードの領域のスクロール位置が戻る
    - id: page-scroll
      expectation: 一覧の領域の幅が 1072px 未満で、ページ全体がスクロールするとき、読み込んだ分のカードとページのスクロール位置が戻る
      reason: 狭い幅で一覧に戻る操作をブラウザで通して確かめるテストが無い。部品のテストは、スクロールの指示を出すところまでしか見られない
- id: scenarios.browse.url.return-focuses-link
  kind: behavior
  status: active
  statement: 一覧から詳細を開き、ブラウザの「戻る」で一覧に戻ると、開いたシナリオのリンクにフォーカスが置かれる
```

### 5.6 2ペイン

```criteria
- id: scenarios.browse.two-pane.wide
  kind: behavior
  status: active
  statement: 一覧の領域の幅が 1072px 以上のときに詳細を開くと、左に縮めた一覧、右に詳細が並んで表示される
- id: scenarios.browse.two-pane.narrow
  kind: behavior
  status: active
  statement: 一覧の領域の幅が 1072px 未満のときに詳細を開くと、一覧は表示されず詳細だけが表示される
- id: scenarios.browse.two-pane.direct-open
  kind: behavior
  status: active
  statement: 詳細の URL を直接開く・再読み込みしても、一覧から開いたときと同じ2ペインまたは詳細だけの表示になる
- id: scenarios.browse.two-pane.selected-row
  kind: behavior
  status: active
  statement: 縮めた一覧では、右に表示しているシナリオの行が選択中として表示される
- id: scenarios.browse.two-pane.row-opens-detail
  kind: behavior
  status: active
  statement: 2ペインの縮めた一覧で別のシナリオの行を押すと、左の一覧はそのまま、右の詳細が押したシナリオに切り替わる
- id: scenarios.browse.two-pane.back-to-list
  kind: behavior
  status: active
  statement: 縮めた一覧の「一覧に戻る」を押すと、同じ条件・並び順の一覧（詳細を閉じた表示）に戻る
- id: scenarios.browse.two-pane.chips
  kind: behavior
  status: active
  statement: 縮めた一覧には、適用中の条件（システム・タグ・人数・時間・作者・分類・除外）がチップで表示され、チップを押すとその条件だけが外れて結果が変わる
- id: scenarios.browse.two-pane.filter-dialog-draft
  kind: behavior
  status: active
  statement: 縮めた一覧の「絞り込み」で開いたダイアログでは、選んだ条件は「この条件で表示」を押すまで結果に反映されず、押さずに閉じると選ぶ前の条件に戻る
- id: scenarios.browse.two-pane.filter-outside-keeps
  kind: behavior
  status: active
  statement: 縮めた一覧の絞り込みのダイアログを開いたまま、右の詳細などダイアログの外を押しても、ダイアログは閉じず、変えた条件が残る
```

### 5.7 カードのお気に入りボタン

保存の約束（再読み込みで残る・送信中にもう一度押しても送らない・失敗したときの表示）は [requirements-scenarios-detail.md](requirements-scenarios-detail.md) の `scenarios.detail.favorite.*` と `scenarios.detail.error.favorite-reverts` に従う。ここには一覧のカードでの見え方と、一覧への反映だけを書く。

```criteria
- id: scenarios.browse.favorite.card-toggle
  kind: behavior
  status: active
  statement: ログイン済みの利用者が一覧のカードのお気に入りボタンを押すと、サーバーの応答を待たずにそのカードのボタンの選択状態が切り替わる
  conditions:
    - id: add
      expectation: お気に入りにしていないカードを押すと、応答を待たずに選択された状態になる
    - id: remove
      expectation: お気に入りにしているカードを押すと、応答を待たずに選択されていない状態になる
- id: scenarios.browse.favorite.card-outside-link
  kind: behavior
  status: active
  statement: 一覧のカードでお気に入りボタンを押しても、詳細へは移動しない
- id: scenarios.browse.favorite.other-lists-follow
  kind: behavior
  status: active
  statement: 一覧のカードでお気に入りを保存すると、ページを再読み込みしなくても、別の条件で開き直した一覧の同じシナリオのカードも同じ選択状態で表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: scenarios.browse.public-all
  kind: invariant
  status: active
  statement: 登録されたシナリオは、未ログインを含むどの利用者の検索でも対象になり、条件なしで検索した総件数は登録されたシナリオの件数と一致する
- id: scenarios.browse.category-counts-own
  kind: invariant
  status: active
  statement: ログイン済みの利用者の検索で返る分類の件数は、「すべて」が登録されたシナリオの件数、「お気に入り」「プレイ済み」「未プレイ」が本人の記録だけから数えた件数で、どの条件で検索しても変わらない
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 検索条件全体 | URL にしたときの長さが 8000 文字以下 | 検索せず、エラーを表示する |
| 検索欄の players・time の範囲 | 範囲として読める（最小 ≦ 最大） | エラーにせず、シナリオ名の検索の言葉として扱う（`scenarios.browse.keyword.invalid-as-word`） |
| 検索の1回の取得件数 | 20件まで | 拒否する |

```criteria
- id: scenarios.browse.validation.query-too-long
  kind: behavior
  status: active
  statement: 条件を足して URL にしたときの長さが 8000 文字を超えると、検索は行われず、「検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。」と表示され、それまでの結果と入力した条件はそのまま残る
  conditions:
    - id: wide-list
      expectation: 一覧の検索欄から送ったときと、左の絞り込みで条件を足したときに、検索は行われず、理由が表示され、それまでの結果と条件が残る。検索欄から送ったときは、検索欄に入力した文字も残る
    - id: compact-filter
      expectation: 詳細を開いている間の縮めた一覧の絞り込みで適用したときに、検索は行われず、理由が表示され、それまでの結果と選んだ条件が残る
- id: scenarios.browse.error.fetch-failed
  kind: behavior
  status: retired
  statement: シナリオの取得に失敗すると、「シナリオの取得に失敗しました」と「再試行」ボタンが表示され、既に表示しているカードは消えない
- id: scenarios.browse.error.fetch-failed-named
  kind: behavior
  status: active
  statement: シナリオの取得に失敗すると、「シナリオの一覧を取得できませんでした」と「再試行」ボタンが表示され、既に表示しているカードは消えない
- id: scenarios.browse.error.retry
  kind: behavior
  status: active
  statement: 取得に失敗したあとに「再試行」を押すと、失敗した取得（「もっと見る」の続きを含む）がもう一度行われ、成功すると結果が表示される
- id: scenarios.browse.error.master-failed
  kind: behavior
  status: retired
  statement: 絞り込みに使うシステムまたはタグの一覧の取得に失敗すると、一覧の代わりに「データの取得に失敗しました」と「再試行」ボタンが表示される
- id: scenarios.browse.error.master-failed-named
  kind: behavior
  status: active
  statement: 絞り込みに使うシステムまたはタグの一覧の取得に失敗すると、一覧の代わりに「システムとタグの一覧を取得できませんでした」と「再試行」ボタンが表示される
- id: scenarios.browse.error.master-retry
  kind: behavior
  status: active
  statement: システムまたはタグの一覧の取得に失敗したあとに「再試行」を押すと、もう一度取得が行われ、成功すると一覧と絞り込みが表示される
- id: scenarios.browse.error.category-counts-failed-keeps-list
  kind: behavior
  status: active
  statement: ログイン済みの利用者が分類を指定した一覧を開いたとき、分類の件数の取得だけに失敗しても、一覧の結果は表示され、ログインの案内は表示されない
- id: scenarios.browse.error.category-counts-failed-hides-counts
  kind: behavior
  status: active
  statement: ログイン済みの利用者が一覧を開いたとき、分類の件数の取得に失敗すると、分類の「すべて」「お気に入り」「プレイ済み」「未プレイ」に件数は表示されない
```


```criteria
- id: scenarios.browse.error.favorite-state
  kind: behavior
  status: active
  statement: シナリオ一覧で自分のお気に入り状態の取得に失敗した場合、各カードのお気に入りを未登録として表示せず、状態を確認できなかったことと再試行の導線を表示する
- id: scenarios.browse.error.favorite-state-api
  kind: constraint
  status: active
  statement: ログイン済みの利用者の検索で、お気に入りの状態の取得だけに失敗すると、検索の API は結果のシナリオを返し、それぞれのお気に入りを未登録（false）ではなく確認できなかったこと（null）として返す
- id: scenarios.browse.error.category-viewer-unavailable
  kind: constraint
  status: active
  statement: お気に入り・プレイ済み・未プレイの条件を付けた検索の API は、認証または利用者情報の取得に失敗すると、0件の結果ではなく503を返す
```

## 8. 非機能要件

```criteria
- id: scenarios.browse.limit.page-size
  kind: constraint
  status: active
  statement: 検索の1回の取得で返すシナリオは20件まで。20件を超える件数を指定した呼び出しは拒否される
- id: scenarios.browse.limit.narrow-detail-no-fetch
  kind: constraint
  status: active
  statement: 一覧の領域の幅が 1072px 未満で詳細だけを表示しているときは、一覧のシナリオを取得しない
- id: scenarios.browse.a11y.favorite-name
  kind: constraint
  status: active
  statement: 一覧のカードのお気に入りボタンのアクセシブル名は「「{シナリオ名}」をお気に入り」で、お気に入りにしているかどうかは aria-pressed の true と false で伝える
- id: scenarios.browse.a11y.filter-option-state
  kind: constraint
  status: active
  statement: 左の絞り込みのシステム・タグの選択肢は、アクセシブル名が「{名前}（指定なし）」「{名前}（含む）」「{名前}（除外）」のように今の状態を含む
- id: scenarios.browse.a11y.filter-option-next
  kind: constraint
  status: active
  statement: 左の絞り込みのシステム・タグの選択肢には、押すと次にどうなるか（「押すと含むに切り替わります」「押すと除外に切り替わります」「押すと条件を解除します」）が説明として関連付けられている
- id: scenarios.browse.a11y.result-count
  kind: constraint
  status: active
  statement: 条件を変えて検索が終わると、新しい総件数が操作の位置を動かさずにスクリーンリーダーで「検索結果：{件数}件」と自動で読み上げられる
- id: scenarios.browse.a11y.searching-status
  kind: constraint
  status: active
  statement: 結果を取得している間の「検索中」は、status としてスクリーンリーダーに読み上げられる
- id: scenarios.browse.a11y.unknown-name-status
  kind: constraint
  status: active
  statement: 見つからないタグ・システムの知らせは、status としてスクリーンリーダーに読み上げられる
- id: scenarios.browse.a11y.fetch-error-alert
  kind: constraint
  status: retired
  statement: 「シナリオの取得に失敗しました」は、alert としてスクリーンリーダーに読み上げられる
- id: scenarios.browse.a11y.fetch-failed-alert
  kind: constraint
  status: active
  statement: 「シナリオの一覧を取得できませんでした」は、alert としてスクリーンリーダーに読み上げられる
- id: scenarios.browse.a11y.query-too-long-alert
  kind: constraint
  status: active
  statement: 「検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。」は、alert としてスクリーンリーダーに読み上げられる
- id: scenarios.browse.a11y.selected-row-current
  kind: constraint
  status: active
  statement: 縮めた一覧で、右に表示しているシナリオの行のリンクには aria-current="page" が付く
- id: scenarios.browse.a11y.clear-keeps-focus
  kind: constraint
  status: active
  statement: 「検索欄をクリア」を押したあと、フォーカスは検索欄に移る
- id: scenarios.browse.a11y.dialog-initial-focus
  kind: constraint
  status: active
  statement: 絞り込みのシートと「検索の書き方」のダイアログを開くと、フォーカスはそれぞれの閉じるボタンに移る
- id: scenarios.browse.a11y.dialog-escape-returns-focus
  kind: constraint
  status: active
  statement: 絞り込みのシート、縮めた一覧の絞り込みのダイアログ、「検索の書き方」のダイアログを Esc で閉じると、フォーカスは開いたボタンに戻る
- id: scenarios.browse.a11y.chip-focus-next
  kind: constraint
  status: active
  statement: 縮めた一覧で、後ろにほかのチップがある条件のチップを外すと、フォーカスは次のチップに移る
- id: scenarios.browse.a11y.chip-focus-last
  kind: constraint
  status: active
  statement: 縮めた一覧で、最後の条件のチップを外し、前にほかのチップがあるときは、フォーカスは前のチップに移る
- id: scenarios.browse.a11y.chip-focus-none
  kind: constraint
  status: active
  statement: 縮めた一覧で、ただ1つ残った条件のチップを外すと、フォーカスは「絞り込み」ボタンに移る
- id: scenarios.browse.a11y.completion-arrows
  kind: constraint
  status: active
  statement: 検索欄の候補は↑と↓で選べ、最後の候補で↓を押すと最初の候補に、最初の候補で↑を押すと最後の候補に移る
- id: scenarios.browse.a11y.completion-escape
  kind: constraint
  status: active
  statement: 検索欄の候補が開いているときに Esc を押すと、候補が閉じてフォーカスは検索欄に残る
- id: scenarios.browse.a11y.completion-ime
  kind: constraint
  status: active
  statement: 日本語の変換中に Enter・↑・↓・Tab を押しても、候補の選択・補完・検索には使われず、変換の操作になる
```

## 9. 決定事項

```decisions
- id: scenarios.decision.browse-favorite-unknown-on-home
  status: accepted
  decision: ホームの新着シナリオでは、お気に入りの状態を確認できなかったとき、カードのお気に入りを出さないだけにし、知らせと再試行は出さない
  reason: ホームの新着は一覧への入口で、お気に入りは補助の表示にとどまるため。未登録に見せないことは一覧と同じにする
- id: scenarios.decision.browse-no-required-condition
  status: accepted
  decision: 検索に必須の条件を置かず、条件なしでも一覧を開ける
  reason: システム・人数・時間を必須にしていた旧仕様では、検索を始めるまでの手間が大きかったため。条件なしで眺める探し方（ブラウジング）もある
  rejected:
    - システム・人数・時間を必須にする: 検索を始めるハードルが高い
- id: scenarios.decision.browse-system-multi-select
  status: accepted
  decision: システムは複数選べ、選んだどれかのシナリオを出す
  reason: 「6版でも7版でもいい」のように、近いシステムをまとめて探す使い方があるため
  rejected:
    - システムは1つだけ選べる: 近いシステムをまとめて探せない
- id: scenarios.decision.browse-filter-only
  status: accepted
  decision: 条件は絞り込み（当てはまるものだけを出す）だけにし、マッチ度による並べ替えや、当てはまらない理由の表示はしない
  reason: マッチ度と完全一致の切り替えは概念が分かりにくかったため
  rejected:
    - マッチ度の計算と完全一致モード: 利用者に分かりにくい
- id: scenarios.decision.browse-sort-options
  status: accepted
  decision: 並び順は新着順（既定）・古い順・短時間順・長時間順の4つにする。旧仕様にあった高評価順はやめずに、後で足す約束（planned）として残す
  reason: 登録の新旧はどのシナリオにも値があり、プレイ時間は未登録のものを最後に回せば並べられるので、今すぐ探す手がかりになる。高評価順は旧仕様で約束していた探し方で、やめる判断はしていない（2026-12-19 ユーザーの判断）
  rejected:
    - 高評価順をやめる: やめる判断をしていない
- id: scenarios.decision.browse-no-rating-on-card
  status: accepted
  decision: カードに平均評価を出さない
  reason: カードには探すときに使う情報（システム・人数・時間・タグ）を優先し、情報を詰め込みすぎないため。評価は詳細で見られる
  rejected:
    - カードに星の平均評価を出す: カードの情報が多くなり、システム・人数・時間が埋もれる
- id: scenarios.decision.browse-keyword-syntax
  status: accepted
  decision: 左の絞り込みでできる指定は、すべて検索欄に `キー:値` の文字でも書けるようにする。値の書き方は GitHub の検索に合わせる（複数はカンマ、空白を含む名前は引用符、範囲は 2-4・2-・-4）
  reason: キーボードだけで条件を組み立てたい利用者と、条件を文字で共有したい利用者のため
- id: scenarios.decision.browse-keyword-words
  status: accepted
  decision: シナリオ名を探す言葉は空白で区切り、それぞれを含むものに絞る。引用符で囲んだ言葉も、空白があれば語ごとに分けて探す
  reason: 名前をうろ覚えでも見つけられるようにするため。語ごとに分けても、囲んだ並びを含むシナリオは必ず結果に残る
  rejected:
    - 引用符で囲んだ言葉は並びのまま探す: URL の `q` と検索の関数に語の区切りを別に持たせる作り直しが要り、並びで絞りたい場面はまだ無い
- id: scenarios.decision.browse-normalized-matching
  status: accepted
  decision: 検索の言葉と名前の両方を、NFKC（全角・半角）・小文字・カタカナにそろえてから比べる。対象はシナリオ名・作者・タグ・システムとし、除外の指定でも同じにする
  reason: 名前の表記は登録した人によって違い、同じ読みで見つからないと、無いものと思われてしまうため。どれか1つだけそろえると、同じ検索欄の中で当たり方が変わって分かりにくい
  rejected:
    - 読みの近い文字（「ー」と「-」、「〜」と「～」、漢字とその読み）も同じに扱う: 別の名前まで当たるようになり、そろえる範囲に切りが無い
- id: scenarios.decision.browse-keyword-replaces
  status: accepted
  decision: 検索欄と左の絞り込みは双方向に同期し、正は URL にする。検索欄で Enter を押すと、書いた内容で条件全体を置き換える
  reason: 検索欄に見えている文字と、実際に効いている条件を一致させるため（GitHub の Issue 検索と同じ）
  rejected:
    - 検索欄の内容を今の条件に足す: 検索欄に見えない条件が残り、何で絞っているかが分からなくなる
- id: scenarios.decision.browse-unknown-key-as-word
  status: accepted
  decision: 知らないキーや読めない値は、エラーにせず言葉としてシナリオ名の検索に使う
  reason: シナリオ名に「:」を含むものがあり得るため
- id: scenarios.decision.browse-unknown-name-zero
  status: accepted
  decision: 登録されていないタグ・システム名を含める条件は、条件として残して結果を0件にし、見つからないことを知らせる。除く条件のときは、知らせたうえで結果はふつうに出す
  reason: 黙って条件を捨てると、指定したつもりの条件が効いていないことに気づけないため。除く条件は、当てはまるシナリオが無いだけで結果を0件にする理由が無い
- id: scenarios.decision.browse-exclude-syntax
  status: accepted
  decision: 除外は先頭に `-` を付けて書き、OR の書き方は入れない。システムはカンマ区切りで「どれか」、タグはカンマ区切りで「すべて」
  reason: GitHub や Google の検索と同じ書き方にするため。OR を入れると書き方が複雑になる
- id: scenarios.decision.browse-three-state-checkbox
  status: accepted
  decision: 左の絞り込みのシステム・タグは、1つの選択肢を押すたびに「指定なし」「含む」「除外」と切り替える。押すと次にどうなるかの説明は画面に出さず、読み上げで伝える
  reason: 含む・除外の操作を別に並べると、選択肢の数だけ操作要素が倍になるため。説明を画面に並べると一覧が長くなる
  rejected:
    - 含む・除外のボタンを別に並べる: 操作要素が倍になり、一覧が長くなる
- id: scenarios.decision.browse-category-counts-global
  status: accepted
  decision: 分類の件数は、ほかの条件を反映しない、その利用者の全シナリオに対する件数にする
  reason: 分類の件数は「自分のお気に入りやプレイ済みが全部で何件あるか」を知る手がかりで、ほかの条件で変わると意味が分かりにくい。条件ごとに集計すると検索のたびに重い集計も要る
  rejected:
    - ほかの条件を反映した件数にする: 検索のたびに重い集計が要り、件数の意味も変わる
- id: scenarios.decision.browse-category-login
  status: accepted
  decision: 分類は本人のお気に入り・プレイ記録で判定し、未ログインでは「すべて」以外を押すとログインを案内する。分類を含む URL を未ログインで開くと0件にしてログインを案内する
  reason: お気に入り・プレイ記録は本人しか持たないため
- id: scenarios.decision.browse-unplayed-definition
  status: accepted
  decision: 「未プレイ」は、プレイ済みにしていないシナリオすべてとする
  reason: 未プレイは「まだ遊んでいないものから探す」ために使い、お気に入りなどの記録があるかどうかは関係ないため。記録の形を変えずに判定できる
  rejected:
    - 記録を何も持たないシナリオだけを未プレイにする: お気に入りにしただけで未プレイから外れ、遊んでいないものを探す目的に合わない
- id: scenarios.decision.browse-author-unset
  status: accepted
  decision: 作者で絞り込むと作者が登録されていないシナリオは出さず、作者を除く条件では作者が登録されていないシナリオを残す
  reason: 作者名で探す利用者はその作者のシナリオだけを見たく、作者を除く利用者はその作者のものを見たくないだけなので
  rejected:
    - 人数・時間と同じく、絞り込みでも作者未登録を含める: 作者で探したときに作者不明のシナリオが混ざり、探しにくい
- id: scenarios.decision.browse-unset-range-included
  status: accepted
  decision: 人数・時間が登録されていないシナリオは、人数・時間の条件にかかわらず結果に含める。片方の端だけ登録されていれば、登録された端で判定する
  reason: 登録時に人数・時間を入れていないシナリオを検索から除くと、見つける機会が失われるため
- id: scenarios.decision.browse-one-sided-range-unbounded
  status: accepted
  decision: 人数・時間の範囲を片側だけ指定したとき（検索欄の `players:3-`・`time:-4`、スライダーの最大の端）は、指定しなかった側を制限なしとして扱う
  reason: 「3人以上」「4時間以下」と指定した利用者は、その範囲のシナリオをすべて探したいため。「検索の書き方」も片側を省略できると説明している（2026-12-19 ユーザーの判断）
  rejected:
    - 指定しなかった側を人数は1〜20人、時間は1〜240時間で埋める: 最少25人・最長30分のようなシナリオが黙って外れる
- id: scenarios.decision.browse-category-counts-failure
  status: accepted
  decision: ログイン済みの利用者で分類の件数の取得だけに失敗したときは、件数を出さずに一覧はふつうに表示する。ログインの案内は未ログインの利用者にだけ出す
  reason: 件数は補助の情報で、取得できないだけで結果まで隠すと一覧が使えなくなる。ログイン済みの利用者にログインを案内すると混乱する（2026-12-19 ユーザーの判断）
  rejected:
    - 一覧の取得の失敗と同じくエラーと再試行を出す: 結果は取得できているのに、一覧が使えなくなる
- id: scenarios.decision.browse-result-count-announced
  status: accepted
  decision: 条件を変えて件数が変わったら、新しい件数を自動で読み上げる
  reason: スクリーンリーダーの利用者が、条件を変えた結果が何件になったかを、一覧まで読み進めなくても知れるようにするため（2026-12-19 ユーザーの判断）
  rejected:
    - 件数は読み進めたときに読めるだけにする: 条件を変えるたびに一覧まで戻らないと結果の件数が分からない
- id: scenarios.decision.browse-card-look-mock
  status: accepted
  decision: カードの見た目（サムネイルの有無・タグを何個まで出すか）は画面モックを正本にし、criteria にしない。カードに出す情報の種類だけを約束にする
  reason: 個数や画像の有無は見た目の調整で、変えても困る利用者がいないため（2026-12-19 ユーザーの判断）
  rejected:
    - 旧要件どおりタグを2つまでにする: 見た目の調整を約束にすると、モックを直すたびに要件定義書も直すことになる
- id: scenarios.decision.browse-load-more-button
  status: accepted
  decision: 結果は20件ずつ読み込み、続きは「もっと見る」ボタンで読み込む。読み込める件数に上限は置かない
  reason: 無限スクロールでは、一覧の下にある要素にたどり着けず、どこまで読んだかも分かりにくいため
- id: scenarios.decision.browse-fetch-error-sticky
  status: accepted
  decision: 表示済みのカードを残したまま取得の失敗を知らせるときは、見えている範囲の下端に留め、再試行の応答を待つ間も消さない
  reason: カードの下に出すだけだと、最後まで送らないと失敗に気づけず、前の条件の結果を新しい条件の結果と読み違えるため。応答を待つ間に消すと、押したボタンからフォーカスが失われる
  rejected:
    - カードの上に出す: 一覧を下へ送った状態で「もっと見る」に失敗すると、見えない
- id: scenarios.decision.browse-range-no-error
  status: accepted
  decision: 人数・時間の範囲の入力でエラーを出さない。左の絞り込みはスライダーにして範囲外や最小と最大の逆転を作れないようにし、検索欄の読めない範囲は言葉として扱う
  reason: 入力のたびにエラーを出すより、エラーになる入力をそもそも作れない方が操作が速いため
- id: scenarios.decision.browse-query-length-limit
  status: accepted
  decision: 条件を URL にした長さが 8000 文字を超えるときは検索せず、エラーを表示する。入力中の条件は消さない
  reason: 条件は URL に載り、詳細へのリンクにも引き継ぐため、長すぎる URL でサーバーが要求を拒否する（414・431）のを避ける
- id: scenarios.decision.browse-two-pane
  status: accepted
  decision: 一覧の領域の幅が 1072px 以上なら、詳細を開いても一覧を縮めて左に残す2ペインにし、狭ければ詳細だけを出す。詳細の URL を直接開いても同じ表示にする
  reason: 一覧の条件を保ったまま、複数のシナリオを見比べられるようにするため。開き方で見た目が変わると分かりにくい
  rejected:
    - アプリ内の遷移だけ2ペインにし、直接開いたときは単独のページにする: 再読み込みで見た目が変わり、固定のページ（/scenarios/new など）が 404 になる問題もあった
- id: scenarios.decision.browse-master-retry
  status: accepted
  decision: システム・タグの一覧の取得に失敗したときも、シナリオの取得の失敗と同じく「再試行」ボタンを出す
  reason: 再読み込みを知らない利用者でも、その場で立て直せるようにするため（2026-12-19 ユーザーの判断）
  rejected:
    - 再試行ボタンを出さず、再読み込みに任せる: 失敗したときに利用者が取れる操作が画面に無い
- id: scenarios.decision.browse-narrow-detail-no-fetch
  status: accepted
  decision: 一覧の領域が狭く詳細だけを表示しているときは、見えない一覧のシナリオを取得しない
  reason: 一覧の検索は重い処理で、見えない一覧のために毎回取得すると詳細の表示が遅くなるため
- id: scenarios.decision.browse-compact-dialog-draft
  status: accepted
  decision: 縮めた一覧の絞り込みは、ダイアログの中で選んでから「この条件で表示」で反映する。広い一覧の左の絞り込みは押した時点で反映する
  reason: 縮めた一覧は詳細と並んでいて結果の変化が見えにくく、まとめて決めてから反映した方が分かりやすいため
- id: scenarios.decision.browse-syntax-examples
  status: accepted
  decision: 「検索の書き方」は文章で説明せず、書き方の例と結果の表にし、例を押すと検索欄に入るようにする
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。除外・引用符・片側だけの範囲も例で示す
```

## 10. 未決定事項

なし
