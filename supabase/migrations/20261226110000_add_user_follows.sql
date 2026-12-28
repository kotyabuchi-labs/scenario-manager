-- 利用者のフォロー（Issue #386）。
-- 誰が誰をフォローしているかは本人たちだけが読め、フォローするのは本人だけができる。
-- やめる操作と、フォロワーから外す操作は、同じ行の削除になる。

CREATE TABLE public.user_follows (
  follower_id varchar(26) NOT NULL
    REFERENCES public.users (user_id) ON DELETE CASCADE,
  followee_id varchar(26) NOT NULL
    REFERENCES public.users (user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_follows_pkey PRIMARY KEY (follower_id, followee_id),
  CONSTRAINT user_follows_no_self_check CHECK (follower_id <> followee_id)
);

-- フォロワーの一覧は、フォローされた人から引く
CREATE INDEX user_follows_followee_id_idx ON public.user_follows (followee_id);

ALTER TABLE public.user_follows ENABLE ROW LEVEL SECURITY;

-- フォローした日時は利用者に書かせない
REVOKE ALL ON TABLE public.user_follows FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.user_follows TO authenticated;
GRANT INSERT (follower_id, followee_id) ON TABLE public.user_follows TO authenticated;

CREATE POLICY user_follows_select ON public.user_follows
  FOR SELECT TO authenticated
  USING (
    follower_id = (SELECT public.current_app_user_id())
    OR followee_id = (SELECT public.current_app_user_id())
  );

CREATE POLICY user_follows_insert ON public.user_follows
  FOR INSERT TO authenticated
  WITH CHECK (follower_id = (SELECT public.current_app_user_id()));

CREATE POLICY user_follows_delete ON public.user_follows
  FOR DELETE TO authenticated
  USING (
    follower_id = (SELECT public.current_app_user_id())
    OR followee_id = (SELECT public.current_app_user_id())
  );
