-- 対応が終わった投稿への投票と取り消しを、DB でも受け付けない（Issue #130）。
-- 投稿や利用者の削除に伴って消える票と、サーバーが行う票の移し替えは止めない。
CREATE FUNCTION public.guard_feedback_votes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_vote public.feedback_votes := CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN v_vote;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.feedbacks f
    WHERE f.feedback_id = v_vote.feedback_id
      AND f.status IN (
        'DONE'::public.feedback_status,
        'WONT_FIX'::public.feedback_status,
        'DUPLICATE'::public.feedback_status
      )
  ) THEN
    RAISE EXCEPTION 'この投稿への投票は終了しました' USING ERRCODE = '42501';
  END IF;

  RETURN v_vote;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_feedback_votes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_guard_feedback_votes
  BEFORE INSERT OR DELETE ON public.feedback_votes
  FOR EACH ROW EXECUTE FUNCTION public.guard_feedback_votes();
