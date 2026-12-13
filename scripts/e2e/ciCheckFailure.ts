import { isNil } from 'ramda';
import { z } from 'zod';

/**
 * CIの照合で止まった比較の固定名。比較した値・差分・パスは含めない。
 * collectionの3種はworkerとplannerの全登録の照合、changed系とuncommittedは実行前後の再確認を表す。
 */
export const ciFailedCheckSchema = z.enum([
  'inputs-digest',
  'plan-digest',
  'collection-digest',
  'context-changed',
  'snapshot-changed',
  'inputs-changed',
  'uncommitted',
]);

type CiFailedCheck = z.infer<typeof ciFailedCheckSchema>;

const failedCheckMessage: Record<CiFailedCheck, string> = {
  'inputs-digest': 'CI workerの固定入力がplannerと一致しません。',
  'plan-digest': 'CI workerの全登録の検証計画がplannerと一致しません。',
  'collection-digest': 'CI workerの全登録の収集結果がplannerと一致しません。',
  'context-changed': 'CI実行中にイベントまたはrun情報が変化しました。',
  'snapshot-changed': 'CI実行中にGit snapshotが変化しました。',
  'inputs-changed': 'CI実行中に固定入力が変化しました。',
  uncommitted: 'CIには未コミット変更のないcheckoutが必要です。',
};

class CiCheckError extends Error {
  readonly #check: CiFailedCheck;

  constructor(check: CiFailedCheck) {
    const parsed = ciFailedCheckSchema.parse(check);
    super(failedCheckMessage[parsed]);
    this.#check = parsed;
  }

  static read(error: unknown) {
    if (typeof error !== 'object' || isNil(error) || !(#check in error))
      return undefined;
    const parsed = ciFailedCheckSchema.safeParse(error.#check);
    return parsed.success ? parsed.data : undefined;
  }
}

/** 照合失敗を、公開診断に載せてよい固定名つきの例外にする。 */
export const createCiCheckError = (check: CiFailedCheck): Error =>
  new CiCheckError(check);

/** 任意の例外プロパティやcauseを辿らず、自分で生成した照合失敗だけを読む。 */
export const readCiFailedCheck = (error: unknown) => CiCheckError.read(error);

export type { CiFailedCheck };
