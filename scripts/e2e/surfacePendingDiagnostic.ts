import { isNil } from 'ramda';

import type { SurfacePendingItem } from './surfaceMigrationSchema';
import type { SurfaceAnalysis } from './surfaceSchema';

const SUMMARY_LIMIT = 10;
const IDENTIFIER_LIMIT = 160;
// surfaceRoots、surfaces、surfaceSites、callbackResultsの既知コードだけを公開する。
const PUBLIC_DIAGNOSTIC_CODES = [
  'SURFACE_CALLBACK_ACTION_AMBIGUOUS',
  'SURFACE_CALLBACK_CALL_UNKNOWN',
  'SURFACE_CALLBACK_NAVIGATION_UNKNOWN',
  'SURFACE_CALLBACK_TRUNCATED',
  'SURFACE_CALLBACK_UNKNOWN',
  'SURFACE_COMPONENT_RECURSION',
  'SURFACE_RENDER_CYCLE',
  'SURFACE_RENDER_LIMIT',
  'SURFACE_SITE_AMBIGUOUS',
  'SURFACE_UNRESOLVED_BUTTON_SLOT',
  'SURFACE_UNRESOLVED_CHILDREN',
  'SURFACE_UNRESOLVED_COMPONENT',
  'SURFACE_UNRESOLVED_PRODUCT_ROOT',
  'SURFACE_UNRESOLVED_RENDER_VALUE',
  'SURFACE_UNRESOLVED_STORY_META',
  'SURFACE_UNRESOLVED_STORY_RENDER',
  'SURFACE_UNSUPPORTED_EVENT',
] as const;

const DEFICIENCY_MESSAGES = {
  UI_SURFACE_NEW_DEFICIENCY_CHANGED: '行が変わった新しい契約不足',
  UI_SURFACE_EXISTING_DEFICIENCY_CHANGED: '行が変わった既存の契約待ち',
  UI_SURFACE_DEFICIENCY_UNAPPROVED: '承認の無い契約待ち',
  UI_SURFACE_DEFICIENCY_UPDATE_REQUIRES_REBASELINE:
    '契約が必要です（update では契約待ちを追加できません。追加するには rebaseline と承認が必要です）',
} as const;

type SurfaceDeficiencyReason = keyof typeof DEFICIENCY_MESSAGES;

/** 拒否した正規化済み項目を、公開用メッセージとは別に保持する。 */
export class SurfacePendingSubsetError extends Error {
  readonly #items: readonly SurfacePendingItem[];
  readonly #reasons: ReadonlyMap<SurfacePendingItem, SurfaceDeficiencyReason>;
  readonly #deficiencyMessage: string;

  constructor(
    items: readonly SurfacePendingItem[],
    reasons: ReadonlyMap<
      SurfacePendingItem,
      SurfaceDeficiencyReason
    > = new Map(),
  ) {
    const messages = [...new Set(reasons.values())].map(
      (reason) => DEFICIENCY_MESSAGES[reason],
    );
    const deficiencyMessage = messages.join('、');
    super(deficiencyMessage || '比較元に存在しないUI不足は追加できません。');
    this.name = 'SurfacePendingSubsetError';
    this.#items = items;
    this.#reasons = reasons;
    this.#deficiencyMessage = deficiencyMessage;
  }

  get deficiencyMessage() {
    return this.#deficiencyMessage;
  }

  reasonFor(item: SurfacePendingItem) {
    return this.#reasons.get(item);
  }

  get items() {
    return this.#items;
  }
}

const safeIdentifier = (value: string | undefined) => {
  if (isNil(value)) return null;
  const bounded =
    value.length > IDENTIFIER_LIMIT
      ? `${value.slice(0, IDENTIFIER_LIMIT - 1)}…`
      : value;
  return bounded.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, '�');
};

/** 診断には固定コードと識別子だけを採用し、任意の例外文やソースを含めない。 */
export const buildSurfacePendingDiagnostic = (
  error: SurfacePendingSubsetError,
  bindings: SurfaceAnalysis['bindings'] = [],
) => {
  const byId = new Map(bindings.map((binding) => [binding.id, binding]));
  const details = error.items.map((item) => {
    if (item.category === 'deficiency') {
      const { target, aspect } = item.deficiency;
      const binding = byId.get(target);
      return {
        entry: safeIdentifier(binding?.entry.id),
        site: safeIdentifier(binding?.siteId),
        code: error.reasonFor(item) ?? ('UI_SURFACE_DEFICIENCY' as const),
        target: safeIdentifier(target),
        aspect,
      };
    }
    const diagnosticCode = PUBLIC_DIAGNOSTIC_CODES.find(
      (code) => code === item.code,
    );
    const cause = isNil(diagnosticCode) ? {} : { diagnosticCode };
    if (item.category === 'unresolved-binding') {
      const binding = byId.get(item.surfaceId);
      return {
        entry: safeIdentifier(binding?.entry.id ?? item.entry.id),
        site: safeIdentifier(binding?.siteId),
        code: 'UI_SURFACE_UNRESOLVED_BINDING' as const,
        ...cause,
      };
    }
    return {
      entry: safeIdentifier(item.entry.id),
      site: safeIdentifier(item.siteId),
      code: 'UI_SURFACE_RENDER_DIAGNOSTIC' as const,
      ...cause,
    };
  });
  const items = details.slice(0, SUMMARY_LIMIT);
  return {
    details,
    summary: {
      total: details.length,
      omitted: details.length - items.length,
      items,
    },
  };
};

export type { SurfaceDeficiencyReason };
