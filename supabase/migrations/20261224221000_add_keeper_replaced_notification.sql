-- GM が交代したことを前の GM に知らせる通知の種類（notifications.create.keeper-replaced）。
-- 足した値は同じトランザクションの中では使えないので、使う側は次のマイグレーションに分ける。
ALTER TYPE public.notification_type ADD VALUE 'KEEPER_REPLACED' AFTER 'PARTICIPANT_WITHDRAWN';
