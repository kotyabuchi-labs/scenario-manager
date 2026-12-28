-- フォロワーのみのセッションを、主催者をフォローしている人にも見せる（Issue #386）。

-- 募集の主催として出る人。GM がいれば GM、いなければ作成者。
-- 「誰のフォロワーか」をこの列だけで決め、読み出しの規則と募集の絞り込みで使う。
ALTER TABLE public.game_sessions
  ADD COLUMN organizer_id varchar(26) NOT NULL
    GENERATED ALWAYS AS (COALESCE(keeper_id, created_by_id::varchar(26))) STORED,
  ADD CONSTRAINT game_sessions_organizer_id_fkey
    FOREIGN KEY (organizer_id) REFERENCES public.users (user_id);

CREATE INDEX game_sessions_organizer_id_idx ON public.game_sessions (organizer_id);

-- 参加者・申請の規則は親のセッションが読めるかを見ているので、この1か所で足りる
ALTER POLICY game_sessions_select_authenticated ON public.game_sessions
  USING (
    visibility = 'PUBLIC'::public.session_visibility
    OR created_by_id = (SELECT public.current_app_user_id())
    OR keeper_id = (SELECT public.current_app_user_id())
    OR game_session_id IN (SELECT public.current_user_session_ids())
    OR (
      visibility = 'FOLLOWERS_ONLY'::public.session_visibility
      AND organizer_id IN (
        SELECT uf.followee_id
        FROM public.user_follows uf
        WHERE uf.follower_id = (SELECT public.current_app_user_id())
      )
    )
  );
