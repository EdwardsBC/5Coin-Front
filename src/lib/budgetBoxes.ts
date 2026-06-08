import type { Bucket, UserBudgetBox, UserProfile } from "../types/finance";

export const DEFAULT_BOX_ID = "cash";
export const DEFAULT_BOX_NAME = "Caja";
/** Caja de ahorros (Chanchito de los ahorros); solo recibe dinero desde Caja. */
export const CHANCHITO_BOX_ID = "piggybank";
export const CHANCHITO_BOX_NAME = "Chanchito";

export const LEGACY_PIGGY_BUCKET = "savings";

export function isPiggyBankBox(boxId: string | null | undefined): boolean {
  return boxId === CHANCHITO_BOX_ID || boxId === LEGACY_PIGGY_BUCKET;
}

/** Normaliza IDs de caja (p. ej. bucket legado `savings` → chanchito). */
export function normalizeBucketId(raw: string | null | undefined, fallback = DEFAULT_BOX_ID): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return fallback;
  if (value === LEGACY_PIGGY_BUCKET) return CHANCHITO_BOX_ID;
  return value;
}

export function defaultBudgetBoxes(): UserBudgetBox[] {
  return [
    { id: DEFAULT_BOX_ID, name: DEFAULT_BOX_NAME },
    { id: CHANCHITO_BOX_ID, name: CHANCHITO_BOX_NAME },
  ];
}

export function normalizeBudgetBoxes(raw: unknown): UserBudgetBox[] {
  if (!Array.isArray(raw)) return defaultBudgetBoxes();
  const seen = new Set<string>();
  const boxes: UserBudgetBox[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const id = typeof (row as { id?: unknown }).id === "string" ? (row as { id: string }).id.trim() : "";
    const name = typeof (row as { name?: unknown }).name === "string" ? (row as { name: string }).name.trim() : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    boxes.push({ id, name });
  }
  if (!boxes.some((box) => box.id === DEFAULT_BOX_ID)) {
    boxes.unshift({ id: DEFAULT_BOX_ID, name: DEFAULT_BOX_NAME });
  }
  if (!boxes.some((box) => box.id === CHANCHITO_BOX_ID)) {
    const cashIdx = boxes.findIndex((box) => box.id === DEFAULT_BOX_ID);
    const insertAt = cashIdx >= 0 ? cashIdx + 1 : 0;
    boxes.splice(insertAt, 0, { id: CHANCHITO_BOX_ID, name: CHANCHITO_BOX_NAME });
  }
  return boxes.length ? boxes : defaultBudgetBoxes();
}

export function getBudgetBoxes(user: UserProfile | null | undefined): UserBudgetBox[] {
  return normalizeBudgetBoxes(user?.preferences?.boxes);
}

export function getBudgetBoxName(user: UserProfile | null | undefined, boxId: Bucket | null | undefined): string {
  if (!boxId) return DEFAULT_BOX_NAME;
  return getBudgetBoxes(user).find((box) => box.id === boxId)?.name ?? boxId;
}

export function createBudgetBoxId(): string {
  return `b${Math.random().toString(36).slice(2, 10)}`.slice(0, 16);
}
