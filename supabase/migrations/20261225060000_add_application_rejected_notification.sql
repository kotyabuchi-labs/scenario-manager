-- 承認待ちの申請がまとめて断られたことを知らせる通知の種類（notifications.create.bulk-rejected）。
-- 足した値は同じトランザクションの中では使えないので、使う側は次のマイグレーションに分ける。
ALTER TYPE public.notification_type ADD VALUE 'APPLICATION_REJECTED' AFTER 'APPLICATION_APPROVED';
