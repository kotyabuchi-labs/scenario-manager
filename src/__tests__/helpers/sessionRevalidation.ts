/** セッションを更新した Action が成功後に再検証する URL（詳細2つと一覧3つ）。 */
export const sessionRevalidationCalls = (sessionId: string) => [
  [`/sessions/${sessionId}`],
  [`/recruitments/${sessionId}`],
  ['/sessions'],
  ['/sessions/history'],
  ['/recruitments'],
];
