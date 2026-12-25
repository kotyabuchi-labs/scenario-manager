import { z } from 'zod';

import { gitPathSchema } from './gitSnapshotSchema';

const text = z.string().trim().min(1);
const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);

export const impactPathSchema = z.strictObject({
  kind: z.enum(['file', 'directory']),
  path: gitPathSchema,
});

const rule = z.strictObject({
  id,
  reason: text,
  paths: z.array(impactPathSchema).min(1),
});

const broadRule = rule.extend({
  // テストの環境そのもの（fixture・DB・runner の設定）か。
  // develop 向けの PR では、これに当たる変更だけを app 以外の全件に広げる。
  isEnvironment: z.literal(true).optional(),
});

const feature = rule.extend({
  targets: z.array(text),
  caseIds: z.array(id),
  // 比較元の impact-rules.json を parse できるように欄だけ残す（読み手は無い）。
  legacyPaths: z.array(impactPathSchema).optional(),
});

export const impactRulesSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    features: z.array(feature),
    alwaysFull: z.array(broadRule),
    databaseWide: z.array(broadRule),
    docsOnly: z.array(
      rule.extend({
        // ディレクトリ指定は配下の .md だけに効く（matchesDocsPath）。
        paths: z
          .array(
            z.union([
              impactPathSchema.extend({
                kind: z.literal('file'),
                path: gitPathSchema.refine((path) => path.endsWith('.md')),
              }),
              impactPathSchema.extend({ kind: z.literal('directory') }),
            ]),
          )
          .min(1),
      }),
    ),
  })
  .superRefine((rules, context) => {
    const ids = new Set<string>();
    for (const rule of [
      ...rules.features,
      ...rules.alwaysFull,
      ...rules.databaseWide,
      ...rules.docsOnly,
    ]) {
      if (ids.has(rule.id))
        context.addIssue({
          code: 'custom',
          message: `規則IDが重複しています: ${rule.id}`,
        });
      ids.add(rule.id);
    }
    for (const rule of rules.features) {
      if (rule.targets.length + rule.caseIds.length === 0)
        context.addIssue({
          code: 'custom',
          message: `機能の対象がありません: ${rule.id}`,
        });
    }
  });

type ImpactPath = z.infer<typeof impactPathSchema>;
type ImpactRules = z.infer<typeof impactRulesSchema>;

export type { ImpactPath, ImpactRules };
