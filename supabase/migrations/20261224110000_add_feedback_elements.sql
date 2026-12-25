-- フィードバックに、画面から選んだ要素を1つ添えられるようにする（Issue #33）。
-- あわせて、送った人が開いていた画面のコミット ID を記録する。
--
-- 要素の情報は feedbacks の列にせず、別の表に置く。feedbacks は全行・全列を anon にも読ませているが、
-- 要素の文言には非公開のセッションの名前などが混ざりうるので、運営だけに読ませるため。
CREATE TABLE public.feedback_elements (
  -- 主キーなので、1つの投稿に付く要素は1つまでになる
  feedback_id text PRIMARY KEY
    REFERENCES public.feedbacks (feedback_id) ON DELETE CASCADE,
  -- 文言の無い要素（名前の無い図など）は NULL
  label text,
  kind text NOT NULL,
  selector text NOT NULL,
  -- 選んだ時点の、画面の左上からの位置と大きさ（px）
  position_x integer NOT NULL,
  position_y integer NOT NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  -- 見た目の画像を保存したか。画像を作れなかった要素も添えられる
  has_image boolean NOT NULL,
  CONSTRAINT feedback_elements_label_length
    CHECK (char_length(label) BETWEEN 1 AND 80),
  CONSTRAINT feedback_elements_kind_length
    CHECK (char_length(kind) BETWEEN 1 AND 32),
  CONSTRAINT feedback_elements_selector_length
    CHECK (char_length(selector) BETWEEN 1 AND 1000),
  CONSTRAINT feedback_elements_size CHECK (width >= 0 AND height >= 0)
);

ALTER TABLE public.feedback_elements ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.feedback_elements FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.feedback_elements TO authenticated;

CREATE POLICY feedback_elements_select ON public.feedback_elements
  FOR SELECT TO authenticated
  USING ((SELECT public.is_moderator()));
-- 投稿者は、DB を直接呼べば、送ったあとの自分の投稿にも要素を1つ付けられる。
-- 値はもともと送る人の申告で、送る時点でも偽れるため、付ける時期までは縛らない
CREATE POLICY feedback_elements_insert ON public.feedback_elements
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.feedbacks f
      WHERE f.feedback_id = feedback_elements.feedback_id
        AND f.user_id = (SELECT public.current_app_user_id())
    )
  );

-- リポジトリは公開なので、コミット ID は秘密ではない。画面では運営にだけ見せる
ALTER TABLE public.feedbacks
  ADD COLUMN app_version text,
  ADD CONSTRAINT feedbacks_app_version_format
    CHECK (app_version ~ '^[0-9a-f]{40}$');
GRANT INSERT (app_version) ON public.feedbacks TO authenticated;

-- 0035 では一意制約を見送ったが、ここで一意にする。
-- 投稿の削除は、先に画像を保存先から消す順に変わる。他人の画像のキーを自分の投稿に入れて削除すると
-- 他人の画像が消えてしまうので、1つの画像が1つの投稿にしか付かないことを DB で守る。
DROP INDEX public.feedbacks_screenshot_url_idx;
CREATE UNIQUE INDEX feedbacks_screenshot_url_key
  ON public.feedbacks (screenshot_url)
  WHERE screenshot_url IS NOT NULL;

-- 投稿と要素を、どちらも保存するか、どちらも保存しないかにする。
-- 呼んだ人の権限で動くので、権限とポリシーは直接の INSERT と同じものが効く。
-- 投稿者は要素の行を読めないため、保存した行は返さない（RETURNING は SELECT のポリシーも通る必要がある）。
CREATE FUNCTION public.create_feedback(
  p_feedback_id text,
  p_category public.feedback_category,
  p_title text,
  p_description text,
  p_page_url text DEFAULT NULL,
  p_browser_info text DEFAULT NULL,
  p_screenshot_url text DEFAULT NULL,
  p_app_version text DEFAULT NULL,
  p_element jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.feedbacks (
    feedback_id, user_id, category, title, description,
    page_url, browser_info, screenshot_url, app_version
  ) VALUES (
    p_feedback_id, public.current_app_user_id(), p_category, p_title, p_description,
    p_page_url, p_browser_info, p_screenshot_url, p_app_version
  );

  IF p_element IS NOT NULL THEN
    INSERT INTO public.feedback_elements (
      feedback_id, label, kind, selector,
      position_x, position_y, width, height, has_image
    )
    SELECT
      p_feedback_id, e.label, e.kind, e.selector,
      e.position_x, e.position_y, e.width, e.height, e.has_image
    FROM jsonb_to_record(p_element) AS e(
      label text,
      kind text,
      selector text,
      position_x integer,
      position_y integer,
      width integer,
      height integer,
      has_image boolean
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_feedback(
  text, public.feedback_category, text, text, text, text, text, text, jsonb
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_feedback(
  text, public.feedback_category, text, text, text, text, text, text, jsonb
) TO authenticated;
