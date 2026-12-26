-- 主催者から募集に招待されたことを知らせる通知の種類（Issue #386）。
-- 足した値は同じトランザクションの中で使えないため、使う側は次のマイグレーションに分ける。
ALTER TYPE public.notification_type ADD VALUE 'SESSION_INVITED' BEFORE 'APPLICATION_RECEIVED';
