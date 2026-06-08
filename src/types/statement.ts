export type StatementTxKind = "expense" | "income";

export interface StatementReconcileTx {
  id: string;
  date: string;
  description: string;
  amount: number;
  kind: StatementTxKind;
  category?: string | null;
}

export interface StatementReconcileMatch {
  id: string;
  amount: number;
  system: StatementReconcileTx;
  statement: StatementReconcileTx;
}

export interface StatementReconcileResult {
  bank: string;
  year: number;
  month: number;
  statementCount: number;
  systemCount: number;
  matches: StatementReconcileMatch[];
  systemOnly: StatementReconcileTx[];
  statementOnly: StatementReconcileTx[];
}
