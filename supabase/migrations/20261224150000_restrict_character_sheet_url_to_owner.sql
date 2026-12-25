-- キャラクターシートの URL を書けるのを、確定した参加者本人だけにする（Issue #202）。
--
-- 主催者も参加者の URL を書き換えない（読むだけ）ので、主催者かどうかを見る前に確かめる。
-- 参加の行の付け替え（session_id・user_id の変更）も、主催者を含めて止める。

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

  IF NEW.character_sheet_url IS DISTINCT FROM OLD.character_sheet_url
    AND (
      OLD.user_id IS DISTINCT FROM public.current_app_user_id()
      OR OLD.participant_status <> 'CONFIRMED'::public.participant_status
    ) THEN
    RAISE EXCEPTION 'キャラクターシートの URL は確定した参加者本人のみ変更できます'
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

-- 申請の行は、URL を付けずに作る
ALTER POLICY session_participants_insert ON public.session_participants
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    AND participant_status = 'PENDING'::public.participant_status
    AND character_sheet_url IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );
