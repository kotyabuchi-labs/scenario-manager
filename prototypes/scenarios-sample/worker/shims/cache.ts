import { requestContext } from '../context';

/** next/cache の代わり。作り置きは無いので、画面に「取り直して」と伝えるだけ */
export const revalidatePath = () => {
  requestContext().header('x-revalidated', '1');
};
