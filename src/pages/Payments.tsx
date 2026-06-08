import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useFinanceStore } from '../store/useFinanceStore';
import CategorySelector from '../components/CategorySelector';
import { expensePickerCategoryNames, pickDefaultCategory, spendBucketForCategory } from '../lib/budgetCategories';
import { formatCurrency, cn, getCurrencySymbol } from '../lib/utils';
import { 
  Plus, 
  CreditCard, 
  Calendar, 
  Clock, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  LayoutList, 
  ChevronDown,
  X,
  Settings2,
  Zap,
  RotateCcw,
  Banknote,
  LayoutGrid,
  List,
  Download,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import MobileFloatingNotice from '../components/MobileFloatingNotice';
import type { PaymentCycle, Payment } from '../types/planner';

const MIN_ACTION_LOADING_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const scrollPageToTop = () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
};

type ViewMode = "grid" | "table";

function paymentAmountDue(p: Payment): number {
  return p.amount + (p.status === "overdue" ? p.lateFee : 0);
}

function paymentStatusLabel(p: Payment): string {
  if (p.status === "paid") return "Pagado";
  if (p.status === "overdue") return "Vencido";
  return "Pendiente";
}

function PaymentStatusBadge({ payment }: { payment: Payment }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-widest",
        payment.status === "paid"
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : payment.status === "overdue"
            ? "border-rose-200 bg-rose-50 text-rose-700"
            : "border-amber-200 bg-amber-50 text-amber-700",
      )}
    >
      {paymentStatusLabel(payment)}
    </span>
  );
}

function AutoCreditBadge({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-widest",
        active
          ? "border-violet-200 bg-violet-50 text-violet-700"
          : "border-slate-200 bg-slate-100 text-slate-500",
      )}
      title={active ? "Pago automático activo" : "Pago manual"}
    >
      <Zap size={8} className={active ? "text-violet-600" : "text-slate-400"} aria-hidden />
      {active ? "Automático" : "Manual"}
    </span>
  );
}

const MONTHS_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const YEARLY_MONTH_KEY = "_yearlyMonth";

const WEEKDAY_LETTERS: { day: number; letter: string }[] = [
  { day: 0, letter: "D" },
  { day: 1, letter: "L" },
  { day: 2, letter: "M" },
  { day: 3, letter: "X" },
  { day: 4, letter: "J" },
  { day: 5, letter: "V" },
  { day: 6, letter: "S" },
];

const PAYMENT_CYCLE_OPTIONS: { id: PaymentCycle; label: string }[] = [
  { id: "daily", label: "Diario" },
  { id: "weekly", label: "Semanal" },
  { id: "monthly", label: "Mensual" },
  { id: "yearly", label: "Anual" },
  { id: "custom", label: "Personalizado" },
];

function shouldAutoPayPayment(p: Payment): boolean {
  if (!p.enabled) return false;
  if (!p.autoCredit) return false;
  if (p.status === "paid") return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${p.dueDate}T12:00:00`);
  due.setHours(0, 0, 0, 0);
  return due.getTime() <= today.getTime();
}

function cycleLabel(cycle: PaymentCycle): string {
  if (cycle === "daily") return "Diario";
  if (cycle === "weekly") return "Semanal";
  if (cycle === "monthly") return "Mensual";
  if (cycle === "yearly") return "Anual";
  if (cycle === "last_day") return "Fin de mes";
  if (cycle === "custom") return "Personalizado";
  if (cycle === "biweekly") return "Quincenal";
  return cycle;
}

type PaymentFormTab = "datos" | "ciclo" | "config";

const PAYMENT_FORM_TABS: { id: PaymentFormTab; label: string }[] = [
  { id: "datos", label: "Datos" },
  { id: "ciclo", label: "Ciclo" },
  { id: "config", label: "Configuración" },
];

const Payments: React.FC = () => {
  const { 
    payments, 
    addPayment, 
    updatePayment,
    deletePayment, 
    payPayment, 
    revertPayment,
    budget,
  } = useFinanceStore();
  
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [paymentDeleteId, setPaymentDeleteId] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [payBusyId, setPayBusyId] = useState<string | null>(null);
  const [revertBusy, setRevertBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [cycle, setCycle] = useState<PaymentCycle>('monthly');
  const [lateFee, setLateFee] = useState('');
  const [lateFeeInterval, setLateFeeInterval] = useState<Payment['lateFeeInterval']>('once');
  const [dueDate, setDueDate] = useState(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState('');
  const [paymentEnabled, setPaymentEnabled] = useState(true);
  const [autoCredit, setAutoCredit] = useState(false);
  const [payDay, setPayDay] = useState(1);
  const [payMonth, setPayMonth] = useState(1);
  const [weeklyDays, setWeeklyDays] = useState<number[]>([1]);
  const [customDates, setCustomDates] = useState<Record<string, number>>({});
  const [formTab, setFormTab] = useState<PaymentFormTab>("datos");
  const autoPaidRef = useRef(new Set<string>());

  const expensePickerNames = useMemo(() => expensePickerCategoryNames(budget), [budget]);
  const editingPayment = editingId ? payments.find((p) => p.id === editingId) : undefined;

  useEffect(() => {
    void useFinanceStore.getState().refreshFinance();
  }, []);

  useEffect(() => {
    if (expensePickerNames.length === 0) return;
    if (!category || !expensePickerNames.includes(category)) {
      const pagos = expensePickerNames.find((n) => n === 'Pagos');
      setCategory(pagos ?? pickDefaultCategory(budget, 'expense'));
    }
  }, [budget, expensePickerNames, category]);

  const toggleWeeklyDay = (day: number) => {
    setWeeklyDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const setCustomDateForMonth = (monthIndex: number, day: number) => {
    const year = new Date().getFullYear();
    const key = `${year}-${(monthIndex + 1).toString().padStart(2, "0")}`;
    setCustomDates((prev) => ({ ...prev, [key]: day }));
  };

  const handleEdit = (p: Payment) => {
    setEditingId(p.id);
    setTitle(p.title);
    setDescription(p.description);
    setAmount(p.amount.toString());
    setCycle(p.cycle);
    setLateFee(p.lateFee.toString());
    setLateFeeInterval(p.lateFeeInterval);
    setDueDate(p.dueDate);
    const cat = typeof p.category === 'string' && p.category.trim() ? p.category.trim() : 'Pagos';
    setCategory(expensePickerNames.includes(cat) ? cat : (expensePickerNames.find((n) => n === 'Pagos') ?? pickDefaultCategory(budget, 'expense')));
    setPaymentEnabled(p.enabled !== false);
    setAutoCredit(Boolean(p.autoCredit));
    const due = new Date(`${p.dueDate}T12:00:00`);
    setPayDay(p.dayOfMonth ?? due.getDate());
    setPayMonth(p.monthOfYear ?? p.customPayDates?.[YEARLY_MONTH_KEY] ?? due.getMonth() + 1);
    setWeeklyDays(p.weeklyDays?.length ? p.weeklyDays : [due.getDay() || 1]);
    const dates = { ...(p.customPayDates ?? {}) };
    delete dates[YEARLY_MONTH_KEY];
    setCustomDates(dates);
    setFormTab("datos");
    setIsFormOpen(true);
  };

  const handleSubmit = () => {
    if (formBusy) return;
    void (async () => {
      setNotice(null);
      if (!validatePaymentDatos()) return;
      if (!validatePaymentCiclo()) {
        setFormTab("ciclo");
        return;
      }
      let weeklyDaysOut: number[] | undefined;
      let dayOfMonth: number | undefined;
      let monthOfYear: number | undefined;
      let customPayDates: Record<string, number> | undefined;
      if (cycle === "weekly") weeklyDaysOut = weeklyDays;
      if (cycle === "monthly") dayOfMonth = payDay;
      if (cycle === "yearly") {
        dayOfMonth = payDay;
        monthOfYear = payMonth;
        customPayDates = { [YEARLY_MONTH_KEY]: payMonth };
      }
      if (cycle === "custom") customPayDates = customDates;
      const paymentData = {
        title,
        description,
        amount: Number(amount),
        cycle,
        weeklyDays: weeklyDaysOut,
        dayOfMonth,
        monthOfYear,
        customPayDates,
        enabled: paymentEnabled,
        autoCredit,
        lateFee: Number(lateFee) || 0,
        lateFeeInterval,
        dueDate,
        category,
        bucket: spendBucketForCategory(budget, category),
      };

      setFormBusy(true);
      const startedAt = Date.now();
      try {
        if (editingId) {
          await updatePayment(editingId, paymentData);
          setNotice({ type: 'success', text: 'Cobro actualizado correctamente.' });
        } else {
          await addPayment({
            ...paymentData,
            status: 'pending'
          });
          setNotice({ type: 'success', text: 'Cobro registrado correctamente.' });
        }
        resetForm();
        scrollPageToTop();
      } catch (err) {
        setNotice({ type: 'error', text: (err as Error).message || 'No se pudo registrar el cobro.' });
      } finally {
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
        setFormBusy(false);
      }
    })();
  };

  const validatePaymentDatos = (): boolean => {
    if (!title.trim()) {
      window.alert("Ingresa un título para el pago.");
      return false;
    }
    if (!amount.trim() || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      window.alert("Ingresa un importe válido mayor que cero.");
      return false;
    }
    if (!category.trim()) {
      window.alert("Selecciona una categoría para el pago.");
      return false;
    }
    return true;
  };

  const validatePaymentCiclo = (): boolean => {
    if (cycle === "weekly" && weeklyDays.length === 0) {
      window.alert("Selecciona al menos un día de la semana.");
      return false;
    }
    return true;
  };

  const handleFormPrimaryAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (formBusy) return;
    if (formTab === "datos") {
      if (!validatePaymentDatos()) return;
      setFormTab("ciclo");
      return;
    }
    if (formTab === "ciclo") {
      if (!validatePaymentCiclo()) return;
      setFormTab("config");
      return;
    }
    handleSubmit();
  };

  const paymentFormPrimaryLabel =
    formTab === "datos"
      ? "Continuar a Ciclo"
      : formTab === "ciclo"
        ? "Continuar a Configuración"
        : formBusy
          ? "Registrando..."
          : editingId
            ? "Guardar Cambios"
            : "Registrar cobro";

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setAmount('');
    setCycle('monthly');
    setLateFee('');
    setLateFeeInterval('once');
    setDueDate(new Date().toISOString().split('T')[0]);
    setCategory(expensePickerNames.find((n) => n === 'Pagos') ?? pickDefaultCategory(budget, 'expense'));
    setPaymentEnabled(true);
    setAutoCredit(false);
    setPayDay(1);
    setPayMonth(new Date().getMonth() + 1);
    setWeeklyDays([1]);
    setCustomDates({});
    setFormTab("datos");
    setIsFormOpen(false);
  };

  useEffect(() => {
    for (const p of payments) {
      if (!shouldAutoPayPayment(p)) continue;
      if (autoPaidRef.current.has(p.id)) continue;
      autoPaidRef.current.add(p.id);
      void payPayment(p.id)
        .then(() => {
          setNotice({
            type: "success",
            text: `Pago automático registrado: ${p.title || "Pago"}.`,
          });
        })
        .catch(() => {
          autoPaidRef.current.delete(p.id);
        });
    }
  }, [payments, payPayment]);

  const paymentPendingDelete = paymentDeleteId ? payments.find((p) => p.id === paymentDeleteId) : undefined;

  const getDaysLeft = (dateStr: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dateStr);
    due.setHours(0, 0, 0, 0);
    const diff = due.getTime() - today.getTime();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const totalPendingToPay = useMemo(
    () =>
      payments
        .filter((p) => p.enabled && (p.status === "pending" || p.status === "overdue"))
        .reduce((acc, p) => acc + paymentAmountDue(p), 0),
    [payments],
  );

  const handlePayNow = (paymentId: string) => {
    setNotice(null);
    setPayBusyId(paymentId);
    const startedAt = Date.now();
    void payPayment(paymentId)
      .then(async () => {
        setNotice({ type: "success", text: "Pago registrado correctamente." });
        scrollPageToTop();
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
      })
      .catch(async (err) => {
        setNotice({ type: "error", text: (err as Error).message || "No se pudo registrar el pago." });
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
      })
      .finally(() => setPayBusyId(null));
  };

  const handleExport = () => {
    if (payments.length === 0) {
      window.alert("No hay pagos para exportar.");
      return;
    }
    const header = [
      "Título",
      "Categoría",
      "Ciclo",
      "Monto",
      "Mora",
      "Vencimiento",
      "Estado",
      "Habilitado",
      "Auto pago",
    ];
    const rows = payments.map((p) => [
      p.title,
      p.category,
      cycleLabel(p.cycle),
      String(p.amount),
      String(p.status === "overdue" ? p.lateFee : 0),
      p.dueDate,
      paymentStatusLabel(p),
      p.enabled ? "Sí" : "No",
      p.autoCredit ? "Sí" : "No",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pagos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full space-y-8 pb-20">
      <MobileFloatingNotice open={notice?.type === "success"} message={notice?.text ?? "Ya está registrado correctamente."} />
      <header className="relative flex flex-col gap-4 overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white p-5 shadow-sm lg:flex-row lg:flex-nowrap lg:items-center lg:gap-4 lg:p-6 xl:p-7">
        <div className="relative z-10 flex min-w-0 shrink-0 items-center gap-4 md:gap-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-100 md:h-14 md:w-14 md:rounded-[1.25rem]">
            <CreditCard size={26} />
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-800 md:text-2xl lg:whitespace-nowrap">
            Pagos recurrentes
          </h1>
        </div>

        <div className="relative z-10 shrink-0 lg:ml-2">
          <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-2.5 py-2 md:px-3 md:py-2.5 sm:min-w-[10rem]">
            <p className="text-[8px] font-black uppercase tracking-[0.12em] text-slate-400 md:text-[9px]">
              Monto total a pagar
            </p>
            <p className="mt-0.5 truncate text-sm font-black tabular-nums text-rose-600 md:text-base">
              {formatCurrency(totalPendingToPay)}
            </p>
          </div>
        </div>

        <div className="relative z-10 ml-auto flex w-full shrink-0 flex-nowrap items-center justify-end gap-2 lg:w-auto">
          <div className="flex items-center rounded-2xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid"
              className={cn(
                "flex items-center justify-center gap-0 rounded-xl px-2.5 py-2 transition-all lg:gap-1.5 lg:px-3",
                viewMode === "grid" ? "bg-white text-slate-900 shadow-sm" : "text-slate-400 hover:text-slate-600",
              )}
            >
              <LayoutGrid size={14} aria-hidden />
              <span className="hidden text-[10px] font-black uppercase tracking-widest lg:inline">Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Tabla"
              className={cn(
                "flex items-center justify-center gap-0 rounded-xl px-2.5 py-2 transition-all lg:gap-1.5 lg:px-3",
                viewMode === "table" ? "bg-white text-slate-900 shadow-sm" : "text-slate-400 hover:text-slate-600",
              )}
            >
              <List size={14} aria-hidden />
              <span className="hidden text-[10px] font-black uppercase tracking-widest lg:inline">Tabla</span>
            </button>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleExport}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-100 bg-white px-5 py-3 text-xs font-black uppercase tracking-widest text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Download size={16} />
            Exportar
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              resetForm();
              setIsFormOpen(true);
            }}
            className="rounded-2xl bg-slate-900 px-5 py-3 text-xs font-black uppercase tracking-widest text-white shadow-xl shadow-slate-200 transition-all"
          >
            Añadir Pago
          </motion.button>
        </div>
      </header>
      {notice && (
        <div
          className={cn(
            "rounded-2xl px-4 py-3 text-sm font-semibold",
            notice.type === 'success' ? "border border-emerald-200 bg-emerald-50 text-emerald-800" : "border border-rose-200 bg-rose-50 text-rose-800",
          )}
        >
          {notice.text}
        </div>
      )}

      {viewMode === "grid" ? (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {payments.map((payment) => (
          <motion.div 
            key={payment.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => handleEdit(payment)}
            className={cn(
              "bg-white p-6 rounded-[2.5rem] border transition-all flex flex-col group relative overflow-hidden cursor-pointer",
              "hover:border-indigo-200 hover:bg-indigo-50/35 hover:shadow-lg hover:shadow-indigo-100/70",
              !payment.enabled ? "opacity-60 border-slate-200" : "border-slate-100 shadow-sm",
            )}
          >
            <div className="flex justify-between items-start gap-2 mb-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap gap-1 mb-1">
                  <span className="text-[9px] font-black text-indigo-500 uppercase tracking-widest bg-indigo-50/50 px-2 py-0.5 rounded-full border border-indigo-100">
                    {cycleLabel(payment.cycle)}
                  </span>
                  {payment.cycle === "custom" && (
                    <span className="text-[9px] font-black text-amber-500 uppercase tracking-widest bg-amber-50/50 px-2 py-0.5 rounded-full border border-amber-100 flex items-center gap-1">
                      <Clock size={8} /> Variable
                    </span>
                  )}
                  <AutoCreditBadge active={Boolean(payment.autoCredit)} />
                  <PaymentStatusBadge payment={payment} />
                </div>
                <h3 className="text-xl font-black text-slate-800 tracking-tight truncate group-hover:text-indigo-600 transition-colors" title={payment.title}>
                  {payment.title}
                </h3>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEdit(payment);
                  }}
                  title="Editar"
                  className="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 p-2 text-indigo-600 transition-all hover:bg-indigo-100 hover:ring-2 hover:ring-indigo-200"
                >
                  <Settings2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPaymentDeleteId(payment.id);
                  }}
                  title="Eliminar"
                  className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 transition-all hover:bg-rose-100 hover:ring-2 hover:ring-rose-200"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <p className="text-sm text-slate-400 font-medium line-clamp-2 mb-4">
              {payment.description || 'Sin notas adicionales'}
            </p>

            <div className="mt-auto pt-6 border-t border-slate-50 space-y-4">
              <div className="flex justify-between items-center">
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">A pagar</span>
                  <span className="text-2xl font-black text-slate-900">
                    {formatCurrency(paymentAmountDue(payment))}
                  </span>
                  {payment.status === 'overdue' && payment.lateFee > 0 && (
                    <span className="text-[10px] font-bold text-rose-500 mt-0.5">
                      Incluye {formatCurrency(payment.lateFee)} de mora
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Próximo cobro</span>
                  <div className="flex flex-col items-end gap-1 mt-0.5">
                    <p className="text-sm font-bold text-slate-700 flex items-center justify-end gap-1.5">
                      <Calendar size={14} className={cn(
                        getDaysLeft(payment.dueDate) <= 0 ? "text-rose-500" : "text-indigo-500"
                      )} />
                      {payment.dueDate}
                    </p>
                    {payment.enabled && payment.status !== 'paid' && (
                      <span className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-full",
                        getDaysLeft(payment.dueDate) < 0 ? "bg-rose-100 text-rose-600" :
                        getDaysLeft(payment.dueDate) <= 3 ? "bg-amber-100 text-amber-600" :
                        "bg-indigo-50 text-indigo-600"
                      )}>
                        {getDaysLeft(payment.dueDate) < 0 ? 'Hace ' + Math.abs(getDaysLeft(payment.dueDate)) + ' días' :
                         getDaysLeft(payment.dueDate) === 0 ? 'Vence hoy' :
                         'Faltan ' + getDaysLeft(payment.dueDate) + ' días'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {payment.enabled && (payment.status === 'pending' || payment.status === 'overdue') && (
                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={payBusyId === payment.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePayNow(payment.id);
                  }}
                  className={cn(
                    "w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg disabled:opacity-60",
                    payment.status === 'overdue' 
                      ? "bg-rose-600 text-white shadow-rose-100 hover:bg-rose-700" 
                      : "bg-indigo-600 text-white shadow-indigo-100 hover:bg-indigo-700"
                  )}
                >
                  <Banknote size={18} />
                  {payBusyId === payment.id ? "Pagando..." : "Pagar ahora"}
                </motion.button>
              )}
            </div>
          </motion.div>
        ))}
        
        {payments.length === 0 && (
          <div className="col-span-full py-24 bg-slate-50/50 border-4 border-dashed border-slate-100 rounded-[3rem] flex flex-col items-center justify-center text-slate-400">
            <LayoutList size={64} className="mb-6 opacity-10" />
            <h3 className="text-xl font-bold text-slate-600">Limpio por ahora</h3>
            <p className="text-sm font-medium mt-1 opacity-60">Configura tus pagos recurrentes para no olvidar ninguno.</p>
          </div>
        )}
      </div>
      ) : (
        <div className="overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80">
                  <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Título</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Categoría</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Monto</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Vencimiento</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Estado</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Pagar</th>
                  <th className="px-6 py-4 text-right text-[10px] font-black uppercase tracking-widest text-slate-400">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr
                    key={payment.id}
                    onClick={() => handleEdit(payment)}
                    className={cn(
                      "cursor-pointer border-b border-slate-50 last:border-0 transition-colors",
                      "hover:bg-indigo-50/50 hover:shadow-[inset_3px_0_0_0_rgb(99,102,241)]",
                      !payment.enabled && "opacity-60",
                    )}
                  >
                    <td className="px-6 py-4">
                      <p className="font-black text-slate-800">{payment.title}</p>
                      {payment.description ? (
                        <p className="mt-0.5 line-clamp-1 text-xs font-medium text-slate-500">{payment.description}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-4 text-sm font-bold text-slate-600">{payment.category}</td>
                    <td className="px-4 py-4 text-sm font-black tabular-nums text-slate-900">
                      {formatCurrency(paymentAmountDue(payment))}
                    </td>
                    <td className="px-4 py-4 text-sm font-bold text-slate-700">{payment.dueDate}</td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[9px] font-black text-indigo-500 uppercase tracking-widest bg-indigo-50/50 px-2 py-0.5 rounded-full border border-indigo-100">
                          {cycleLabel(payment.cycle)}
                        </span>
                        <AutoCreditBadge active={Boolean(payment.autoCredit)} />
                        <PaymentStatusBadge payment={payment} />
                      </div>
                    </td>
                    <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                      {payment.enabled && (payment.status === "pending" || payment.status === "overdue") ? (
                        <button
                          type="button"
                          disabled={payBusyId === payment.id}
                          onClick={() => handlePayNow(payment.id)}
                          className={cn(
                            "rounded-xl border px-3 py-2 text-[10px] font-black uppercase tracking-widest transition-colors disabled:opacity-50",
                            payment.status === "overdue"
                              ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
                          )}
                        >
                          {payBusyId === payment.id ? "Pagando…" : "Pagar ahora"}
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(payment)}
                          title="Editar"
                          className="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 p-2.5 text-indigo-600 transition-all hover:bg-indigo-100 hover:ring-2 hover:ring-indigo-200"
                        >
                          <Settings2 size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentDeleteId(payment.id)}
                          title="Eliminar"
                          className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-600 transition-all hover:bg-rose-100 hover:ring-2 hover:ring-rose-200"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {payments.length === 0 && (
            <div className="py-24 text-center">
              <LayoutList size={48} className="mx-auto mb-4 text-slate-100" />
              <h3 className="text-xl font-black uppercase tracking-widest text-slate-400">Sin pagos registrados</h3>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {isFormOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onMouseDown={(e) => {
                e.preventDefault();
                resetForm();
              }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl bg-white rounded-[3rem] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="p-8 md:p-10 flex-1 overflow-y-auto">
                <div className="mb-10 flex items-center justify-between">
                  <div>
                    <h2 className="text-3xl font-black tracking-tight text-slate-800">
                      {editingId ? 'Editar Pago' : 'Añadir Pago'}
                    </h2>
                    <p className="text-sm font-medium text-slate-400">Configura los detalles de tu cobro recurrente.</p>
                  </div>
                  <button 
                    onClick={resetForm}
                    disabled={formBusy}
                    className="p-3 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400"
                  >
                    <X size={24} />
                  </button>
                </div>

                <form id="paymentForm" onSubmit={handleFormPrimaryAction} className="space-y-6 pb-4">
                  <div className="flex gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-1">
                    {PAYMENT_FORM_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFormTab(tab.id)}
                        className={cn(
                          "flex-1 rounded-xl px-3 py-2.5 text-[10px] font-black uppercase tracking-widest transition-all",
                          formTab === tab.id
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-400 hover:text-slate-600",
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {formTab === "datos" && (
                    <section className="space-y-6 animate-in fade-in duration-200">
                      <input
                        type="text"
                        required
                        placeholder="Ej: Suscripción Amazon Prime, Renta Depto..."
                        className="w-full rounded-3xl border-2 border-slate-50 bg-slate-50 p-6 text-xl font-bold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                      <textarea
                        placeholder="Notas adicionales (opcional)"
                        className="min-h-[100px] w-full rounded-2xl border-2 border-slate-50 bg-slate-50 p-5 text-sm font-medium text-slate-600 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                      <div className="space-y-2">
                        <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                          Importe
                        </label>
                        <div className="relative">
                          <span className="absolute left-6 top-1/2 -translate-y-1/2 text-xl font-black text-slate-300">
                            {getCurrencySymbol()}
                          </span>
                          <input
                            type="number"
                            required
                            placeholder="0.00"
                            className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 py-6 pl-12 pr-6 text-3xl font-black text-slate-900 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="space-y-3">
                        <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                          Categoría del pago
                        </label>
                        <CategorySelector expensePickerOnly selectedName={category} onSelect={setCategory} />
                        <p className="px-1 text-xs font-medium text-slate-500">
                          La cuenta se define en Categorías al asignar la categoría.
                        </p>
                      </div>
                    </section>
                  )}

                  {formTab === "ciclo" && (
                    <section className="space-y-6 animate-in fade-in duration-200">
                      <div className="rounded-[2rem] border border-slate-100 bg-slate-50/50 p-6 space-y-6">
                        <div>
                          <label className="mb-4 block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                            Periodicidad
                          </label>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
                            {PAYMENT_CYCLE_OPTIONS.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => setCycle(c.id)}
                                className={cn(
                                  "rounded-xl border-2 py-3 text-[10px] font-bold uppercase tracking-widest transition-all",
                                  cycle === c.id
                                    ? "border-slate-900 bg-slate-900 text-white shadow-lg"
                                    : "border-slate-100 bg-white text-slate-400 hover:border-slate-200",
                                )}
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {cycle === "daily" && (
                          <p className="rounded-2xl border border-slate-100 bg-white px-4 py-3 text-sm font-medium text-slate-600">
                            El pago se programa de forma diaria.
                          </p>
                        )}

                        {cycle === "weekly" && (
                          <div className="space-y-3">
                            <label className="block px-1 text-center text-[10px] font-black uppercase tracking-widest text-slate-400">
                              Días de la semana
                            </label>
                            <div className="flex flex-wrap items-center justify-center gap-3">
                              {WEEKDAY_LETTERS.map(({ day, letter }) => {
                                const active = weeklyDays.includes(day);
                                return (
                                  <button
                                    key={day}
                                    type="button"
                                    onClick={() => toggleWeeklyDay(day)}
                                    className={cn(
                                      "flex h-11 w-11 items-center justify-center rounded-full border-2 text-sm font-black transition-all",
                                      active
                                        ? "border-indigo-600 bg-indigo-600 text-white shadow-md shadow-indigo-200"
                                        : "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600",
                                    )}
                                  >
                                    {letter}
                                  </button>
                                );
                              })}
                            </div>
                            <p className="text-center text-[10px] font-medium text-slate-500">
                              Activa uno o más días (D L M X J V S).
                            </p>
                          </div>
                        )}

                        {cycle === "custom" && (
                          <div className="space-y-4">
                            <div className="flex items-center gap-2 rounded-2xl border border-amber-100 bg-amber-50 p-4">
                              <AlertCircle size={16} className="text-amber-600" />
                              <p className="text-[10px] font-bold uppercase tracking-tight text-amber-700">
                                Define el día exacto para cada mes
                              </p>
                            </div>
                            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                              {MONTHS_NAMES.map((monthName, i) => {
                                const year = new Date().getFullYear();
                                const key = `${year}-${(i + 1).toString().padStart(2, "0")}`;
                                return (
                                  <div key={i} className="space-y-1.5">
                                    <label className="block text-center text-[9px] font-bold uppercase text-slate-400">
                                      {monthName}
                                    </label>
                                    <input
                                      type="number"
                                      min="1"
                                      max="31"
                                      className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-center text-xs font-black text-slate-700 outline-none focus:border-indigo-400"
                                      value={customDates[key] || ""}
                                      onChange={(e) => setCustomDateForMonth(i, Number(e.target.value))}
                                      placeholder="Día"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {cycle === "yearly" && (
                          <div className="space-y-4">
                            <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                              Mes del pago anual
                            </label>
                            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                              {MONTHS_NAMES.map((monthName, i) => (
                                <button
                                  key={monthName}
                                  type="button"
                                  onClick={() => setPayMonth(i + 1)}
                                  className={cn(
                                    "rounded-xl border-2 py-2 text-[10px] font-bold uppercase tracking-wide transition-all",
                                    payMonth === i + 1
                                      ? "border-indigo-600 bg-indigo-600 text-white"
                                      : "border-slate-100 bg-white text-slate-500 hover:border-slate-200",
                                  )}
                                >
                                  {monthName.slice(0, 3)}
                                </button>
                              ))}
                            </div>
                            <label className="block px-1 text-center text-[10px] font-black uppercase tracking-widest text-slate-400">
                              Día del mes
                            </label>
                            <div className="grid grid-cols-7 gap-1 rounded-2xl border-2 border-slate-100 bg-white p-4 shadow-sm">
                              {Array.from({ length: 31 }).map((_, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setPayDay(i + 1)}
                                  className={cn(
                                    "flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold transition-all",
                                    payDay === i + 1
                                      ? "bg-indigo-600 text-white shadow-md"
                                      : "text-slate-500 hover:bg-slate-100",
                                  )}
                                >
                                  {i + 1}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {cycle === "monthly" && (
                          <div>
                            <label className="mb-4 block px-1 text-center text-[10px] font-black uppercase tracking-widest text-slate-400">
                              Selecciona el día de pago habitual
                            </label>
                            <div className="grid grid-cols-7 gap-1 rounded-2xl border-2 border-slate-100 bg-white p-4 shadow-sm">
                              {Array.from({ length: 31 }).map((_, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setPayDay(i + 1)}
                                  className={cn(
                                    "flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold transition-all",
                                    payDay === i + 1
                                      ? "bg-indigo-600 text-white shadow-md"
                                      : "text-slate-500 hover:bg-slate-100",
                                  )}
                                >
                                  {i + 1}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="space-y-2 border-t border-slate-100 pt-4">
                          <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                            Próximo vencimiento
                          </label>
                          <div className="relative">
                            <Calendar
                              size={18}
                              className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-slate-300"
                            />
                            <input
                              type="date"
                              required
                              className="w-full rounded-2xl border-2 border-slate-50 bg-white p-6 pl-14 font-bold text-slate-800 outline-none transition-all focus:border-indigo-500"
                              value={dueDate}
                              onChange={(e) => setDueDate(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="flex items-start gap-3 rounded-2xl border border-indigo-100 bg-white p-4 text-sm text-slate-600">
                          <Calendar className="mt-0.5 h-5 w-5 shrink-0 text-indigo-500" />
                          <p>
                            Al marcar como pagado, el sistema avanza al siguiente periodo según el ciclo elegido.
                          </p>
                        </div>
                      </div>
                    </section>
                  )}

                  {formTab === "config" && (
                    <section className="space-y-4 animate-in fade-in duration-200">
                      <div className="space-y-3 rounded-[2rem] border border-slate-100 bg-slate-50/60 p-6">
                        <label className="flex cursor-pointer items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-black text-slate-800">Pago habilitado</p>
                            <p className="text-xs font-medium text-slate-500">
                              Si está deshabilitado, no suma en el monto total a pagar ni permite cobrar desde la lista.
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={paymentEnabled}
                            onClick={() => setPaymentEnabled((v) => !v)}
                            className={cn(
                              "relative h-8 w-14 shrink-0 rounded-full transition-colors",
                              paymentEnabled ? "bg-indigo-600" : "bg-slate-300",
                            )}
                          >
                            <span
                              className={cn(
                                "absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all",
                                paymentEnabled ? "left-7" : "left-1",
                              )}
                            />
                          </button>
                        </label>
                        <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-slate-200/80 pt-4">
                          <div>
                            <p className="text-sm font-black text-slate-800">Acreditar automáticamente</p>
                            <p className="text-xs font-medium text-slate-500">
                              Registra el pago en la fecha de vencimiento, sin pulsar «Pagar ahora».
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={autoCredit}
                            onClick={() => setAutoCredit((v) => !v)}
                            className={cn(
                              "relative h-8 w-14 shrink-0 rounded-full transition-colors",
                              autoCredit ? "bg-indigo-600" : "bg-slate-300",
                            )}
                          >
                            <span
                              className={cn(
                                "absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all",
                                autoCredit ? "left-7" : "left-1",
                              )}
                            />
                          </button>
                        </label>
                      </div>

                      <div className="rounded-[2rem] border border-rose-100 bg-rose-50/30 p-6">
                        <p className="mb-4 text-[10px] font-black uppercase tracking-widest text-rose-500">
                          Política de mora
                        </p>
                        <div className="flex flex-col gap-6 md:flex-row">
                          <div className="flex-1 space-y-2">
                            <label className="block text-[10px] font-black uppercase tracking-widest text-rose-500">
                              Monto de penalidad
                            </label>
                            <div className="relative">
                              <span className="absolute left-5 top-1/2 -translate-y-1/2 font-bold text-rose-300">
                                {getCurrencySymbol()}
                              </span>
                              <input
                                type="number"
                                placeholder="0.00"
                                className="w-full rounded-2xl border-2 border-rose-100 bg-white py-5 pl-10 font-black text-xl text-rose-600 outline-none focus:border-rose-300"
                                value={lateFee}
                                onChange={(e) => setLateFee(e.target.value)}
                              />
                            </div>
                          </div>
                          <div className="flex-1 space-y-2">
                            <label className="block text-[10px] font-black uppercase tracking-widest text-rose-500">
                              Frecuencia de aplicación
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              {[
                                { id: "once", label: "Única" },
                                { id: "daily", label: "Diaria" },
                                { id: "weekly", label: "Semanal" },
                                { id: "monthly", label: "Mensual" },
                              ].map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setLateFeeInterval(item.id as Payment["lateFeeInterval"])}
                                  className={cn(
                                    "rounded-lg border py-3 text-[10px] font-bold uppercase tracking-tighter transition-all",
                                    lateFeeInterval === item.id
                                      ? "border-rose-600 bg-rose-600 text-white shadow-md shadow-rose-200"
                                      : "border-rose-100 bg-white text-rose-400 hover:border-rose-200",
                                  )}
                                >
                                  {item.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      {editingPayment && editingPayment.status === "paid" ? (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5">
                          <p className="text-sm font-semibold text-amber-950">
                            ¿Marcaste pagado por error? Puedes revertir el último cobro registrado.
                          </p>
                          <button
                            type="button"
                            disabled={revertBusy}
                            onClick={() => {
                              if (!editingId || revertBusy) return;
                              void (async () => {
                                setNotice(null);
                                setRevertBusy(true);
                                const startedAt = Date.now();
                                try {
                                  await revertPayment(editingId);
                                  setNotice({ type: "success", text: "Último pago revertido correctamente." });
                                  resetForm();
                                  scrollPageToTop();
                                } catch (err) {
                                  setNotice({
                                    type: "error",
                                    text: (err as Error).message || "No se pudo revertir el pago.",
                                  });
                                } finally {
                                  const elapsed = Date.now() - startedAt;
                                  if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
                                  setRevertBusy(false);
                                }
                              })();
                            }}
                            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white py-3 text-[10px] font-black uppercase tracking-widest text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50"
                          >
                            <RotateCcw size={14} aria-hidden />
                            {revertBusy ? "Revirtiendo…" : "Revertir último pago"}
                          </button>
                        </div>
                      ) : null}
                    </section>
                  )}
                </form>
              </div>

              <div className="p-8 bg-white border-t border-slate-100 flex gap-4">
                <button 
                  type="button" 
                  onClick={resetForm}
                  disabled={formBusy}
                  className="flex-1 px-8 py-5 rounded-2xl font-black text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-all uppercase tracking-widest text-xs"
                >
                  Cancelar
                </button>
                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  form="paymentForm"
                  disabled={formBusy}
                  className="flex-[2] bg-slate-900 text-white font-black py-5 rounded-3xl hover:bg-slate-800 transition-all shadow-xl shadow-slate-200 uppercase tracking-widest text-xs"
                >
                  {paymentFormPrimaryLabel}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={paymentDeleteId !== null}
        onClose={() => setPaymentDeleteId(null)}
        title="¿Eliminar este pago recurrente?"
        description={
          paymentPendingDelete
            ? `Se eliminará «${paymentPendingDelete.title}» (${formatCurrency(paymentPendingDelete.amount)}). No podrás recuperarlo.`
            : "¿Seguro que quieres eliminar este registro?"
        }
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (!paymentDeleteId) return;
          await deletePayment(paymentDeleteId);
        }}
      />
    </div>
  );
};

export default Payments;
