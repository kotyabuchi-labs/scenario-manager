# Discord 連携（コマンドの登録と、処理失敗時の振る舞い） 要件定義書

- 状態: 確定
- 画面モック: なし
- 関連する計画: なし

## 1. 目的

Discordへの通知やセッション用チャンネルの作成で、障害による二重送信・作成途中の情報の取り残しを防ぐ。Botを出したあと、手で登録しなくても、サーバーで新しいコマンドを使えるようにする。

## 2. 利用者と権限

操作・閲覧の権限は各機能の公開範囲と [共通要件](requirements-common.md) に従う。

## 3. 範囲

### 対象

Bot の通知送信、通知記録、チャンネル作成と失敗時の復旧、スラッシュコマンドの登録。

### 範囲外

通知の種類・送信時刻、チャンネル構成（[requirements-discord-channels.md](requirements-discord-channels.md)）、Discordアカウントとの連携条件。

## 4. 利用者の流れ

必要な情報を確認してDiscordへ送信またはチャンネルを作成する。失敗した場合は結果を記録し、再実行できる状態にする。

## 5. 機能要件

失敗時の振る舞いは ## 7 が正本。

スラッシュコマンドは、Discord に登録した内容（名前・説明・入力欄・使える人）で表示される。

```criteria
- id: discord.commands.sync
  kind: behavior
  status: active
  statement: 動いているBotのコマンドの内容とDiscordに登録されている内容が違うときだけ、チャンネルの定期処理の回にBotが登録し直す
  conditions:
    - id: changed
      expectation: 内容が違えば、次の定期処理でBotのコマンドの内容が登録される
    - id: unchanged
      expectation: 内容が同じなら、定期処理が何度動いても登録し直されない
```

## 6. 業務ルールと不変条件

```criteria
- id: discord.error.notification-prerequisite
  kind: invariant
  status: active
  statement: 参加者やスケジュールなど通知の対象と内容の判定に必要な情報を取得できなかった場合、確認できていない情報に基づく通知は送信されない
- id: discord.error.delivery-record
  kind: invariant
  status: active
  statement: 通知をDiscordに送信した後で送信記録を保存できなかった場合、その通知の送信結果を確認するまで同じ通知を自動で再送信しない
- id: discord.error.channel-recovery
  kind: invariant
  status: active
  statement: Discordチャンネルの作成に途中で失敗した場合、作成したチャンネルの後片付けが完了するか、後から後片付けを再開できる記録が残る
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: discord.error.channel-create
  kind: behavior
  status: active
  statement: セッション用のDiscordチャンネルの作成結果を記録できず操作が失敗した場合、Discord上の応答はチャンネルの作成成功を知らせない
- id: discord.commands.sync-failure
  kind: behavior
  status: active
  statement: コマンドの登録の確認か登録に失敗しても、その回のチャンネルの同期と削除は行われ、次の定期処理で登録をやり直す
```

## 8. 非機能要件

```criteria
- id: discord.error.delivery-retry
  kind: constraint
  status: active
  statement: Discordへの送信が一時的に失敗したと確認できた場合は再試行の対象となり、受信者によるDM拒否など恒久的な失敗と確認できた場合は自動再試行の対象にならない
```

## 9. 決定事項

共通の判断は [共通エラーハンドリング](requirements-common.md) を参照する。

```decisions
- id: discord.decision.commands-self-register
  status: accepted
  decision: 本番のBotが、自分の持つトークンで、チャンネルの定期処理の回に登録する。登録した内容はDiscordから読み、動いているBotの内容と比べる
  reason: 手で登録するとトークンの控えが要り、Botを出したあとに忘れると、新しい入力欄が使えないままになる
  rejected:
    - デプロイのワークフローから登録する: BotのトークンをGitHubにも置くことになる
    - 登録した内容の印をDBに残して比べる: マイグレーションが要り、Discord側だけが変わったときに気づけない
    - 通知の回に登録する: 1回に使える外への通信（50回）の残りが無くなる
```

## 10. 未決定事項

なし。
