-- フィードバック一覧の絞り込みに出す件数（カテゴリーと状態の組ごと）を1回で返す
-- SECURITY INVOKER なので、呼び出した人が RLS で読める行だけを数える
CREATE OR REPLACE FUNCTION public.count_feedbacks_by_category_and_status()
RETURNS TABLE (category public.feedback_category, status public.feedback_status, total bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT f.category, f.status, count(*)::bigint
  FROM public.feedbacks AS f
  GROUP BY f.category, f.status
$$;

REVOKE EXECUTE ON FUNCTION public.count_feedbacks_by_category_and_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_feedbacks_by_category_and_status() TO anon, authenticated;
