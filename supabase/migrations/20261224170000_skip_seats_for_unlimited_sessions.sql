-- 参加上限が 0（制限なし）のセッションでは、残りの席を数えない。
-- これまでは残りの席が 0 のため、プレイヤーの申請を承認できなかった。
-- 上限を後から決めたときの残りの席は、保存の処理が確定したプレイヤーから数え直す。
CREATE OR REPLACE FUNCTION public.adjust_session_remaining_seats(
  p_session_id TEXT,
  p_delta INTEGER
) RETURNS void AS $$
DECLARE
  v_updated_count INTEGER := 0;
BEGIN
  IF p_session_id IS NULL OR p_delta IS NULL OR p_delta = 0 THEN
    RETURN;
  END IF;

  IF p_delta > 0 THEN
    -- 席を減らす（参加者の追加）。行を更新して待つので、同時の承認でも上限を超えない
    UPDATE game_sessions
    SET remaining_seat_count = CASE
      WHEN max_participant_count = 0 THEN remaining_seat_count
      ELSE remaining_seat_count - p_delta
    END
    WHERE game_session_id = p_session_id
      AND (max_participant_count = 0 OR remaining_seat_count >= p_delta);

    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

    IF v_updated_count = 0 THEN
      RAISE EXCEPTION '残りのプレイヤー募集席がありません'
        USING ERRCODE = 'P0001';
    END IF;

    RETURN;
  END IF;

  -- 席を戻す（参加者の離脱）
  UPDATE game_sessions
  SET remaining_seat_count = CASE
    WHEN max_participant_count = 0 THEN remaining_seat_count
    ELSE remaining_seat_count + ABS(p_delta)
  END
  WHERE game_session_id = p_session_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
