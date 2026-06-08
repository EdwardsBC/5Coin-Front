import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  contributeGoalApi,
  withdrawGoalApi,
  createGoalApi,
  deleteGoalApi,
  patchGoalApi,
  type GoalPatchBody,
  createPlannedPaymentApi,
  createSalaryApi,
  createTransactionApi,
  deletePlannedPaymentApi,
  deleteSalaryApi,
  deleteTransactionApi,
  reorderTransactionApi,
  fetchFinanceState,
  fetchTransactionsList,
  loginRequest,
  patchTransactionStatusApi,
  patchTransactionApi,
  patchUserMe,
  resetMyDataApi,
  uploadProfilePhotoApi,
  updateBudgetApi,
  updatePlannedPaymentApi,
  updateSalaryApi,
} from "../api/financeApi";
import type { FinanceState } from "../api/financeApi";
import { bumpDueDate } from "../lib/plannerDates";
import { isDisplayCountryCode, setCurrencyDisplayFromCountry } from "../lib/currencyDisplay";
import type { Budget, Bucket, CategoryMeta, Goal, SavingsAccount, Transaction, UserProfile } from "../types/finance";
import type { Payment, Salary } from "../types/planner";
import { NAV_PATHS } from "../constants/navigation";
import { SYSTEM_TRANSFER_CATEGORY, transactionBucketForCategory } from "../lib/budgetCategories";
import { DEFAULT_BOX_ID, isPiggyBankBox, normalizeBucketId, normalizeBudgetBoxes, CHANCHITO_BOX_ID } from "../lib/budgetBoxes";
import { unassignedChanchitoAmount } from "../lib/chanchitoSavings";

function normalizeBudget(b: Budget): Budget {
  const cats = { ...(b.categories ?? {}) };
  const meta: CategoryMeta = { ...(b.categoryMeta ?? {}) };
  for (const k of Object.keys(cats)) {
    const row = meta[k];
    const en = row != null && typeof row.enabled === "boolean" ? row.enabled : true;
    const raw = row && typeof row === "object" && "color" in row ? (row as { color?: unknown }).color : undefined;
    const color = typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
    const locked =
      row != null &&
      typeof row === "object" &&
      "lockedName" in row &&
      (row as { lockedName?: unknown }).lockedName === true;
    const rawBk =
      row != null && typeof row === "object" && "bucket" in row
        ? (row as { bucket?: unknown }).bucket
        : undefined;
    const bucket: Bucket | null | undefined =
      typeof rawBk === "string" && rawBk.trim()
        ? rawBk.trim()
        : rawBk === null
          ? null
          : undefined;
    meta[k] = {
      enabled: en,
      ...(color ? { color } : {}),
      ...(locked ? { lockedName: true as const } : {}),
      ...(bucket !== undefined ? { bucket } : {}),
    };
  }
  return { monthlyIncome: b.monthlyIncome, categories: cats, categoryMeta: meta };
}

function normalizeUser(u: UserProfile): UserProfile {
  const alerts = u.preferences?.alerts;
  const rawDc = (u.preferences as { displayCountry?: string } | undefined)?.displayCountry;
  const displayCountry = typeof rawDc === "string" && isDisplayCountryCode(rawDc) ? rawDc : "PE";
  const rawFavorites = (u.preferences as { favorites?: unknown } | undefined)?.favorites;
  const rawSavings = (u.preferences as { savingsAccounts?: unknown } | undefined)?.savingsAccounts;
  const rawBoxes = (u.preferences as { boxes?: unknown } | undefined)?.boxes;
  const rawDistributionLocked = (u.preferences as { distributionLocked?: unknown } | undefined)?.distributionLocked;
  const normalizedRule =
    u.preferences?.rule === "manual" ||
    u.preferences?.rule === "70/20/10" ||
    u.preferences?.rule === "60/20/20"
      ? u.preferences.rule
      : "50/30/20";
  const distributionLocked =
    typeof rawDistributionLocked === "boolean" ? rawDistributionLocked : false;
  const boxes = normalizeBudgetBoxes(rawBoxes);
  const favorites = Array.isArray(rawFavorites)
    ? rawFavorites
        .map((x) => (x === "/categories" ? "/savings" : x))
        .filter((x): x is string => typeof x === "string" && NAV_PATHS.includes(x))
        .slice(0, 5)
    : [];
  const savingsAccounts: SavingsAccount[] = Array.isArray(rawSavings)
    ? rawSavings
        .filter(
          (x): x is SavingsAccount =>
            typeof x === "object" &&
            x !== null &&
            typeof (x as { id?: unknown }).id === "string" &&
            typeof (x as { name?: unknown }).name === "string" &&
            typeof (x as { startDate?: unknown }).startDate === "string" &&
            typeof (x as { amount?: unknown }).amount === "number",
        )
        .map((x) => {
          const row = x as SavingsAccount;
          const goalTarget =
            typeof row.goalTarget === "number" && row.goalTarget > 0 ? row.goalTarget : undefined;
          return {
            id: row.id,
            name: row.name,
            startDate: row.startDate,
            amount: Math.max(0, row.amount),
            isGoal: row.isGoal === true,
            goalTarget: row.isGoal === true ? goalTarget : undefined,
          };
        })
    : [{ id: "default", name: "Ahorros", startDate: new Date().toISOString().split("T")[0], amount: 0 }];
  return {
    ...u,
    emailVerified: u.emailVerified ?? true,
    role: u.role === "admin" || u.role === "premium" ? u.role : "user",
    photoUrl: u.photoUrl ?? null,
    preferences: {
      rule: normalizedRule,
      distributionLocked,
      alerts: {
        paymentDaysBefore: alerts?.paymentDaysBefore ?? 3,
        salaryDaysBefore: alerts?.salaryDaysBefore ?? 1,
        budgetThreshold: alerts?.budgetThreshold ?? 80,
        antExpenseAlert: alerts?.antExpenseAlert ?? true,
      },
      displayCountry,
      favorites,
      boxes,
      savingsAccounts,
    },
  };
}

function normalizeTx(t: Transaction): Transaction {
  const b: Bucket = normalizeBucketId(t.bucket, "cash");
  const tb =
    typeof t.toBucket === "string" && t.toBucket.trim() ? normalizeBucketId(t.toBucket, "cash") : null;
  const ty = t.type === "transfer" ? "transfer" : t.type === "income" ? "income" : "expense";
  return { ...t, bucket: b, toBucket: tb, type: ty };
}

function normalizePayment(p: Payment): Payment {
  const category = typeof p.category === "string" && p.category.trim() ? p.category.trim() : "Pagos";
  return {
    ...p,
    category,
    bucket: typeof p.bucket === "string" && p.bucket.trim() ? p.bucket.trim() : "cash",
    autoCredit: p.autoCredit === true,
  };
}

function financeSlice(state: FinanceState) {
  return {
    user: normalizeUser(state.user),
    transactions: (state.transactions ?? []).map(normalizeTx),
    goals: state.goals,
    budget: normalizeBudget(state.budget),
    payments: (state.payments ?? []).map(normalizePayment),
    salaries: state.salaries ?? [],
  };
}

function pickExpenseCategoryForPayment(budget: Budget): string {
  const keys = Object.keys(budget.categories ?? {});
  const enabled = keys.filter((k) => budget.categoryMeta[k]?.enabled !== false);
  const pool = enabled.length ? enabled : keys;
  const pagos = pool.find((k) => k === "Pagos");
  if (pagos) return pagos;
  const gastos = pool.filter(
    (k) => k !== "Sueldo" && k !== "Extras" && k !== SYSTEM_TRANSFER_CATEGORY,
  );
  return gastos.find((k) => /servicio/i.test(k)) ?? gastos[0] ?? "Pagos";
}

const emptyBudget = (): Budget => ({
  monthlyIncome: 0,
  categories: {},
  categoryMeta: {},
});

interface StoreState {
  accessToken: string | null;
  user: UserProfile | null;
  transactions: Transaction[];
  goals: Goal[];
  budget: Budget;
  payments: Payment[];
  salaries: Salary[];
  isAuthenticated: boolean;

  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  setSessionFromToken: (accessToken: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  hydrate: () => Promise<void>;
  refreshFinance: () => Promise<{ ok: true } | { ok: false; error: string }>;

  updateUserProfile: (patch: {
    name?: string;
    photoUrl?: string | null;
    preferences?: Record<string, unknown>;
  }) => Promise<void>;
  uploadProfilePhoto: (file: File) => Promise<void>;
  resetMyData: () => Promise<string>;

  addTransaction: (t: Omit<Transaction, "id">) => Promise<Transaction | undefined>;
  transferFunds: (amount: number, from: Bucket, to: Bucket) => Promise<void>;
  updateTransactionStatus: (id: string, status: "paid" | "pending") => Promise<void>;
  updateTransaction: (
    id: string,
    patch: Partial<{
      description: string;
      category: string;
      amount: number;
      date: string;
      status: "paid" | "pending";
    }>,
  ) => Promise<void>;
  addGoal: (g: Omit<Goal, "id">) => Promise<Goal | undefined>;
  patchGoal: (id: string, patch: GoalPatchBody) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  updateGoal: (id: string, amount: number) => Promise<void>;
  withdrawGoal: (id: string, amount: number, toBucket: "needs" | "wants") => Promise<void>;
  updateBudget: (budget: Budget) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  reorderTransaction: (
    id: string,
    year: number,
    month: number,
    body: { direction?: "up" | "down"; targetIndex?: number },
  ) => Promise<void>;

  addPayment: (p: Omit<Payment, "id">) => Promise<void>;
  updatePayment: (id: string, p: Partial<Payment>) => Promise<void>;
  deletePayment: (id: string) => Promise<void>;
  payPayment: (id: string) => Promise<void>;
  revertPayment: (id: string) => Promise<void>;
  togglePaymentEnabled: (id: string) => Promise<void>;
  checkOverduePayments: () => void;

  addSalary: (s: Omit<Salary, "id">) => Promise<void>;
  updateSalary: (id: string, s: Partial<Salary>) => Promise<void>;
  deleteSalary: (id: string) => Promise<void>;
}

const emptyPersisted = () => ({
  accessToken: null,
  isAuthenticated: false,
  user: null,
  transactions: [] as Transaction[],
  goals: [] as Goal[],
  budget: emptyBudget(),
  payments: [] as Payment[],
  salaries: [] as Salary[],
});

export const useFinanceStore = create<StoreState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      user: null,
      transactions: [],
      goals: [],
      budget: emptyBudget(),
      payments: [],
      salaries: [],
      isAuthenticated: false,

      login: async (email, password) => {
        try {
          const { access_token } = await loginRequest(email, password);
          const state = await fetchFinanceState(access_token);
          set({
            accessToken: access_token,
            isAuthenticated: true,
            ...financeSlice(state),
          });
          return { ok: true };
        } catch (e) {
          set(emptyPersisted());
          return { ok: false, error: (e as Error).message };
        }
      },

      setSessionFromToken: async (access_token) => {
        try {
          const state = await fetchFinanceState(access_token);
          set({
            accessToken: access_token,
            isAuthenticated: true,
            ...financeSlice(state),
          });
          return { ok: true };
        } catch (e) {
          set(emptyPersisted());
          return { ok: false, error: (e as Error).message };
        }
      },

      logout: () => {
        setCurrencyDisplayFromCountry("PE");
        set(emptyPersisted());
      },

      hydrate: async () => {
        const token = get().accessToken;
        if (!token) return;
        try {
          const state = await fetchFinanceState(token);
          set({
            ...financeSlice(state),
            isAuthenticated: true,
          });
        } catch {
          /* Si fue 401/403, api/client ya llamó logout. Fallos de red: no cerrar sesión. */
        }
      },

      refreshFinance: async () => {
        const token = get().accessToken;
        if (!token) return { ok: false as const, error: "No hay sesión" };
        try {
          const state = await fetchFinanceState(token);
          set(financeSlice(state));
          return { ok: true as const };
        } catch (e) {
          return { ok: false as const, error: (e as Error).message };
        }
      },

      updateUserProfile: async (patch) => {
        const token = get().accessToken;
        if (!token) return;
        const user = await patchUserMe(token, patch);
        const normalized = normalizeUser(user);
        const prefs = patch.preferences ?? {};
        const requiresFinanceRefresh =
          typeof prefs === "object" &&
          prefs !== null &&
          ("rule" in prefs || "distributionLocked" in prefs);
        if (requiresFinanceRefresh) {
          const state = await fetchFinanceState(token);
          set((s) => ({ ...s, ...financeSlice(state) }));
          return;
        }
        set({ user: normalized });
      },

      uploadProfilePhoto: async (file) => {
        const token = get().accessToken;
        if (!token) return;
        const user = await uploadProfilePhotoApi(token, file);
        const normalized = normalizeUser(user);
        set({ user: normalized });
      },

      resetMyData: async () => {
        const token = get().accessToken;
        if (!token) throw new Error("No hay sesión activa");
        const res = await resetMyDataApi(token);
        const state = await fetchFinanceState(token);
        set((s) => ({ ...s, ...financeSlice(state) }));
        return res.message ?? "Datos reiniciados correctamente.";
      },

      addTransaction: async (t) => {
        const token = get().accessToken;
        if (!token) return undefined;
        const created = await createTransactionApi(token, t);
        const state = await fetchFinanceState(token);
        set((s) => ({ ...s, ...financeSlice(state) }));
        return normalizeTx(created);
      },

      transferFunds: async (amount, from, to) => {
        const token = get().accessToken;
        if (!token || amount <= 0 || from === to) return;
        const fromBucket = normalizeBucketId(from);
        const toBucket = normalizeBucketId(to);
        if (isPiggyBankBox(fromBucket)) {
          if (toBucket !== DEFAULT_BOX_ID) return;
          const maxUnassigned = unassignedChanchitoAmount(get().transactions, get().user);
          if (amount > maxUnassigned + 0.009) {
            throw new Error(
              maxUnassigned > 0
                ? `Solo puedes enviar hasta ${maxUnassigned.toFixed(2)} (total sin asignar en Chanchito).`
                : "No hay dinero sin asignar en Chanchito para enviar a Caja.",
            );
          }
        } else if (isPiggyBankBox(toBucket) && fromBucket !== DEFAULT_BOX_ID) {
          return;
        }
        const today = new Date().toISOString().split("T")[0];
        await createTransactionApi(token, {
          type: "transfer",
          category: SYSTEM_TRANSFER_CATEGORY,
          amount,
          date: today,
          description:
            fromBucket === CHANCHITO_BOX_ID && toBucket === DEFAULT_BOX_ID
              ? "Envío de Chanchito sin asignar a Caja"
              : "Transferencia entre cuentas (presupuesto)",
          isFixed: false,
          isAnt: false,
          status: "paid",
          bucket: fromBucket,
          toBucket,
        });
        const state = await fetchFinanceState(token);
        set((s) => ({ ...s, ...financeSlice(state) }));
      },

      updateTransactionStatus: async (id, status) => {
        const token = get().accessToken;
        if (!token) return;
        await patchTransactionStatusApi(token, id, status);
        const state = await fetchFinanceState(token);
        set((s) => ({ ...s, ...financeSlice(state) }));
      },

      updateTransaction: async (id, patch) => {
        const token = get().accessToken;
        if (!token) return;
        await patchTransactionApi(token, id, patch);
        const state = await fetchFinanceState(token);
        set((s) => ({ ...s, ...financeSlice(state) }));
      },

      addGoal: async (g) => {
        const token = get().accessToken;
        if (!token) return undefined;
        const created = await createGoalApi(token, g);
        set((s) => ({ goals: [...s.goals, created] }));
        return created;
      },

      patchGoal: async (id, patch) => {
        const token = get().accessToken;
        if (!token) return;
        const updated = await patchGoalApi(token, id, patch);
        set((s) => ({
          goals: s.goals.map((row) => (row.id === id ? updated : row)),
        }));
      },

      deleteGoal: async (id) => {
        const token = get().accessToken;
        if (!token) return;
        await deleteGoalApi(token, id);
        set((s) => ({ goals: s.goals.filter((row) => row.id !== id) }));
      },

      updateGoal: async (id, amount) => {
        const token = get().accessToken;
        if (!token) return;
        const updated = await contributeGoalApi(token, id, amount);
        set((s) => ({
          goals: s.goals.map((row) => (row.id === id ? updated : row)),
        }));
      },
      withdrawGoal: async (id, amount, toBucket) => {
        const token = get().accessToken;
        if (!token) return;
        await withdrawGoalApi(token, id, amount, toBucket);
        await get().refreshFinance();
      },

      updateBudget: async (budget) => {
        const token = get().accessToken;
        if (!token) return;
        const saved = await updateBudgetApi(token, normalizeBudget(budget));
        set({ budget: normalizeBudget(saved) });
      },

      deleteTransaction: async (id) => {
        const token = get().accessToken;
        if (!token) return;
        await deleteTransactionApi(token, id);
        const state = await fetchFinanceState(token);
        set((s) => ({ ...s, ...financeSlice(state) }));
      },

      reorderTransaction: async (id, year, month, body) => {
        const token = get().accessToken;
        if (!token) return;
        await reorderTransactionApi(token, id, { ...body, year, month });
        const state = await fetchFinanceState(token);
        set((s) => ({ ...s, ...financeSlice(state) }));
      },

      addPayment: async (p) => {
        const token = get().accessToken;
        if (!token) return;
        await createPlannedPaymentApi(token, p);
        await get().refreshFinance();
      },

      updatePayment: async (id, p) => {
        const token = get().accessToken;
        if (!token) return;
        await updatePlannedPaymentApi(token, id, p);
        await get().refreshFinance();
      },

      deletePayment: async (id) => {
        const token = get().accessToken;
        if (!token) return;
        await deletePlannedPaymentApi(token, id);
        await get().refreshFinance();
      },

      payPayment: async (id) => {
        const token = get().accessToken;
        const payment = get().payments.find((x) => x.id === id);
        if (!payment || !token) return;
        const budget = get().budget;
        const cat =
          typeof payment.category === "string" && payment.category.trim()
            ? payment.category.trim()
            : pickExpenseCategoryForPayment(budget);
        const bucket = transactionBucketForCategory(budget, cat);
        const extra = payment.status === "overdue" ? payment.lateFee : 0;
        await createTransactionApi(token, {
          type: "expense",
          category: cat,
          amount: payment.amount + extra,
          date: new Date().toISOString().split("T")[0],
          description: `Pago: ${payment.title}`,
          isFixed: true,
          isAnt: false,
          status: "paid",
          bucket,
        });
        await updatePlannedPaymentApi(token, id, {
          status: "paid",
          dueDate: bumpDueDate(payment, 1),
        });
        await get().refreshFinance();
      },

      revertPayment: async (id) => {
        const token = get().accessToken;
        const payment = get().payments.find((x) => x.id === id);
        if (!payment || !token) return;
        const txs = get().transactions;
        const target = [...txs].reverse().find((t) => t.description === `Pago: ${payment.title}`);
        if (target) await deleteTransactionApi(token, target.id);
        await updatePlannedPaymentApi(token, id, {
          status: "pending",
          dueDate: bumpDueDate(payment, -1),
        });
        await get().refreshFinance();
      },

      togglePaymentEnabled: async (id) => {
        const token = get().accessToken;
        const payment = get().payments.find((x) => x.id === id);
        if (!payment || !token) return;
        await updatePlannedPaymentApi(token, id, { enabled: !payment.enabled });
        await get().refreshFinance();
      },

      checkOverduePayments: () => {
        void get().refreshFinance();
      },

      addSalary: async (row) => {
        const token = get().accessToken;
        if (!token) return;
        await createSalaryApi(token, row);
        await get().refreshFinance();
      },

      updateSalary: async (id, row) => {
        const token = get().accessToken;
        if (!token) return;
        await updateSalaryApi(token, id, row);
        await get().refreshFinance();
      },

      deleteSalary: async (id) => {
        const token = get().accessToken;
        if (!token) return;
        await deleteSalaryApi(token, id);
        await get().refreshFinance();
      },
    }),
    {
      name: "5coin-storage",
      partialize: (s) => ({
        accessToken: s.accessToken,
        isAuthenticated: s.isAuthenticated,
      }),
    },
  ),
);
