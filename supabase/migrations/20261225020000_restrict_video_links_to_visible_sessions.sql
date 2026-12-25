-- プレイ動画を返す範囲を、紐づいたセッションの閲覧の範囲に合わせる。
-- 範囲の条件は書き写さず、親のセッションが読めるか（game_sessions のポリシー）で決める。
ALTER POLICY video_links_select ON public.video_links
  USING (
    EXISTS (
      SELECT 1 FROM public.game_sessions gs
      WHERE gs.game_session_id = video_links.session_id
    )
  );
