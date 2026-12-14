-- フィードバックの状態の履歴（詳細の「対応の状況」に、各段階になった日を出す）
-- 新規になった日は feedbacks.created_at を使うので、新規の行は記録しない
CREATE TABLE public.feedback_status_history (
  feedback_id text NOT NULL REFERENCES public.feedbacks (feedback_id) ON DELETE CASCADE,
  status public.feedback_status NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  changed_by text REFERENCES public.users (user_id) ON DELETE SET NULL,
  PRIMARY KEY (feedback_id, changed_at)
);

CREATE INDEX feedback_status_history_changed_by_idx
  ON public.feedback_status_history (changed_by);

ALTER TABLE public.feedback_status_history ENABLE ROW LEVEL SECURITY;

-- 読むのは誰でも（feedbacks と同じ公開範囲）。書くのはトリガーだけなので、書き込みのポリシーは作らない
CREATE POLICY feedback_status_history_select ON public.feedback_status_history
  FOR SELECT TO anon, authenticated USING (true);

-- 状態が変わったときだけ1行記録する。状態の更新と同じトランザクションで書くので、履歴が欠けない
CREATE OR REPLACE FUNCTION public.record_feedback_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.feedback_status_history (feedback_id, status, changed_by)
    VALUES (NEW.feedback_id, NEW.status, public.current_app_user_id());
  END IF;
  RETURN NEW;
END;
$$;

-- トリガーからだけ使う。RPC から呼べないようにする
REVOKE EXECUTE ON FUNCTION public.record_feedback_status_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_record_feedback_status_change
  AFTER UPDATE OF status ON public.feedbacks
  FOR EACH ROW
  EXECUTE FUNCTION public.record_feedback_status_change();

-- 既存の完了の投稿は resolved_at を完了の日として補う。ほかの状態はなった日が分からないので補わない
INSERT INTO public.feedback_status_history (feedback_id, status, changed_at)
SELECT feedback_id, 'DONE', resolved_at
FROM public.feedbacks
WHERE status = 'DONE' AND resolved_at IS NOT NULL;
