import type { SavingsAccount, Transaction, UserProfile } from "../types/finance";
import { CHANCHITO_BOX_ID, normalizeBucketId } from "./budgetBoxes";

export const money2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function defaultSavingsAccounts(): SavingsAccount[] {
  return [{ id: "default", name: "Ahorros", startDate: new Date().toISOString().split("T")[0], amount: 0 }];
}

export function getSavingsAccounts(user: UserProfile | null | undefined): SavingsAccount[] {
  const rows = user?.preferences?.savingsAccounts;
  if (Array.isArray(rows) && rows.length > 0) return rows;
  return defaultSavingsAccounts();
}

export function chanchitoBucketBalance(transactions: Transaction[]): number {
  let balance = 0;
  for (const t of transactions) {
    const from = normalizeBucketId(t.bucket);
    const to = t.toBucket ? normalizeBucketId(t.toBucket) : null;
    if (from !== CHANCHITO_BOX_ID && to !== CHANCHITO_BOX_ID) continue;
    if (t.type === "income" && from === CHANCHITO_BOX_ID) balance += t.amount;
    else if (t.type === "expense" && from === CHANCHITO_BOX_ID) balance -= t.amount;
    else if (t.type === "transfer") {
      if (from === CHANCHITO_BOX_ID) balance -= t.amount;
      if (to === CHANCHITO_BOX_ID) balance += t.amount;
    }
  }
  return money2(Math.max(0, balance));
}

export function assignedSavingsTotal(accounts: SavingsAccount[]): number {
  return money2(accounts.reduce((sum, a) => sum + a.amount, 0));
}

export function unassignedChanchitoAmount(transactions: Transaction[], user: UserProfile | null | undefined): number {
  const total = chanchitoBucketBalance(transactions);
  const assigned = assignedSavingsTotal(getSavingsAccounts(user));
  return money2(Math.max(0, total - assigned));
}
