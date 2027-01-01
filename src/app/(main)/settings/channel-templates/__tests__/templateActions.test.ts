import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cocTemplate } from '../__mocks__/templates';
import {
  deleteChannelTemplateAction,
  importSharedTemplateAction,
  previewSharedTemplateAction,
  saveChannelTemplateAction,
  setTemplateSharedAction,
} from '../actions';
import { countTemplateSessions } from '../adapter';

import { getCurrentUserId } from '@/lib/currentUser';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(
        String.raw(
          { raw: text },
          // DB のエラーはただのオブジェクトなので、中身が見える形にする
          ...values.map((value) =>
            typeof value === 'object' ? JSON.stringify(value) : value,
          ),
        ),
      ),
  }),
}));

const USER_ID = '01J00000000000000000000009';
const TEMPLATE_ID = '01K00000000000000000000001';
const CAUSE = 'connection to 10.0.0.5 failed';
const UPDATED_AT = '2026-12-28T03:00:00.123456+00:00';
const SAVE_FAILED = 'テンプレートを保存できませんでした';
const DELETE_FAILED = 'テンプレートを削除できませんでした';
const CONFLICT =
  '別の画面で変更されたため、保存できません。読み込むと、ここでの変更は失われます。';

const SHARE_FAILED = 'テンプレートを共有できませんでした';
const UNSHARE_FAILED = '共有を止められませんでした';
const READ_FAILED = 'テンプレートを読み込めませんでした';
const IMPORT_FAILED = 'テンプレートを追加できませんでした';
const NOT_FOUND = 'テンプレートが見つかりません。ID を確かめてください。';
const SHARE_ID = 'K7M2QX9R4TBN';

const { name, channels } = cocTemplate;
const values = { name, channels };
const created = { templateId: TEMPLATE_ID, updatedAt: null };
const existing = { templateId: TEMPLATE_ID, updatedAt: UPDATED_AT };

const failure = () => Response.json({ message: CAUSE }, { status: 500 });
const dbError = (code: string, status: number) => () =>
  Response.json({ code, message: CAUSE }, { status });
/** 画面が決めた ID の行が、もうあると DB が断る */
const idExists = () =>
  Response.json(
    {
      code: '23505',
      message:
        'duplicate key value violates unique constraint "discord_channel_templates_pkey"',
    },
    { status: 409 },
  );
const row = (overrides: Record<string, unknown> = {}) => ({
  template_id: TEMPLATE_ID,
  name,
  channels,
  updated_at: UPDATED_AT,
  share: null,
  ...overrides,
});

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'RPC';

/** 要求の種類ごとに決まった応答を返す DB につなぐ。届いた要求を返す。 */
const connect = (respond: Partial<Record<Method, () => Response>>) => {
  const requests: { method: Method; query: string }[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input, init) => {
          // 関数の呼び出しは、行の追加と同じ POST で届くので分ける
          const method = String(input).includes('/rpc/')
            ? 'RPC'
            : ((init?.method ?? 'GET') as Method);
          requests.push({
            method,
            query: decodeURIComponent(new URL(String(input)).search),
          });
          const response = respond[method]?.();
          if (!response) throw new Error(`想定していない要求です: ${method}`);
          return response;
        },
      },
    }),
  );
  return requests;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentUserId).mockResolvedValue(ok(USER_ID));
});

const operations = {
  create: {
    run: () => saveChannelTemplateAction(created, values),
    method: 'POST',
    failed: SAVE_FAILED,
    log: `チャンネル構成のテンプレートの作成に失敗しました（userId: ${USER_ID}）`,
  },
  update: {
    run: () => saveChannelTemplateAction(existing, values),
    method: 'PATCH',
    failed: SAVE_FAILED,
    log: `チャンネル構成のテンプレートの更新に失敗しました（templateId: ${TEMPLATE_ID}）`,
  },
  delete: {
    run: () => deleteChannelTemplateAction(TEMPLATE_ID),
    method: 'DELETE',
    failed: DELETE_FAILED,
    log: `チャンネル構成のテンプレートの削除に失敗しました（templateId: ${TEMPLATE_ID}）`,
  },
  share: {
    run: () => setTemplateSharedAction(TEMPLATE_ID, true),
    method: 'RPC',
    failed: SHARE_FAILED,
    log: `チャンネル構成のテンプレートの共有に失敗しました（templateId: ${TEMPLATE_ID}）`,
  },
  unshare: {
    run: () => setTemplateSharedAction(TEMPLATE_ID, false),
    method: 'DELETE',
    failed: UNSHARE_FAILED,
    log: `チャンネル構成のテンプレートの共有の停止に失敗しました（templateId: ${TEMPLATE_ID}）`,
  },
  preview: {
    run: () => previewSharedTemplateAction(SHARE_ID),
    method: 'RPC',
    failed: READ_FAILED,
    log: '共有されたテンプレートの取得に失敗しました',
  },
  import: {
    run: () => importSharedTemplateAction(SHARE_ID, TEMPLATE_ID),
    method: 'RPC',
    failed: READ_FAILED,
    log: '共有されたテンプレートの取得に失敗しました',
  },
} as const;

type Operation = (typeof operations)[keyof typeof operations];

const expectViewerReason = async ({ run }: Operation) => {
  for (const reason of [
    'unauthenticated',
    'unregistered',
    'unavailable',
  ] as const) {
    const requests = connect({});
    const viewer = err({ reason, message: `理由 ${reason}` });
    vi.mocked(getCurrentUserId).mockResolvedValue(viewer);
    expect(await run()).toEqual(viewer);
    expect(requests).toEqual([]);
  }
};

const expectWriteFailure = async ({ run, method, failed, log }: Operation) => {
  logError.mockClear();
  connect({ [method]: failure });
  const result = await run();
  expect(result).toEqual(err({ message: failed }));
  expect(JSON.stringify(result)).not.toContain(CAUSE);
  expect(logError).toHaveBeenCalledTimes(1);
  expect(logError.mock.calls[0]?.[0]).toContain(log);
};

describe('テンプレートの保存', () => {
  it(
    '利用者を確認できなければ、理由のまま返して DB に書かない',
    { meta: { commonEvidence: ['channel-templates-save-viewer'] } },
    async () => {
      await expectViewerReason(operations.create);
      await expectViewerReason(operations.update);
    },
  );

  it(
    '書き込みに失敗すると、原因はログにだけ残し、決まった文言の失敗を返す',
    { meta: { commonEvidence: ['channel-templates-save-write-failure'] } },
    async () => {
      await expectWriteFailure(operations.create);
      await expectWriteFailure(operations.update);
    },
  );

  it(
    '上限に達したことと、別の画面で変わったことを、内部の失敗と別の理由で返す',
    { meta: { commonEvidence: ['channel-templates-save-reason'] } },
    async () => {
      connect({
        POST: dbError('PT429', 429),
        GET: () => Response.json([]),
      });
      expect(await operations.create.run()).toEqual(
        err({
          message:
            'テンプレートは20件までです。使わないものを削除すると、新しく作れます。',
        }),
      );
      expect(logError).not.toHaveBeenCalled();

      const latest = row({
        name: 'スマホで直した卓',
        updated_at: '2026-12-28T04:00:00+00:00',
      });
      const requests = connect({
        PATCH: () => Response.json([]),
        GET: () => Response.json([latest]),
      });
      expect(await operations.update.run()).toEqual(
        err({
          message: CONFLICT,
          latest: {
            templateId: TEMPLATE_ID,
            name: 'スマホで直した卓',
            channels,
            updatedAt: '2026-12-28T04:00:00+00:00',
            shareId: null,
          },
        }),
      );
      // 読み込んだときの版のままの、本人のテンプレートだけを書き換える
      expect(requests[0]?.query).toContain(`updated_at=eq.${UPDATED_AT}`);
      expect(requests[0]?.query).toContain(`owner_user_id=eq.${USER_ID}`);

      connect({
        PATCH: () => Response.json([]),
        GET: () => Response.json([]),
      });
      expect(await operations.update.run()).toEqual(
        err({ message: CONFLICT, latest: null }),
      );
    },
  );

  it(
    '応答が届かずに送り直しても2つ作らず、同じ内容が保存されていれば成功を返す',
    { meta: { commonEvidence: ['channel-templates-save-retry'] } },
    async () => {
      // 上限ちょうどの1件を送り直すと、DB は重複ではなく上限として断る
      for (const refused of [idExists, dbError('PT429', 429)]) {
        connect({ POST: refused, GET: () => Response.json([row()]) });
        expect(await operations.create.run()).toEqual(
          ok({ updatedAt: UPDATED_AT }),
        );
      }
      connect({
        PATCH: () => Response.json([]),
        GET: () =>
          Response.json([row({ updated_at: '2026-12-28T05:00:00+00:00' })]),
      });
      expect(await operations.update.run()).toEqual(
        ok({ updatedAt: '2026-12-28T05:00:00+00:00' }),
      );
    },
  );

  it(
    '先に変わったかを確かめられなければ、成功にも競合にもせず、保存の失敗を返す',
    { meta: { commonEvidence: ['channel-templates-save-check-failed'] } },
    async () => {
      connect({ PATCH: () => Response.json([]), GET: failure });
      expect(await operations.update.run()).toEqual(
        err({ message: SAVE_FAILED }),
      );
    },
  );

  it('保存先の指定が壊れていれば、DB に書かない', async () => {
    const requests = connect({});
    for (const target of [
      { templateId: 'template', updatedAt: null },
      { templateId: TEMPLATE_ID, updatedAt: 'きのう' },
    ]) {
      expect(await saveChannelTemplateAction(target, values)).toEqual(
        err({ message: SAVE_FAILED }),
      );
    }
    expect(requests).toEqual([]);
  });
});

describe('テンプレートの削除', () => {
  it(
    '利用者を確認できなければ、理由のまま返して DB に書かない',
    { meta: { commonEvidence: ['channel-templates-delete-viewer'] } },
    () => expectViewerReason(operations.delete),
  );

  it(
    '書き込みに失敗すると、原因はログにだけ残し、決まった文言の失敗を返す',
    { meta: { commonEvidence: ['channel-templates-delete-write-failure'] } },
    () => expectWriteFailure(operations.delete),
  );
});

const shared = () => Response.json([{ name, channels, owner_name: 'ミナ' }]);

describe('テンプレートの共有', () => {
  it(
    '利用者を確認できなければ、理由のまま返して共有を変えない',
    { meta: { commonEvidence: ['channel-templates-share-viewer'] } },
    async () => {
      await expectViewerReason(operations.share);
      await expectViewerReason(operations.unshare);
    },
  );

  it(
    '共有の開始か停止に失敗すると、原因はログにだけ残し、決まった文言の失敗を返す',
    { meta: { commonEvidence: ['channel-templates-share-failure'] } },
    async () => {
      await expectWriteFailure(operations.share);
      await expectWriteFailure(operations.unshare);
    },
  );

  it(
    '共有を始める関数が失敗すると、ID を返さず、原因をログにだけ残す',
    { meta: { commonEvidence: ['share-channel-template-rpc-failure'] } },
    async () => {
      connect({ RPC: dbError('PT404', 404) });
      const result = await operations.share.run();
      expect(result).toEqual(err({ message: SHARE_FAILED }));
      expect(logError.mock.calls[0]?.[0]).toContain(CAUSE);
    },
  );
});

describe('共有されたテンプレートの内容', () => {
  it(
    '利用者を確認できなければ、理由のまま返して読み出さない',
    { meta: { commonEvidence: ['channel-templates-preview-viewer'] } },
    () => expectViewerReason(operations.preview),
  );

  it(
    '読み出しに失敗すると、見つからないときとは別の失敗を返し、原因はログにだけ残す',
    { meta: { commonEvidence: ['channel-templates-preview-failure'] } },
    async () => {
      await expectWriteFailure(operations.preview);

      logError.mockClear();
      connect({ RPC: () => Response.json([]) });
      expect(await operations.preview.run()).toEqual(
        err({ message: NOT_FOUND, isNotFound: true }),
      );
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it(
    '内容を返す関数が失敗すると、原因をログに残し、ID は残さない',
    { meta: { commonEvidence: ['get-shared-channel-template-rpc-failure'] } },
    async () => {
      connect({ RPC: failure });
      expect(await operations.preview.run()).toEqual(
        err({ message: READ_FAILED }),
      );
      expect(logError.mock.calls[0]?.[0]).toContain(CAUSE);
      expect(logError.mock.calls[0]?.[0]).not.toContain(SHARE_ID);
    },
  );

  it('ID の形でない文字は、DB に問い合わせずに見つからないと返す', async () => {
    const requests = connect({});
    for (const input of ['', 'いつもの卓', 'K7M2-QX9R'])
      expect(await previewSharedTemplateAction(input)).toEqual(
        err({ message: NOT_FOUND, isNotFound: true }),
      );
    expect(requests).toEqual([]);
  });
});

describe('テンプレートの取り込み', () => {
  it(
    '利用者を確認できなければ、理由のまま返して何も追加しない',
    { meta: { commonEvidence: ['channel-templates-import-viewer'] } },
    () => expectViewerReason(operations.import),
  );

  it(
    '内容の読み出しか追加に失敗すると、原因はログにだけ残し、決まった文言の失敗を返す',
    { meta: { commonEvidence: ['channel-templates-import-failure'] } },
    async () => {
      await expectWriteFailure(operations.import);

      logError.mockClear();
      connect({ RPC: shared, POST: failure });
      expect(await operations.import.run()).toEqual(
        err({ message: IMPORT_FAILED }),
      );
      expect(logError.mock.calls[0]?.[0]).toContain(CAUSE);
    },
  );

  it(
    '共有が止まっていたことと、上限に達したことを、内部の失敗と別の理由で返す',
    { meta: { commonEvidence: ['channel-templates-import-reason'] } },
    async () => {
      const requests = connect({
        RPC: () => Response.json([]),
        GET: () => Response.json([]),
      });
      expect(await operations.import.run()).toEqual(
        err({ message: NOT_FOUND, isNotFound: true }),
      );
      expect(requests.map(({ method }) => method)).toEqual(['RPC', 'GET']);

      connect({
        RPC: shared,
        POST: dbError('PT429', 429),
        GET: () => Response.json([]),
      });
      expect(await operations.import.run()).toEqual(
        err({
          message:
            'テンプレートは20件までです。使わないものを削除すると、新しく作れます。',
        }),
      );
    },
  );

  it(
    '応答が届かずに送り直したときは、追加済みなら成功を返し、確かめられなければ失敗を返す',
    { meta: { commonEvidence: ['channel-templates-import-retry'] } },
    async () => {
      const added = () => Response.json([row()]);
      connect({ RPC: shared, POST: idExists, GET: added });
      expect(await operations.import.run()).toEqual(ok(undefined));
      // 追加が済んだあとに、共有が止まっていた
      connect({ RPC: () => Response.json([]), GET: added });
      expect(await operations.import.run()).toEqual(ok(undefined));

      // 追加が済んでいるか確かめられないときは、見つからないと言い切らない
      for (const requests of [
        { RPC: shared, POST: idExists, GET: failure },
        { RPC: () => Response.json([]), GET: failure },
      ]) {
        connect(requests);
        expect(await operations.import.run()).toEqual(
          err({ message: IMPORT_FAILED }),
        );
      }
    },
  );

  it('写しの ID が壊れていれば、DB に問い合わせない', async () => {
    const requests = connect({});
    expect(await importSharedTemplateAction(SHARE_ID, 'template')).toEqual(
      err({ message: IMPORT_FAILED }),
    );
    expect(requests).toEqual([]);
  });
});

it('ID がほかの人の行と重なったときは、ID を振り直せる失敗として返し、ほかの制約の重複とは分ける', async () => {
  const nobody = () => Response.json([]);
  connect({ RPC: shared, POST: idExists, GET: nobody });
  expect(await operations.create.run()).toEqual(
    err({ message: SAVE_FAILED, isIdTaken: true }),
  );
  expect(await operations.import.run()).toEqual(
    err({ message: IMPORT_FAILED, isIdTaken: true }),
  );

  connect({ RPC: shared, POST: dbError('23505', 409), GET: nobody });
  expect(await operations.create.run()).toEqual(err({ message: SAVE_FAILED }));
  expect(await operations.import.run()).toEqual(
    err({ message: IMPORT_FAILED }),
  );
});

it(
  'テンプレートを使うセッションの数を取得できないと、0件とせず、原因を記録して失敗にする',
  { meta: { commonEvidence: ['channel-template-session-count-failure'] } },
  async () => {
    connect({ RPC: failure });
    const result = await countTemplateSessions();
    expect(result).toEqual(
      err(new Error('テンプレートを使うセッションの数を取得できませんでした')),
    );
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(
        'チャンネル構成のテンプレートを使うセッションの数の取得に失敗しました',
      ),
    );
    expect(logError.mock.calls[0]?.[0]).toContain(CAUSE);
  },
);
