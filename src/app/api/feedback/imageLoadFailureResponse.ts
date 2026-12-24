/** 投稿か保存先を確かめられず、画像を返せないときの応答。原因は、取得する側がログに残す。 */
export const imageLoadFailureResponse = () =>
  Response.json(
    { error: '画像を取得できませんでした。時間をおいて再度お試しください' },
    { status: 503 },
  );
