-- TRPG システムごとの表示色を DB で管理する
-- tags.color と同じく、基準色を OKLCH 文字列で保存する（表示側で明度を振って淡い地・濃い文字を導出）。
-- 基準は同一トーン設計の 500 段（L 0.674 / C 0.103）で、色相だけをシステムごとに変える。
-- 新しく追加されたシステムは、色が設定されるまで無彩色に近い灰色になる。

ALTER TABLE public.scenario_systems
  ADD COLUMN color text NOT NULL DEFAULT 'oklch(0.674 0.019 265)';

ALTER TABLE public.scenario_systems
  ADD CONSTRAINT scenario_systems_color_oklch_check
  CHECK (color ~ '^oklch\(\s*[0-9.]+%?\s+[0-9.]+\s+[0-9.]+(deg)?\s*\)$');

-- 既存の 9 システムに、互いに見分けられる色相を割り当てる
UPDATE public.scenario_systems SET color = CASE system_id
  WHEN '01KF2N2CMMYFJYDM7TN9RP33NC' THEN 'oklch(0.674 0.103 245)' -- クトゥルフ神話TRPG（CoC6版）: 青
  WHEN '01KF2N2CMP384KJEDGBTWYSWFM' THEN 'oklch(0.674 0.103 200)' -- 新クトゥルフ神話TRPG（CoC7版）: 青緑
  WHEN '01KF2N2CMPN0HPHYXHWT6SKMZS' THEN 'oklch(0.674 0.103 312)' -- エモクロアTRPG: 紫
  WHEN '01KF2N2CMPW76H24KCM1CM117S' THEN 'oklch(0.674 0.103 20)'  -- インセイン: 赤
  WHEN '01KF2N2CMPACWCBCF8NBHBT28J' THEN 'oklch(0.674 0.103 148)' -- シノビガミ: 緑
  WHEN '01KF2N2CMPKABCYBD9FKGCWJ0H' THEN 'oklch(0.674 0.103 90)'  -- ソード・ワールド2.5: 黄
  WHEN '01KF2N2CMPQM0BK3ZVX4SSP367' THEN 'oklch(0.674 0.103 62)'  -- アリアンロッドRPG 2E: 橙
  WHEN '01KF2N2CMP6F2KRB9B0F2CJ5RA' THEN 'oklch(0.674 0.103 352)' -- ダブルクロス The 3rd Edition: ピンク
  WHEN '01KF4V6ZDBAWBAD8D4K7CHKYT8' THEN 'oklch(0.674 0.103 282)' -- パラノイア: 藍
  ELSE color
END;
