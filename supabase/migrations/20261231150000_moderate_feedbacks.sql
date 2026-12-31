-- フィードバックの、運営による削除と削除の記録、ほぼ同じ内容の連続投稿の防止（Issue #24）。
-- 今の本番のコードは、適用後もそのまま動く（連続投稿を止めたときは、固定の失敗の文言になる）。

-- ----------------------------------------------------------------------------
-- 1. 削除の記録
-- ----------------------------------------------------------------------------
-- 投稿の ID は送る側が決めるので、消した投稿と同じ ID でまた投稿できる。記録には別の主キーを付ける
CREATE TABLE public.feedback_deletions (
  deletion_id uuid NOT NULL DEFAULT gen_random_uuid(),
  feedback_id text NOT NULL,
  category public.feedback_category NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  author_id text REFERENCES public.users (user_id) ON DELETE SET NULL,
  posted_at timestamptz NOT NULL,
  reason text NOT NULL,
  deleted_by text REFERENCES public.users (user_id) ON DELETE SET NULL,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feedback_deletions_pkey PRIMARY KEY (deletion_id),
  CONSTRAINT feedback_deletions_reason_check
    CHECK (char_length(btrim(reason, E' \t\r\n　')) BETWEEN 1 AND 500)
);

COMMENT ON TABLE public.feedback_deletions IS '運営が削除したフィードバックと理由。運営だけが読める。書くのは delete_feedback_as_moderator だけ';

CREATE INDEX feedback_deletions_deleted_at_idx ON public.feedback_deletions (deleted_at);
CREATE INDEX feedback_deletions_author_id_idx ON public.feedback_deletions (author_id);
CREATE INDEX feedback_deletions_deleted_by_idx ON public.feedback_deletions (deleted_by);

ALTER TABLE public.feedback_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.feedback_deletions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.feedback_deletions TO authenticated;

CREATE POLICY feedback_deletions_select ON public.feedback_deletions
  FOR SELECT TO authenticated
  USING ((SELECT public.is_moderator()));

-- 投稿の削除と記録を1つの操作で行う。feedbacks の削除のポリシーは運営に広げない
-- （広げると、記録を残さずに直接消せる）
CREATE FUNCTION public.delete_feedback_as_moderator(
  p_feedback_id text,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_moderator() THEN
    RAISE EXCEPTION '投稿の削除は管理者のみ行えます' USING ERRCODE = '42501';
  END IF;

  WITH deleted AS (
    DELETE FROM public.feedbacks
    WHERE feedback_id = p_feedback_id
    RETURNING feedback_id, category, title, description, user_id, created_at
  )
  INSERT INTO public.feedback_deletions (
    feedback_id, category, title, description, author_id, posted_at, reason, deleted_by
  )
  SELECT
    d.feedback_id, d.category, d.title, d.description, d.user_id, d.created_at,
    btrim(p_reason, E' \t\r\n　'), public.current_app_user_id()
  FROM deleted d;

  IF NOT FOUND THEN
    RAISE EXCEPTION '投稿が見つかりません' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_feedback_as_moderator(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_feedback_as_moderator(text, text) TO authenticated;

-- 削除から1年を過ぎた記録を、毎日1回消す
CREATE FUNCTION public.purge_expired_feedback_deletions()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.feedback_deletions
  WHERE deleted_at < now() - interval '1 year';
$$;

REVOKE EXECUTE ON FUNCTION public.purge_expired_feedback_deletions() FROM PUBLIC, anon, authenticated;

-- 毎日 18:10 UTC（日本時間の 3:10）に動かす
SELECT cron.schedule(
  'purge-expired-feedback-deletions',
  '10 18 * * *',
  'SELECT public.purge_expired_feedback_deletions()'
);

-- ----------------------------------------------------------------------------
-- 2. ほぼ同じ内容の連続投稿
-- ----------------------------------------------------------------------------
-- 2つの文の、2文字ずつの並びの重なり（Dice 係数、0〜1）。記号と空白は除いて比べる。
-- 日本語は単語で区切られず、pg_trgm の similarity では短い文の値が低く出るので使わない。
-- 長い文で時間を使わせられないよう、題名と詳細の上限（100+2000文字）で切って比べる
CREATE FUNCTION public.text_similarity(p_a text, p_b text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = ''
AS $$
  WITH texts AS (
    SELECT side, regexp_replace(
      public.normalize_search_text(value), '[[:space:][:punct:]、。「」『』・…〜]+', '', 'g'
    ) AS value
    FROM (VALUES ('a', left(p_a, 2100)), ('b', left(p_b, 2100))) AS v (side, value)
  ),
  pairs AS (
    SELECT side, char || lead(char) OVER (PARTITION BY side ORDER BY position) AS pair
    FROM texts,
      unnest(string_to_array(value, NULL)) WITH ORDINALITY AS c (char, position)
  ),
  counts AS (
    SELECT
      pair,
      count(*) FILTER (WHERE side = 'a') AS a,
      count(*) FILTER (WHERE side = 'b') AS b
    FROM pairs
    WHERE pair IS NOT NULL
    GROUP BY pair
  )
  SELECT CASE
    WHEN p_a = p_b THEN 1
    ELSE coalesce((SELECT 2.0 * sum(least(a, b)) / sum(a + b) FROM counts), 0)
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.text_similarity(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.text_similarity(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.limit_feedback_posts()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_previous record;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('limit_feedback_posts:' || NEW.user_id, 0)
  );

  -- 数える基準になる日時なので、送られた値を使わず今の時刻で記録する。
  -- now() は1つの操作の中で同じ値になり、まとめて送られた投稿のどれが直前かを決められない
  NEW.created_at := clock_timestamp();

  -- 24時間以内の直前の自分の投稿と、題名と詳細が75%以上一致するものは受け付けない（運営も同じ）
  SELECT f.feedback_id, f.title, f.description
  INTO v_previous
  FROM public.feedbacks f
  WHERE f.user_id = NEW.user_id
    AND f.created_at >= now() - interval '24 hours'
  ORDER BY f.created_at DESC, f.feedback_id DESC
  LIMIT 1;

  -- 直前の投稿が無ければ NULL になり、止めない
  IF public.text_similarity(
    v_previous.title || v_previous.description, NEW.title || NEW.description
  ) >= 0.75 THEN
    -- 画面で直前の投稿を開けるよう、どの投稿かを添える
    RAISE EXCEPTION '直前の投稿とほぼ同じ内容です' USING
      ERRCODE = 'PT409',
      DETAIL = json_build_object('feedbackId', v_previous.feedback_id, 'title', v_previous.title);
  END IF;

  IF public.is_moderator() THEN
    RETURN NEW;
  END IF;

  -- 日本時間の同じ日に10件まで
  IF (
    SELECT count(*)
    FROM public.feedbacks f
    WHERE f.user_id = NEW.user_id
      AND f.created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Tokyo')
        AT TIME ZONE 'Asia/Tokyo'
  ) >= 10 THEN
    RAISE EXCEPTION '1日の投稿の上限に達しました' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;
