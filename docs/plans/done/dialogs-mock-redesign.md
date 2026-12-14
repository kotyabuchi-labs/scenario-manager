# ダイアログ（モーダル）をモックに合わせて作り直す

## Context

画面モック（フロストトーン、キャンバス Version 100）の Dialogs・DialogsFeedback・DialogsScenario・DialogsSession・DialogsSessionGM・DialogsSessionTools・DialogsAccount・Applications に合わせて、アプリのダイアログを作り直す。見た目の正本は `docs/designs/mocks/frost/parts/Dialogs*.part.html` と `Applications.part.html`、決まりは `.claude/skills/mock-design/references/consistency.md` の「ダイアログ（モーダル）」にある。

今の実装の課題は次の4つ。

- 形が4通りある。共通の `Modal`（`src/components/elements/modal/modal.tsx`）のほかに、`AuthPromptDialog`・`ScenarioRegisterDialog`・`SignupModal` がそれぞれ Ark UI の `Dialog.Root` を直に組んでいる。`Modal` には区切り線と、使われていない `headerVariant="danger"` がある。どのダイアログでも開いたときのフォーカスは面そのもの（`initialFocusEl={() => contentRef.current}`）に置かれ、幕を押すと閉じる（`closeOnInteractOutside`）。
- 確認の部品が無い。確認は `Modal` を使って画面ごとに組まれている（申請の拒否・参加申請の取り消し・セッションの取り消し・フィードバックの削除）。リンクの削除だけは行の中の確認（`LinkItem`）になっている。`role="alertdialog"`・`aria-describedby`・取り消しのボタンへのフォーカスは、どこにも無い。
- 取り消しのボタンの言葉がそろっていない（「やめる」「後で」「セッションを続ける」「継続する」）。
- 危ない操作のボタン（`variant="solid" status="danger"`）は `red.500` の地で、モックのエラー色（`#8a2f3c`）より明るい。

モックは PC だけを描いている。スマホのシート（`mobileSheet`）、送信中の表示、入力の誤りの表示は今の挙動のまま残す。

## 今のダイアログの一覧（調査結果）

| ダイアログ | ファイル | 今の見出し・ボタン | 閉じ方・フォーカス | Story / テスト |
|---|---|---|---|---|
| 共通 `Modal` | `src/components/elements/modal/modal.tsx`・`styles.ts`・`ModalCloseButton.tsx`・`ModalDismissButton.tsx` | size sm=420px(`105`)/md=560px(`contentWidth.compact`)/lg=`breakpoint-sm`。見出しの下と footer の上に `hr`。`headerVariant`・`headerIcon` は未使用 | 幕・Escape・× で閉じる。フォーカスは面 | stories / test あり |
| フィードバックを送る・編集（`FeedbackModal`） | `src/components/blocks/FeedbackModal/FeedbackModal.tsx` | 「フィードバックを送る」/「フィードバックを編集」。種類4タイル（警告・電球・モニタ・吹き出し）、「タイトル」「詳しく」、公開の注記と自動送信の注記、キャンセル / 送信する・更新する。上限・完了も同じ面に出す | mobileSheet。送信中は閉じない | stories / test あり |
| フィードバックの削除 | `src/app/(main)/feedback/[id]/_components/ActionSection.tsx` | 「フィードバックの削除」。キャンセルは主ボタンの見た目（`Button` 既定）、削除する（danger）。失敗するとダイアログを閉じてトーストを出す | 幕で閉じる | stories / test あり |
| シナリオを選ぶ（`ScenarioSearchModal`） | `src/app/(main)/sessions/new/_components/ScenarioSelectSection/ScenarioSearchModal.tsx`（`BasicInfoEditForm` からも使う） | size lg。候補は `aria-pressed` のボタンで、region の名前は「シナリオ検索結果」。行の補足は人数・時間・HO の種類。消すボタンの名前は「ID/URL入力をクリア」「検索入力をクリア」 | 幕で閉じる | stories / test あり |
| シナリオを登録（`ScenarioRegisterDialog`） | `src/components/blocks/ScenarioRegisterDialog/` | 独自の `Dialog.Root`（制御・非制御の2通り）。2択のリンク | 幕で閉じる | stories のみ。`ScenarioListPanel.test` が中を見ている |
| 検索の書き方（`SearchSyntaxHelp`） | `src/app/(main)/scenarios/_components/ScenarioListPanel/SearchSyntaxHelp.tsx` | 5節（基本・使えるキー・除外・空白を含む名前・入力中の操作） | 幕で閉じる | stories のみ |
| セッションに参加申請 | `src/app/(main)/sessions/[id]/_components/ParticipationRequestDialog.tsx` | 要約は SCENARIO/MEMBER/DATE の行。radiogroup の名前は「参加タイプを選択」。本文の末尾に「申請を送る」「キャンセル」（順が逆、footer ではない） | 幕で閉じる | stories のみ |
| 辞退（`WithdrawDialog`） | 同 `WithdrawDialog.tsx` | 「セッションから辞退しますか？」、戻る / 辞退する。失敗の帯が警告の下にある | 同上 | stories のみ |
| 参加申請の取り消し | 同 `CancelApplicationDialog.tsx`（募集詳細の `RecruitmentApplyPending` からも開く） | 「参加申請を取り消す」、戻る / 申請を取り消す | 同上 | stories のみ。`SessionActionCard.test`・`RecruitmentApplyCard.test`・`RecruitmentDetailContent.test` が名前で引いている |
| セッションの完了・完了のあと | 同 `CompleteSessionDialog.tsx` | 「セッションを完了にしますか？」→「完了」。「レビューを書く（準備中）」は `disabled`、「後で」 | 同上 | stories のみ |
| セッションの取り消し | 同 `CancelSessionDialog.tsx` | 「セッションを取り消す」、セッションを続ける / セッションを取り消す。本文は「状態が『キャンセル』に変わります」。確認の言葉の入力は無い | mobileSheet | stories のみ。`SessionDetailContent.test`・E2E あり |
| `CancelModal`（使われていない） | `src/components/blocks/CancelModal/`（tsx・schema・styles・stories・test） | 「セッションをキャンセル」など3種 | — | **どこからも import されていない** |
| リンクの追加・編集 | `.../ToolsSection/LinkFormDialog.tsx` | リンクを追加 / 編集、キャンセル / 追加・更新。種類の既定は DISCORD | 幕で閉じる | stories のみ |
| リンクの削除 | `.../ToolsSection/LinkItem.tsx` | **行の中の確認**（「（ラベル）」を削除しますか？ キャンセル / 削除） | — | stories のみ。削除に失敗した文は `ToolsSection` の `serverError` に入るが、閉じたダイアログの中にしか出ないので、利用者には見えない |
| ログインの案内 | `src/components/blocks/AuthPrompt/AuthPromptDialog.tsx`（`LoginRequired` はページの面でダイアログではない） | 独自の `Dialog.Root`。Discordで続ける（左）/ あとで（右） | 幕で閉じる | stories / test あり |
| プロフィール設定 | `src/components/blocks/SignupModal/SignupModal.tsx` | 独自の `Dialog.Root`。閉じられない。手順は「ステップ 1/2」と棒。「好きなシステム」は中身の無い欄（TODO）。完了 | 閉じない | stories / test あり |
| 申請の拒否 | `src/app/(main)/sessions/[id]/applications/_components/RejectApplicationDialog.tsx` | 「〇〇さんの申請を拒否しますか？」、やめる / 拒否する | 幕で閉じる | stories。`ApplicationApprovalContent.test` が「やめる」を押している |

モックの範囲の外にも `Modal` / `Dialog` を使うものがある: `FilterSheet`（絞り込みのシート、`Modal` の `mobileSheet`）、`BrowsePanelToc`・`WorkspaceLayoutFrame`・`FilterBottomSheet`・`ScenarioCompactPane`（`ModalCloseButton` だけ、または独自の `Dialog.Root`）。共通の形を変えると、`FilterSheet` の見た目と、これらの × ボタンの見た目も変わる。

### 行の中の確認が残っている箇所

- `LinkItem` の削除（`isConfirmingDelete`）だけ。ほかに `削除|取り消|除外` の操作を全部見たが、行の中の確認は無かった。シナリオの取り込みの画像の「削除」は、フォームの値を消すだけで確認は無い。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 共通の形 | `Modal` を作り直す。区切り線をやめ、内側 28（`7`）、中の間 18（`4.5`）、角丸 `3xl-plus`、影 `dialog.default`、地 `bg.card` にする。見出しと footer は固定し、本文だけスクロールさせる | consistency.md |
| `Modal` の props | 次を足す: `role`（`dialog` / `alertdialog`）、`showCloseButton`（既定 true）、`closeOnInteractOutside`（**既定 false**）、`closeOnEscape`（既定 true）、`initialFocus`（`'field'` / `'close'` / `() => HTMLElement \| null`、既定 `'field'`）、`description`（`Dialog.Description` で `aria-describedby` をつなぐ）、`alert`（失敗の文。footer のすぐ上に `role="alert"` の帯を出す）。未使用の `headerVariant`・`headerIcon`・`titleDanger` などは消す | 決まり（確認・入力・説明の閉じ方とフォーカス）を1か所で持つ。失敗の帯は各ダイアログで別々に書かれているので1つにする |
| `initialFocus: 'field'` | 本文の中の最初の `input`（hidden・radio・checkbox を除く）・`textarea`・`select`・`[role="combobox"]` にフォーカスする。無ければ閉じるボタン、それも無ければ面にする | 「入力=最初の入力欄」。Ark の既定では見出しの × に当たる |
| フォーカスを戻す | Ark の `restoreFocus`（既定 true）に任せ、開いたボタンへ戻ることをテストで確かめる | 決まり |
| 幅 | size を `sm=440` / `md=600` / `lg=760` にし、semantic の sizes に `dialogWidth.{sm,md,lg}` を足す。辞退（560）とリンク（520）も `md` にする | 決まりの3段（確認 / 入力・説明 / 候補の一覧）。520〜560 のために4つ目の段は作らない |
| 見出し | `xl`（20px）・semibold | 21px の段は無い。トークンを足すほどの差ではない |
| 幕 | 今の `overlay.dark`（黒 40%＋ぼかし）のまま | 新しい色を足さない。モックとの差は濃さだけ |
| 閉じるボタン | `ModalCloseButton` を地なし（ghost）にし、ホバーだけ `bg.subtle` の地を付ける。大きさは今の `sm`（40px） | モックの `.iconbtn` |
| 取り消しのボタン | `ModalDismissButton` を `variant="subtle" status="secondary"`、`size="md"`（44px）にする | モックの `.ghost`（`#f3f6f4` の地）= `bg.sunken` |
| 危ない操作の色 | `semanticTokens.ts` の `button.destructiveBg` を `{colors.red.700}` に、`destructiveBgHover` を `{colors.red.800}` に変える。**トークンは足さない** | `#8a2f3c` は oklch(0.442 0.124 15) で、共通のランプ（700: 0.49/0.082、800: 0.40/0.064）の上には乗らない。役割のトークンは既にあるので、参照だけを変える |
| 色の変更の影響 | `solid + danger` を使うのは、フィードバック詳細の「削除」ボタン・`LinkItem`（この計画で消す）・各確認の実行ボタン・`modal.stories` だけ。`subtle`・`ghost`・`outline` の danger は変えない | 調べた範囲 |
| 押せない実行ボタン | `aria-disabled="true"` にする。見た目はボタンのレシピの既存の無効表示（`_disabled` は `[aria-disabled=true]` も対象）に任せる | アプリの中で無効の見た目を1つにする（モックは赤のまま不透明度 0.45） |
| 確認の汎用部品 | `src/components/blocks/ConfirmDialog/` に `ConfirmDialog` を作る（下の設計）。title は `Blocks/ConfirmDialog` | `Modal`・`Button`・`Input` を組み合わせた部品なので blocks に置く |
| 確認の最初の使い手 | 申請の拒否（Applications）で確かめる | いちばん単純な negative。区分の順番より依存の順番を優先する |
| 取り消しの言葉 | ふつうは「キャンセル」、取り消し・辞退は「戻る」、あとに回すだけなら「あとで」 | consistency.md |
| 失敗の帯の位置 | `Modal` の `alert` に一本化し、各ダイアログの `dialog_serverError` 系のスタイルを消す | 決まり（下のボタンのすぐ上） |
| フィードバックの削除の失敗 | ダイアログを閉じずに、帯で知らせる（トーストはやめる） | 決まり。入力した確認の言葉を失わない |
| `CancelModal` | 削除する | どこからも使われていない（原則1） |
| リンクの種類の既定 | DISCORD のまま。フォーカスはリンクタイプの欄 | 入力の手間を増やさない。モックの「未選択」は見本の状態 |
| シナリオの候補の行 | 「人数 ・ 時間 ・ 作者」にし、HO の種類は候補から外す（選んだあとのカードには残る）。`ScenarioSummary` に `author` を足す | モックどおり。DB 変更は不要（`scenarios.author` がある） |
| 検索の書き方 | 4節の見た目（使えるキーの二段）にし、5節目の「入力中の操作」は残す | 機能の説明を消さない |
| セッションの取り消しの本文 | 「状態が『中止』に変わります」にする（`SessionPhases.CANCELLED.label` は既に「中止」）。進行の段の「このセッションはキャンセルされました」は、この計画では変えない | ダイアログの範囲に限る |
| スマホのシート | `mobileSheet` を今使っているもの（FeedbackModal・CancelSessionDialog・FilterSheet）はそのまま残す。ConfirmDialog は `mobileSheet` を受け取って渡す | モックに無い。今の挙動を保つ |

## 確認の汎用部品（ConfirmDialog）の設計

```ts
type ConfirmDialogBaseProps = {
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  title: string;                 // 「〜しますか？」
  description: ReactNode;        // 何が起きるか・取り消せるか（aria-describedby）
  confirmLabel: string;          // 実行ボタン
  cancelLabel?: '戻る' | 'キャンセル';   // 既定「キャンセル」
  confirmIcon?: ReactNode;
  onConfirm: () => void;         // 非同期の処理は使う側が transition で包む
  pending?: boolean;             // 実行ボタンを loading にし、閉じさせない
  error?: string | null;         // Modal の alert に渡す
  children?: ReactNode;          // 任意の入力欄（取り消し理由など）
  mobileSheet?: boolean;
  onExitComplete?: () => void;
};
type ConfirmDialogProps = ConfirmDialogBaseProps & (
  | { tone: 'positive' | 'negative' }
  | { tone: 'critical'; warning: ReactNode; confirmText: string }
);
```

- 中は `Modal`（`role="alertdialog"`、`size="sm"`、`showCloseButton={false}`、`closeOnInteractOutside={false}`）。本文は `description` に入れる。
- 実行ボタンは positive なら `status="primary"`、negative・critical なら `status="danger"`。取り消しのボタンは `ModalDismissButton`。
- フォーカス: positive・negative は取り消しのボタン（ref を `initialFocus` に渡す）、critical は確認の入力欄。
- critical の並び: 本文 → 警告の帯（`WarningCircle`、太字の「この操作は取り消せません。」＋`warning`。色は `bg.error` / `error.textDark`）→ `children`（理由など）→ 確認の入力欄（ラベル「確認のため「{confirmText}」と入力してください」、placeholder も `confirmText`）→ 失敗の帯。
- critical の判定は `typed.trim() === confirmText`。一致しない間は、実行ボタンを `aria-disabled="true"` にし、`aria-describedby` で入力欄のラベルにつなぎ、押しても `onConfirm` を呼ばない。入力欄で Enter を押したときは、一致していれば実行する。入力した値は `onExitComplete` で空にする。
- `pending` の間は取り消しのボタンを無効にし、Escape でも閉じない（`FeedbackModal` と同じ扱い）。
- 置き換えられるもの: 申請の拒否（negative）、参加申請の取り消し（negative）、リンクの削除（negative）、フィードバックの削除（critical）、セッションの取り消し（critical・理由の欄を `children` に入れる）。募集を締め切る（positive）は「決めてほしいこと」1。辞退は理由が必須の入力ダイアログなので、`Modal` のまま作る（モックも入力の形で描いている）。

## 前提条件

- ブランチ `feature/ui-redesign-scenarios`。作業ツリーにある別の変更（requirements・error.tsx・Story など）は、この計画の Batch より前にコミットしておく。
- DB の変更は無い（添付を入れる場合も `feedbacks.screenshot_url` は既にある）。
- トークンは PandaCSS MCP で既存のものを探し、無いものだけ役割名で足す。この計画で足すのは `dialogWidth` だけ。
- Codex への制約は `codex-harness.md` のとおり。vitest は `--maxWorkers=2`。Server Action のモックは `.storybook/preview.ts` に登録済みの `sb.mock` を使う（`FeedbackModal/actions.ts`・`feedback/actions.ts`・`sessions/[id]/actions.ts`・`applications/actions.ts`・`sessions/new/actions.ts`・`SignupModal/actions.ts`）。

---

## Batch D1: 共通の形と危ない操作のボタン

見込み: 約 10 ファイル、約 250 行。

### Step D1-1. 色と幅のトークン

- `src/styles/semanticTokens.ts`: `button.destructiveBg` → `red.700`、`destructiveBgHover` → `red.800`。sizes に `dialogWidth.{sm: 27.5rem, md: 37.5rem, lg: 47.5rem}` を足す。
- `panda cssgen` の出力で、新しいクラスの規則が作られることを確かめる（styling-rules.md）。

### Step D1-2. Modal を作り直す

- `modal.tsx`: 上の props を足す。区切り線と `headerVariant` 系を消す。`role` を `Dialog.Root` に、`description` を `Dialog.Description` に渡す。`alert` は本文の外、footer の上に出す。
- `styles.ts`: 面・本文・見出し・footer（右寄せ、間は `2.5`）・失敗の帯（`bg.error`・`error.textDark`・警告アイコン）。`mobileSheet` の variant とつまみは今のまま残す。
- `ModalCloseButton.tsx`（ghost＋ホバーの地）、`ModalDismissButton.tsx`（subtle・md）。

### Step D1-3. 既定の変更に合わせて、使う側の閉じ方を保つ

- `closeOnInteractOutside` の既定が false になるので、幕で閉じたいものに明示する: `FilterSheet.tsx`（true）、`SearchSyntaxHelp.tsx`（説明: true、`initialFocus="close"`、`size="md"`）。入力のダイアログ（Feedback・ScenarioSearch・Session 系・Link）は false のままでよい。

### Step D1-4. Story とテスト

- `modal.stories.tsx`: 入力（Default）、説明（閉じるだけ）、失敗の帯、長い本文（本文だけスクロール）、mobileSheet。`status="danger"` の footer の例は残す。
- `modal.test.tsx`: role、`aria-modal`、`aria-describedby`（description があるとき）、幕を押しても閉じない（既定）・閉じる（true）、Escape、`initialFocus` の3種（`field` は最初の入力欄、`close` は閉じるボタン、関数）、閉じたら開いたボタンへ戻る、`alert` が `role="alert"` で出る。

### Review Checkpoint: Batch D1

- [x] `pnpm check` / 関連 vitest（`elements/modal`、`blocks/FilterSheet`、`ScenarioListPanel`、`ScenarioKeywordSearch`）
- [x] E2E: `.storybook/tests/recruitment-detail.spec.ts`（絞り込みのシート）、`.storybook/tests/scenario-panels.spec.ts`、`.storybook/tests/pages.spec.ts`（フィードバックのダイアログを Escape で閉じたあと、フォーカスがボタンに戻る）
- [x] `/review-diff`
- [x] コミット（`refactor(ui): ダイアログの共通の形をモックに合わせ、危ない操作のボタンの色を濃くする`）

## Batch D2: 確認の汎用部品と申請の拒否

見込み: 約 9 ファイル（うち削除 2）、約 300 行。

### Step D2-1. ConfirmDialog

- 新規 `src/components/blocks/ConfirmDialog/{ConfirmDialog.tsx, styles.ts, index.ts}`。設計は上のとおり。

### Step D2-2. Story とテスト

- `ConfirmDialog.stories.tsx`: positive（募集を締め切りますか？）、negative（あかねさんの申請を拒否しますか？）、critical（未入力・入力済み）、送信中、失敗の帯、critical で理由の欄あり、mobileSheet。
- `ConfirmDialog.test.tsx`: `role="alertdialog"`・名前・説明、閉じるボタンが無い、幕では閉じず Escape で閉じる、フォーカスの位置（取り消し / 入力欄）、critical で一致するまで `aria-disabled` で `onConfirm` が呼ばれない、前後の空白を除いて一致したら呼ばれる、pending の間は閉じない、閉じて開き直すと入力が空。

### Step D2-3. 申請の拒否を置き換える

- `ApplicationCard.tsx` で `ConfirmDialog tone="negative"` を使う（「{name}さんの申請を拒否しますか？」/「拒否したあとで取り消すことはできません。」/ キャンセル / 拒否する）。押したら閉じてから今の `handleReject` を呼ぶ（楽観的更新はそのまま）。
- `RejectApplicationDialog.tsx`・`.stories.tsx` を削除する。拒否の確認の Story は `ApplicationCard.stories.tsx` に足す（play で開く）。`applications/styles.ts` の `rejectDialog_*` を消す。
- `ApplicationApprovalContent.test.tsx`: `dialog` → `alertdialog`、「やめる」→「キャンセル」。

### Review Checkpoint: Batch D2

- [x] `pnpm check` / vitest（`blocks/ConfirmDialog`、`sessions/[id]/applications`）
- [x] E2E: 申請管理を通る spec（`e2e/auth/session-subpages.spec.ts`）
- [x] `/review-diff`
- [x] コミット（`feat(ui): 確認の汎用ダイアログを作り、申請の拒否に使う`）

## Batch D3: フィードバック

見込み: 約 10 ファイル、約 350 行。添付はここに入れない（Batch D9 または別の計画）。

### Step D3-1. フィードバックを送る・編集

- `FeedbackModal.tsx`・`styles.ts`:
  - 種類のアイコンを虫・電球・クリックの矢印・吹き出しにする（Phosphor の `Bug`・`Lightbulb`・`CursorClick`・`ChatCircle`。名前は実装の前に確かめる）。
  - 種類ごとのタイトル・詳細の例文はモックの文にする。ラベルは「タイトル」「詳細」。
  - 似た声の案内（電球、「似た声がないか覗いてみませんか？」、リンク「みんなのフィードバックを見る →」）、注記「現在のページURLやブラウザの情報が自動で送信されます」（i、12px）。
  - 送信のボタンに紙飛行機を付ける。編集のときは案内と注記を出さない。
  - 公開の注記をどうするかは「決めてほしいこと」3。
- `schema.ts`: 詳細の必須の文を「詳細を入力してください」に（2000 字の上限の文も「詳細は〜」に）。
- 上限の日: `role="status"` の本文に、時計のアイコン（丸、検討中の色の既存トークン）を付ける。下のボタンは出さず、`initialFocus="close"`。
- 更新のあと: チェックの丸（完了の色）と「フィードバックを更新しました。」。閉じるにフォーカスし、2秒で閉じる（今のまま）。送ったあとの表示も同じ丸にそろえる。
- 失敗は `alert` に渡す。`mobileSheet` は残す。

### Step D3-2. フィードバックの削除（critical）

- `ActionSection.tsx`: `ConfirmDialog tone="critical"`（「フィードバックを削除しますか？」/「「{title}」を削除します。」/ warning「関連する投票・コメントもすべて削除されます。」/ confirmText「削除する」/ キャンセル / 削除する）。失敗は帯で出し、閉じない。成功のときのトーストと遷移は今のまま。
- `feedback/[id]/_components/styles.ts` の `deleteConfirm_message` を消す。

### Step D3-3. テストと Story

- `FeedbackModal.test.tsx`: 「詳しく」→「詳細」、例文が種類で変わる、似た声のリンク、編集では案内が出ない、上限のときは閉じるにフォーカスがある。「スクリーンショット添付が無い」のテストは、添付を入れないならそのまま残す。
- `FeedbackModal.stories.tsx`（4種類・編集・上限・更新のあと・失敗）。
- `ActionSection.test.tsx`・`ActionSection.stories.tsx`（確認の言葉を入れるまで削除できない、失敗の帯）。
- E2E `e2e/auth/feedback.spec.ts` の58行目「内容を入力してください」→「詳細を入力してください」。`e2e/pages/feedback-page.ts` の dialog 名「フィードバックを送る」と radiogroup「種類」は変わらない。

### Review Checkpoint: Batch D3

- [x] `pnpm check` / vitest（`blocks/FeedbackModal`、`feedback/[id]`）
- [x] E2E: `e2e/auth/feedback.spec.ts`、`e2e/auth/feedback-detail.spec.ts`、`.storybook/tests/pages.spec.ts` のフィードバック
- [x] `/review-diff`
- [x] コミット（`feat(feedback): 送る・編集・削除のダイアログをモックに合わせる`）

## Batch D4: シナリオ

見込み: 約 12 ファイル、約 350 行。

### Step D4-1. シナリオを選ぶ

- `ScenarioSearchModal.tsx`・`styles.ts`:
  - 検索欄2つを横に並べる（高さ 44、左に虫めがね、入力があるときだけ右に「入力を消す」×）。
  - システムの選択（「すべてのシステム」）、ラベル「スマートフィルタ」、トグル3つ（`aria-pressed`）。
  - 候補は `role="radiogroup" aria-label="シナリオの候補"`、各行は `role="radio" aria-checked`。左にシステム色の四角 56px（`deriveSystemColors` の CSS 変数）、右にシステム名・シナリオ名（15px・700）・「人数 ・ 時間 ・ 作者」。候補だけをスクロールさせる。
  - ↑↓・Enter・ダブルクリックの操作は今のまま残す。空と検索中の文言も今のまま。footer はキャンセル / 選択。size lg、最大の高さは `Modal` の 90%。
- `sessions/new/interface.ts`（`author` を足す）、`sessions/new/actions.ts` の `toScenarioSummary`、`fixtures.ts`。
- `ScenarioSearchModal.test.tsx`: region「シナリオ検索結果」→ radiogroup「シナリオの候補」、`button` → `radio`、HO の確認を作者に変える、「入力を消す」。`.stories.tsx` も直す。

### Step D4-2. シナリオを登録・検索の書き方

- `ScenarioRegisterDialog.tsx`: 独自の `Dialog.Root` をやめて `Modal`（`size="sm"`、`initialFocus="close"`、幕で閉じる、制御・非制御は `Modal` の `trigger` で）に載せる。行は高さ 64、角丸 18、左にアイコン、右に矢印。`styles.ts`・stories を直す。`ScenarioListPanel.test.tsx` の「手動で入力」のリンクの確認は保つ。
- `SearchSyntaxHelp.tsx`・`ScenarioListPanel/styles.ts`: 使えるキーを二段（1行目は `key:value` の例、2行目は「対象（太字）。説明」）にする。本文は `tabIndex=0`、`aria-label="検索の書き方の本文"` のスクロール領域にする。stories を直す。

### Review Checkpoint: Batch D4

- [x] `pnpm check` / vitest（`ScenarioSelectSection`、`ScenarioListPanel`、`ScenarioKeywordSearch`、`sessions/new`）
- [x] E2E: `e2e/auth/fixed-routes.spec.ts`（dialog「シナリオを登録」）、`e2e/auth/session-create.spec.ts`
- [x] `/review-diff`
- [x] コミット（`feat(ui): シナリオを選ぶ・登録・検索の書き方のダイアログをモックに合わせる`）

## Batch D5: セッション（参加する側）

見込み: 約 12 ファイル、約 400 行。

### Step D5-1. 参加申請

- `ParticipationRequestDialog.tsx`:
  - 要約のカード（システム色の四角、システム、シナリオ名、「現N人（GM募集中） ・ {日程}」）。props で `system`（name・color）を受け取り、使っていない `sessionName`・`maxParticipantCount` は消す。
  - 参加タイプは `radiogroup aria-label="参加タイプ"`。各行に丸い印と「〇〇として参加」と説明。
  - 一言メッセージ（任意・3行・「0 / 200文字」）。
  - footer にキャンセル / 申請を送る（紙飛行機）を置く。失敗は `alert` に渡す。
- `SessionActions.tsx`: `system={session.scenario?.system}` を渡す。

### Step D5-2. 辞退

- `WithdrawDialog.tsx`: `size="md"`。警告の帯 → 理由（必須・4行・文字数、`initialFocus` は理由の欄）。失敗は `alert` に渡す。戻る / 辞退する（danger）。

### Step D5-3. 参加申請の取り消し（negative）

- `CancelApplicationDialog.tsx`: `ConfirmDialog tone="negative"`（「参加申請を取り消しますか？」/「このセッションへの参加申請を取り消します。セッションが募集中なら、あとでもう一度申請できます。」/ 戻る / 申請を取り消す）。`onCancel(sessionId, {})` と props の形は今のまま保つ（募集詳細も同じ部品を使う）。`useForm` はやめ、`useTransition` と `error` だけで持つ。
- 募集詳細の「申請を取り消す」は、すでにこのダイアログを開いている（`RecruitmentApplyPending`）。直すところは無い。

### Step D5-4. テスト・Story・スタイル

- `sessions/[id]/_components/styles.ts`: 使わなくなる `dialog_serverError`・`sessionSummary_*` などを消す。
- 新規 `ParticipationRequestDialog.test.tsx`（radiogroup の名前、文字数、footer の順番）、新規 `WithdrawDialog.test.tsx`（フォーカスが理由の欄、必須）。
- 3つの stories を直す。
- `SessionActionCard.test.tsx`・`RecruitmentApplyCard.test.tsx`・`RecruitmentDetailContent.test.tsx`: `findByRole('dialog', { name: '参加申請を取り消す' })` → `findByRole('alertdialog', { name: '参加申請を取り消しますか？' })`。

### Review Checkpoint: Batch D5

- [x] `pnpm check` / vitest（`sessions/[id]`、`recruitments/[id]`）
- [x] E2E: `e2e/sessions/public.spec.ts`、`e2e/auth/session-flow.spec.ts`。`e2e/pages/session-detail-page.ts` の `participationDialog`（/参加申請/）と `withdrawDialog`（/辞退/）は `dialog` のままで通る
- [x] `/review-diff`
- [x] コミット（`feat(sessions): 参加申請・辞退・申請の取り消しのダイアログをモックに合わせる`）

## Batch D6: セッション（GM 側）

見込み: 約 12 ファイル（うち削除 5）、約 300 行（削除を除く）。

### Step D6-1. 完了・完了のあと

- `CompleteSessionDialog.tsx`:
  - 確認の側: シナリオのカード（本のアイコン 56px、システム色）、「完了時の処理」とチェックの印（22px）の3項目、GMメモ（任意・非公開・3行、フォーカス）、キャンセル / 完了する。
  - 完了のあと: `size="sm"`、`initialFocus="close"`。チェックの丸 64px、文言は今のまま。ボタンを縦に2つ並べる。「レビューを書く（準備中）」は `disabled` をやめて `aria-disabled="true"`（押しても何もしない。理由は「準備中」の文）、「後で」→「あとで」。

### Step D6-2. セッションの取り消し（critical）

- `CancelSessionDialog.tsx`: `ConfirmDialog tone="critical"`（「セッションを取り消しますか？」/ 本文「対象セッション: **{name}**」/ warning「セッションは開催中止となり、状態が「中止」に変わります。入力した理由はセッションに記録されます。」/ `children` に取り消し理由（任意・3行）/ confirmText「取り消す」/ 戻る / セッションを取り消す）。理由の検証は `useForm` のまま持ち、`onConfirm={handleSubmit(onSubmit)}` で渡す。`mobileSheet` は残す。
- `SessionDetailContent.test.tsx`: `alertdialog`「セッションを取り消しますか？」、取り消すと入れるまで押せない。

### Step D6-3. 使われていない CancelModal を消す

- `src/components/blocks/CancelModal/` を丸ごと削除する（tsx・schema・styles・stories・test）。

### Step D6-4. E2E

- `e2e/pages/session-detail-page.ts`: `cancelSessionDialog` を `getByRole('alertdialog', { name: 'セッションを取り消しますか？', exact: true })` に。
- `e2e/auth/session-flow.spec.ts`（177行目）:「セッションを続ける」→「戻る」。
- `e2e/auth/session-lifecycle.spec.ts`（185〜197行目）: dialog の取り方を変え、確認の欄に「取り消す」を入れてから実行する。「確認テキスト入力は廃止済み」のコメントを直す。`phaseSection` の「キャンセル」は進行の段の文なので、そのまま。
- （「決めてほしいこと」1 で作ると決まったら）`SessionActions.tsx` の `close-recruiting` を、すぐ実行せずに `ConfirmDialog tone="positive"`（「募集を締め切りますか？」/「締め切ると、新しい参加申請を受け付けなくなります。」/ キャンセル / 締め切る）を開く形にする。`SessionActions` のテストに追加する。

### Review Checkpoint: Batch D6

- [x] `pnpm check` / vitest（`sessions/[id]`）
- [x] E2E: `e2e/auth/session-flow.spec.ts`、`e2e/auth/session-lifecycle.spec.ts`
- [x] `/review-diff`
- [x] コミット（`feat(sessions): 完了と取り消しのダイアログをモックに合わせ、取り消しに確認の言葉を足す`）

## Batch D7: リンク

見込み: 約 7 ファイル、約 250 行。

### Step D7-1. 追加・編集

- `LinkFormDialog.tsx`: `size="md"`。リンクタイプ（必須の印）、URL（必須の印）、ラベル（任意）。開いたときのフォーカスはリンクタイプ。Select のトリガーが `[role="combobox"]` で拾えなければ、`initialFocus` に関数を渡す。失敗は `alert` に渡す。ボタンの文言（追加 / 更新）は今のまま。

### Step D7-2. 削除を確認のダイアログにする

- `LinkItem.tsx`: 行の中の確認（`isConfirmingDelete`）を消し、ゴミ箱を押したら `onRequestDelete(link)` を呼ぶだけにする。
- `ToolsSection.tsx`: 削除の対象を state に持ち、`ConfirmDialog tone="negative"`（「「{label}」を削除しますか？」/「このリンクをセッションから外します。」/ キャンセル / 削除する）を開く。実行したら閉じてから楽観的に消す。失敗したら、帯を出したままダイアログを開き直さずに済むよう、成功するまで閉じない作りにする。今のように閉じた追加のダイアログの中に文が入って見えない、という不具合も直す。
- `ToolsSection/styles.ts` の `deleteConfirm*` を消す。

### Step D7-3. テストと Story

- 新規 `ToolsSection.test.tsx`（削除の確認が `alertdialog` で開き、取り消しにフォーカスがあり、キャンセルで消えない・削除で消える、失敗の帯）。
- `LinkItem.stories.tsx`・`ToolsSection.stories.tsx`・`LinkFormDialog.stories.tsx`。

### Review Checkpoint: Batch D7

- [x] `pnpm check` / vitest（`ToolsSection`）
- [x] `/review-diff`
- [x] コミット（`feat(sessions): リンクの削除を確認のダイアログにし、追加・編集をモックに合わせる`）

## Batch D8: アカウント（ログインの案内・プロフィール設定）

見込み: 約 8 ファイル、約 400 行。

### Step D8-1. ログイン / 新規登録

- `AuthPromptDialog.tsx`: 独自の `Dialog.Root` をやめ、`Modal`（`size="sm"`、`mobileSheet`、幕で閉じる、`description` に `request.message`）に載せる。footer はあとで（左）/ Discordで続ける（右、サインインのアイコン、フォーカス）。`AuthPrompt/styles.ts` の `positioner`・`content`・`handle` などを消す（`loginRequired_*` は残す）。
- `AuthPromptDialog.test.tsx`（フォーカスが Discordで続ける、あとでで閉じる）、stories。

### Step D8-2. プロフィール設定

- `SignupModal.tsx`: `Modal`（`size="md"`、`showCloseButton={false}`、`closeOnEscape={false}`、幕で閉じない、title「プロフィール設定」）に載せる。
  - 手順の表示: 番号の丸 26px と線、「1 基本情報」「2 追加情報」。今の手順は `aria-current="step"`、済んだ手順はチェックの丸。今の棒とエラーの赤い棒はやめる。
  - 1/2: アバター 72px。「使用可能」にチェックのアイコンを付けて `role="status"` にする。ボタンは次へ（矢印）。
  - 2/2: 文字数を「0 / 500文字」にする。左端に戻る、右にスキップと登録する。
  - 完了: チェックの丸、はじめる（幅いっぱい、フォーカス）。
  - 「画像を選ぶ」と好きなシステムの扱いは「決めてほしいこと」4。
- `SignupModal/styles.ts`・`SignupModal.test.tsx`（`aria-current`、閉じられない、完了のフォーカス）・stories。

### Review Checkpoint: Batch D8

- [x] `pnpm check` / vitest（`blocks/AuthPrompt`、`blocks/SignupModal`）
- [x] E2E: `e2e/guest-prompt.spec.ts`、`e2e/redirect.spec.ts`、`e2e/scenarios/import-redirect.spec.ts`、`e2e/scenarios/filter.spec.ts`（dialog「ログイン / 新規登録」・「あとで」は変わらない）、`.storybook/tests/recruitment-detail.spec.ts`
- [x] `/review-diff`
- [x] コミット（`feat(ui): ログインの案内とプロフィール設定のダイアログをモックに合わせる`）

## Batch D9: フィードバックのスクリーンショット添付（入れると決めた場合だけ。推奨は別の計画）

> **行わない**（「決まったこと」2）。添付は別の計画 `feedback-screenshot-attachment.md` で実装した。

調べた結果、つなぐには次のものが要る。DB のマイグレーションは要らない。`feedbacks.screenshot_url` は `0001` からあり、`0028` で authenticated に INSERT の列として許可されている。型（`FeedbackWithUser.screenshotUrl`）にも出ている。

| 要るもの | 今の状態 |
|---|---|
| アップロードの口 | `src/app/api/upload/route.ts` は**認証を確かめない**。保存先は `scenarios/` に固定。開発環境ではダミーの URL を返す |
| 保存先と閲覧の制限 | R2 バケット `scenario-images`（`wrangler.jsonc` の `SCENARIO_IMAGES`）。`R2_PUBLIC_URL`（r2.dev）で誰でも見られる。要件（`requirements-feedback.md` 10.1）は「`feedback-screenshots/` に置き、閲覧はログイン済みのユーザーだけ」なので、公開バケットにはそのまま置けない。非公開のバケットか、認証を確かめて中身を返す口（`/api/feedback/screenshots/[key]`）が要る |
| 保存 | `createFeedbackAction`・`feedbackFormSchema` に `screenshotUrl`（または key）が無い。自分の上げたものかの確かめも要る |
| 表示 | フィードバック詳細に画像の表示が無い（要件は「あれば表示」） |
| 後始末 | 送らずに閉じたとき・削除したときに残るファイル |
| 入力 | `FileUpload`（elements）はある。不具合・画面操作性のときだけボタンを出し、選ぶ・見る・外すの UI が要る |

見込み: 10〜14 ファイル、400〜600 行。インフラ（バケット・バインディング）の判断も要るので、**別の計画（`feedback-screenshot-attachment.md`）に分けることを推奨する**。その間は、送るダイアログに添付のボタンを置かない（押しても何も起きないボタンを作らない。`ffc0f044` と同じ判断）。認証の無い upload の口は、添付とは関係なく直したほうがよい（シナリオの画像でも同じ口を使っている）。

---

## E2E と単体テストで、文言・名前に頼っているところ

| ファイル | 今 | 直す先（Batch） |
|---|---|---|
| `e2e/auth/session-flow.spec.ts:177` | button「セッションを続ける」 | 「戻る」（D6） |
| `e2e/auth/session-lifecycle.spec.ts:185-197` | dialog「セッションを取り消す」、確認の言葉なしで実行 | alertdialog「セッションを取り消しますか？」、「取り消す」を入れてから実行（D6） |
| `e2e/pages/session-detail-page.ts:87-90` | `cancelSessionDialog` = dialog「セッションを取り消す」 | alertdialog「セッションを取り消しますか？」（D6） |
| `e2e/pages/session-detail-page.ts:86,91,92` | dialog /参加申請/・/完了/・/辞退/ | 変わらない |
| `e2e/auth/feedback.spec.ts:58` | 「内容を入力してください」 | 「詳細を入力してください」（D3） |
| `e2e/pages/feedback-page.ts:36-40`、`.storybook/tests/pages.spec.ts:370` | dialog「フィードバックを送る」、radiogroup「種類」 | 変わらない |
| `e2e/guest-prompt.spec.ts`・`redirect.spec.ts`・`scenarios/import-redirect.spec.ts`・`scenarios/filter.spec.ts`・`.storybook/tests/recruitment-detail.spec.ts:235` | dialog「ログイン / 新規登録」、button「あとで」 | 変わらない（並びだけ変わる） |
| `e2e/auth/fixed-routes.spec.ts:27` | dialog「シナリオを登録」 | 変わらない |
| `ApplicationApprovalContent.test.tsx:275,301-308` | dialog、「やめる」 | alertdialog、「キャンセル」（D2） |
| `SessionActionCard.test.tsx:108`、`RecruitmentApplyCard.test.tsx:215`、`RecruitmentDetailContent.test.tsx:245` | dialog「参加申請を取り消す」 | alertdialog「参加申請を取り消しますか？」（D5） |
| `SessionDetailContent.test.tsx:221` | dialog「セッションを取り消す」 | alertdialog「セッションを取り消しますか？」（D6） |
| `ScenarioSearchModal.test.tsx:179-197` | region「シナリオ検索結果」、button、HO の文言 | radiogroup「シナリオの候補」、radio、作者（D4） |
| `FeedbackModal.test.tsx` | textbox /^詳しく/ | /^詳細/（D3） |

「後で」は E2E に無い（`CompleteSessionDialog` だけ）。「やめる」は単体テストだけにある。

## 決まったこと（2026-12-03 ユーザー判断）

1. 募集を締め切る確認（positive）を作る。操作の名前も「募集を締め切る」にそろえる（D6）。
2. スクリーンショット添付は別の計画（`feedback-screenshot-attachment.md`）に分ける。この計画では添付のボタンを置かない。Batch D9 は行わない。
3. フィードバックを送るの「公開の注記」は、似た声の案内の上に残す。
4. プロフィール設定の「画像を選ぶ」と「好きなシステム」は作らない。今の中身の無い「好きなシステム」の欄は消す（D8）。
5. セッションの取り消しに、確認の言葉「取り消す」の入力を戻す（D6）。
6. シナリオとセッションの削除は、この計画では作らない。
7. 危ない操作の色は `red.700`（ランプの上）に寄せる。トークンは足さない（D1）。

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/components/blocks/ConfirmDialog/ConfirmDialog.tsx`・`styles.ts`・`index.ts`・`.stories.tsx`・`.test.tsx` | 確認の汎用部品（D2） |
| `src/app/(main)/sessions/[id]/_components/ParticipationRequestDialog.test.tsx` | 参加申請（D5） |
| `src/app/(main)/sessions/[id]/_components/WithdrawDialog.test.tsx` | 辞退（D5） |
| `src/app/(main)/sessions/[id]/_components/ToolsSection/ToolsSection.test.tsx` | リンクの削除の確認（D7） |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/styles/semanticTokens.ts` | `button.destructiveBg(Hover)` の参照、`dialogWidth`（D1） |
| `src/components/elements/modal/{modal.tsx,styles.ts,ModalCloseButton.tsx,ModalDismissButton.tsx,modal.stories.tsx,modal.test.tsx}` | 共通の形（D1） |
| `src/components/blocks/FilterSheet/FilterSheet.tsx` | 幕で閉じるを明示（D1） |
| `src/app/(main)/scenarios/_components/ScenarioListPanel/{SearchSyntaxHelp.tsx,styles.ts,SearchSyntaxHelp.stories.tsx}` | 説明のダイアログ（D1・D4） |
| `src/app/(main)/sessions/[id]/applications/_components/{ApplicationCard.tsx,ApplicationCard.stories.tsx,__tests__/ApplicationApprovalContent.test.tsx}`、`applications/styles.ts` | 拒否の確認（D2） |
| `src/components/blocks/FeedbackModal/{FeedbackModal.tsx,styles.ts,schema.ts,FeedbackModal.test.tsx,FeedbackModal.stories.tsx}` | 送る・編集（D3） |
| `src/app/(main)/feedback/[id]/_components/{ActionSection.tsx,ActionSection.test.tsx,ActionSection.stories.tsx,styles.ts}` | 削除（D3） |
| `e2e/auth/feedback.spec.ts` | 必須の文（D3） |
| `src/app/(main)/sessions/new/_components/ScenarioSelectSection/{ScenarioSearchModal.tsx,styles.ts,ScenarioSearchModal.test.tsx,ScenarioSearchModal.stories.tsx,fixtures.ts}`、`sessions/new/{interface.ts,actions.ts}` | シナリオを選ぶ（D4） |
| `src/components/blocks/ScenarioRegisterDialog/{ScenarioRegisterDialog.tsx,styles.ts,ScenarioRegisterDialog.stories.tsx}` | 登録の入口（D4） |
| `src/app/(main)/sessions/[id]/_components/{ParticipationRequestDialog,WithdrawDialog,CancelApplicationDialog}.tsx`（＋stories）、`styles.ts`、`SessionActions.tsx` | 参加する側（D5） |
| `SessionActionCard.test.tsx`、`recruitments/[id]/.../RecruitmentApplyCard.test.tsx`、`RecruitmentDetailContent.test.tsx` | 名前の追随（D5） |
| `src/app/(main)/sessions/[id]/_components/{CompleteSessionDialog,CancelSessionDialog}.tsx`（＋stories）、`SessionDetailContent.test.tsx` | GM 側（D6） |
| `e2e/pages/session-detail-page.ts`、`e2e/auth/session-flow.spec.ts`、`e2e/auth/session-lifecycle.spec.ts` | 取り消しの確認（D6） |
| `src/app/(main)/sessions/[id]/_components/ToolsSection/{LinkFormDialog.tsx,LinkItem.tsx,ToolsSection.tsx,styles.ts,*.stories.tsx}` | リンク（D7） |
| `src/components/blocks/AuthPrompt/{AuthPromptDialog.tsx,styles.ts,AuthPromptDialog.test.tsx,AuthPromptDialog.stories.tsx}` | ログインの案内（D8） |
| `src/components/blocks/SignupModal/{SignupModal.tsx,styles.ts,SignupModal.test.tsx,SignupModal.stories.tsx}` | プロフィール設定（D8） |

### 削除ファイル

| ファイル | 理由 |
|---------|------|
| `src/app/(main)/sessions/[id]/applications/_components/RejectApplicationDialog.tsx`・`.stories.tsx` | ConfirmDialog に置き換え（D2） |
| `src/components/blocks/CancelModal/`（5ファイル） | 未使用（D6） |

## 検証方法

### 自動テスト

```bash
pnpm check
pnpm vitest run --maxWorkers=2 src/components/elements/modal src/components/blocks/ConfirmDialog src/components/blocks/FeedbackModal src/components/blocks/AuthPrompt src/components/blocks/SignupModal src/components/blocks/FilterSheet "src/app/(main)/sessions" "src/app/(main)/recruitments/[id]" "src/app/(main)/feedback/[id]" "src/app/(main)/scenarios/_components/ScenarioListPanel"
pnpm exec playwright test e2e/auth/session-flow.spec.ts e2e/auth/session-lifecycle.spec.ts e2e/auth/feedback.spec.ts e2e/auth/fixed-routes.spec.ts e2e/guest-prompt.spec.ts e2e/redirect.spec.ts e2e/scenarios
pnpm exec playwright test -c .storybook/playwright.config.ts
```

### 手動テスト（Storybook と dev、PC 1920 とスマホ 390）

- [x] 確認の3種: 閉じるボタンが無い、幕では閉じず Escape で閉じる、取り消しのボタン（critical は入力欄）にフォーカスがある、閉じると開いたボタンへ戻る
- [x] critical: 言葉を入れるまで実行ボタンが押せず、読み上げで「押せない」と理由が伝わる
- [x] 入力のダイアログ: 最初の入力欄にフォーカスがある、幕で閉じない、失敗の帯が下のボタンのすぐ上に出る
- [x] 説明のダイアログ（検索の書き方）: 閉じるにフォーカスがある、幕で閉じる、本文だけスクロールする
- [x] 長い中身（シナリオを選ぶ・参加申請）で、見出しと下のボタンが動かない
- [x] 危ない操作のボタンが濃い赤の地に白い文字で、フィードバック詳細の「削除」の見た目も崩れていない
- [x] スマホで、FeedbackModal・セッションの取り消し・絞り込みが今までどおり下からのシートで開く
- [x] axe（`color-contrast` を除く）で違反が無い
  - 2026-12-04 に Storybook で確認。ダイアログの中に違反は無い。ダイアログの外に押せるボタンがある Story（ConfirmDialog・ToolsSection・FilterSheet）では `aria-hidden-focus` が出る。開いている間、Ark UI が外側に `aria-hidden` を付けるが、外のボタンはフォーカスできるまま残るため。フォーカスはダイアログの中に閉じ込められるので、キーボードでは外に出られない。この計画で入った違反ではない（Ark UI の Dialog の既定の動き）
