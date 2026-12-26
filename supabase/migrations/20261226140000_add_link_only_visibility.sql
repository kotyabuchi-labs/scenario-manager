-- 公開範囲「URLを知っている人だけ」を足す（Issue #386）。
-- 足した値は同じトランザクションの中では使えないので、使う規則は次のファイルに分ける。
ALTER TYPE public.session_visibility ADD VALUE 'LINK_ONLY';
