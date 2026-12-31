-- セッションのシナリオが決まった・変わったことを知らせる通知の種類（Issue #147）。
-- 足した値は同じトランザクションの中で使えないため、使う側は次のマイグレーションに分ける。
-- アプリはこの値で通知を絞り込むので、アプリを出す前に適用する。
ALTER TYPE public.notification_type ADD VALUE 'SCENARIO_DECIDED' AFTER 'DATE_CONFIRMED';
