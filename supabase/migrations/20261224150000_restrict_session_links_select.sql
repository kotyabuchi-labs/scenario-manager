-- ============================================================================
-- セッションの会場・ツールのリンクを、主催者と参加が確定した人だけが読めるようにする
-- ============================================================================
-- 0028 の session_links_select は USING (true) で、Discord の招待などが
-- 未ログインでも REST API から読めた。画面で隠すだけでは防げないため、DB で絞る。
-- 参加の確定は管理者しかできない（guard_session_participant_update と
-- session_participants_insert の PENDING 固定）ので、この条件は自分では満たせない。
-- anon には対象のポリシーを作らない（current_app_user_id() は anon に EXECUTE が無い）。
-- ============================================================================

DROP POLICY IF EXISTS session_links_select ON public.session_links;

CREATE POLICY session_links_select ON public.session_links
  FOR SELECT TO authenticated
  USING (
    public.is_session_manager(session_id)
    OR EXISTS (
      SELECT 1
      FROM public.session_participants sp
      WHERE sp.session_id = session_links.session_id
        AND sp.user_id = (SELECT public.current_app_user_id())
        AND sp.participant_status = 'CONFIRMED'::public.participant_status
    )
  );

-- ----------------------------------------------------------------------------
-- 参加の行の付け替えは、管理者にも認めない
-- ----------------------------------------------------------------------------
-- 0028 の関数は移動元の管理者を先に通すため、自分のセッションの参加の行を
-- 他人のセッションへ移して CONFIRMED にでき、上のポリシーをすり抜けられた。
CREATE OR REPLACE FUNCTION public.guard_session_participant_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF NEW.session_id IS DISTINCT FROM OLD.session_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'session_id と user_id は変更できません'
      USING ERRCODE = '42501';
  END IF;

  IF public.is_session_manager(OLD.session_id) THEN
    RETURN NEW;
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
