-- レビューの評価の範囲と、セッションを削除したときのレビューの扱いを、DB で守る。

-- 評価は1〜5の整数か、評価なし（NULL）だけを保存する。
ALTER TABLE public.user_reviews
  ADD CONSTRAINT user_reviews_rating_range_check
  CHECK (rating BETWEEN 1 AND 5);

-- セッションを削除しても、レビューは残し、セッションとの紐づけだけを外す。
ALTER TABLE public.user_reviews
  DROP CONSTRAINT user_reviews_session_id_game_sessions_game_session_id_fk,
  ADD CONSTRAINT user_reviews_session_id_game_sessions_game_session_id_fk
    FOREIGN KEY (session_id) REFERENCES public.game_sessions (game_session_id)
    ON DELETE SET NULL;
