// Rule E4: readiness gates inform; they never block.
import { isPassed } from "./progress";
import type { Gate, StepProgress } from "./types";

export interface GateCondition {
  label: string;
  met: boolean;
  kind: "step" | "manual";
  stepId?: string;
}

export interface GateResult {
  gate: Gate;
  conditions: GateCondition[];
  recommended: GateCondition[];
  metCount: number;
  total: number;
  percent: number;
  passed: boolean;
}

export const manualKey = (gateId: string, label: string) => `${gateId}::${label}`;

export function evaluateGate(
  gate: Gate,
  progress: Record<string, StepProgress>,
  stepName: (id: string) => string,
  manual: Record<string, boolean>,
): GateResult {
  const stepCond = (id: string): GateCondition => ({
    label: `${id} ${stepName(id)}`,
    met: isPassed(progress[id]),
    kind: "step",
    stepId: id,
  });
  const conditions: GateCondition[] = [
    ...gate.requires.map(stepCond),
    ...gate.manualChecks.map((label) => ({ label, met: !!manual[manualKey(gate.id, label)], kind: "manual" as const })),
  ];
  const metCount = conditions.filter((c) => c.met).length;
  const total = conditions.length;
  return {
    gate,
    conditions,
    recommended: (gate.recommended ?? []).map(stepCond),
    metCount,
    total,
    percent: total ? Math.round((metCount / total) * 100) : 100,
    passed: metCount === total,
  };
}
