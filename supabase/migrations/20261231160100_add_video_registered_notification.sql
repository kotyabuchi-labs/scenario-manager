-- 完了したセッションのプレイ動画が登録されたことを知らせる通知の種類（Issue #20）。
-- 足した値は同じトランザクションの中で使えないため、使う側は次のマイグレーションに分ける。
-- アプリはこの値で通知を絞り込むので、アプリを出す前に適用する。
ALTER TYPE public.notification_type ADD VALUE 'VIDEO_REGISTERED' AFTER 'CHARACTER_SHEET_REQUESTED';
