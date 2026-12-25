-- 運営だけが読む投稿の項目（運営メモと、送ったときのページの URL・ブラウザの情報）を返す（Issue #55）。
-- 運営でなければ0行を返す。画面はこの関数から読む。
CREATE FUNCTION public.get_feedback_moderation_info(p_feedback_id text)
RETURNS TABLE (admin_note text, page_url text, browser_info text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT f.admin_note, f.page_url, f.browser_info
  FROM public.feedbacks f
  WHERE f.feedback_id = p_feedback_id
    AND (SELECT public.is_moderator());
$$;

REVOKE ALL ON FUNCTION public.get_feedback_moderation_info(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_feedback_moderation_info(text) TO authenticated;
