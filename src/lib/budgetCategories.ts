import type { Budget, Bucket, SpendBucket, TransactionType } from "../types/finance";

export const SYSTEM_TRANSFER_CATEGORY = "Transacciones";
export const LEGACY_TRANSFER_CATEGORY_NAMES = ["Transferir saldo", "Transacciones entre cuentas"] as const;

/** Categoría/caja del chanchito de ahorros (no gastos manuales). */
export const CHANCHITO_CATEGORY = "Chanchito";

/** Categorías operativas del sistema (Sueldo, Extras, Pagos, Gastos). */
export const DEFAULT_CASH_CATEGORIES = new Set(["Sueldo", "Extras", "Pagos", "Gastos"]);

/** Ocultamos también la categoría interna de transferencias para no mostrarla en la UI. */
export const HIDDEN_SYSTEM_CATEGORY_NAMES = new Set<string>([
  SYSTEM_TRANSFER_CATEGORY,
  ...LEGACY_TRANSFER_CATEGORY_NAMES,
]);

/** Categorías que no aparecen al registrar gastos manuales (ingresos / traslados). */
export const INTERNAL_NON_EXPENSE_CATEGORY_NAMES = new Set([
  "Sueldo",
  "Extras",
  CHANCHITO_CATEGORY,
  SYSTEM_TRANSFER_CATEGORY,
  ...LEGACY_TRANSFER_CATEGORY_NAMES,
]);

const DEFAULT_CATEGORY_ORDER = [
  "Sueldo",
  "Extras",
  "Pagos",
  "Gastos",
  CHANCHITO_CATEGORY,
] as const;

export function isChanchitoCategory(name: string): boolean {
  return name === CHANCHITO_CATEGORY;
}

export function isHiddenSystemCategory(name: string): boolean {
  return HIDDEN_SYSTEM_CATEGORY_NAMES.has(name);
}

export function isHiddenFromExpensePicker(name: string): boolean {
  return INTERNAL_NON_EXPENSE_CATEGORY_NAMES.has(name);
}

/** Nombre fijado por el sistema en el servidor (bloqueado en la UI). */
export function isCategoryNameLocked(budget: Budget, name: string): boolean {
  return budget.categoryMeta[name]?.lockedName === true;
}

/** Las categorías base/principales no manejan límite de presupuesto. */
export function categoryUsesBudgetLimit(budget: Budget, name: string): boolean {
  return !isCategoryNameLocked(budget, name);
}

export function isCategoryEnabled(budget: Budget, name: string): boolean {
  return budget.categoryMeta[name]?.enabled !== false;
}

export function getCategoryBucket(budget: Budget, name: string): Bucket | undefined {
  const raw = budget.categoryMeta[name]?.bucket;
  return typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
}

/** Cubeta donde se registra un movimiento según la categoría asignada en Control. */
export function transactionBucketForCategory(budget: Budget, categoryName: string): Bucket {
  const assigned = getCategoryBucket(budget, categoryName);
  if (assigned) return assigned;
  if (DEFAULT_CASH_CATEGORIES.has(categoryName)) return "cash";
  return "cash";
}

export function sortCategoryNames(names: string[]): string[] {
  const priority = new Map<string, number>(DEFAULT_CATEGORY_ORDER.map((name, index) => [name, index]));
  return [...names].sort((a, b) => {
    const pa = priority.get(a);
    const pb = priority.get(b);
    if (pa !== undefined && pb !== undefined) return pa - pb;
    if (pa !== undefined) return -1;
    if (pb !== undefined) return 1;
    return a.localeCompare(b, "es");
  });
}

/** Cubeta de gasto (necesidades/deseos) para compatibilidad con pagos planificados. */
export function spendBucketForCategory(budget: Budget, categoryName: string): SpendBucket {
  return transactionBucketForCategory(budget, categoryName);
}

export function categoriesForBucket(budget: Budget, bucket: Bucket): string[] {
  return sortCategoryNames(
    Object.keys(budget.categories ?? {})
      .filter(
        (name) =>
          isCategoryEnabled(budget, name) &&
          !isHiddenSystemCategory(name) &&
          getCategoryBucket(budget, name) === bucket,
      ),
  );
}

/** Categorías visibles en Control para asignar a una cuenta. */
export function categoriesForBucketControl(budget: Budget): string[] {
  return sortCategoryNames(
    Object.keys(budget.categories ?? {})
      .filter((name) => isCategoryEnabled(budget, name) && !isHiddenSystemCategory(name)),
  );
}

/** Categorías que se pueden marcar en una caja: sin asignar o ya asignadas a esa misma caja. */
export function categoriesAvailableForBucketAssignment(budget: Budget, bucket: Bucket): string[] {
  return categoriesForBucketControl(budget).filter((name) => {
    if (isChanchitoCategory(name)) return false;
    const assigned = getCategoryBucket(budget, name);
    return assigned === undefined || assigned === bucket;
  });
}

/** Categorías que el usuario puede elegir al registrar un gasto o pago. */
export function assignableExpenseCategoryNames(budget: Budget): string[] {
  return enabledCategoryNames(budget).filter((n) => !isHiddenFromExpensePicker(n));
}

/** Reconstruye `categoryMeta` para todas las claves de `budget.categories`, conservando metadatos. */
export function mapCategoryMeta(
  budget: Budget,
  mapEnabled: (key: string) => boolean,
): Budget["categoryMeta"] {
  const next: Budget["categoryMeta"] = {};
  for (const k of Object.keys(budget.categories)) {
    const row = budget.categoryMeta[k];
    const rawBk = row?.bucket;
    const bucket = typeof rawBk === "string" && rawBk.trim() ? rawBk.trim() : rawBk === null ? null : undefined;
    next[k] = {
      enabled: mapEnabled(k),
      ...(row?.color ? { color: row.color } : {}),
      ...(row?.lockedName ? { lockedName: true as const } : {}),
      ...(bucket !== undefined ? { bucket } : {}),
    };
  }
  return next;
}

export function setCategoryBucket(budget: Budget, categoryName: string, bucket: Bucket): Budget {
  const prev = budget.categoryMeta[categoryName] ?? { enabled: true };
  return {
    ...budget,
    categoryMeta: {
      ...budget.categoryMeta,
      [categoryName]: {
        ...prev,
        enabled: prev.enabled !== false,
        bucket,
      },
    },
  };
}

export function clearCategoryBucket(budget: Budget, categoryName: string): Budget {
  const prev = budget.categoryMeta[categoryName] ?? { enabled: true };
  return {
    ...budget,
    categoryMeta: {
      ...budget.categoryMeta,
      [categoryName]: { ...prev, bucket: null },
    },
  };
}

export function enabledCategoryNames(budget: Budget): string[] {
  return sortCategoryNames(Object.keys(budget.categories).filter((n) => isCategoryEnabled(budget, n)));
}

export function expensePickerCategoryNames(budget: Budget): string[] {
  const assigned = assignableExpenseCategoryNames(budget);
  if (assigned.length > 0) return assigned;
  return enabledCategoryNames(budget).filter((n) => !isHiddenFromExpensePicker(n));
}

export function pickDefaultCategory(budget: Budget, kind: TransactionType): string {
  const e = enabledCategoryNames(budget);
  if (e.length === 0) return "";
  if (kind === "income") {
    return e.find((x) => x === "Sueldo") ?? e[0] ?? "";
  }
  if (kind === "expense") {
    const pool = expensePickerCategoryNames(budget);
    if (pool.length === 0) return "";
    return pool.find((x) => x === "Gastos") ?? pool.find((x) => x === "Pagos") ?? pool[0] ?? "";
  }
  const pool = e.filter((n) => !isHiddenFromExpensePicker(n));
  return pool[0] ?? e[0] ?? "";
}

/** Ingresos extra: categoría fija del sistema. */
export function pickSideHustleIncomeCategory(budget: Budget): string {
  const e = enabledCategoryNames(budget);
  if (e.includes("Extras")) return "Extras";
  const nonSalary = e.filter(
    (n) => n !== "Sueldo" && n !== "Pagos" && !HIDDEN_SYSTEM_CATEGORY_NAMES.has(n),
  );
  return nonSalary[0] ?? pickDefaultCategory(budget, "income");
}
