import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn, getCurrencySymbol } from "../lib/utils";
import {
  TrendingUp,
  Plus,
  CheckCircle2,
  Info,
  ArrowRight,
  ChevronRight,
  Calendar,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { enabledCategoryNames, pickSideHustleIncomeCategory, transactionBucketForCategory } from "../lib/budgetCategories";
import MobileFloatingNotice from "../components/MobileFloatingNotice";
import MobileActionLoadingOverlay from "../components/MobileActionLoadingOverlay";

const MIN_ACTION_LOADING_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const scrollPageToTop = () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
};

const isSalaryLike = (desc: string) => {
  const d = desc.toLowerCase();
  return d === "sueldo" || d.includes("nómina") || d.includes("nomina");
};

const SideHustles: React.FC = () => {
  const { transactions, addTransaction, budget } = useFinanceStore();
  const [isSuccess, setIsSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await useFinanceStore.getState().refreshFinance();
      if (!cancelled && !r.ok) setSaveError(r.error);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sideHustleIncome = useMemo(
    () => transactions.filter((t) => t.type === "income" && !isSalaryLike(t.description)),
    [transactions],
  );

  const totalExtra = useMemo(
    () => sideHustleIncome.reduce((acc, curr) => acc + curr.amount, 0),
    [sideHustleIncome],
  );

  const enabledNames = useMemo(() => enabledCategoryNames(budget), [budget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    setSaveError(null);
    if (!description || !amount) return;
    const category = pickSideHustleIncomeCategory(budget);
    if (!category || !enabledNames.includes(category)) {
      setSaveError("No hay una categoría de ingreso activa. Añade una en presupuesto o transacciones.");
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    const startedAt = Date.now();
    try {
      await addTransaction({
        type: "income",
        category,
        amount: Number(amount),
        description,
        date,
        status: "paid",
        isFixed: false,
        isAnt: false,
        bucket: transactionBucketForCategory(budget, category),
      });
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);

      setIsSubmitting(false);
      setDescription("");
      setAmount("");
      setDate(new Date().toISOString().split("T")[0]);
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
    <motion.div className="w-full space-y-8 pb-20">
      <MobileActionLoadingOverlay open={isSubmitting} variant="income" />
      <MobileFloatingNotice open={isSuccess} message="Ya está registrado correctamente." />
      <header className="flex flex-col items-start justify-between gap-6 rounded-[2.5rem] border border-slate-100 bg-white p-8 shadow-sm md:flex-row md:items-center">
        <div className="flex items-center gap-6">
          <div className="flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-emerald-600 text-white shadow-xl shadow-emerald-100">
            <TrendingUp size={32} />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-slate-800">Ingresos extras</h1>
          </div>
        </div>
        <div className="hidden items-center gap-2 rounded-2xl border border-emerald-100 bg-emerald-50 px-6 py-3 lg:flex">
          <Sparkles size={18} className="text-emerald-600" />
          <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">Ingreso inteligente</p>
        </div>
      </header>

      {saveError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{saveError}</div>
      )}

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[3.5rem] border border-slate-100 bg-white p-10 shadow-2xl shadow-slate-200/50 md:p-14 lg:col-span-8"
        >
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-12">
            <section className="space-y-10">
              <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
                <div className="space-y-3 md:col-span-2">
                  <input
                    type="text"
                    required
                    placeholder="Ej: Diseño para cliente, Clase particular..."
                    className="w-full rounded-3xl border-2 border-slate-50 bg-slate-50 p-6 text-xl font-bold text-slate-800 outline-none transition-all focus:border-emerald-500 focus:bg-white"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
                <div className="space-y-3">
                  <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Importe exacto
                  </label>
                  <div className="relative">
                    <span className="absolute left-6 top-1/2 -translate-y-1/2 text-2xl font-black text-slate-300">
                      {getCurrencySymbol()}
                    </span>
                    <input
                      type="number"
                      required
                      placeholder="0.00"
                      className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 py-6 pl-12 pr-6 text-4xl font-black text-emerald-600 outline-none transition-all focus:border-emerald-500 focus:bg-white"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-3">
                  <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Fecha
                  </label>
                  <div className="relative">
                    <Calendar
                      size={18}
                      className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-slate-300"
                    />
                    <input
                      type="date"
                      required
                      className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 p-6 pl-14 font-bold text-slate-800 outline-none transition-all focus:border-emerald-500 focus:bg-white"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </section>

            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 px-5 py-4 text-sm text-emerald-900">
              El importe se acredita en <strong>Caja</strong>. Repártelo después desde Categorías.
            </div>

            <div className="border-t border-slate-50 pt-8">
              <motion.button
                whileHover={isSubmitting ? undefined : { scale: 1.02 }}
                whileTap={isSubmitting ? undefined : { scale: 0.98 }}
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className={cn(
                  "flex w-full transform items-center justify-center gap-3 rounded-3xl bg-slate-900 py-6 text-xs font-black uppercase tracking-[0.2em] text-white shadow-2xl shadow-slate-300 transition-all",
                  isSubmitting
                    ? "cursor-not-allowed opacity-60 pointer-events-none"
                    : "hover:bg-black",
                )}
              >
                <Plus size={20} />
                {isSubmitting ? "Registrando..." : "Registrar Movimiento"}
              </motion.button>
            </div>
          </form>
        </motion.div>

        <div className="space-y-8 lg:col-span-4">
          <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-emerald-600 to-emerald-800 p-10 text-white shadow-2xl shadow-emerald-200">
            <div className="relative z-10 space-y-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                <Info size={24} className="text-white" />
              </div>
              <h4 className="text-2xl font-black leading-tight tracking-tight">Potencial de ahorro</h4>
              <p className="text-sm font-medium leading-relaxed text-emerald-100">
                Tus ingresos extra fortalecen tus cuentas y aceleran tus objetivos financieros.
              </p>
              <div className="pt-4">
                <div className="mb-2 flex justify-between text-[10px] font-black uppercase tracking-widest">
                  <span>Total acumulado</span>
                  <span>{formatCurrency(totalExtra)}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={cn(
                      "h-full rounded-full bg-emerald-300 transition-all",
                      totalExtra > 0 ? "w-[min(100%,65%)]" : "w-0",
                    )}
                  />
                </div>
              </div>
            </div>
            <div className="absolute right-0 top-0 h-48 w-48 translate-x-1/2 -translate-y-1/2 rounded-full bg-white/10 blur-3xl" />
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
                  <p className="text-[10px] font-black uppercase tracking-widest">Movimiento exitoso</p>
                  <p className="text-lg font-bold leading-tight">Ingreso registrado</p>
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
                  "Registra cada ingreso extra con un concepto claro.",
                  "Asigna parte a ahorros para acelerar tus metas.",
                  "Esta sección solo registra; el historial está en Movimientos.",
                ].map((text, i) => (
                  <li key={i} className="flex gap-3 text-xs font-medium text-slate-500">
                    <ChevronRight size={14} className="shrink-0 text-emerald-400" />
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default SideHustles;
