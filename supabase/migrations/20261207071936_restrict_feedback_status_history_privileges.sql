-- 読み取りは従来どおり公開し、履歴の記録は状態更新トリガーに委ねる。
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.feedback_status_history
  FROM PUBLIC, anon, authenticated;
