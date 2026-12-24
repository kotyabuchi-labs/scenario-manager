-- プロフィールの入力の規則を、DB を直接書き込んでも守る（Issue #192）。
--
-- 規則は src/lib/profileFields.ts と同じ。画面と Server Action は文字数を UTF-16 の単位で数えるので、
-- 絵文字などを含む値では DB（文字単位）の方がゆるくなる。画面で保存できた値を DB が拒否することは無い。
-- 自己紹介と好きなシナリオは、未入力（NULL）を許す。
ALTER TABLE public.users
ADD CONSTRAINT users_user_name_format CHECK (user_name ~ '^[a-zA-Z0-9_.]{2,32}$'),
ADD CONSTRAINT users_nickname_length CHECK (char_length(nickname) BETWEEN 1 AND 50),
ADD CONSTRAINT users_bio_length CHECK (char_length(bio) <= 500),
ADD CONSTRAINT users_favorite_scenarios_length CHECK (char_length(favorite_scenarios) <= 500);
