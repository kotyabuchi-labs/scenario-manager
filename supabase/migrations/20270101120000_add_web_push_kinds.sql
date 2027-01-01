-- プッシュ通知（settings.push.*）の届け先と、ヘッダーの通知と同じ出来事の種類。
-- 足した値は同じトランザクションの中では使えないので、表と関数は次のファイルに分ける。
-- いまのアプリと Bot は channel が DISCORD_DM の行だけを読むので、先に適用しても動きは変わらない。
ALTER TYPE public.notification_channel ADD VALUE 'WEB_PUSH';

ALTER TYPE public.notification_opt_out_kind ADD VALUE 'PARTICIPATION';
ALTER TYPE public.notification_opt_out_kind ADD VALUE 'SESSION_REQUEST';
ALTER TYPE public.notification_opt_out_kind ADD VALUE 'DATE_DECISION';
ALTER TYPE public.notification_opt_out_kind ADD VALUE 'SESSION_CHANGE';
ALTER TYPE public.notification_opt_out_kind ADD VALUE 'VIDEO';
ALTER TYPE public.notification_opt_out_kind ADD VALUE 'APPLICATION';
ALTER TYPE public.notification_opt_out_kind ADD VALUE 'FEEDBACK';
