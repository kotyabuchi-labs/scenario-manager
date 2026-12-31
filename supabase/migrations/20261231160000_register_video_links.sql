-- プレイ動画を、完了したセッションの関係者が登録し、登録した本人が削除できるようにする（Issue #20）。
-- 今の本番のアプリは video_links を読むだけなので、適用しても動く。本番の行は0件（2026-12-31 に確認）で、
-- 既定値の無い NOT NULL の列と CHECK を足せる。

ALTER TABLE public.video_links
  ADD COLUMN title text NOT NULL,
  ADD CONSTRAINT video_links_title_length
    CHECK (title ~ '\S' AND char_length(title) <= 100),
  -- サイトごとに1つの書き方だけを受け付ける。UNIQUE (video_url) と合わせて、同じ動画を1件に保つ
  ADD CONSTRAINT video_links_video_url_format
    CHECK (
      video_url ~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$'
      OR video_url ~ '^https://www\.nicovideo\.jp/watch/(sm|nm|so)[1-9][0-9]*$'
    );

-- created_at と updated_at は並び順に使うので、利用者には決めさせない
GRANT INSERT (
  video_link_id, scenario_id, session_id, created_by_id, video_url, title, spoiler
) ON public.video_links TO authenticated;
GRANT DELETE ON public.video_links TO authenticated;

CREATE POLICY video_links_insert ON public.video_links
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by_id = (SELECT public.current_app_user_id())
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = video_links.session_id
        AND gs.scenario_id = video_links.scenario_id
        AND gs.session_phase = 'COMPLETED'::public.session_phase
    )
    AND (
      public.is_session_manager(session_id)
      OR EXISTS (
        SELECT 1
        FROM public.session_participants sp
        WHERE sp.session_id = video_links.session_id
          AND sp.user_id = video_links.created_by_id
          AND sp.participant_status = 'CONFIRMED'::public.participant_status
      )
    )
  );

CREATE POLICY video_links_delete ON public.video_links
  FOR DELETE TO authenticated
  USING (created_by_id = (SELECT public.current_app_user_id()));
