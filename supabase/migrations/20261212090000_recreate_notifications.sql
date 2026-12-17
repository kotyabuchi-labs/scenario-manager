-- 通知のテーブルを作り直す（docs/plans/notifications.md の Batch 1）
-- 旧テーブルは文言（title・message・link_url）を DB に持ち、種類もフィードバックの3値だけだった。
-- 通知は種類・操作した人・対象だけを持ち、文言と移る先は表示するときに組み立てる
-- （requirements-notifications.md の text-built-on-display・recreate-table）。
-- 旧テーブルを書き込む処理は無く、行は無い。想定外の依存があれば適用が止まるよう CASCADE は付けない。

-- 本番には、作り直す前の計画の版（2026-12-08 に適用した rebuild_notifications）が残っている。
-- そのトリガー・関数・定期処理・対象の種類の型を先に消す。この版を経ていない DB では、どれも何もしない。
-- generate_ulid() は feedback_status_history.history_id の既定値に使われているので残す。
DROP TRIGGER IF EXISTS trg_notify_session_participant_change ON public.session_participants;
DROP TRIGGER IF EXISTS trg_notify_game_session_change ON public.game_sessions;
DROP TRIGGER IF EXISTS trg_notify_feedback_status_change ON public.feedback_status_history;
DROP TRIGGER IF EXISTS trg_notify_feedback_official_comment ON public.feedback_comments;
DROP TRIGGER IF EXISTS trg_notify_feedback_merged ON public.feedbacks;
DROP FUNCTION IF EXISTS public.notify_session_participant_change();
DROP FUNCTION IF EXISTS public.notify_game_session_change();
DROP FUNCTION IF EXISTS public.notify_feedback_status_change();
DROP FUNCTION IF EXISTS public.notify_feedback_official_comment();
DROP FUNCTION IF EXISTS public.notify_feedback_merged();
DO $$
BEGIN
  IF to_regtype('public.notification_target_type') IS NOT NULL THEN
    DROP FUNCTION IF EXISTS public.insert_notification(
      character varying,
      public.notification_type,
      character varying,
      public.notification_target_type,
      character varying
    );
  END IF;
  IF to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'delete-old-notifications';
  END IF;
END;
$$;

DROP TABLE public.notifications;
DROP TYPE public.notification_type;
DROP TYPE IF EXISTS public.notification_target_type;

-- 統合の通知と再調整のスケジュールの依頼は、その操作ができるまで値を足さない（no-trigger-operation-yet）
CREATE TYPE public.notification_type AS ENUM (
  'APPLICATION_RECEIVED',
  'APPLICATION_APPROVED',
  'PARTICIPANT_ADDED',
  'PARTICIPANT_WITHDRAWN',
  'SCHEDULE_REQUESTED_ON_APPROVAL',
  'DATE_CONFIRMED',
  'SESSION_CANCELLED',
  'CHARACTER_SHEET_REQUESTED',
  'FEEDBACK_STATUS_CHANGED',
  'FEEDBACK_COMMENT'
);

-- ID は uuid（ULID の方針の例外）。トリガーの中で作るが、DB に ULID を作る関数は無い。通知の ID は画面に出ない
CREATE TABLE public.notifications (
  notification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id text NOT NULL REFERENCES public.users (user_id) ON DELETE CASCADE,
  -- 操作した人が退会しても通知は残し、「退会したユーザー」と表示する（actor-deleted）
  actor_id text REFERENCES public.users (user_id) ON DELETE SET NULL,
  type public.notification_type NOT NULL,
  session_id text REFERENCES public.game_sessions (game_session_id) ON DELETE CASCADE,
  feedback_id text REFERENCES public.feedbacks (feedback_id) ON DELETE CASCADE,
  comment_id text REFERENCES public.feedback_comments (comment_id) ON DELETE CASCADE,
  -- 状態が変わった通知だけは、変わった後の状態を持つ（status-kept-on-notice）
  feedback_status public.feedback_status,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- 自分の操作の通知は作らない（no-self-notice）
  CONSTRAINT notifications_not_self CHECK (actor_id IS DISTINCT FROM recipient_id),
  -- 種類ごとに、どの対象を埋めるかを決める（排他的アーク）
  CONSTRAINT notifications_target_by_type CHECK (
    CASE
      WHEN type IN (
        'APPLICATION_RECEIVED',
        'APPLICATION_APPROVED',
        'PARTICIPANT_ADDED',
        'PARTICIPANT_WITHDRAWN',
        'SCHEDULE_REQUESTED_ON_APPROVAL',
        'DATE_CONFIRMED',
        'SESSION_CANCELLED',
        'CHARACTER_SHEET_REQUESTED'
      ) THEN session_id IS NOT NULL
        AND feedback_id IS NULL
        AND comment_id IS NULL
        AND feedback_status IS NULL
      WHEN type = 'FEEDBACK_STATUS_CHANGED' THEN session_id IS NULL
        AND feedback_id IS NOT NULL
        AND comment_id IS NULL
        AND feedback_status IS NOT NULL
      -- コメントの通知は、移る先のフィードバックも直接指す
      WHEN type = 'FEEDBACK_COMMENT' THEN session_id IS NULL
        AND feedback_id IS NOT NULL
        AND comment_id IS NOT NULL
        AND feedback_status IS NULL
      ELSE false
    END
  )
);

-- 一覧（新しい順）と未読の件数
CREATE INDEX notifications_recipient_created_idx
  ON public.notifications (recipient_id, created_at DESC);
CREATE INDEX notifications_recipient_unread_idx
  ON public.notifications (recipient_id) WHERE NOT is_read;
-- 半年たった通知の削除
CREATE INDEX notifications_created_at_idx ON public.notifications (created_at);
-- 対象・操作した人を消したときの連鎖
CREATE INDEX notifications_actor_id_idx ON public.notifications (actor_id);
CREATE INDEX notifications_session_id_idx ON public.notifications (session_id);
CREATE INDEX notifications_feedback_id_idx ON public.notifications (feedback_id);
CREATE INDEX notifications_comment_id_idx ON public.notifications (comment_id);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 本人あての通知だけを読み、既読にできる。作るのはトリガーと RPC だけなので、INSERT・DELETE のポリシーは作らない
CREATE POLICY notifications_select ON public.notifications
  FOR SELECT TO authenticated
  USING (recipient_id = (SELECT public.current_app_user_id()));
CREATE POLICY notifications_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (recipient_id = (SELECT public.current_app_user_id()))
  WITH CHECK (recipient_id = (SELECT public.current_app_user_id()));

-- 新しいテーブルには既定で anon・authenticated の全権限が付くので、いったん取り消してから必要な分だけ付ける。
-- 利用者が変えられるのは既読の列だけ（access.no-content-edit）
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.notifications TO authenticated;
GRANT UPDATE (is_read) ON TABLE public.notifications TO authenticated;
