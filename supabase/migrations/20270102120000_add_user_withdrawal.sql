-- 退会した利用者の行の形（Issue #328）。
--
-- レビューや終わったセッションの記録を残すので、利用者の行は消さずに、個人情報を消して印を付ける。
-- 印の付いた行は誰からも読めず、その人の記録はあとから増えない。退会の処理は次のマイグレーションで足す。

ALTER TABLE public.users
  ADD COLUMN withdrawn_at timestamptz,
  -- 退会の受付番号。応答が届かなかったときに、退会が済んだかを確かめるのに使う
  ADD COLUMN withdrawal_id varchar(26),
  ALTER COLUMN auth_user_id DROP NOT NULL,
  ADD CONSTRAINT users_withdrawal_id_key UNIQUE (withdrawal_id),
  ADD CONSTRAINT users_withdrawn_check CHECK (
    CASE
      WHEN withdrawn_at IS NULL THEN auth_user_id IS NOT NULL AND withdrawal_id IS NULL
      ELSE withdrawal_id IS NOT NULL
        AND user_name ~ '^[0-9a-f]{32}$'
        AND nickname = '退会した利用者'
        AND role = 'MEMBER'
        AND NOT discord_dm_enabled
        AND num_nonnulls(
          auth_user_id, discord_account_id, bio, image, favorite_scenarios,
          lastlogin_at, discord_dm_answered_at
        ) = 0
    END
  );

ALTER POLICY users_select ON public.users USING (withdrawn_at IS NULL);

-- 退会した利用者の記録を作らせない。行が残るので、外部キーでは止まらない。
-- 引数は、利用者の番号が入る列の名前と、'skip'（拒否せずに、その行だけ作らない）
CREATE FUNCTION public.guard_withdrawn_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_withdrawn_at timestamptz;
BEGIN
  -- 退会の途中なら終わるまで待ち、終わったあとの行を読む
  SELECT u.withdrawn_at
  INTO v_withdrawn_at
  FROM public.users u
  WHERE u.user_id = pg_catalog.to_jsonb(NEW) ->> TG_ARGV[0]
  FOR KEY SHARE;

  IF v_withdrawn_at IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_ARGV[1] = 'skip' THEN
    RETURN NULL;
  END IF;
  RAISE EXCEPTION '退会した利用者の記録は作れません' USING ERRCODE = '23503';
END;
$$;

REVOKE ALL ON FUNCTION public.guard_withdrawn_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_guard_withdrawn_participant
  BEFORE INSERT OR UPDATE OF participant_status ON public.session_participants
  FOR EACH ROW WHEN (NEW.participant_status <> 'WITHDRAWN')
  EXECUTE FUNCTION public.guard_withdrawn_user('user_id');
CREATE TRIGGER trg_guard_withdrawn_creator
  BEFORE INSERT ON public.game_sessions
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('created_by_id');
CREATE TRIGGER trg_guard_withdrawn_availability
  BEFORE INSERT ON public.session_availability_time_blocks
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('user_id');
CREATE TRIGGER trg_guard_withdrawn_follower
  BEFORE INSERT ON public.user_follows
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('follower_id');
CREATE TRIGGER trg_guard_withdrawn_followee
  BEFORE INSERT ON public.user_follows
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('followee_id');
CREATE TRIGGER trg_guard_withdrawn_preference
  BEFORE INSERT ON public.user_scenario_preferences
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('user_id');
CREATE TRIGGER trg_guard_withdrawn_vote
  BEFORE INSERT ON public.feedback_votes
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('user_id');
CREATE TRIGGER trg_guard_withdrawn_opt_out
  BEFORE INSERT ON public.notification_opt_outs
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('user_id');
CREATE TRIGGER trg_guard_withdrawn_template
  BEFORE INSERT ON public.discord_channel_templates
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('owner_user_id');
CREATE TRIGGER trg_guard_withdrawn_subscription
  BEFORE INSERT ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('user_id');
-- 通知は、送る側の操作（中止など）を失敗させない
CREATE TRIGGER trg_guard_withdrawn_recipient
  BEFORE INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawn_user('recipient_id', 'skip');
