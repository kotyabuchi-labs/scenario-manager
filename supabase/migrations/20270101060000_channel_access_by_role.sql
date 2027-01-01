-- チャンネルの権限を、PL と観戦者のそれぞれで持つ形にする（profile.decision.channel-templates-access-by-role）。
-- 前の形（audience・readOnly / read_only）だけを持つチャンネルに、同じ意味の新しい項目を足す。
-- 前の項目は残すので、今の本番のアプリと Bot は適用後もそのまま動く。
-- 新しい項目があるチャンネルには触らないので、何度流しても結果は同じになる。
--
-- 出すときの順番: この適用 → アプリ → Bot → 下の UPDATE 2つをもう一度流す。
-- 適用から Bot が出るまでに前のアプリと Bot が書いた行には新しい項目が無く、新しい版では読めないため。
-- 新しいアプリで保存したテンプレートは前の Bot では使えないので、アプリと Bot の間は空けない。

-- 利用者が直したわけではないので、更新日時を変えない
ALTER TABLE public.discord_channel_templates DISABLE TRIGGER trg_touch_discord_channel_template;

UPDATE public.discord_channel_templates t
SET channels = (
  SELECT jsonb_agg(
    CASE
      WHEN c.channel ? 'playerAccess' THEN c.channel
      ELSE c.channel || jsonb_build_object(
        'isPerPlayer', c.channel ->> 'audience' = 'per_player',
        'playerAccess', CASE WHEN c.channel ->> 'readOnly' = 'true' THEN 'read' ELSE 'write' END,
        'spectatorAccess', CASE WHEN c.channel ->> 'audience' = 'members' THEN 'write' ELSE 'hidden' END,
        'target', CASE WHEN c.channel ->> 'audience' = 'slots' THEN 'slots' ELSE 'all' END
      )
    END
    ORDER BY c.position
  )
  FROM jsonb_array_elements(t.channels) WITH ORDINALITY AS c(channel, position)
)
WHERE EXISTS (
  SELECT 1
  FROM jsonb_array_elements(t.channels) AS c(channel)
  WHERE NOT c.channel ? 'playerAccess'
);

ALTER TABLE public.discord_channel_templates ENABLE TRIGGER trg_touch_discord_channel_template;

-- read_only も無い、さらに前の形の記録は、Bot が読むときに直す
UPDATE public.session_discord_channels s
SET channels = (
  SELECT jsonb_agg(
    CASE
      WHEN c.channel ? 'player_access' OR NOT c.channel ? 'read_only' THEN c.channel
      ELSE c.channel || jsonb_build_object(
        'player_access', CASE WHEN c.channel ->> 'read_only' = 'true' THEN 'read' ELSE 'write' END,
        'spectator_access', CASE WHEN c.channel ->> 'audience' = 'members' THEN 'write' ELSE 'hidden' END,
        'target', CASE WHEN c.channel ->> 'audience' IN ('per_player', 'slots') THEN 'slots' ELSE 'all' END,
        'slots', CASE
          WHEN c.channel ->> 'audience' = 'per_player' THEN jsonb_build_array(c.channel -> 'slot')
          ELSE c.channel -> 'slots'
        END
      )
    END
    ORDER BY c.position
  )
  FROM jsonb_array_elements(s.channels) WITH ORDINALITY AS c(channel, position)
)
WHERE EXISTS (
  SELECT 1
  FROM jsonb_array_elements(s.channels) AS c(channel)
  WHERE c.channel ? 'read_only' AND NOT c.channel ? 'player_access'
);

COMMENT ON COLUMN public.session_discord_channels.channels IS '作成したチャンネルと、付けた権限の一覧。形は src/workers/discord-bot/channels/schema.ts';
