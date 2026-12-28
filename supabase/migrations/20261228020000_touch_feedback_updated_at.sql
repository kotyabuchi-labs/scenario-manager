-- 投稿の内容か状態が変わったら、更新日時も変える。
--
-- 詳細の「最終更新」は更新日時を出すが、作成時にしか入らず、編集しても対応が進んでも投稿日のままだった。
-- 投票・コメントの件数と、運営だけが見る優先度・運営メモの変更では変えない。

-- セッションの更新日時と同じ関数を使うので、名前から表の名前を外す
ALTER FUNCTION public.touch_game_session_updated_at() RENAME TO touch_updated_at;

CREATE TRIGGER trg_touch_feedback_updated_at
  BEFORE UPDATE ON public.feedbacks
  FOR EACH ROW
  WHEN (
    (OLD.category, OLD.title, OLD.description, OLD.status)
    IS DISTINCT FROM
    (NEW.category, NEW.title, NEW.description, NEW.status)
  )
  EXECUTE FUNCTION public.touch_updated_at();

-- 既存の投稿は、状態の履歴があれば最後に変わった日時を補う。編集した日時は残っていないので補わない
UPDATE public.feedbacks AS feedback
SET updated_at = history.changed_at
FROM (
  SELECT feedback_id, max(changed_at) AT TIME ZONE 'UTC' AS changed_at
  FROM public.feedback_status_history
  GROUP BY feedback_id
) AS history
WHERE history.feedback_id = feedback.feedback_id
  AND history.changed_at > feedback.updated_at;
