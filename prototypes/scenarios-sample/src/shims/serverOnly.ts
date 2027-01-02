// next/cache・next/headers などサーバー専用のものは、ブラウザーの束では使われない
const unavailable = (): never => {
  throw new Error('サーバーでだけ使えます');
};
export const revalidatePath = unavailable;
export const cookies = unavailable;
export const getCloudflareContext = unavailable;
