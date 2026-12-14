import { revalidatePath } from 'next/cache';

/** 両詳細URLと一覧を成功後に同時更新する。 */
export const revalidateSession = (sessionId: string) => {
  revalidatePath(`/sessions/${sessionId}`);
  revalidatePath(`/recruitments/${sessionId}`);
  revalidatePath('/sessions');
  revalidatePath('/sessions/history');
  revalidatePath('/recruitments');
};
