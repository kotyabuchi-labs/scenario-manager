-- 日程の再調整が始まったことを参加者へ知らせる通知の種類（Issue #22・#387）。
-- 足した値は同じトランザクションの中で使えないため、使う側は次のマイグレーションに分ける。
ALTER TYPE public.notification_type ADD VALUE 'SCHEDULE_REQUESTED_ON_RESCHEDULE' AFTER 'SCHEDULE_REQUESTED_ON_APPROVAL';
