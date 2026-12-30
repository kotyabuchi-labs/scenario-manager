-- アプリの外へ届く通知のうち、本人が受け取らないと決めた種類（settings.dm.kind-*）。
-- 行があれば受け取らない。行が無い種類は届くので、これまでの利用者の受け取りは変わらない。
-- 届け先ごとに持つ。いまの届け先は Discord の DM だけで、全体の受信は users.discord_dm_enabled が決める。
-- 新しいアプリと Bot はこの表を読むので、どちらも、適用したあとに出す。

CREATE TYPE public.notification_channel AS ENUM ('DISCORD_DM');

CREATE TYPE public.notification_opt_out_kind AS ENUM (
  'SESSION_DAY_BEFORE',
  'SESSION_HOUR_BEFORE',
  'SCHEDULE_NOT_SUBMITTED',
  'DATE_NOT_CONFIRMED'
);

CREATE TABLE public.notification_opt_outs (
  user_id varchar(26) NOT NULL
    REFERENCES public.users (user_id) ON DELETE CASCADE,
  channel public.notification_channel NOT NULL,
  kind public.notification_opt_out_kind NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_opt_outs_pkey PRIMARY KEY (user_id, channel, kind)
);

COMMENT ON TABLE public.notification_opt_outs IS 'アプリの外へ届く通知のうち、本人が受け取らないと決めた届け先と種類。行が無ければ受け取る';

ALTER TABLE public.notification_opt_outs ENABLE ROW LEVEL SECURITY;

-- 切り替えは行を足すか消すかだけなので、UPDATE は許さない
REVOKE ALL ON TABLE public.notification_opt_outs FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.notification_opt_outs TO authenticated;
GRANT INSERT (user_id, channel, kind)
  ON TABLE public.notification_opt_outs TO authenticated;

CREATE POLICY notification_opt_outs_select ON public.notification_opt_outs
  FOR SELECT TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()));

CREATE POLICY notification_opt_outs_insert ON public.notification_opt_outs
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));

CREATE POLICY notification_opt_outs_delete ON public.notification_opt_outs
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()));
