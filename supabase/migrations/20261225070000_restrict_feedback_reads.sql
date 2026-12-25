-- 投稿・コメント・状態の履歴・票を読めるのを、ログイン中の利用者だけにする（Issue #55）。
-- 列を絞って読む画面が本番に出てから適用する。先に適用すると、すべての列を読む前の版の画面が取得に失敗する。
ALTER POLICY feedbacks_select ON public.feedbacks TO authenticated;
ALTER POLICY feedback_comments_select ON public.feedback_comments TO authenticated;
ALTER POLICY feedback_status_history_select ON public.feedback_status_history TO authenticated;
ALTER POLICY feedback_votes_select ON public.feedback_votes TO authenticated;

REVOKE SELECT ON
  public.feedbacks,
  public.feedback_comments,
  public.feedback_status_history,
  public.feedback_votes
FROM anon;
REVOKE EXECUTE ON FUNCTION public.count_feedbacks_by_category_and_status() FROM anon;

-- 運営だけが読む列（admin_note・page_url・browser_info）は、運営も get_feedback_moderation_info で読む。
-- 行の制限では列を守れないので、表単位の SELECT を外し、ほかの列だけを許可する。
-- 列を足したときは、利用者に見せると決めたものだけをここと同じ形で許可する。
REVOKE SELECT ON public.feedbacks FROM authenticated;
GRANT SELECT (
  feedback_id, user_id, category, title, description, screenshot_url, status, priority,
  vote_count, comment_count, merged_into_id, resolved_at, created_at, updated_at, app_version
) ON public.feedbacks TO authenticated;

-- 運営メモを書けるのも運営だけにする。値が変わるかどうかで結果を変えないため、更新に含めた時点で断る。
CREATE FUNCTION public.guard_feedback_admin_note()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT public.is_moderator() THEN
    RAISE EXCEPTION 'この項目は管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_feedback_admin_note() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_guard_feedback_admin_note
  BEFORE UPDATE OF admin_note ON public.feedbacks
  FOR EACH ROW EXECUTE FUNCTION public.guard_feedback_admin_note();
