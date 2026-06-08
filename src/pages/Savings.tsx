import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn, getCurrencySymbol } from "../lib/utils";
import {
  ShieldCheck,
  Zap,
  Heart,
  Tag,
  Plus,
  Pencil,
  Trash2,
  ArrowLeftRight,
  X,
  Check,
  Wallet,
  ChevronDown,
  PiggyBank,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { Bucket } from "../types/finance";
import CategoryManagementPanel from "../components/CategoryManagementPanel";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  categoryUsesBudgetLimit,
  categoriesForBucket,
  categoriesForBucketControl,
  clearCategoryBucket,
  getCategoryBucket,
  isCategoryEnabled,
  isHiddenSystemCategory,
  setCategoryBucket,
  sortCategoryNames,
} from "../lib/budgetCategories";
import {
  DEFAULT_BOX_ID,
  createBudgetBoxId,
  getBudgetBoxName,
  getBudgetBoxes,
  isPiggyBankBox,
} from "../lib/budgetBoxes";
import { unassignedChanchitoAmount } from "../lib/chanchitoSavings";

const CATEGORY_DOT_COLORS = [
  "#6366f1",
  "#ec4899",
  "#14b8a6",
  "#f59e0b",
  "#8b5cf6",
  "#10b981",
  "#ef4444",
  "#64748b",
];

const MONTH_LABELS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const BOX_CARD_STYLES = [
  { color: "bg-slate-800", textColor: "text-slate-800", icon: Wallet, highlight: true },
  { color: "bg-indigo-600", textColor: "text-indigo-600", icon: ShieldCheck },
  { color: "bg-emerald-600", textColor: "text-emerald-600", icon: Heart },
  { color: "bg-amber-600", textColor: "text-amber-600", icon: Zap },
] as const;

const Savings: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { budget, transactions, transferFunds, updateBudget, updateUserProfile, user } = useFinanceStore();
  const [navEditCategory, setNavEditCategory] = useState<string | null>(null);

  const now = new Date();
  const [filterYear, setFilterYear] = useState(now.getFullYear());
  const [filterMonth, setFilterMonth] = useState(now.getMonth() + 1);

  const monthPrefix = `${filterYear}-${String(filterMonth).padStart(2, "0")}`;
  const periodLabel = `${MONTH_LABELS[filterMonth - 1]} ${filterYear}`;

  const yearOptions = useMemo(() => {
    const y = now.getFullYear();
    return Array.from({ length: 6 }, (_, i) => y - i);
  }, [now.getFullYear()]);

  const clearNavEditState = useCallback(() => {
    setNavEditCategory(null);
    navigate("/savings", { replace: true, state: null });
  }, [navigate]);

  useEffect(() => {
    const state = location.state as { editCategory?: string } | null;
    const name = state?.editCategory?.trim();
    if (name) setNavEditCategory(name);
  }, [location.state]);

  useEffect(() => {
    void useFinanceStore.getState().refreshFinance();
  }, []);

  const budgetBoxes = useMemo(() => getBudgetBoxes(user), [user]);

  const bucketBalances = useMemo(() => {
    const balances: Record<string, number> = Object.fromEntries(budgetBoxes.map((box) => [box.id, 0]));
    for (const t of transactions) {
      if (!(t.bucket in balances)) balances[t.bucket] = 0;
      if (t.type === "income") balances[t.bucket] += t.amount;
      else if (t.type === "expense") balances[t.bucket] -= t.amount;
      else if (t.type === "transfer" && t.toBucket) {
        if (!(t.toBucket in balances)) balances[t.toBucket] = 0;
        balances[t.bucket] -= t.amount;
        balances[t.toBucket] += t.amount;
      }
    }
    return balances;
  }, [budgetBoxes, transactions]);

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(monthPrefix)),
    [transactions, monthPrefix],
  );

  const monthExpenses = useMemo(
    () => monthTransactions.filter((t) => t.type === "expense"),
    [monthTransactions],
  );

  const [activeBucket, setActiveBucket] = useState<Bucket | null>(null);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [assignBucket, setAssignBucket] = useState<Bucket | null>(null);
  const [assignBusy, setAssignBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [toBucket, setToBucket] = useState<Bucket>("cash");
  const [isBoxModalOpen, setIsBoxModalOpen] = useState(false);
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [boxName, setBoxName] = useState("");
  const [boxError, setBoxError] = useState<string | null>(null);
  const [boxSaving, setBoxSaving] = useState(false);
  const [boxDeleteId, setBoxDeleteId] = useState<string | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);

  const unassignedChanchito = useMemo(
    () => unassignedChanchitoAmount(transactions, user),
    [transactions, user],
  );

  const getBucketLabel = (b: Bucket) => getBudgetBoxName(user, b);

  const handleManage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBucket || !amount) return;
    const n = Number(amount);
    if (Number.isNaN(n) || n <= 0) return;
    if (isPiggyBankBox(activeBucket) && n > unassignedChanchito + 0.009) {
      setManageError(
        unassignedChanchito > 0
          ? `Solo puedes enviar hasta ${formatCurrency(unassignedChanchito)} (total sin asignar).`
          : "No hay dinero sin asignar en Chanchito.",
      );
      return;
    }

    void (async () => {
      setManageError(null);
      try {
        await transferFunds(n, activeBucket, toBucket);
        setIsManageOpen(false);
        setAmount("");
        setActiveBucket(null);
      } catch (err) {
        setManageError((err as Error).message || "No se pudo completar la transferencia.");
      }
    })();
  };

  const openManage = (bucket: Bucket) => {
    setActiveBucket(bucket);
    setManageError(null);
    if (isPiggyBankBox(bucket)) {
      setToBucket(DEFAULT_BOX_ID);
      setAmount(unassignedChanchito > 0 ? String(unassignedChanchito) : "");
    } else {
      const firstDestination = budgetBoxes.find((box) => box.id !== bucket)?.id ?? bucket;
      setToBucket(firstDestination);
      setAmount("");
    }
    setIsManageOpen(true);
  };

  const transferDestinations = (from: Bucket): Bucket[] => {
    if (isPiggyBankBox(from)) return [DEFAULT_BOX_ID];
    const others = budgetBoxes.map((box) => box.id).filter((boxId) => boxId !== from);
    if (from === DEFAULT_BOX_ID) return others;
    return others.filter((boxId) => !isPiggyBankBox(boxId));
  };

  const transferMaxAmount = (from: Bucket | null): number | null => {
    if (!from) return null;
    if (isPiggyBankBox(from)) return unassignedChanchito;
    return Math.max(0, bucketBalances[from] ?? 0);
  };

  const categoryStats = useMemo(() => {
    const names = sortCategoryNames(
      Object.keys(budget.categories ?? {}).filter((n) => !isHiddenSystemCategory(n)),
    );
    return names.map((name, idx) => {
      const usesLimit = categoryUsesBudgetLimit(budget, name);
      const limit = usesLimit ? budget.categories[name] ?? 0 : 0;
      const spent = monthExpenses.filter((t) => t.category === name).reduce((s, t) => s + t.amount, 0);
      const usageRaw = usesLimit ? (limit > 0 ? (spent / limit) * 100 : spent > 0 ? 100 : 0) : 0;
      const usage = Math.min(usageRaw, 100);
      const metaColor = budget.categoryMeta?.[name]?.color;
      return {
        id: name,
        name,
        color: typeof metaColor === "string" && metaColor.trim() ? metaColor : CATEGORY_DOT_COLORS[idx % CATEGORY_DOT_COLORS.length],
        isActive: isCategoryEnabled(budget, name),
        usesLimit,
        limit,
        spent,
        usage,
        usageRaw,
      };
    });
  }, [budget.categories, budget.categoryMeta, monthExpenses]);

  const totalSpent = useMemo(() => monthExpenses.reduce((s, t) => s + t.amount, 0), [monthExpenses]);

  const sumLimits = useMemo(
    () => categoryStats.filter((c) => c.isActive).reduce((s, c) => s + c.limit, 0),
    [categoryStats],
  );

  const bucketCategoryStats = useMemo(() => {
    const result: Record<string, { spent: number; limit: number; usagePct: number }> = {};
    const buckets = budgetBoxes.map((box) => box.id);
    for (const b of buckets) {
      const names = categoriesForBucket(budget, b);
      const spent = monthExpenses
        .filter((t) => names.includes(t.category))
        .reduce((s, t) => s + t.amount, 0);
      const limit =
        b === DEFAULT_BOX_ID || isPiggyBankBox(b)
          ? 0
          : names.reduce(
              (s, n) => s + (categoryUsesBudgetLimit(budget, n) ? Math.max(0, budget.categories[n] ?? 0) : 0),
              0,
            );
      const usageRaw = limit > 0 ? (spent / limit) * 100 : spent > 0 ? 100 : 0;
      result[b] = { spent, limit, usagePct: Math.min(usageRaw, 100) };
    }
    return result;
  }, [budget, budgetBoxes, monthExpenses]);

  const toggleCategoryForBucket = async (categoryName: string, bucket: Bucket, assigned: boolean) => {
    setAssignBusy(true);
    try {
      const next = assigned
        ? setCategoryBucket(budget, categoryName, bucket)
        : clearCategoryBucket(budget, categoryName);
      await updateBudget(next);
    } finally {
      setAssignBusy(false);
    }
  };

  const cards = budgetBoxes.map((box, index) => {
    const isCash = box.id === DEFAULT_BOX_ID;
    const isPiggy = isPiggyBankBox(box.id);
    const style = isCash
      ? BOX_CARD_STYLES[0]
      : isPiggy
        ? {
            color: "bg-amber-600",
            textColor: "text-amber-600",
            icon: PiggyBank,
            highlight: false,
          }
        : BOX_CARD_STYLES[(index % (BOX_CARD_STYLES.length - 1)) + 1];
    return {
      id: box.id,
      title: box.name,
      balance: bucketBalances[box.id] ?? 0,
      color: style.color,
      textColor: style.textColor,
      icon: style.icon,
      highlight: "highlight" in style ? style.highlight : false,
      isPiggy,
    };
  });

  const resetBoxModal = () => {
    setIsBoxModalOpen(false);
    setEditingBoxId(null);
    setBoxName("");
    setBoxError(null);
    setBoxSaving(false);
  };

  const openCreateBox = () => {
    setEditingBoxId(null);
    setBoxName("");
    setBoxError(null);
    setIsBoxModalOpen(true);
  };

  const openEditBox = (boxId: string) => {
    const box = budgetBoxes.find((row) => row.id === boxId);
    if (!box || box.id === DEFAULT_BOX_ID || isPiggyBankBox(box.id)) return;
    setEditingBoxId(box.id);
    setBoxName(box.name);
    setBoxError(null);
    setIsBoxModalOpen(true);
  };

  const boxUsageSummary = (boxId: string) => {
    const categoryCount = categoriesForBucket(budget, boxId).length;
    const movementCount = transactions.filter((t) => t.bucket === boxId || t.toBucket === boxId).length;
    return { categoryCount, movementCount };
  };

  const canDeleteBox = (boxId: string) => {
    if (boxId === DEFAULT_BOX_ID || isPiggyBankBox(boxId)) return false;
    const usage = boxUsageSummary(boxId);
    return usage.categoryCount === 0 && usage.movementCount === 0;
  };

  const handleSaveBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (boxSaving) return;
    const trimmed = boxName.trim();
    if (!trimmed) {
      setBoxError("Indica un nombre para la caja.");
      return;
    }
    const duplicate = budgetBoxes.some(
      (box) => box.name.trim().toLowerCase() === trimmed.toLowerCase() && box.id !== editingBoxId,
    );
    if (duplicate) {
      setBoxError("Ya existe una caja con ese nombre.");
      return;
    }
    setBoxSaving(true);
    setBoxError(null);
    try {
      const nextBoxes = editingBoxId
        ? budgetBoxes.map((box) => (box.id === editingBoxId ? { ...box, name: trimmed } : box))
        : [...budgetBoxes, { id: createBudgetBoxId(), name: trimmed }];
      await updateUserProfile({ preferences: { boxes: nextBoxes } });
      resetBoxModal();
    } catch (err) {
      setBoxError((err as Error).message || "No se pudo guardar la caja.");
      setBoxSaving(false);
    }
  };

  const handleDeleteBox = async (boxId: string) => {
    if (!canDeleteBox(boxId)) return;
    const nextBoxes = budgetBoxes.filter((box) => box.id !== boxId);
    await updateUserProfile({ preferences: { boxes: nextBoxes } });
  };

  return (
    <div className="w-full space-y-6 pb-20 md:space-y-12">
      <header className="relative flex flex-col items-start justify-between gap-4 overflow-hidden rounded-[2rem] border border-slate-100 bg-white p-5 shadow-sm md:gap-6 md:rounded-[3rem] md:p-10 md:flex-row md:items-center">
        <div className="relative z-10 flex w-full min-w-0 items-start gap-4 md:w-auto md:items-center md:gap-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xl shadow-indigo-100 md:h-16 md:w-16 md:rounded-[1.5rem]">
            <Tag size={24} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-black tracking-tight text-slate-800 md:text-3xl">Categorías</h1>
            <p className="mt-1 text-[11px] text-slate-400 md:text-xs">Periodo categorías: {periodLabel}</p>
          </div>
        </div>
        <div className="relative z-10 flex shrink-0 flex-wrap items-center gap-2 self-start md:gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 shadow-sm md:rounded-2xl md:px-3 md:py-2">
            <label className="sr-only" htmlFor="categories-filter-year">
              Año
            </label>
            <div className="relative">
              <select
                id="categories-filter-year"
                value={filterYear}
                onChange={(e) => setFilterYear(Number(e.target.value))}
                className={cn(
                  "cursor-pointer appearance-none rounded-lg border border-transparent bg-transparent py-1.5 pl-2 pr-7",
                  "text-xs font-semibold text-slate-800 outline-none md:text-sm",
                  "hover:bg-slate-50 focus:border-indigo-200 focus:bg-indigo-50/50",
                )}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
            </div>
            <span className="text-slate-200" aria-hidden>
              |
            </span>
            <label className="sr-only" htmlFor="categories-filter-month">
              Mes
            </label>
            <div className="relative min-w-[6.5rem] md:min-w-[7rem]">
              <select
                id="categories-filter-month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(Number(e.target.value))}
                className={cn(
                  "w-full min-w-[6.5rem] cursor-pointer appearance-none rounded-lg border border-transparent bg-transparent py-1.5 pl-2 pr-7 md:min-w-[7rem]",
                  "text-xs font-semibold text-slate-800 outline-none md:text-sm",
                  "hover:bg-slate-50 focus:border-indigo-200 focus:bg-indigo-50/50",
                )}
              >
                {MONTH_LABELS.map((label, i) => (
                  <option key={label} value={i + 1}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
            </div>
          </div>
        </div>
        <div className="pointer-events-none absolute right-0 top-0 h-64 w-64 translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-50 blur-3xl" />
      </header>

      <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm md:rounded-[2.5rem]">
        <div className="flex flex-col gap-3 border-b border-slate-50 px-4 py-4 md:gap-4 md:p-8 md:flex-row md:items-center md:justify-between">
          <h2 className="text-lg font-black tracking-tight text-slate-800 md:text-xl">Distribución de Cajas</h2>
          <button
            type="button"
            onClick={openCreateBox}
            className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-black uppercase tracking-widest text-slate-700 shadow-sm transition hover:bg-slate-50 md:px-5 md:py-3"
          >
            <Plus size={14} className="mr-2" />
            Agregar caja
          </button>
        </div>
        <div className="p-4 md:p-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 md:gap-6">
            {cards.map((cat, i) => (
              <motion.div
                key={cat.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className={cn(
                  "group relative rounded-2xl border bg-white p-5 shadow-sm transition-all hover:shadow-xl hover:shadow-slate-200/50 md:rounded-[2.5rem] md:p-8",
                  "highlight" in cat && cat.highlight ? "border-slate-300 ring-2 ring-slate-200" : "border-slate-100",
                )}
              >
                <div className="mb-4 flex items-start justify-between md:mb-6">
                  <div className={cn("flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-lg md:h-14 md:w-14 md:rounded-2xl", cat.color)}>
                    <cat.icon size={24} />
                  </div>
                  <div className="flex gap-2 opacity-100 md:opacity-0 md:transition-opacity md:group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => openEditBox(cat.id)}
                      disabled={cat.id === DEFAULT_BOX_ID || cat.isPiggy}
                      className={cn(
                        "rounded-lg bg-slate-50 p-2 text-slate-400 transition-colors md:rounded-xl md:p-3",
                        cat.id === DEFAULT_BOX_ID || cat.isPiggy
                          ? "cursor-not-allowed opacity-40"
                          : "hover:bg-slate-100 hover:text-slate-900",
                      )}
                      title={
                        cat.id === DEFAULT_BOX_ID
                          ? "La caja base no se puede renombrar"
                          : cat.isPiggy
                            ? "La caja Chanchito no se puede renombrar"
                            : "Renombrar caja"
                      }
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setBoxDeleteId(cat.id)}
                      disabled={!canDeleteBox(cat.id)}
                      className={cn(
                        "rounded-lg bg-slate-50 p-2 text-slate-400 transition-colors md:rounded-xl md:p-3",
                        canDeleteBox(cat.id)
                          ? "hover:bg-rose-50 hover:text-rose-600"
                          : "cursor-not-allowed opacity-40",
                      )}
                      title={
                        cat.id === DEFAULT_BOX_ID
                          ? "La caja base no se puede eliminar"
                          : cat.isPiggy
                            ? "La caja Chanchito no se puede eliminar"
                            : "Eliminar caja"
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                    {!cat.isPiggy ? (
                      <button
                        type="button"
                        onClick={() => openManage(cat.id)}
                        disabled={cat.balance <= 0}
                        className="rounded-lg bg-slate-50 p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 md:rounded-xl md:p-3"
                        title={cat.id === DEFAULT_BOX_ID ? "Repartir desde caja" : "Transferir a otra cuenta"}
                      >
                        <ArrowLeftRight size={16} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openManage(cat.id)}
                        disabled={unassignedChanchito <= 0}
                        className="rounded-lg bg-amber-50 p-2 text-amber-700 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40 md:rounded-xl md:p-3"
                        title="Enviar sin asignar a Caja"
                      >
                        <ArrowLeftRight size={16} />
                      </button>
                    )}
                  </div>
                </div>

                <h3 className="mb-1.5 text-[9px] font-black uppercase tracking-[0.15em] text-slate-400 md:mb-2 md:text-[10px] md:tracking-[0.2em]">
                  {cat.title}
                </h3>
                <div className="mb-3 flex flex-col md:mb-4">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400 md:text-[10px]">Saldo actual</span>
                  <p className="text-2xl font-black tabular-nums text-slate-900 md:text-3xl">{formatCurrency(cat.balance)}</p>
                </div>
                <motion.div className="mt-4 space-y-3 md:mt-5">
                  {!cat.isPiggy ? (
                    <button
                      type="button"
                      onClick={() => setAssignBucket(cat.id)}
                      className="w-full rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 py-2.5 text-[10px] font-black uppercase tracking-widest text-slate-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 md:rounded-2xl md:py-3"
                    >
                      Asignar categoría
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <p className="rounded-xl border border-amber-100 bg-amber-50/80 px-3 py-2.5 text-[10px] font-bold leading-relaxed text-amber-800 md:text-[11px]">
                        Recibe dinero con «Repartir desde caja». El saldo alimenta Chanchito de los ahorros.
                      </p>
                      <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/80 px-3 py-2.5">
                        <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600">
                          Sin asignar
                        </span>
                        <span className="text-sm font-black tabular-nums text-indigo-700">
                          {formatCurrency(unassignedChanchito)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openManage(cat.id)}
                        disabled={unassignedChanchito <= 0}
                        className="w-full rounded-xl border border-indigo-200 bg-white py-2.5 text-[10px] font-black uppercase tracking-widest text-indigo-700 transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40 md:rounded-2xl md:py-3"
                      >
                        Enviar sin asignar a Caja
                      </button>
                    </div>
                  )}
                  <motion.div className="min-h-[2.5rem]">
                    {categoriesForBucket(budget, cat.id).length === 0 ? (
                      <p className="text-[11px] font-medium text-slate-400 md:text-xs">Sin categorías asignadas</p>
                    ) : (
                      <ul className="flex flex-wrap gap-1.5">
                        {categoriesForBucket(budget, cat.id).map((name) => (
                          <li
                            key={name}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-700 md:text-[11px]"
                          >
                            {name}
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                </motion.div>

                {(() => {
                  const stats = bucketCategoryStats[cat.id];
                  const hasCategories = categoriesForBucket(budget, cat.id).length > 0;
                  const usage = boxUsageSummary(cat.id);
                  return (
                    <div className="mt-5 space-y-3 border-t border-slate-50 pt-5 md:mt-8 md:space-y-4 md:pt-8">
                      <div className="space-y-2 text-[10px] font-black uppercase tracking-widest">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Gastado en categorías</span>
                          <span className="tabular-nums text-slate-900">{formatCurrency(stats.spent)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Presupuesto asignado</span>
                          <span
                            className={cn(
                              "tabular-nums",
                              cat.id === DEFAULT_BOX_ID || cat.isPiggy ? "text-slate-400" : cat.textColor,
                            )}
                          >
                            {cat.id === DEFAULT_BOX_ID || cat.isPiggy ? "No aplica" : formatCurrency(stats.limit)}
                          </span>
                        </div>
                      </div>
                      {cat.id !== DEFAULT_BOX_ID && !cat.isPiggy ? (
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${stats.usagePct}%` }}
                            transition={{ duration: 1, delay: 0.3 }}
                            className={cn(
                              "h-full rounded-full shadow-sm",
                              stats.usagePct > 90 ? "bg-rose-500" : stats.usagePct > 70 ? "bg-amber-500" : cat.color,
                            )}
                          />
                        </div>
                      ) : null}
                      <p className="text-right text-[10px] font-bold text-slate-400">
                        {cat.id === DEFAULT_BOX_ID || cat.isPiggy
                          ? cat.isPiggy
                            ? "Alimenta el fondo de Chanchito de los ahorros"
                            : "Caja no maneja presupuesto asignado"
                          : !hasCategories
                          ? "Asigna categorías para ver el consumo"
                          : stats.limit > 0
                            ? `${stats.usagePct.toFixed(0)}% del presupuesto consumido`
                            : stats.spent > 0
                              ? "Gasto sin límite definido"
                              : "Sin gasto este mes"}
                      </p>
                      {!canDeleteBox(cat.id) && cat.id !== DEFAULT_BOX_ID && !cat.isPiggy ? (
                        <p className="text-right text-[10px] font-bold text-amber-500">
                          En uso: {usage.categoryCount} categorías, {usage.movementCount} movimientos
                        </p>
                      ) : null}
                    </div>
                  );
                })()}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <CategoryManagementPanel
        initialEditCategory={navEditCategory}
        onInitialEditConsumed={clearNavEditState}
      />

      <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm md:rounded-[2.5rem]">
        <div className="flex flex-col gap-3 border-b border-slate-50 px-4 py-4 md:gap-4 md:p-8 md:flex-row md:items-center md:justify-between">
          <h2 className="text-lg font-black tracking-tight text-slate-800 md:text-xl">Resumen del mes</h2>
          <div className="flex flex-wrap items-center gap-3 text-[9px] font-black uppercase tracking-widest md:gap-6 md:text-[10px]">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Gastado en el mes:</span>
              <span className="text-slate-900">{formatCurrency(totalSpent)}</span>
            </div>
            <div className="hidden h-4 w-px bg-slate-200 sm:block" />
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Suma límites (activas):</span>
              <span className="text-slate-900">{formatCurrency(sumLimits)}</span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-50">
                <th className="px-3 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 md:px-8 md:py-5 md:text-[10px]">
                  Categoría
                </th>
                <th className="px-3 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 md:px-8 md:py-5 md:text-[10px]">
                  Estado
                </th>
                <th className="hidden px-3 py-3 text-center text-[9px] font-black uppercase tracking-widest text-slate-400 sm:table-cell md:px-8 md:py-5 md:text-[10px]">
                  Límite
                </th>
                <th className="px-3 py-3 text-center text-[9px] font-black uppercase tracking-widest text-slate-400 md:px-8 md:py-5 md:text-[10px]">
                  Gastado
                </th>
                <th className="px-3 py-3 text-right text-[9px] font-black uppercase tracking-widest text-slate-400 md:px-8 md:py-5 md:text-[10px]">
                  Uso
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {categoryStats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500 md:px-8 md:py-12 md:text-sm">
                    No hay categorías. Usa «Nueva Categoría» en la sección de arriba.
                  </td>
                </tr>
              ) : (
                categoryStats.map((stat) => (
                  <tr key={stat.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="max-w-[120px] px-3 py-3 md:max-w-none md:px-8 md:py-5">
                      <div className="flex min-w-0 items-center gap-2 md:gap-3">
                        <div className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: stat.color }} />
                        <span className="truncate text-xs font-bold text-slate-700 md:text-sm">{stat.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 md:px-8 md:py-5">
                      <span
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-[9px] font-black uppercase tracking-widest",
                          stat.isActive ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-400",
                        )}
                      >
                        {stat.isActive ? "Activa" : "Pausada"}
                      </span>
                    </td>
                    <td className="hidden px-3 py-3 text-center sm:table-cell md:px-8 md:py-5">
                      <span className="text-xs font-bold tabular-nums text-slate-600 md:text-sm">
                        {stat.usesLimit ? (stat.limit > 0 ? formatCurrency(stat.limit) : formatCurrency(0)) : "—"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center md:px-8 md:py-5">
                      <span className="text-xs font-black tabular-nums text-slate-900 md:text-sm">{formatCurrency(stat.spent)}</span>
                    </td>
                    <td className="px-3 py-3 md:px-8 md:py-5">
                      <div className="flex min-w-[72px] items-center justify-end gap-2 md:min-w-[120px] md:gap-4">
                        <div className="h-1.5 max-w-[56px] flex-1 overflow-hidden rounded-full bg-slate-100 md:h-2 md:max-w-[100px]">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${stat.usage}%` }}
                            transition={{ duration: 0.8 }}
                            className={cn(
                              "h-full rounded-full",
                              stat.usage > 90 ? "bg-rose-500" : stat.usage > 70 ? "bg-amber-500" : "bg-indigo-600",
                            )}
                          />
                        </div>
                        <span className="w-7 shrink-0 text-right text-[10px] font-black tabular-nums text-slate-400 md:w-8 md:text-[11px]">
                          {stat.usesLimit && stat.limit > 0 ? `${stat.usage.toFixed(0)}%` : "—"}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <AnimatePresence>
        {isBoxModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !boxSaving && resetBoxModal()}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg overflow-hidden rounded-[1.75rem] bg-white shadow-2xl md:rounded-[3rem]"
            >
              <div className="space-y-6 p-5 md:space-y-8 md:p-10">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-black tracking-tight text-slate-800 md:text-2xl">
                      {editingBoxId ? "Renombrar caja" : "Nueva caja"}
                    </h2>
                    <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-indigo-600 md:text-xs">
                      {editingBoxId ? "Cambia el nombre visible de esta caja" : "Agrega una nueva caja para tus movimientos"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={boxSaving}
                    onClick={() => resetBoxModal()}
                    className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-50 md:p-2"
                  >
                    <X size={20} />
                  </button>
                </div>

                <form onSubmit={(e) => void handleSaveBox(e)} className="space-y-5 md:space-y-6">
                  {boxError ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                      {boxError}
                    </div>
                  ) : null}
                  <div className="space-y-2">
                    <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Nombre de la caja
                    </label>
                    <input
                      type="text"
                      autoFocus
                      required
                      maxLength={48}
                      disabled={boxSaving}
                      placeholder="Ej: Viajes, Casa, Negocio..."
                      className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 p-4 text-base font-bold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white md:rounded-3xl md:p-6 md:text-xl"
                      value={boxName}
                      onChange={(e) => setBoxName(e.target.value)}
                    />
                  </div>
                  <motion.button
                    whileHover={boxSaving ? undefined : { scale: 1.02 }}
                    whileTap={boxSaving ? undefined : { scale: 0.98 }}
                    type="submit"
                    disabled={boxSaving}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-4 text-[10px] font-black uppercase tracking-widest text-white shadow-xl shadow-slate-200 transition-all hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 md:rounded-3xl md:py-5 md:text-xs"
                  >
                    <Check size={16} />
                    {boxSaving ? "Guardando..." : editingBoxId ? "Guardar cambios" : "Crear caja"}
                  </motion.button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isManageOpen && activeBucket && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsManageOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg overflow-hidden rounded-[1.75rem] bg-white shadow-2xl md:rounded-[3rem]"
            >
              <div className="space-y-5 p-5 md:space-y-8 md:p-10">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-black tracking-tight text-slate-800 md:text-2xl">
                      {activeBucket === DEFAULT_BOX_ID
                        ? "Repartir desde caja"
                        : isPiggyBankBox(activeBucket)
                          ? "Enviar sin asignar a Caja"
                          : "Transferir saldo"}
                    </h2>
                    <p className="mt-1 text-[9px] font-black uppercase tracking-widest text-indigo-600 md:text-[10px]">
                      Origen: {getBucketLabel(activeBucket)}
                      {activeBucket === DEFAULT_BOX_ID
                        ? ` · Disponible ${formatCurrency(bucketBalances[DEFAULT_BOX_ID] ?? 0)}`
                        : isPiggyBankBox(activeBucket)
                          ? ` · Sin asignar ${formatCurrency(unassignedChanchito)}`
                          : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsManageOpen(false)}
                    className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-50 md:p-2"
                  >
                    <X size={20} />
                  </button>
                </div>

                <form onSubmit={handleManage} className="space-y-5 md:space-y-8">
                  {manageError ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                      {manageError}
                    </div>
                  ) : null}
                  <div className="space-y-2">
                    <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Destino
                    </label>
                    {isPiggyBankBox(activeBucket) ? (
                      <div className="rounded-xl border-2 border-slate-50 bg-slate-50 p-3 text-sm font-bold text-slate-800 md:rounded-2xl md:p-4 md:text-base">
                        {getBucketLabel(DEFAULT_BOX_ID)}
                      </div>
                    ) : (
                      <select
                        className="w-full rounded-xl border-2 border-slate-50 bg-slate-50 p-3 text-sm font-bold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white md:rounded-2xl md:p-4 md:text-base"
                        value={toBucket}
                        onChange={(e) => setToBucket(e.target.value as Bucket)}
                      >
                        {transferDestinations(activeBucket).map((b) => (
                          <option key={b} value={b}>
                            {getBucketLabel(b)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Monto
                      </label>
                      {transferMaxAmount(activeBucket) != null && transferMaxAmount(activeBucket)! > 0 ? (
                        <button
                          type="button"
                          onClick={() => setAmount(String(transferMaxAmount(activeBucket)))}
                          className="text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:underline"
                        >
                          Máximo
                        </button>
                      ) : null}
                    </div>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-black text-slate-300 md:left-6 md:text-xl">
                        {getCurrencySymbol()}
                      </span>
                      <input
                        type="number"
                        required
                        min={0.01}
                        step="0.01"
                        placeholder="0.00"
                        className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 py-4 pl-10 pr-4 text-2xl font-black text-slate-900 outline-none transition-all focus:border-indigo-500 focus:bg-white md:p-6 md:pl-12 md:text-3xl"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </div>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-4 text-[10px] font-black uppercase tracking-widest text-white shadow-xl shadow-slate-200 transition-all hover:bg-black md:rounded-3xl md:py-5 md:text-xs"
                  >
                    <Check size={16} />
                    Confirmar
                  </motion.button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {assignBucket && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAssignBucket(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-2xl md:rounded-[3rem]"
            >
              <div className="flex items-center justify-between border-b border-slate-50 p-5 md:p-8">
                <motion.div>
                  <h2 className="text-xl font-black tracking-tight text-slate-800 md:text-2xl">Asignar categoría</h2>
                  <p className="mt-1 text-[9px] font-black uppercase tracking-widest text-indigo-600 md:text-[10px]">
                    {getBucketLabel(assignBucket)}
                  </p>
                </motion.div>
                <button
                  type="button"
                  onClick={() => setAssignBucket(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-50 md:p-2"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 md:p-8">
                {(() => {
                  const pool = categoriesForBucketControl(budget);
                  if (pool.length === 0) {
                    return (
                      <p className="text-sm text-slate-500">
                        No hay categorías. Usa «Nueva Categoría» en la sección de arriba.
                      </p>
                    );
                  }
                  return (
                  <ul className="space-y-2">
                    {pool.map((name) => {
                      const assigned = getCategoryBucket(budget, name) === assignBucket;
                      return (
                        <li key={name}>
                          <label
                            className={cn(
                              "flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors",
                              assigned
                                ? "border-indigo-200 bg-indigo-50"
                                : "border-slate-100 bg-slate-50 hover:border-slate-200",
                              assignBusy && "pointer-events-none opacity-60",
                            )}
                          >
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              checked={assigned}
                              disabled={assignBusy}
                              onChange={() => void toggleCategoryForBucket(name, assignBucket, !assigned)}
                            />
                            <span className="text-sm font-bold text-slate-800">{name}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  );
                })()}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={boxDeleteId !== null}
        onClose={() => setBoxDeleteId(null)}
        title="¿Eliminar esta caja?"
        description={
          boxDeleteId
            ? `Se eliminará la caja «${getBucketLabel(boxDeleteId)}». Solo puedes hacerlo si no tiene categorías asignadas ni movimientos registrados.`
            : "¿Seguro que quieres eliminar esta caja?"
        }
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (!boxDeleteId) return;
          await handleDeleteBox(boxDeleteId);
        }}
      />
    </div>
  );
};

export default Savings;
