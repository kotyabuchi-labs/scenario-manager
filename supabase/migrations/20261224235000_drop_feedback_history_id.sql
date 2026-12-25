-- 状態の履歴に、本番の DB だけに残っていた列と、その既定値にだけ使っていた関数を外す。
-- アプリは読み書きしておらず、行は主キー（feedback_id, changed_at）で決まる。
-- マイグレーションから作った DB には無いので、IF EXISTS を付ける。UNIQUE 制約は列と一緒に消える。
ALTER TABLE public.feedback_status_history DROP COLUMN IF EXISTS history_id;
DROP FUNCTION IF EXISTS public.generate_ulid();
