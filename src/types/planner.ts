export type PaymentCycle =
  | "daily"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "yearly"
  | "last_day"
  | "custom";

import type { SpendBucket } from "./finance";

export interface Payment {
  id: string;
  title: string;
  description: string;
  amount: number;
  cycle: PaymentCycle;
  weeklyDays?: number[];
  dayOfMonth?: number;
  monthOfYear?: number;
  dueDate: string;
  status: "paid" | "pending" | "overdue";
  enabled: boolean;
  lateFee: number;
  lateFeeInterval: "daily" | "weekly" | "monthly" | "once";
  /** Categoría del gasto al pagar; la cubeta se deduce del presupuesto. */
  category: string;
  bucket: SpendBucket;
  customPayDates?: Record<string, number>;
  autoCredit?: boolean;
}

export interface Salary {
  id: string;
  name: string;
  grossAmount: number;
  netAmount: number;
  payCycle: PaymentCycle;
  payDay?: number;
  customPayDates?: Record<string, number>;
  /** YYYY-MM-DD del último cobro efectuado manualmente (`null` al revertir). */
  lastPayDate?: string | null;
  enabled?: boolean;
  autoCredit?: boolean;
}
