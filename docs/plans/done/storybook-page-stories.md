# Storybook全画面StoryとTitle整理

## Context

セッション改修をアカウント不要で確認できるよう、部品Storyに加えて実画面の外枠を含むStoryを用意する。混在していたTitleは画面単位の階層へ揃える。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 全画面の枠 | MainLayoutContentを実画面と共用 | ナビや余白の乖離を防ぐ |
| セッション一覧・詳細 | 表示用の枠を共用し、データ取得は既存サーバー側に残す | 認証やDBへの影響を抑える |
| Story Title | Pages/機能/画面、部品はその下のComponents | 全画面と部品を探しやすくする |
| 認証とデータ | Storybook専用モック | 実アカウント・外部DBに依存しない |

## 前提条件

- 既存の未コミット変更を保持する。
- UIトークンや認証の本番処理は変更しない。
- 計画エージェントによる確認済み。RootLayout相当のProvider、ゲスト確定通知、詳細の戻る導線も共用する。

## Batch 1: ページStoryの追加

### Step 1-1. 共通枠とモック

- MainLayoutContent、SessionPagePanel、SessionDetailPageContentを抽出する。
- PageStoryFrameで認証、Jotai、nuqs、SystemMessageを提供する。
- SupabaseブラウザクライアントはStorybookだけで置換する。

### Step 1-2. 画面と状態

- Sessionsの一覧・詳細・履歴とRecruitmentsの一覧・詳細を追加する。
- 一覧内詳細、空、ロード中、失敗、ゲスト、ロール差を用意する。
- Scenariosの一覧・詳細を追加し、既存Home・FeedbackのページStoryにも外枠を適用する。

### Review Checkpoint: Batch 1

- [x] 型検査・対象Biome検査
- [x] 1920×1080・390×844で外枠、2ペイン、ゲスト、モック完結を確認

## Batch 2: 分類と継続運用

### Step 2-1. Title移行

- ページ固有StoryをPages配下に揃え、固定Story ID参照を更新する。
- PC・スマホのViewportを追加する。

### Step 2-2. 開発規約

- .claude/rules/react-rules.mdにページ全体StoryとTitle規則を明記する。
- pnpm gen:agentsでAGENTS.mdを再生成する。

### Review Checkpoint: Batch 2

- [x] Story索引のTitle・重複確認
- [x] 既存パネルテストとページStoryテスト
- [x] 生成規約の同期確認
