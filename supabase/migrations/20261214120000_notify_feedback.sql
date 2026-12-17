-- フィードバックの状態の変更と公式のコメントで、投稿者に通知を作る。
-- 投票しただけの人には作らない。自分の操作の通知は create_notification が作らない。

-- 状態が変わったら、投稿者に変わった後の状態を持つ通知を作る
CREATE FUNCTION public.notify_feedback_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.create_notification(
      NEW.user_id, 'FEEDBACK_STATUS_CHANGED', NULL, NEW.feedback_id, NULL, NEW.status
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_feedback_status() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_notify_feedback_status
  AFTER UPDATE OF status ON public.feedbacks
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_feedback_status();

-- 公式のコメントが付いたら、投稿者にそのコメントを指す通知を作る。
-- 公式のコメントを書けるのは運営だけ（feedback_comments_insert のポリシー）。
-- 通知の feedback_id は、コメントの行が指す投稿から引く（DB はコメントと投稿の組を通知の側で縛らないため）。
CREATE FUNCTION public.notify_feedback_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_feedback_id text;
  v_author_id text;
BEGIN
  IF NOT NEW.is_official THEN
    RETURN NEW;
  END IF;
  SELECT feedback_id, user_id INTO v_feedback_id, v_author_id
    FROM public.feedbacks
    WHERE feedback_id = NEW.feedback_id;
  PERFORM public.create_notification(
    v_author_id, 'FEEDBACK_COMMENT', NULL, v_feedback_id, NEW.comment_id, NULL
  );
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_feedback_comment() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_notify_feedback_comment
  AFTER INSERT ON public.feedback_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_feedback_comment();
