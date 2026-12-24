-- フィードバックの編集・削除の制限と、投稿・コメントの回数の上限を、DB でも守る（Issue #127）。
-- Server Action の判定は、利用者に理由を伝えるために残す。

-- ----------------------------------------------------------------------------
-- 1. 利用者が書ける列
-- ----------------------------------------------------------------------------
-- 票数とコメント数は件数のトリガーだけが変える。運営も含め、利用者には書かせない。
REVOKE UPDATE ON public.feedbacks FROM authenticated;
GRANT UPDATE (
  category, title, description, status, priority, admin_note, resolved_at
) ON public.feedbacks TO authenticated;

REVOKE INSERT ON public.feedback_comments FROM authenticated;
GRANT INSERT (
  comment_id, feedback_id, user_id, content, is_official
) ON public.feedback_comments TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. 編集と削除
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_feedback_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  -- 種類・題名・詳細: 運営も含め、投稿者以外は変えられない
  IF NEW.category IS DISTINCT FROM OLD.category
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.description IS DISTINCT FROM OLD.description THEN
    IF OLD.user_id IS DISTINCT FROM public.current_app_user_id() THEN
      RAISE EXCEPTION '投稿の内容は投稿者のみ変更できます'
        USING ERRCODE = '42501';
    END IF;
    IF OLD.status NOT IN (
      'NEW'::public.feedback_status,
      'TRIAGED'::public.feedback_status
    ) THEN
      RAISE EXCEPTION '投稿の内容は新規か検討中のときのみ変更できます'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF public.is_moderator() THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
    AND NOT (
      OLD.status = 'TRIAGED'::public.feedback_status
      AND NEW.status = 'NEW'::public.feedback_status
    ) THEN
    RAISE EXCEPTION 'ステータスは管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.priority IS DISTINCT FROM OLD.priority
    OR NEW.admin_note IS DISTINCT FROM OLD.admin_note
    OR NEW.resolved_at IS DISTINCT FROM OLD.resolved_at THEN
    RAISE EXCEPTION 'この項目は管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

ALTER POLICY feedbacks_delete ON public.feedbacks
  USING (
    user_id = (SELECT public.current_app_user_id())
    AND status = 'NEW'::public.feedback_status
  );

-- ----------------------------------------------------------------------------
-- 3. 回数の上限（件数は src/app/(main)/feedback/limits.ts と同じ値にする）
-- ----------------------------------------------------------------------------
-- 同じ利用者の投稿は1つずつ数える。ロックはトランザクションの終わりで外れる。
-- PT429 は PostgREST が HTTP 429 で返し、Server Action が上限の文言に替える。
CREATE FUNCTION public.limit_feedback_posts()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  -- 数える基準になる日時なので、接続の設定によらず UTC で記録する
  NEW.created_at := now() AT TIME ZONE 'UTC';

  IF public.is_moderator() THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('limit_feedback_posts:' || NEW.user_id, 0)
  );

  -- 日本時間の同じ日に10件まで
  IF (
    SELECT count(*)
    FROM public.feedbacks f
    WHERE f.user_id = NEW.user_id
      AND f.created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Tokyo')
        AT TIME ZONE 'Asia/Tokyo' AT TIME ZONE 'UTC'
  ) >= 10 THEN
    RAISE EXCEPTION '1日の投稿の上限に達しました' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.limit_feedback_posts() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_limit_feedback_posts
  BEFORE INSERT ON public.feedbacks
  FOR EACH ROW EXECUTE FUNCTION public.limit_feedback_posts();

-- 上限を数えるときに、表全体を読まないようにする
CREATE INDEX feedback_comments_user_created_idx
  ON public.feedback_comments (user_id, created_at);

CREATE FUNCTION public.limit_feedback_comments()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  NEW.created_at := now() AT TIME ZONE 'UTC';

  IF public.is_moderator() THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('limit_feedback_comments:' || NEW.user_id, 0)
  );

  -- 直近1時間に20件まで
  IF (
    SELECT count(*)
    FROM public.feedback_comments c
    WHERE c.user_id = NEW.user_id
      AND c.created_at >= (now() AT TIME ZONE 'UTC') - interval '1 hour'
  ) >= 20 THEN
    RAISE EXCEPTION '1時間のコメントの上限に達しました' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.limit_feedback_comments() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_limit_feedback_comments
  BEFORE INSERT ON public.feedback_comments
  FOR EACH ROW EXECUTE FUNCTION public.limit_feedback_comments();
