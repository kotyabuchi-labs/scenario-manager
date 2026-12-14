-- ============================================================================
-- 0028: public スキーマ全表で RLS を有効化し、不要な書き込み権限を外す
-- ============================================================================
-- 背景:
--   game_schedule_time_blocks / session_availability_time_blocks 以外の表で RLS が無効で、
--   anon / authenticated に INSERT・UPDATE・DELETE・TRUNCATE まで付いていた。
--   anon キーはブラウザに配布されるため、誰でも REST API から書き換え・削除できた。
--   users.role も本人が更新でき、MODERATOR への昇格が可能だった。
--
-- 方針:
--   - 全表で RLS を有効化。anon は SELECT のみ、authenticated は必要な書き込みのみ
--   - 本人判定は public.current_app_user_id()（anon は EXECUTE 不可）を使うため、
--     それを参照するポリシーは TO authenticated に限定する
--   - 行単位の RLS では表せない列の制限は、列 GRANT と BEFORE トリガーで補う
--   - SECURITY DEFINER の RPC とカウンタ用トリガーは所有者権限で動くため影響しない
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. 権限の整理
-- ----------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM authenticated;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
-- user_scenario_preferences と notifications は利用者ごとの記録なので anon には読ませない
REVOKE SELECT ON public.user_scenario_preferences FROM anon;
REVOKE SELECT ON public.notifications FROM anon;

-- authenticated の書き込み権限（行の絞り込みは下のポリシーで行う）
GRANT INSERT ON public.scenarios TO authenticated;
GRANT INSERT ON public.scenario_tags TO authenticated;

-- users: role・auth_user_id・discord_account_id を本人が書き換えられないよう列単位で許可する
GRANT INSERT (
  user_id, auth_user_id, discord_account_id, user_name, nickname, bio,
  favorite_scenarios, image
) ON public.users TO authenticated;
GRANT UPDATE (
  user_name, nickname, bio, image, favorite_scenarios, updated_at
) ON public.users TO authenticated;

GRANT INSERT, UPDATE, DELETE ON public.user_reviews TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.user_scenario_preferences TO authenticated;

GRANT UPDATE ON public.game_sessions TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.session_participants TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.session_links TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.session_availability_time_blocks TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.game_schedule_time_blocks TO authenticated;

-- feedbacks: 作成時は管理用の列（status, admin_note, vote_count 等）を指定させない
GRANT INSERT (
  feedback_id, user_id, category, title, description, page_url,
  screenshot_url, browser_info
) ON public.feedbacks TO authenticated;
GRANT UPDATE, DELETE ON public.feedbacks TO authenticated;
GRANT INSERT ON public.feedback_comments TO authenticated;
GRANT INSERT, DELETE ON public.feedback_votes TO authenticated;

GRANT UPDATE (is_read, updated_at) ON public.notifications TO authenticated;

-- トリガー専用関数は REST から呼ばせない
REVOKE EXECUTE ON FUNCTION public.sync_remaining_seats_on_participants() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_feedback_comment_count() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_feedback_vote_count() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. 判定用の関数
-- ----------------------------------------------------------------------------

-- 実行者が MODERATOR かどうか
CREATE OR REPLACE FUNCTION public.is_moderator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.auth_user_id = auth.uid()
      AND u.role = 'MODERATOR'::public.role
  );
$$;

-- 実行者がセッションの管理者（作成者または GM）かどうか
CREATE OR REPLACE FUNCTION public.is_session_manager(p_session_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.game_sessions gs
    WHERE gs.game_session_id = p_session_id
      AND (
        gs.created_by_id = public.current_app_user_id()
        OR gs.keeper_id = public.current_app_user_id()
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_moderator() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_session_manager(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_moderator() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_session_manager(text) TO authenticated;

-- シナリオごとのプレイ済み人数（誰がプレイしたかは返さない）
CREATE OR REPLACE FUNCTION public.count_scenario_players(p_scenario_ids text[])
RETURNS TABLE (scenario_id text, played_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT usp.scenario_id::text, count(*)::integer
  FROM public.user_scenario_preferences usp
  WHERE usp.scenario_id = ANY (p_scenario_ids)
    AND usp.is_played = true
  GROUP BY usp.scenario_id;
$$;

REVOKE ALL ON FUNCTION public.count_scenario_players(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_scenario_players(text[]) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. RLS の有効化
-- ----------------------------------------------------------------------------
ALTER TABLE public.scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenario_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenario_systems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_scenario_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 4. ポリシー
-- ----------------------------------------------------------------------------

-- 公開マスタ・カタログ: 誰でも読める
CREATE POLICY scenarios_select ON public.scenarios
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY scenarios_insert ON public.scenarios
  FOR INSERT TO authenticated
  WITH CHECK (created_by_id = (SELECT public.current_app_user_id()));

CREATE POLICY scenario_tags_select ON public.scenario_tags
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY scenario_tags_insert ON public.scenario_tags
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.scenarios s
      WHERE s.scenario_id = scenario_tags.scenario_id
        AND s.created_by_id = (SELECT public.current_app_user_id())
    )
  );

CREATE POLICY scenario_systems_select ON public.scenario_systems
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY tags_select ON public.tags
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY video_links_select ON public.video_links
  FOR SELECT TO anon, authenticated USING (true);

-- users: プロフィールは公開、作成・更新は本人のみ
CREATE POLICY users_select ON public.users
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY users_insert ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (auth_user_id = (SELECT auth.uid()));
CREATE POLICY users_update ON public.users
  FOR UPDATE TO authenticated
  USING (auth_user_id = (SELECT auth.uid()))
  WITH CHECK (auth_user_id = (SELECT auth.uid()));

-- user_reviews: 公開、書き込みは本人のみ
CREATE POLICY user_reviews_select ON public.user_reviews
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY user_reviews_insert ON public.user_reviews
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));
CREATE POLICY user_reviews_update ON public.user_reviews
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()))
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));
CREATE POLICY user_reviews_delete ON public.user_reviews
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()));

-- user_scenario_preferences: ログイン中は全員分を読める（招待候補の表示で他人の経験を読む）
CREATE POLICY user_scenario_preferences_select ON public.user_scenario_preferences
  FOR SELECT TO authenticated USING (true);
CREATE POLICY user_scenario_preferences_insert ON public.user_scenario_preferences
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));
CREATE POLICY user_scenario_preferences_update ON public.user_scenario_preferences
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()))
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));
CREATE POLICY user_scenario_preferences_delete ON public.user_scenario_preferences
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()));

-- game_sessions: 公開、更新は管理者のみ（作成は create_session_transaction RPC）
CREATE POLICY game_sessions_select ON public.game_sessions
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY game_sessions_update ON public.game_sessions
  FOR UPDATE TO authenticated
  USING (
    created_by_id = (SELECT public.current_app_user_id())
    OR keeper_id = (SELECT public.current_app_user_id())
  )
  WITH CHECK (
    created_by_id = (SELECT public.current_app_user_id())
    OR keeper_id = (SELECT public.current_app_user_id())
  );

-- session_participants: 公開、申請は本人（PENDING のみ）、更新・削除は本人か管理者
CREATE POLICY session_participants_select ON public.session_participants
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY session_participants_insert ON public.session_participants
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    AND participant_status = 'PENDING'::public.participant_status
  );
CREATE POLICY session_participants_update ON public.session_participants
  FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT public.current_app_user_id())
    OR public.is_session_manager(session_id)
  )
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    OR public.is_session_manager(session_id)
  );
CREATE POLICY session_participants_delete ON public.session_participants
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT public.current_app_user_id())
    OR public.is_session_manager(session_id)
  );

-- session_links: 公開、書き込みは管理者のみ
CREATE POLICY session_links_select ON public.session_links
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY session_links_insert ON public.session_links
  FOR INSERT TO authenticated
  WITH CHECK (public.is_session_manager(session_id));
CREATE POLICY session_links_update ON public.session_links
  FOR UPDATE TO authenticated
  USING (public.is_session_manager(session_id))
  WITH CHECK (public.is_session_manager(session_id));
CREATE POLICY session_links_delete ON public.session_links
  FOR DELETE TO authenticated
  USING (public.is_session_manager(session_id));

-- feedbacks: 公開、作成・削除は本人、更新は本人か MODERATOR
CREATE POLICY feedbacks_select ON public.feedbacks
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY feedbacks_insert ON public.feedbacks
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));
CREATE POLICY feedbacks_update ON public.feedbacks
  FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT public.current_app_user_id())
    OR (SELECT public.is_moderator())
  )
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    OR (SELECT public.is_moderator())
  );
CREATE POLICY feedbacks_delete ON public.feedbacks
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()));

-- feedback_comments: 公開、作成は本人（公式コメントは MODERATOR のみ）
CREATE POLICY feedback_comments_select ON public.feedback_comments
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY feedback_comments_insert ON public.feedback_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    AND (is_official = false OR (SELECT public.is_moderator()))
  );

-- feedback_votes: 公開、投票・取り消しは本人
CREATE POLICY feedback_votes_select ON public.feedback_votes
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY feedback_votes_insert ON public.feedback_votes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));
CREATE POLICY feedback_votes_delete ON public.feedback_votes
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()));

-- notifications: 本人のみ読める・既読にできる（作成はサーバー側の権限で行う）
CREATE POLICY notifications_select ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()));
CREATE POLICY notifications_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()))
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));

-- 既存 2 表のポリシーは current_app_user_id() を使うため対象を authenticated に限定する
ALTER POLICY game_schedule_time_blocks_select ON public.game_schedule_time_blocks TO authenticated;
ALTER POLICY game_schedule_time_blocks_insert ON public.game_schedule_time_blocks TO authenticated;
ALTER POLICY game_schedule_time_blocks_update ON public.game_schedule_time_blocks TO authenticated;
ALTER POLICY game_schedule_time_blocks_delete ON public.game_schedule_time_blocks TO authenticated;
ALTER POLICY session_availability_time_blocks_select ON public.session_availability_time_blocks TO authenticated;
ALTER POLICY session_availability_time_blocks_insert ON public.session_availability_time_blocks TO authenticated;
ALTER POLICY session_availability_time_blocks_update ON public.session_availability_time_blocks TO authenticated;
ALTER POLICY session_availability_time_blocks_delete ON public.session_availability_time_blocks TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. 列の制限（行単位の RLS で表せない部分）
-- ----------------------------------------------------------------------------
-- API ロール（anon / authenticated）から直接書き込んだときだけ検査する。
-- SECURITY DEFINER の関数（RPC・件数更新トリガー）経由では current_user が所有者になるため通す。

-- 参加者: 管理者以外は自分を CONFIRMED にしたり、承認日時・確定後の参加種別を変えたりできない
CREATE OR REPLACE FUNCTION public.guard_session_participant_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF public.is_session_manager(OLD.session_id) THEN
    RETURN NEW;
  END IF;

  IF NEW.session_id IS DISTINCT FROM OLD.session_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'session_id と user_id は変更できません'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.participant_status = 'CONFIRMED'::public.participant_status
    AND OLD.participant_status <> 'CONFIRMED'::public.participant_status THEN
    RAISE EXCEPTION '参加の確定はセッションの管理者のみ行えます'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
    RAISE EXCEPTION '承認日時はセッションの管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.participant_status = 'CONFIRMED'::public.participant_status
    AND NEW.participant_status = 'CONFIRMED'::public.participant_status
    AND NEW.participant_type IS DISTINCT FROM OLD.participant_type THEN
    RAISE EXCEPTION '確定後の参加種別はセッションの管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_session_participant_update() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_guard_session_participant_update
  BEFORE UPDATE ON public.session_participants
  FOR EACH ROW EXECUTE FUNCTION public.guard_session_participant_update();

-- フィードバック: MODERATOR 以外は管理用の列を変更できない
-- （投稿者が TRIAGED のものを編集したときに NEW へ戻す操作だけは許す）
CREATE OR REPLACE FUNCTION public.guard_feedback_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF public.is_moderator() THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
    AND NOT (
      OLD.status = 'TRIAGED'::public.feedback_status
      AND NEW.status = 'NEW'::public.feedback_status
    ) THEN
    RAISE EXCEPTION 'ステータスは管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.priority IS DISTINCT FROM OLD.priority
    OR NEW.admin_note IS DISTINCT FROM OLD.admin_note
    OR NEW.resolved_at IS DISTINCT FROM OLD.resolved_at
    OR NEW.merged_into_id IS DISTINCT FROM OLD.merged_into_id
    OR NEW.vote_count IS DISTINCT FROM OLD.vote_count
    OR NEW.comment_count IS DISTINCT FROM OLD.comment_count THEN
    RAISE EXCEPTION 'この項目は管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_feedback_update() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_guard_feedback_update
  BEFORE UPDATE ON public.feedbacks
  FOR EACH ROW EXECUTE FUNCTION public.guard_feedback_update();
