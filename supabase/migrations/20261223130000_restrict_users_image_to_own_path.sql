-- 利用者の画像に入れられる値を、アプリに写した本人のアイコンのパスだけにする（Issue #193）。
--
-- Discord のアイコンの URL には Discord のアカウント ID が入る。image は誰でも読める列なので、
-- URL のまま入っていると、公開しない discord_account_id が画像の値から分かってしまう。

-- すでに入っているそれ以外の値は消す。代わりの表示になり、本人が次にログインすると写し直される。
UPDATE public.users
SET image = NULL
WHERE NOT (
  image ~ '^/api/avatars/[0-9A-HJKMNP-TV-Z]{26}/(a_)?[0-9a-f]{32}\.(png|jpg|webp|gif)$'
  AND split_part(image, '/', 4) = user_id
);

-- 値の形は src/lib/storage/discordAvatarRules.ts と同じ。未設定（NULL）は許す。
ALTER TABLE public.users
ADD CONSTRAINT users_image_own_avatar_path CHECK (
  image ~ '^/api/avatars/[0-9A-HJKMNP-TV-Z]{26}/(a_)?[0-9a-f]{32}\.(png|jpg|webp|gif)$'
  AND split_part(image, '/', 4) = user_id
);
