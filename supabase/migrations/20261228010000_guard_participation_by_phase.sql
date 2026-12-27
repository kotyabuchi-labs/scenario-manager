-- 参加の申請・承認・拒否・辞退を受け付けるセッションの状態を、DB でも確かめる
-- （sessions.participation.rule.*、sessions.decision.participation-phase-in-db）。
--
-- 参加の表への書き込みは、本人か主催者であることは確かめていたが、セッションの状態はアプリだけが確かめていた。
-- 状態を変える書き込みのときだけ、親のセッションの行を主キーで1回引く。読み取りのポリシーは変えない。
-- 参加者を加える・外す・まとめて拒否する関数は、それぞれの中で状態を確かめているので変えない。

-- 申請できるのは、募集中のセッションだけ
ALTER POLICY session_participants_insert ON public.session_participants
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    AND participant_status = 'PENDING'::public.participant_status
    AND character_sheet_url IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
        AND gs.session_phase = 'RECRUITING'::public.session_phase
    )
  );

-- 消せるのは申請中の行だけ。本人は取り消し、主催者は完了・中止でないセッションの拒否。
-- 確定した参加と辞退の記録は、本人でも消せない
ALTER POLICY session_participants_delete ON public.session_participants
  USING (
    participant_status = 'PENDING'::public.participant_status
    AND (
      user_id = (SELECT public.current_app_user_id())
      OR (
        public.is_session_manager(session_id)
        AND EXISTS (
          SELECT 1
          FROM public.game_sessions gs
          WHERE gs.game_session_id = session_participants.session_id
            AND gs.session_phase NOT IN (
              'COMPLETED'::public.session_phase, 'CANCELLED'::public.session_phase
            )
        )
      )
    )
  );

-- 参加の状態を変えるときの確認を足す。ほかは今までと同じ
CREATE OR REPLACE FUNCTION public.guard_session_participant_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_phase public.session_phase;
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

  IF NEW.participant_status IS DISTINCT FROM OLD.participant_status THEN
    -- 申請中に戻してから消すと、確定した参加を消せてしまう
    IF OLD.participant_status = 'CONFIRMED'::public.participant_status
      AND NEW.participant_status = 'PENDING'::public.participant_status THEN
      RAISE EXCEPTION '確定した参加は申請中に戻せません'
        USING ERRCODE = '42501';
    END IF;

    SELECT session_phase INTO v_phase
    FROM public.game_sessions
    WHERE game_session_id = OLD.session_id;

    -- 申請し直せるのは募集中、承認と辞退は完了・中止の前まで
    IF v_phase IS NULL
      OR v_phase IN ('COMPLETED', 'CANCELLED')
      OR (
        NEW.participant_status = 'PENDING'::public.participant_status
        AND v_phase <> 'RECRUITING'
      ) THEN
      RAISE EXCEPTION 'Session phase does not accept this participation change'
        USING ERRCODE = 'PT409';
    END IF;
  END IF;

  IF public.is_session_manager(OLD.session_id) THEN
    -- ほかの人の参加に直接できるのは承認だけ。外す・加えるは、席と通知をそろえる関数で行う
    IF OLD.user_id IS DISTINCT FROM public.current_app_user_id()
      AND (
        NEW.participant_type IS DISTINCT FROM OLD.participant_type
        OR (
          NEW.participant_status IS DISTINCT FROM OLD.participant_status
          AND NOT (
            OLD.participant_status = 'PENDING'::public.participant_status
            AND NEW.participant_status = 'CONFIRMED'::public.participant_status
          )
        )
      ) THEN
      RAISE EXCEPTION 'ほかの参加者に直接行えるのは申請の承認だけです'
        USING ERRCODE = '42501';
    END IF;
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

  IF OLD.participant_status <> 'WITHDRAWN'::public.participant_status
    AND NEW.participant_type IS DISTINCT FROM OLD.participant_type THEN
    RAISE EXCEPTION '申請後の参加種別はセッションの管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
