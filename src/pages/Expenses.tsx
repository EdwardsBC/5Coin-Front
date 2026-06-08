import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn, getCurrencySymbol } from "../lib/utils";
import {
  Plus,
  ShoppingBag,
  Info,
  CheckCircle2,
  Calendar,
  ChevronRight,
  Sparkles,
  ArrowRight,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import CategorySelector from "../components/CategorySelector";
import MobileFloatingNotice from "../components/MobileFloatingNotice";
import MobileActionLoadingOverlay from "../components/MobileActionLoadingOverlay";
import { expensePickerCategoryNames, pickDefaultCategory, transactionBucketForCategory } from "../lib/budgetCategories";
import { defaultBudgetBoxes, getBudgetBoxName } from "../lib/budgetBoxes";
import type { Bucket } from "../types/finance";

const MIN_ACTION_LOADING_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const scrollPageToTop = () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
};

const Expenses: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { addTransaction, budget, transactions, user } = useFinanceStore();
  const [isSuccess, setIsSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const expensePickerNames = useMemo(() => expensePickerCategoryNames(budget), [budget]);
  const spendBucket = useMemo(() => transactionBucketForCategory(budget, category), [budget, category]);
  const numericAmount = Number(amount) || 0;

  const budgetBoxes = useMemo(() => user?.preferences?.boxes?.length ? user.preferences.boxes : defaultBudgetBoxes(), [user?.preferences?.boxes]);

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

  const currentBucketAmount = bucketBalances[spendBucket] ?? 0;
  const amountAfterExpense = currentBucketAmount - numericAmount;
  const spendBucketLabel = getBudgetBoxName(user, spendBucket);

  useEffect(() => {
    if (expensePickerNames.length === 0) return;
    if (!category || !expensePickerNames.includes(category)) {
      setCategory(pickDefaultCategory(budget, "expense"));
    }
  }, [budget, expensePickerNames, category]);

  useEffect(() => {
    const state = location.state as
      | {
          expensePrefill?: {
            amount?: number;
            description?: string;
            category?: string;
          };
        }
      | null;
    const prefill = state?.expensePrefill;
    if (!prefill) return;

    const nextAmount = typeof prefill.amount === "number" && prefill.amount > 0 ? String(prefill.amount) : "";

    if (prefill.category && expensePickerNames.includes(prefill.category)) {
      setCategory(prefill.category);
    }
    setAmount(nextAmount);
    setDescription(prefill.description?.trim() ?? "");
    setDate(new Date().toISOString().split("T")[0]);
    setSaveError(null);
    setIsSuccess(false);

    navigate("/expenses", { replace: true, state: null });
  }, [location.state, navigate, expensePickerNames]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    setSaveError(null);
    if (!description || !amount || !category || !expensePickerNames.includes(category)) return;

    submitLockRef.current = true;
    setIsSubmitting(true);
    const startedAt = Date.now();
    try {
      await addTransaction({
        type: "expense",
        category,
        amount: Number(amount),
        description,
        date,
        isAnt: false,
        isFixed: false,
        status: "paid",
        bucket: transactionBucketForCategory(budget, category),
      });
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);

      setIsSubmitting(false);
      setDescription("");
      setAmount("");
      setDate(new Date().toISOString().split("T")[0]);
      setCategory(pickDefaultCategory(budget, "expense"));
      setIsSuccess(true);
      scrollPageToTop();
      setTimeout(() => setIsSuccess(false), 3000);
    } catch (err) {
      setIsSubmitting(false);
      setSaveError((err as Error).message);
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <div className="w-full space-y-5 pb-20 md:space-y-8">
      <MobileActionLoadingOverlay open={isSubmitting} variant="expense" />
      <MobileFloatingNotice open={isSuccess} message="Ya está registrado correctamente." />
      <header className="flex flex-col items-start justify-between gap-4 rounded-[2rem] border border-slate-100 bg-white p-5 shadow-sm md:gap-6 md:rounded-[2.5rem] md:p-8 md:flex-row md:items-center">
        <div className="flex items-center gap-4 md:gap-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xl shadow-rose-100 md:h-16 md:w-16 md:rounded-[1.5rem]">
            <ShoppingBag size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-800 md:text-3xl">Registrar Salida</h1>
          </div>
        </div>

        <div className="hidden items-center gap-2 rounded-2xl border border-amber-100 bg-amber-50 px-6 py-3 lg:flex">
          <Sparkles size={18} className="text-amber-600" />
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-700">Gasto Inteligente</p>
        </div>
      </header>

      {saveError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{saveError}</div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 md:gap-8 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[2.2rem] border border-slate-100 bg-white p-5 shadow-2xl shadow-slate-200/50 md:rounded-[3.5rem] md:p-14 lg:col-span-8"
        >
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-7 md:space-y-12">
            <section className="space-y-6 md:space-y-10">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-10">
                <div className="space-y-2 md:col-span-2 md:space-y-3">
                  <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Descripción
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Mercado de la semana, Cine, Reparación auto..."
                    className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 p-4 text-base font-bold text-slate-800 outline-none transition-all focus:border-rose-500 focus:bg-white md:rounded-3xl md:p-6 md:text-xl"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div className="space-y-2 md:space-y-3">
                  <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Importe Exacto
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-black text-slate-300 md:left-6 md:text-2xl">
                      {getCurrencySymbol()}
                    </span>
                    <input
                      type="number"
                      required
                      placeholder="0.00"
                      className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 py-4 pl-10 pr-4 text-3xl font-black text-slate-900 outline-none transition-all focus:border-rose-500 focus:bg-white md:py-6 md:pl-12 md:pr-6 md:text-4xl"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2 md:space-y-3">
                  <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Fecha del Gasto
                  </label>
                  <div className="relative">
                    <Calendar
                      size={16}
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 md:left-6"
                    />
                    <input
                      type="date"
                      required
                      className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 p-4 pl-11 font-bold text-slate-800 outline-none transition-all focus:border-rose-500 focus:bg-white md:p-6 md:pl-14"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-6 md:space-y-8">
              <div className="space-y-4 md:space-y-6">
                <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Categoría del Gasto
                </label>
                <CategorySelector expensePickerOnly selectedName={category} onSelect={setCategory} />
                <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600">
                  <p>
                    Cuenta:{" "}
                    <span className="font-black">{spendBucketLabel}</span>{" "}
                    <span className="font-normal text-slate-400">(según categoría en Categorías)</span>
                  </p>
                  <p>
                    Monto actual: <span className="font-black">{formatCurrency(currentBucketAmount)}</span>
                  </p>
                  <p className={cn(amountAfterExpense < 0 ? "text-rose-600" : "text-slate-700")}>
                    Monto después del gasto: <span className="font-black">{formatCurrency(amountAfterExpense)}</span>
                  </p>
                </div>
              </div>
            </section>

            <div className="border-t border-slate-50 pt-6 md:pt-8">
              <motion.button
                whileHover={isSubmitting ? undefined : { scale: 1.02 }}
                whileTap={isSubmitting ? undefined : { scale: 0.98 }}
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className={cn(
                  "flex w-full transform items-center justify-center gap-2 rounded-2xl bg-slate-900 py-4 text-[10px] font-black uppercase tracking-[0.18em] text-white shadow-2xl shadow-slate-300 transition-all md:gap-3 md:rounded-3xl md:py-6 md:text-xs md:tracking-[0.2em]",
                  isSubmitting
                    ? "cursor-not-allowed opacity-60 pointer-events-none"
                    : "hover:bg-black",
                )}
              >
                <Plus size={18} />
                {isSubmitting ? "Registrando..." : "Registrar Movimiento"}
              </motion.button>
            </div>
          </form>
        </motion.div>

        <div className="space-y-8 lg:col-span-4">
          <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-indigo-600 to-indigo-800 p-10 text-white shadow-2xl shadow-indigo-200">
            <div className="relative z-10 space-y-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                <Info size={24} className="text-white" />
              </div>
              <h4 className="text-2xl font-black leading-tight tracking-tight">Optimización Automática</h4>
              <p className="text-sm font-medium leading-relaxed text-indigo-100">
                Nuestro sistema categoriza tus gastos para generar un análisis de tu{" "}
                <span className="font-black text-white underline">libertad financiera</span>. Un buen registro es el
                primer paso hacia la riqueza.
              </p>
              <div className="pt-4">
                <button
                  type="button"
                  className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-200 transition-colors hover:text-white"
                >
                  Ver Guía de Gastos <ArrowRight size={14} />
                </button>
              </div>
            </div>
            <div className="absolute right-0 top-0 h-48 w-48 translate-x-1/2 -translate-y-1/2 rounded-full bg-white/5 blur-3xl" />
          </div>

          <AnimatePresence>
            {isSuccess && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex items-start gap-5 rounded-[2.5rem] border border-emerald-100 bg-emerald-50 p-8 text-emerald-900 shadow-lg shadow-emerald-50"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-200">
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <p className="text-[10px] font-black uppercase tracking-widest">Movimiento exitoso</p>
                    <button type="button" onClick={() => setIsSuccess(false)}>
                      <X size={14} className="text-emerald-300" />
                    </button>
                  </div>
                  <p className="text-lg font-bold leading-tight">Gasto registrado</p>
                  <p className="mt-2 text-xs font-medium text-emerald-600">Sincronizado con el servidor.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {!isSuccess && (
            <div className="rounded-[2.5rem] border border-dashed border-slate-100 bg-slate-50 p-8">
              <h5 className="mb-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Ayuda rápida</h5>
              <ul className="space-y-4">
                {[
                  "Usa nombres claros para buscar después.",
                  `La categoría define desde qué caja se descuenta el gasto.`,
                  "Revisa el saldo de la cuenta antes de confirmar.",
                ].map((text, i) => (
                  <li key={i} className="flex gap-3 text-xs font-medium text-slate-500">
                    <ChevronRight size={14} className="shrink-0 text-indigo-400" />
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Expenses;
