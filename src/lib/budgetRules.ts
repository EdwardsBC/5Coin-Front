import type { Bucket, UserProfile } from "../types/finance";

export type BudgetRuleConfig = {
  id: NonNullable<UserProfile["preferences"]["rule"]>;
  title: string;
  description: string;
  bucketLabels: Record<Exclude<Bucket, "cash">, string>;
  bucketPercentages?: Record<Exclude<Bucket, "cash">, number>;
};

export const BUDGET_RULE_OPTIONS: BudgetRuleConfig[] = [
  {
    id: "50/30/20",
    title: "50/30/20",
    description: "Necesidades 50%, deseos 30% y ahorros 20%.",
    bucketLabels: {
      needs: "Necesidades",
      wants: "Deseos",
      savings: "Ahorros",
    },
    bucketPercentages: {
      needs: 50,
      wants: 30,
      savings: 20,
    },
  },
  {
    id: "70/20/10",
    title: "70/20/10",
    description: "Esenciales 70%, metas 20% y estilo de vida 10%.",
    bucketLabels: {
      needs: "Esenciales",
      wants: "Estilo de vida",
      savings: "Metas",
    },
    bucketPercentages: {
      needs: 70,
      wants: 10,
      savings: 20,
    },
  },
  {
    id: "60/20/20",
    title: "60/20/20",
    description: "Base 60%, futuro 20% y flexibles 20%.",
    bucketLabels: {
      needs: "Base",
      wants: "Flexibles",
      savings: "Futuro",
    },
    bucketPercentages: {
      needs: 60,
      wants: 20,
      savings: 20,
    },
  },
  {
    id: "manual",
    title: "Manual",
    description: "Sin porcentajes fijos; solo usas tus cajas de forma personalizada.",
    bucketLabels: {
      needs: "Necesidades",
      wants: "Deseos",
      savings: "Ahorros",
    },
  },
];

const BUDGET_RULE_MAP = new Map(BUDGET_RULE_OPTIONS.map((rule) => [rule.id, rule]));

export function getBudgetRuleConfig(rule: UserProfile["preferences"]["rule"] | null | undefined): BudgetRuleConfig {
  return BUDGET_RULE_MAP.get(rule ?? "50/30/20") ?? BUDGET_RULE_MAP.get("50/30/20")!;
}

export function getBucketLabel(rule: UserProfile["preferences"]["rule"] | null | undefined, bucket: Bucket): string {
  if (bucket === "cash") return "Caja";
  return getBudgetRuleConfig(rule).bucketLabels[bucket];
}

export function getBucketTitle(rule: UserProfile["preferences"]["rule"] | null | undefined, bucket: Exclude<Bucket, "cash">): string {
  const config = getBudgetRuleConfig(rule);
  const label = config.bucketLabels[bucket];
  const pct = config.bucketPercentages?.[bucket];
  return typeof pct === "number" ? `${label} (${pct}%)` : label;
}
