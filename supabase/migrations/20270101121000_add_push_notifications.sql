-- プッシュ通知の届け先と、送る予定・送った記録（settings.push.*）。
-- 送るのは Bot の1分ごとの処理。アプリと Bot はこの表と関数を使うので、どちらも、適用したあとに出す。

-- 届け先。endpoint を知っていると送信先として使えるので、本人にも読ませず、下の本人専用の関数だけを通す。
CREATE TABLE public.push_subscriptions (
  subscription_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id varchar(26) NOT NULL
    REFERENCES public.users (user_id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint),
  CONSTRAINT push_subscriptions_endpoint_check
    CHECK (endpoint LIKE 'https://%' AND char_length(endpoint) <= 2048),
  CONSTRAINT push_subscriptions_keys_check
    CHECK (char_length(p256dh) BETWEEN 1 AND 200 AND char_length(auth) BETWEEN 1 AND 100)
);

COMMENT ON TABLE public.push_subscriptions IS 'プッシュ通知の届け先。1つのブラウザに1行で、最後にオンにした利用者だけのもの';

CREATE INDEX push_subscriptions_user_id_idx ON public.push_subscriptions (user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_subscriptions FROM PUBLIC, anon, authenticated;

-- 送る予定と、送った記録。届け先ごとに1行。
CREATE TABLE public.push_deliveries (
  delivery_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id varchar(26) NOT NULL
    REFERENCES public.users (user_id) ON DELETE CASCADE,
  -- オフにして消した届け先の記録も残す。残さないと、オンに戻したときに同じリマインダーをもう一度送る
  subscription_id uuid
    REFERENCES public.push_subscriptions (subscription_id) ON DELETE SET NULL,
  event_key text NOT NULL,
  -- ヘッダーの通知と同じ出来事は通知を指し、文は送るときに組み立てる。リマインダーは文と移る先を payload に持つ
  notification_id uuid
    REFERENCES public.notifications (notification_id) ON DELETE CASCADE,
  payload jsonb,
  expires_at timestamptz NOT NULL,
  available_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_deliveries_once_key UNIQUE (subscription_id, event_key),
  CONSTRAINT push_deliveries_content_check
    CHECK ((notification_id IS NULL) <> (payload IS NULL))
);

COMMENT ON TABLE public.push_deliveries IS 'プッシュ通知を送る予定と、送った記録';
COMMENT ON COLUMN public.push_deliveries.expires_at IS 'この時刻を過ぎたら送らない';
COMMENT ON COLUMN public.push_deliveries.available_at IS 'この時刻から送ってよい。送り直すときに先へ延ばす';
COMMENT ON COLUMN public.push_deliveries.claimed_at IS '送るために取り出した時刻。届いていないと確かめられたときだけ空に戻す';

CREATE INDEX push_deliveries_pending_idx
  ON public.push_deliveries (available_at) WHERE claimed_at IS NULL;
CREATE INDEX push_deliveries_user_event_idx
  ON public.push_deliveries (user_id, event_key);
CREATE INDEX push_deliveries_notification_id_idx
  ON public.push_deliveries (notification_id);
CREATE INDEX push_deliveries_created_at_idx ON public.push_deliveries (created_at);

ALTER TABLE public.push_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_deliveries FROM PUBLIC, anon, authenticated;

-- 本人のいまのブラウザを届け先にする。同じ endpoint を何度保存しても結果は同じ。
-- 前の持ち主の行は消して作り直し、前の人あての送る前の通知が新しい人に渡らないようにする。
CREATE FUNCTION public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id text := public.current_app_user_id();
  v_subscription_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  -- 同時に保存しても台数の上限を超えないよう、本人の保存を1つずつ進める
  PERFORM pg_advisory_xact_lock(hashtextextended('push_subscription:' || v_user_id, 0));

  DELETE FROM public.push_subscriptions
  WHERE endpoint = p_endpoint AND user_id <> v_user_id;

  INSERT INTO public.push_subscriptions AS s (user_id, endpoint, p256dh, auth)
  VALUES (v_user_id, p_endpoint, p_p256dh, p_auth)
  ON CONFLICT (endpoint) DO UPDATE
    SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth
    WHERE s.user_id = EXCLUDED.user_id
  RETURNING s.subscription_id INTO v_subscription_id;

  IF v_subscription_id IS NULL THEN
    RAISE EXCEPTION 'Subscription was taken by another user' USING ERRCODE = '40001';
  END IF;

  -- 1人20台まで。超えた分は古いものから外す
  DELETE FROM public.push_subscriptions
  WHERE subscription_id IN (
    SELECT o.subscription_id
    FROM public.push_subscriptions o
    WHERE o.user_id = v_user_id AND o.subscription_id <> v_subscription_id
    ORDER BY o.created_at DESC, o.subscription_id
    OFFSET 19
  );

  RETURN v_subscription_id;
END;
$$;

-- 本人の届け先を1つ外す。無ければ何もしない。
CREATE FUNCTION public.delete_push_subscription(p_subscription_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id text := public.current_app_user_id();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.push_subscriptions
  WHERE subscription_id = p_subscription_id AND user_id = v_user_id;
END;
$$;

-- 渡した ID が、いまも本人の届け先か。
CREATE FUNCTION public.has_push_subscription(p_subscription_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.push_subscriptions
    WHERE subscription_id = p_subscription_id
      AND user_id = public.current_app_user_id()
  );
$$;

REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_push_subscription(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_push_subscription(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_push_subscription(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_push_subscription(uuid) TO authenticated;

-- ヘッダーの通知の種類を、本人が受け取るかを選ぶ種類にまとめる。
-- 通知の種類を足したら、ここにも足す（足さないと送られず、統合テストが落ちる）。
CREATE FUNCTION public.push_kind_of(p_type public.notification_type)
RETURNS public.notification_opt_out_kind
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT (CASE
    WHEN p_type IN (
      'APPLICATION_APPROVED',
      'PARTICIPANT_ADDED',
      'SESSION_INVITED',
      'APPLICATION_REJECTED',
      'PARTICIPANT_REMOVED'
    ) THEN 'PARTICIPATION'
    WHEN p_type IN (
      'SCHEDULE_REQUESTED_ON_APPROVAL',
      'SCHEDULE_REQUESTED_ON_RESCHEDULE',
      'CHARACTER_SHEET_REQUESTED'
    ) THEN 'SESSION_REQUEST'
    WHEN p_type IN (
      'DATE_CONFIRMED',
      'SESSION_CANCELLED'
    ) THEN 'DATE_DECISION'
    WHEN p_type IN (
      'SCENARIO_DECIDED',
      'KEEPER_REPLACED'
    ) THEN 'SESSION_CHANGE'
    WHEN p_type = 'VIDEO_REGISTERED' THEN 'VIDEO'
    WHEN p_type IN (
      'APPLICATION_RECEIVED',
      'PARTICIPANT_WITHDRAWN'
    ) THEN 'APPLICATION'
    WHEN p_type IN (
      'FEEDBACK_STATUS_CHANGED',
      'FEEDBACK_COMMENT'
    ) THEN 'FEEDBACK'
  END)::public.notification_opt_out_kind;
$$;

REVOKE ALL ON FUNCTION public.push_kind_of(public.notification_type) FROM PUBLIC, anon, authenticated;

-- 通知が作られたら、受け手の届け先ごとに送る予定を足す。
-- ここでの失敗で、参加の承認や日程の確定そのものを取り消さない。
CREATE FUNCTION public.enqueue_push_deliveries()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.push_deliveries
    (user_id, subscription_id, event_key, notification_id, expires_at)
  SELECT
    s.user_id,
    s.subscription_id,
    'notification:' || NEW.notification_id,
    NEW.notification_id,
    now() + interval '24 hours'
  FROM public.push_subscriptions s
  WHERE s.user_id = NEW.recipient_id
    AND public.push_kind_of(NEW.type) IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM public.notification_opt_outs o
      WHERE o.user_id = s.user_id
        AND o.channel = 'WEB_PUSH'
        AND o.kind = public.push_kind_of(NEW.type)
    )
  -- 同時に消された届け先だけを飛ばす。無いと外部キーの違反で、残りの届け先の分も足せない
  FOR KEY SHARE OF s;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'プッシュ通知の予定を足せませんでした: %', SQLERRM;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_push_deliveries() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_enqueue_push_deliveries
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.enqueue_push_deliveries();

-- リマインダーの送る予定を足す（Bot だけが呼ぶ）。同じ利用者に同じリマインダーは一度だけ。
CREATE FUNCTION public.enqueue_push_reminders(p_reminders jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO public.push_deliveries
    (user_id, subscription_id, event_key, payload, expires_at)
  SELECT s.user_id, s.subscription_id, r.event_key, r.payload, r.expires_at
  FROM jsonb_to_recordset(p_reminders) AS r(
    user_id text,
    event_key text,
    kind public.notification_opt_out_kind,
    payload jsonb,
    expires_at timestamptz
  )
  JOIN public.push_subscriptions s ON s.user_id = r.user_id
  WHERE NOT EXISTS (
      SELECT 1
      FROM public.notification_opt_outs o
      WHERE o.user_id = s.user_id
        AND o.channel = 'WEB_PUSH'
        AND o.kind = r.kind
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.push_deliveries d
      WHERE d.user_id = s.user_id AND d.event_key = r.event_key
    )
  -- 同時に消された届け先だけを飛ばす（enqueue_push_deliveries と同じ）
  FOR KEY SHARE OF s
  ON CONFLICT (subscription_id, event_key) DO NOTHING;
$$;

-- いま送れる予定の数（Bot だけが呼ぶ）。
CREATE FUNCTION public.count_pending_push_deliveries()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*)::integer
  FROM public.push_deliveries
  WHERE claimed_at IS NULL
    AND subscription_id IS NOT NULL
    AND available_at <= now()
    AND expires_at > now();
$$;

-- 送る予定を1件取り出し、印を付けて返す（Bot だけが呼ぶ）。同時に呼んでも同じ行は返さない。
CREATE FUNCTION public.claim_push_delivery()
RETURNS TABLE (
  delivery_id uuid,
  subscription_id uuid,
  endpoint text,
  p256dh text,
  auth text,
  notification_id uuid,
  payload jsonb,
  expires_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH picked AS (
    SELECT d.delivery_id
    FROM public.push_deliveries d
    WHERE d.claimed_at IS NULL
      AND d.subscription_id IS NOT NULL
      AND d.available_at <= now()
      AND d.expires_at > now()
    ORDER BY d.available_at, d.delivery_id
    LIMIT 1
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.push_deliveries d
  SET claimed_at = now()
  FROM picked, public.push_subscriptions s
  WHERE d.delivery_id = picked.delivery_id
    AND s.subscription_id = d.subscription_id
  RETURNING d.delivery_id, s.subscription_id, s.endpoint, s.p256dh, s.auth,
    d.notification_id, d.payload, d.expires_at;
$$;

REVOKE ALL ON FUNCTION public.enqueue_push_reminders(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.count_pending_push_deliveries() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_push_delivery() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_push_reminders(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.count_pending_push_deliveries() TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_push_delivery() TO service_role;

-- 二重に送らないための記録は、いちばん長い期限（24時間）を過ぎれば要らないので、7日で消す。
CREATE FUNCTION public.purge_old_push_deliveries()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.push_deliveries
  WHERE created_at < now() - interval '7 days';
$$;

REVOKE ALL ON FUNCTION public.purge_old_push_deliveries() FROM PUBLIC, anon, authenticated;

-- 毎日 18:20 UTC（日本時間の 3:20）に動かす。
SELECT cron.schedule(
  'purge-old-push-deliveries',
  '20 18 * * *',
  'SELECT public.purge_old_push_deliveries()'
);
