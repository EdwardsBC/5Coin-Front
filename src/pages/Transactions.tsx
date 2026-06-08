import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn } from "../lib/utils";
import { categoryUsesBudgetLimit, enabledCategoryNames, expensePickerCategoryNames, isCategoryEnabled, isChanchitoCategory, isHiddenSystemCategory, sortCategoryNames } from "../lib/budgetCategories";
import { getBudgetBoxName } from "../lib/budgetBoxes";
import {
  Search,
  Filter,
  X,
  ArrowLeftRight,
  Download,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Pencil,
  Loader2,
  Trash2,
  FileText,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { Budget, Transaction } from "../types/finance";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { StatementReconcileModal } from "../components/StatementReconcileModal";

type TransactionOrigin = "Sueldo" | "Extra" | "Gasto" | "Pago" | "Traspaso";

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

function defaultColorForName(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return CATEGORY_DOT_COLORS[Math.abs(h) % CATEGORY_DOT_COLORS.length];
}

function getCategoryColor(budget: Budget, name: string): string {
  const c = budget.categoryMeta?.[name]?.color;
  return typeof c === "string" && c.trim() ? c.trim() : defaultColorForName(name);
}

function formatTransactionDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d || m < 1 || m > 12) return isoDate;
  return `${d} ${MONTH_LABELS[m - 1]} ${y}`;
}

function isSalaryLike(desc: string): boolean {
  const d = desc.toLowerCase();
  return d === "sueldo" || d.includes("nómina") || d.includes("nomina");
}

function getTransactionOrigin(t: Transaction): TransactionOrigin {
  if (t.type === "transfer") return "Traspaso";
  if (t.type === "income") {
    if (
      t.category === "Sueldo" ||
      /cobro efectuado/i.test(t.description) ||
      isSalaryLike(t.description)
    ) {
      return "Sueldo";
    }
    if (t.category === "Extras") return "Extra";
    return "Extra";
  }
  if (t.description.startsWith("Pago: ") || t.category === "Pagos") return "Pago";
  if (t.category === "Gastos") return "Gasto";
  return "Gasto";
}

const ORIGIN_STYLES: Record<TransactionOrigin, string> = {
  Sueldo: "bg-indigo-50 text-indigo-700",
  Extra: "bg-emerald-50 text-emerald-700",
  Gasto: "bg-rose-50 text-rose-700",
  Pago: "bg-violet-50 text-violet-700",
  Traspaso: "bg-slate-100 text-slate-600",
};

function CategoryLink({
  budget,
  name,
  onOpen,
}: {
  budget: Budget;
  name: string;
  onOpen: (categoryName: string) => void;
}) {
  const color = getCategoryColor(budget, name);
  const exists = budget.categories[name] !== undefined;
  if (!exists) {
    return (
      <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300" />
        {name}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(name)}
      className="inline-flex max-w-full items-center gap-2 rounded-lg py-1 pr-1 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-indigo-50"
      title={`Ver categoría ${name}`}
    >
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white"
        style={{ backgroundColor: color }}
      />
      <span className="truncate text-slate-800 underline-offset-2 hover:underline">{name}</span>
    </button>
  );
}

function OriginBadge({ origin }: { origin: TransactionOrigin }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-lg px-2.5 py-1 text-[10px] font-black uppercase tracking-widest",
        ORIGIN_STYLES[origin],
      )}
    >
      {origin}
    </span>
  );
}

function enrichDescription(t: Transaction, getBucketLabel: (bucket: Transaction["bucket"]) => string): string {
  if (t.type === "transfer" && t.toBucket) {
    return `${t.description} · ${getBucketLabel(t.bucket)} → ${getBucketLabel(t.toBucket)}`;
  }
  if (t.type === "transfer") {
    return `${t.description} · ${getBucketLabel(t.bucket)}`;
  }
  return t.description;
}

function categoriesForEdit(budget: Budget, t: Transaction): string[] {
  const current = t.category;
  const pool =
    t.type === "income"
      ? enabledCategoryNames(budget).filter((n) => !isHiddenSystemCategory(n) && !isChanchitoCategory(n))
      : expensePickerCategoryNames(budget);
  return sortCategoryNames([...new Set([...pool, current].filter(Boolean))]);
}

function compareTransactionsNewestFirst(a: Transaction, b: Transaction): number {
  if (a.createdAt && b.createdAt) {
    const byCreated = b.createdAt.localeCompare(a.createdAt);
    if (byCreated !== 0) return byCreated;
  }
  const byDate = b.date.localeCompare(a.date);
  if (byDate !== 0) return byDate;
  return b.id.localeCompare(a.id);
}

function compareTransactionsDisplay(a: Transaction, b: Transaction): number {
  const ao = a.sortOrder;
  const bo = b.sortOrder;
  if (ao != null && bo != null) return ao - bo;
  if (ao != null) return -1;
  if (bo != null) return 1;
  return compareTransactionsNewestFirst(a, b);
}

function matchesSearch(t: Transaction, q: string): boolean {
  if (!q) return true;
  const desc = t.description.toLowerCase();
  const cat = t.category.toLowerCase();
  const origin = getTransactionOrigin(t).toLowerCase();
  const amountNum = String(t.amount);
  const amountFixed = t.amount.toFixed(2);
  const amountFmt = formatCurrency(t.amount).toLowerCase();
  return (
    desc.includes(q) ||
    cat.includes(q) ||
    origin.includes(q) ||
    amountNum.includes(q) ||
    amountFixed.includes(q) ||
    amountFmt.includes(q)
  );
}

const Transactions: React.FC = () => {
  const navigate = useNavigate();
  const { transactions, budget, user, updateTransaction, deleteTransaction, reorderTransaction } = useFinanceStore();
  const getBucketLabel = (bucket: Transaction["bucket"]) => getBudgetBoxName(user, bucket);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<"all" | "income" | "expense">("all");
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);
  const [reorderBusyId, setReorderBusyId] = useState<string | null>(null);

  const now = new Date();
  const [filterYear, setFilterYear] = useState(now.getFullYear());
  const [filterMonth, setFilterMonth] = useState(now.getMonth() + 1);

  const visibleTransactions = useMemo(
    () => transactions.filter((t) => t.type !== "transfer"),
    [transactions],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setListLoading(true);
      setListError(null);
      const r = await useFinanceStore.getState().refreshFinance();
      if (cancelled) return;
      if (!r.ok) setListError(r.error);
      setListLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const monthPrefix = `${filterYear}-${String(filterMonth).padStart(2, "0")}`;

  const yearOptions = useMemo(() => {
    const years = new Set<number>([now.getFullYear()]);
    for (const t of visibleTransactions) {
      const y = Number(t.date.slice(0, 4));
      if (!Number.isNaN(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [visibleTransactions, now.getFullYear()]);

  const monthTransactions = useMemo(
    () =>
      [...visibleTransactions.filter((t) => t.date.startsWith(monthPrefix))].sort(compareTransactionsDisplay),
    [visibleTransactions, monthPrefix],
  );

  const canManualReorder = !searchTerm.trim() && filterType === "all";

  const filteredTransactions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return monthTransactions.filter((t) => {
      const matchSearch = matchesSearch(t, q);
      const matchType = filterType === "all" || t.type === filterType;
      return matchSearch && matchType;
    });
  }, [monthTransactions, searchTerm, filterType]);

  const handleReorder = async (id: string, direction: "up" | "down") => {
    if (!canManualReorder || reorderBusyId) return;
    setReorderBusyId(id);
    try {
      await reorderTransaction(id, filterYear, filterMonth, { direction });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "No se pudo reordenar.");
    } finally {
      setReorderBusyId(null);
    }
  };

  const txSummary = useMemo(() => {
    const income = filteredTransactions.filter((t) => t.type === "income").reduce((a, t) => a + t.amount, 0);
    const expense = filteredTransactions.filter((t) => t.type === "expense").reduce((a, t) => a + t.amount, 0);
    return { income, expense, count: filteredTransactions.length };
  }, [filteredTransactions]);

  const categoryBudgetBars = useMemo(() => {
    const monthExpenses = monthTransactions.filter((t) => t.type === "expense");
    const names = sortCategoryNames(
      Object.keys(budget.categories ?? {}).filter((name) => !isHiddenSystemCategory(name)),
    );
    return names
      .map((name, idx) => {
        const usesLimit = categoryUsesBudgetLimit(budget, name);
        const limit = usesLimit ? Math.max(0, budget.categories[name] ?? 0) : 0;
        const spent = monthExpenses.filter((t) => t.category === name).reduce((s, t) => s + t.amount, 0);
        const usageRaw = usesLimit ? (limit > 0 ? (spent / limit) * 100 : spent > 0 ? 100 : 0) : 0;
        const metaColor = budget.categoryMeta?.[name]?.color;
        return {
          name,
          usesLimit,
          limit,
          spent,
          usage: Math.min(usageRaw, 100),
          usageRaw,
          isActive: isCategoryEnabled(budget, name),
          color:
            typeof metaColor === "string" && metaColor.trim()
              ? metaColor
              : CATEGORY_DOT_COLORS[idx % CATEGORY_DOT_COLORS.length],
        };
      })
      .filter((c) => c.isActive && (c.limit > 0 || c.spent > 0))
      .sort((a, b) => b.spent - a.spent);
  }, [budget, monthTransactions]);

  const handleExport = () => {
    if (filteredTransactions.length === 0) {
      window.alert("No hay movimientos para exportar con los filtros actuales.");
      return;
    }
    const header = ["Fecha", "Origen", "Descripción", "Categoría", "Monto"];
    const rows = filteredTransactions.map((t) => [
      formatTransactionDate(t.date),
      getTransactionOrigin(t),
      enrichDescription(t, getBucketLabel).replace(/"/g, '""'),
      t.category,
      String(t.type === "income" ? t.amount : t.type === "expense" ? -t.amount : t.amount),
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.map((c) => `"${c}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `movimientos-${monthPrefix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openCategory = (categoryName: string) => {
    navigate("/savings", { state: { editCategory: categoryName } });
  };

  const pullFromDb = async () => {
    setListLoading(true);
    setListError(null);
    const r = await useFinanceStore.getState().refreshFinance();
    if (!r.ok) setListError(r.error);
    setListLoading(false);
  };

  const openEdit = (t: Transaction) => {
    setEditingTx(t);
    setEditDescription(t.description);
    setEditCategory(t.category);
    setEditAmount(String(t.amount));
    setEditDate(t.date);
    setEditError(null);
  };

  const closeEdit = () => {
    if (editSaving) return;
    setEditingTx(null);
    setEditError(null);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    const amount = Number(editAmount);
    if (!editDescription.trim()) {
      setEditError("La descripción es obligatoria.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setEditError("Indica un monto válido mayor que cero.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate)) {
      setEditError("La fecha debe tener formato AAAA-MM-DD.");
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      await updateTransaction(editingTx.id, {
        description: editDescription.trim(),
        category: editCategory,
        amount,
        date: editDate,
      });
      setEditingTx(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "No se pudo guardar el movimiento.");
    } finally {
      setEditSaving(false);
    }
  };

  const editCategoryOptions = useMemo(
    () => (editingTx ? categoriesForEdit(budget, editingTx) : []),
    [budget, editingTx],
  );

  const handleDeleteTx = async () => {
    if (!deleteTarget) return;
    await deleteTransaction(deleteTarget.id);
    if (editingTx?.id === deleteTarget.id) setEditingTx(null);
  };

  const summaryCards = [
    { label: "Entradas", value: formatCurrency(txSummary.income), color: "text-emerald-600" },
    { label: "Salidas", value: formatCurrency(txSummary.expense), color: "text-rose-600" },
    {
      label: "Balance",
      value: formatCurrency(txSummary.income - txSummary.expense),
      color: txSummary.income - txSummary.expense >= 0 ? "text-indigo-600" : "text-rose-600",
    },
    { label: "Transacciones", value: String(txSummary.count), color: "text-slate-800" },
  ];

  return (
    <div className="w-full space-y-8 pb-20">
      <header className="relative flex flex-col gap-4 overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:gap-4 lg:p-6 xl:p-7">
        <div className="relative z-10 flex shrink-0 items-center gap-4 md:gap-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-lg shadow-slate-200 md:h-14 md:w-14 md:rounded-[1.25rem]">
            <ArrowLeftRight size={26} />
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-800 md:text-2xl lg:whitespace-nowrap">
            Movimientos
          </h1>
        </div>

        <div className="relative z-10 grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-4 lg:mx-2">
          {summaryCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-100 bg-slate-50/90 px-2.5 py-2 md:px-3 md:py-2.5"
            >
              <p className="text-[8px] font-black uppercase tracking-[0.12em] text-slate-400 md:text-[9px]">
                {card.label}
              </p>
              <p className={cn("mt-0.5 truncate text-sm font-black tabular-nums md:text-base", card.color)}>
                {card.value}
              </p>
            </div>
          ))}
        </div>

        <div className="relative z-10 flex w-full shrink-0 flex-col gap-2 lg:w-auto lg:flex-row lg:flex-wrap lg:items-center lg:justify-end">
          <div className="flex w-full gap-2 lg:w-auto">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleExport}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-100 bg-white px-3 py-3 text-[10px] font-black uppercase tracking-widest text-slate-700 shadow-sm transition hover:bg-slate-50 sm:px-5 sm:text-xs lg:flex-none"
            >
              <Download size={16} />
              Exportar
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setStatementOpen(true)}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-indigo-100 bg-indigo-50 px-3 py-3 text-[10px] font-black uppercase tracking-widest text-indigo-700 shadow-sm transition hover:bg-indigo-100 sm:px-5 sm:text-xs lg:flex-none"
            >
              <FileText size={16} />
              <span className="text-center leading-tight">Cargar estado de cuenta</span>
            </motion.button>
          </div>
          <div className="flex w-full items-center justify-end gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 shadow-sm lg:w-auto">
            <label className="sr-only" htmlFor="tx-filter-year">
              Año
            </label>
            <div className="relative">
              <select
                id="tx-filter-year"
                value={filterYear}
                onChange={(e) => setFilterYear(Number(e.target.value))}
                className="cursor-pointer appearance-none rounded-lg border border-transparent bg-transparent py-1.5 pl-2 pr-7 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus:border-indigo-200 focus:bg-indigo-50/50"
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
            <label className="sr-only" htmlFor="tx-filter-month">
              Mes
            </label>
            <div className="relative min-w-[7rem]">
              <select
                id="tx-filter-month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(Number(e.target.value))}
                className="w-full min-w-[7rem] cursor-pointer appearance-none rounded-lg border border-transparent bg-transparent py-1.5 pl-2 pr-7 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus:border-indigo-200 focus:bg-indigo-50/50"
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
        <div className="pointer-events-none absolute right-0 top-0 h-64 w-64 translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-50 blur-3xl" />
      </header>

      {listError && (
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between">
          <span>No se pudieron cargar las transacciones: {listError}</span>
          <button
            type="button"
            onClick={() => void pullFromDb()}
            className="shrink-0 rounded-xl bg-white px-3 py-2 text-xs font-bold text-rose-700 shadow-sm ring-1 ring-rose-200"
          >
            Reintentar
          </button>
        </div>
      )}

      {listLoading && visibleTransactions.length === 0 && !listError && (
        <div className="rounded-3xl border border-slate-100 bg-white px-6 py-12 text-center text-slate-500 shadow-sm">
          Cargando transacciones desde el servidor…
        </div>
      )}

      <div className="min-w-0 space-y-6">
          <div className="flex flex-col items-center gap-4 rounded-[2.5rem] border border-slate-100 bg-white p-6 shadow-sm md:flex-row">
            <div className="group relative w-full flex-1">
              <Search
                className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300 transition-colors group-focus-within:text-indigo-600"
                size={20}
              />
              <input
                type="text"
                placeholder="Buscar por descripción, categoría o monto..."
                className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 py-4 pl-14 pr-12 text-sm font-bold text-slate-800 outline-none transition-all focus:border-indigo-100 focus:bg-white"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-slate-500"
                  aria-label="Limpiar búsqueda"
                >
                  <X size={16} />
                </button>
              ) : null}
            </div>
            <div className="flex w-full gap-1 rounded-2xl border border-slate-100 bg-slate-100/50 p-1.5 md:w-auto">
              {[
                { id: "all" as const, label: "Todo" },
                { id: "income" as const, label: "Ingresos" },
                { id: "expense" as const, label: "Gastos" },
              ].map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setFilterType(type.id)}
                  className={cn(
                    "flex-1 whitespace-nowrap rounded-xl py-3 text-[10px] font-black uppercase tracking-widest transition-all md:px-8",
                    filterType === type.id
                      ? "border border-slate-100 bg-white text-slate-900 shadow-xl"
                      : "text-slate-400 hover:text-slate-900",
                  )}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {!listLoading && filteredTransactions.length === 0 ? (
              <div className="rounded-[3rem] border border-dashed border-slate-100 bg-white py-24 text-center">
                <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-slate-50">
                  <Filter size={48} className="text-slate-100" />
                </div>
                <h3 className="text-2xl font-black tracking-tight text-slate-900">Cielo despejado</h3>
                <p className="mx-auto mt-2 max-w-md font-medium text-slate-400">
                  {visibleTransactions.length === 0
                    ? "Aún no hay movimientos. Regístralos desde Gastos, Pagos programados, Sueldo o Extras."
                    : "No encontramos movimientos con estos criterios. Prueba ajustando los filtros."}
                </p>
                {(searchTerm || filterType !== "all") && monthTransactions.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      setFilterType("all");
                    }}
                    className="mx-auto mt-8 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:underline"
                  >
                    Limpiar filtros <ArrowRight size={14} />
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-100 md:hidden">
                  <AnimatePresence>
                    {filteredTransactions.map((t, index) => (
                      <motion.div
                        key={t.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="flex gap-2 p-4"
                      >
                        {canManualReorder ? (
                          <div className="flex shrink-0 flex-col gap-0.5 self-center">
                            <button
                              type="button"
                              disabled={index === 0 || reorderBusyId !== null}
                              onClick={() => void handleReorder(t.id, "up")}
                              className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                              title="Subir"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={index === filteredTransactions.length - 1 || reorderBusyId !== null}
                              onClick={() => void handleReorder(t.id, "down")}
                              className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                              title="Bajar"
                            >
                              <ChevronDown size={14} />
                            </button>
                          </div>
                        ) : null}
                        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                          <div className="min-w-0 flex flex-col gap-1.5">
                            <span className="text-xs font-semibold text-slate-500">{formatTransactionDate(t.date)}</span>
                            <OriginBadge origin={getTransactionOrigin(t)} />
                            <span className="font-bold text-slate-800">{enrichDescription(t, getBucketLabel)}</span>
                            <CategoryLink budget={budget} name={t.category} onOpen={openCategory} />
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <span
                              className={cn(
                                "text-lg font-black tabular-nums",
                                t.type === "income"
                                  ? "text-emerald-600"
                                  : t.type === "transfer"
                                    ? "text-indigo-600"
                                    : "text-rose-600",
                              )}
                            >
                              {t.type === "income" ? "+" : t.type === "transfer" ? "⇄ " : "-"}
                              {formatCurrency(t.amount)}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(t)}
                                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                                title="Editar movimiento"
                                aria-label="Editar movimiento"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(t)}
                                className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white p-2 text-rose-600 transition hover:bg-rose-50"
                                title="Eliminar"
                                aria-label="Eliminar movimiento"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>

                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/50">
                        {canManualReorder ? (
                          <th className="w-10 px-2 py-4">
                            <span className="sr-only">Orden</span>
                          </th>
                        ) : null}
                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">Fecha</th>
                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">Origen</th>
                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                          Descripción
                        </th>
                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">Categoría</th>
                        <th className="px-6 py-4 text-right text-xs font-bold uppercase tracking-wider text-slate-500">
                          Monto
                        </th>
                        <th className="px-4 py-4 text-right text-xs font-bold uppercase tracking-wider text-slate-500">
                          <span className="sr-only">Acciones</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      <AnimatePresence>
                        {filteredTransactions.map((t, index) => (
                          <motion.tr
                            key={t.id}
                            layout
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="transition-colors hover:bg-slate-50/50"
                          >
                            {canManualReorder ? (
                              <td className="px-2 py-5 text-center">
                                <div className="inline-flex flex-col gap-0.5">
                                  <button
                                    type="button"
                                    disabled={index === 0 || reorderBusyId !== null}
                                    onClick={() => void handleReorder(t.id, "up")}
                                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                                    title="Subir"
                                  >
                                    <ChevronUp size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={index === filteredTransactions.length - 1 || reorderBusyId !== null}
                                    onClick={() => void handleReorder(t.id, "down")}
                                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                                    title="Bajar"
                                  >
                                    <ChevronDown size={14} />
                                  </button>
                                </div>
                              </td>
                            ) : null}
                            <td className="whitespace-nowrap px-6 py-5 text-sm text-slate-500">
                              <div className="flex items-center gap-2">
                                <Calendar size={14} />
                                {formatTransactionDate(t.date)}
                              </div>
                            </td>
                            <td className="px-6 py-5">
                              <OriginBadge origin={getTransactionOrigin(t)} />
                            </td>
                            <td className="px-6 py-5">
                              <span className="font-bold text-slate-800">{enrichDescription(t, getBucketLabel)}</span>
                              {t.isFixed ? (
                                <span className="mt-1 block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-600 w-fit">
                                  Fijo
                                </span>
                              ) : null}
                            </td>
                            <td className="px-6 py-5">
                              <CategoryLink budget={budget} name={t.category} onOpen={openCategory} />
                            </td>
                            <td
                              className={cn(
                                "px-6 py-5 text-right font-black tabular-nums",
                                t.type === "income"
                                  ? "text-emerald-600"
                                  : t.type === "transfer"
                                    ? "text-indigo-600"
                                    : "text-rose-600",
                              )}
                            >
                              {t.type === "income" ? "+" : t.type === "transfer" ? "⇄ " : "-"}
                              {formatCurrency(t.amount)}
                            </td>
                            <td className="px-4 py-5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEdit(t)}
                                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                                  title="Editar movimiento"
                                >
                                  <Pencil size={16} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(t)}
                                  className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-white p-2.5 text-rose-600 transition hover:bg-rose-50"
                                  title="Eliminar movimiento"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </motion.tr>
                        ))}
                      </AnimatePresence>
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
      </div>

      <section className="overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white p-6 shadow-sm md:p-8">
        <h2 className="mb-6 text-lg font-black tracking-tight text-slate-800">
          Consumo por categoría — {MONTH_LABELS[filterMonth - 1]} {filterYear}
        </h2>
        {categoryBudgetBars.length === 0 ? (
          <p className="text-sm font-medium text-slate-500">
            No hay gastos con presupuesto asignado en este periodo. Configura límites y asigna cuentas en Categorías.
          </p>
        ) : (
          <ul className="space-y-5">
            {categoryBudgetBars.map((cat) => (
              <li key={cat.name}>
                <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} />
                    <span className="truncate text-sm font-bold text-slate-800">{cat.name}</span>
                  </div>
                  <div className="text-right text-xs font-semibold tabular-nums text-slate-600">
                    <span className="font-black text-slate-900">{formatCurrency(cat.spent)}</span>
                    {cat.usesLimit && cat.limit > 0 ? (
                      <>
                        {" "}
                        / {formatCurrency(cat.limit)}
                        <span className="ml-2 text-slate-400">
                          ({cat.usageRaw > 100 ? ">100" : cat.usage.toFixed(0)}%)
                        </span>
                      </>
                    ) : (
                      <span className="ml-2 text-slate-400">{cat.usesLimit ? "sin límite" : "principal"}</span>
                    )}
                  </div>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${cat.usesLimit ? (cat.limit > 0 ? cat.usage : cat.spent > 0 ? 100 : 0) : 0}%` }}
                    transition={{ duration: 0.6 }}
                    className={cn(
                      "h-full rounded-full",
                      cat.usage > 90 ? "bg-rose-500" : cat.usage > 70 ? "bg-amber-500" : "bg-indigo-600",
                    )}
                    style={cat.limit <= 0 && cat.spent > 0 ? { backgroundColor: cat.color } : undefined}
                  />
                </div>
                {cat.usesLimit && cat.limit > 0 && (
                  <p className="mt-1 text-right text-[10px] font-bold text-slate-400">
                    {cat.usageRaw > 100
                      ? "Presupuesto superado"
                      : `${cat.usage.toFixed(0)}% del presupuesto consumido`}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AnimatePresence>
        {editingTx && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onMouseDown={(e) => {
                e.preventDefault();
                closeEdit();
              }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl"
            >
              <form onSubmit={(e) => void saveEdit(e)} className="flex flex-1 flex-col overflow-y-auto p-6 md:p-8">
                <div className="mb-6 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-black tracking-tight text-slate-800">Editar movimiento</h2>
                    <p className="mt-1 text-sm font-medium text-slate-400">
                      Los saldos y presupuestos se recalculan al guardar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeEdit}
                    disabled={editSaving}
                    className="rounded-2xl p-2 text-slate-400 transition hover:bg-slate-100"
                  >
                    <X size={22} />
                  </button>
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <label htmlFor="tx-edit-desc" className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Descripción
                    </label>
                    <input
                      id="tx-edit-desc"
                      type="text"
                      required
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 px-4 py-3.5 text-sm font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="tx-edit-category" className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Categoría
                    </label>
                    <select
                      id="tx-edit-category"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full cursor-pointer rounded-2xl border-2 border-slate-50 bg-slate-50 px-4 py-3.5 text-sm font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
                    >
                      {editCategoryOptions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label htmlFor="tx-edit-amount" className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Monto
                      </label>
                      <input
                        id="tx-edit-amount"
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 px-4 py-3.5 text-sm font-black tabular-nums text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="tx-edit-date" className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Fecha
                      </label>
                      <input
                        id="tx-edit-date"
                        type="date"
                        required
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 px-4 py-3.5 text-sm font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  {editError ? (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                      {editError}
                    </p>
                  ) : null}
                </div>

                <div className="mt-8 flex gap-3">
                  <button
                    type="button"
                    onClick={closeEdit}
                    disabled={editSaving}
                    className="flex-1 rounded-2xl border border-slate-200 py-3.5 text-xs font-black uppercase tracking-widest text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={editSaving}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-xs font-black uppercase tracking-widest text-white transition hover:bg-slate-800 disabled:opacity-50"
                  >
                    {editSaving ? <Loader2 size={16} className="animate-spin" /> : null}
                    Guardar
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Eliminar movimiento"
        description={
          deleteTarget
            ? `¿Eliminar "${deleteTarget.description}" (${formatCurrency(deleteTarget.amount)})? Los saldos se recalculan automáticamente.`
            : ""
        }
        confirmLabel="Eliminar"
        onConfirm={handleDeleteTx}
      />

      <StatementReconcileModal
        open={statementOpen}
        onClose={() => setStatementOpen(false)}
        defaultYear={filterYear}
        defaultMonth={filterMonth}
      />
    </div>
  );
};

export default Transactions;
