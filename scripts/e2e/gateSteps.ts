import { z } from 'zod';

/** キューの表示に出す段の1つ。全体の何段目まで進んだかを外から見られるようにする。 */
const gateStepSchema = z.strictObject({
  id: z.string().min(1),
  status: z.enum(['pending', 'running', 'passed', 'failed']),
  startedAt: z.string().min(1).optional(),
  finishedAt: z.string().min(1).optional(),
});

type GateStep = z.infer<typeof gateStepSchema>;
type GateStepStatus = Exclude<GateStep['status'], 'pending'>;

/**
 * これから流す段を、まだ始まっていない段として末尾に足す。
 * 段は実行の中で決まっていく（検証の段は選択の後に分かる）ので、分かった時点で足す。
 * shadow で全件を流し直すと同じ名前の段がもう一度来るため、重ねずに別の段として足す。
 */
const planGateSteps = (
  steps: readonly GateStep[],
  ids: readonly string[],
): GateStep[] => [
  ...steps,
  ...ids.map((id) => ({ id, status: 'pending' as const })),
];

/** 段の状態を変える。同じ名前が複数あれば後に足した方を変え、予定に無ければ末尾に足す。 */
const markGateStep = (
  steps: readonly GateStep[],
  id: string,
  status: GateStepStatus,
  at: string,
): GateStep[] => {
  const index = steps.findLastIndex((step) => step.id === id);
  const previous: GateStep = steps[index] ?? { id, status: 'pending' };
  const next: GateStep =
    status === 'running'
      ? { id, status, startedAt: at }
      : { ...previous, status, finishedAt: at };
  return index === -1
    ? [...steps, next]
    : steps.map((step, i) => (i === index ? next : step));
};

export { gateStepSchema, markGateStep, planGateSteps };
export type { GateStep, GateStepStatus };
