-- 主催者が外した人への通知の種類（Issue #385）。
-- 足した値は同じトランザクションの中で使えないため、使う側は次のマイグレーションに分ける。
ALTER TYPE public.notification_type ADD VALUE 'PARTICIPANT_REMOVED' AFTER 'PARTICIPANT_WITHDRAWN';
