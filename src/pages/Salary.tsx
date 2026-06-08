import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useFinanceStore } from '../store/useFinanceStore';
import { formatCurrency, cn, getCurrencySymbol } from '../lib/utils';
import { 
  Banknote, 
  Calendar, 
  Trash2,
  Clock,
  Settings2,
  X,
  Check,
  AlertCircle,
  ShieldCheck,
  Heart,
  Coins,
  Sparkles,
  CheckCircle2,
  Undo2,
  LayoutGrid,
  List,
  Download,
  Zap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import MobileFloatingNotice from '../components/MobileFloatingNotice';
import type { PaymentCycle, Salary as SalaryType } from '../types/planner';
import { enabledCategoryNames, transactionBucketForCategory } from '../lib/budgetCategories';
import type { Transaction } from '../types/finance';

function calendarMonthPrefix(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** True si `lastPayDate` (YYYY-MM-DD) cae en el mes calendario actual. */
function isSalaryPaidThisCalendarMonth(s: SalaryType): boolean {
  const raw = s.lastPayDate?.trim();
  if (!raw) return false;
  return raw.startsWith(calendarMonthPrefix());
}

const MONTHS_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const MIN_ACTION_LOADING_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const scrollPageToTop = () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
};

function salaryPayoutDescription(name: string): string {
  const base = name.trim() || "Sueldo";
  return `${base} — cobro efectuado (Caja)`;
}

function findSalaryPayoutTransactions(salary: SalaryType, txs: Transaction[]): Transaction[] {
  const desc = salaryPayoutDescription(salary.name);
  return txs.filter(
    (t) =>
      t.type === "income" &&
      t.bucket === "cash" &&
      (t.description === desc || t.description.includes("cobro efectuado")),
  );
}

function getCurrentPeriodPayDate(s: SalaryType): Date | null {
  const today = new Date();
  const curYear = today.getFullYear();
  const curMonth = today.getMonth();
  if (s.payCycle === "custom" && s.customPayDates) {
    const key = `${curYear}-${String(curMonth + 1).padStart(2, "0")}`;
    const day = s.customPayDates[key];
    if (day) return new Date(curYear, curMonth, day);
  }
  if (s.payCycle === "daily") return new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (s.payCycle === "weekly") return currentWeeklyPayDateInPeriod(getWeeklyDaysFromSalary(s), today);
  if (s.payCycle === "last_day") return new Date(curYear, curMonth + 1, 0);
  if (s.payCycle === "yearly" && s.payDay) {
    const month = s.customPayDates?.[YEARLY_MONTH_KEY] ?? curMonth + 1;
    return new Date(curYear, month - 1, s.payDay);
  }
  if (s.payDay) return new Date(curYear, curMonth, s.payDay);
  return null;
}

function shouldAutoCreditSalary(s: SalaryType): boolean {
  if (s.enabled === false) return false;
  if (!s.autoCredit) return false;
  if (isSalaryPaidThisCalendarMonth(s)) return false;
  const payDate = getCurrentPeriodPayDate(s);
  if (!payDate) return false;
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return payDate.getTime() <= todayStart.getTime();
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
      title={active ? "Acreditación automática activa" : "Acreditación manual"}
    >
      <Zap size={8} className={active ? "text-violet-600" : "text-slate-400"} aria-hidden />
      {active ? "Automático" : "Manual"}
    </span>
  );
}

function SalaryStatusBadge({ salary }: { salary: SalaryType }) {
  const paid = isSalaryPaidThisCalendarMonth(salary);
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-widest",
        paid
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-700",
      )}
    >
      {paid ? "Cobrado" : "Pendiente"}
    </span>
  );
}

function SalaryTagsRow({ salary }: { salary: SalaryType }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-[9px] font-black text-indigo-500 uppercase tracking-widest bg-indigo-50/50 px-2 py-0.5 rounded-full border border-indigo-100">
        {cycleLabel(salary.payCycle)}
      </span>
      {salary.payCycle === "custom" && (
        <span className="text-[9px] font-black text-amber-500 uppercase tracking-widest bg-amber-50/50 px-2 py-0.5 rounded-full border border-amber-100 flex items-center gap-1">
          <Clock size={8} /> Variable
        </span>
      )}
      <AutoCreditBadge active={Boolean(salary.autoCredit)} />
      <SalaryStatusBadge salary={salary} />
    </div>
  );
}

function cycleLabel(cycle: SalaryType["payCycle"]): string {
  if (cycle === "custom") return "Personalizado";
  if (cycle === "daily") return "Diario";
  if (cycle === "weekly") return "Semanal";
  if (cycle === "monthly") return "Mensual";
  if (cycle === "yearly") return "Anual";
  if (cycle === "biweekly") return "Quincenal";
  if (cycle === "last_day") return "Fin de Mes";
  return "Mensual";
}

const YEARLY_MONTH_KEY = "_yearlyMonth";
const WEEKLY_MASK_KEY = "_weeklyMask";

/** D=0 Dom … S=6 Sáb (convención getDay()). */
const WEEKDAY_LETTERS: { day: number; letter: string }[] = [
  { day: 0, letter: "D" },
  { day: 1, letter: "L" },
  { day: 2, letter: "M" },
  { day: 3, letter: "X" },
  { day: 4, letter: "J" },
  { day: 5, letter: "V" },
  { day: 6, letter: "S" },
];

function weeklyDaysToMask(days: number[]): number {
  return days.reduce((mask, d) => mask | (1 << d), 0);
}

function maskToWeeklyDays(mask: number): number[] {
  return WEEKDAY_LETTERS.map((w) => w.day).filter((d) => (mask >> d) & 1);
}

function getWeeklyDaysFromSalary(s: SalaryType): number[] {
  const mask = s.customPayDates?.[WEEKLY_MASK_KEY];
  if (typeof mask === "number" && mask > 0) return maskToWeeklyDays(mask);
  if (s.payDay != null && s.payCycle === "weekly") return [s.payDay % 7];
  return [];
}

function nextWeeklyPayDate(days: number[], from = new Date()): Date | null {
  if (!days.length) return null;
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = 0; i < 14; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    if (days.includes(d.getDay())) return d;
  }
  return null;
}

function currentWeeklyPayDateInPeriod(days: number[], from = new Date()): Date | null {
  if (!days.length) return null;
  const todayDow = from.getDay();
  const passed = days.filter((d) => d <= todayDow).sort((a, b) => b - a);
  if (!passed.length) return null;
  const dow = passed[0];
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() - (todayDow - dow));
}

const SALARY_CYCLE_OPTIONS: { id: PaymentCycle; label: string }[] = [
  { id: "daily", label: "Diario" },
  { id: "weekly", label: "Semanal" },
  { id: "monthly", label: "Mensual" },
  { id: "yearly", label: "Anual" },
  { id: "custom", label: "Personalizado" },
];

type SalaryFormTab = "datos" | "ciclo" | "config";

const SALARY_FORM_TABS: { id: SalaryFormTab; label: string }[] = [
  { id: "datos", label: "Datos" },
  { id: "ciclo", label: "Ciclo" },
  { id: "config", label: "Configuración" },
];

function SalaryPaidThisMonthCard({ salary }: { salary: SalaryType }) {
  const fechaCobro =
    salary.lastPayDate &&
    new Date(
      /^\d{4}-\d{2}-\d{2}$/.test(salary.lastPayDate)
        ? `${salary.lastPayDate}T12:00:00`
        : salary.lastPayDate,
    ).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

  return (
    <div className="flex w-full items-center gap-2 rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100/90 p-3 shadow-sm shadow-emerald-100/80">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white shadow-sm shadow-emerald-200">
        <CheckCircle2 size={14} aria-hidden strokeWidth={2.5} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black leading-tight text-emerald-800">Pago efectuado</p>
        {fechaCobro ? (
          <p className="text-[11px] font-semibold text-emerald-800/75">{fechaCobro}</p>
        ) : null}
      </div>
    </div>
  );
}

type ViewMode = "grid" | "table";

const SalaryPage: React.FC = () => {
  const {
    salaries,
    transactions,
    addSalary,
    updateSalary,
    deleteSalary,
    budget,
    addTransaction,
    deleteTransaction,
    user,
  } = useFinanceStore();
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [salaryDeleteId, setSalaryDeleteId] = useState<string | null>(null);
  const [payoutSalary, setPayoutSalary] = useState<SalaryType | null>(null);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [payoutNotice, setPayoutNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [editRevertBusy, setEditRevertBusy] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [formNotice, setFormNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const autoCreditedRef = useRef(new Set<string>());

  // Form State
  const [name, setName] = useState('');
  const [gross, setGross] = useState('');
  const [net, setNet] = useState('');
  const [cycle, setCycle] = useState<PaymentCycle>('monthly');
  const [payDay, setPayDay] = useState(1);
  const [customDates, setCustomDates] = useState<{ [monthKey: string]: number }>({});
  const [salaryEnabled, setSalaryEnabled] = useState(true);
  const [autoCredit, setAutoCredit] = useState(false);
  const [formTab, setFormTab] = useState<SalaryFormTab>("datos");
  const [payMonth, setPayMonth] = useState(1);
  const [weeklyDays, setWeeklyDays] = useState<number[]>([1]);

  const toggleWeeklyDay = (day: number) => {
    setWeeklyDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setGross('');
    setNet('');
    setCycle('monthly');
    setPayDay(1);
    setPayMonth(1);
    setWeeklyDays([1]);
    setCustomDates({});
    setSalaryEnabled(true);
    setAutoCredit(false);
    setFormTab("datos");
    setIsFormOpen(false);
  };

  const handleEdit = (s: SalaryType) => {
    setEditingId(s.id);
    setName(s.name);
    setGross(s.grossAmount.toString());
    setNet(s.netAmount.toString());
    setCycle(s.payCycle);
    setPayDay(s.payDay || 1);
    const dates = { ...(s.customPayDates || {}) };
    if (s.payCycle === "yearly" && dates[YEARLY_MONTH_KEY]) {
      setPayMonth(dates[YEARLY_MONTH_KEY]);
      delete dates[YEARLY_MONTH_KEY];
    } else {
      setPayMonth(new Date().getMonth() + 1);
    }
    if (s.payCycle === "weekly") {
      const mask = dates[WEEKLY_MASK_KEY];
      setWeeklyDays(typeof mask === "number" && mask > 0 ? maskToWeeklyDays(mask) : [1]);
      delete dates[WEEKLY_MASK_KEY];
    } else {
      setWeeklyDays([1]);
    }
    setCustomDates(dates);
    setSalaryEnabled(s.enabled !== false);
    setAutoCredit(Boolean(s.autoCredit));
    setFormTab("datos");
    setIsFormOpen(true);
  };

  const handleSubmit = () => {
    if (formBusy) return;
    void (async () => {
      setFormNotice(null);
      const netAmountRaw = net.trim();
      const grossAmountRaw = gross.trim();
      const hasNet = netAmountRaw.length > 0;
      const hasGross = grossAmountRaw.length > 0;

      if (!validateSalaryDatos()) return;
      const parsedNet = hasNet ? Number(netAmountRaw) : NaN;
      const parsedGross = hasGross ? Number(grossAmountRaw) : NaN;

      const netAmount = hasNet ? parsedNet : parsedGross;
      const grossAmount = hasGross ? parsedGross : parsedNet;
      if (!validateSalaryCiclo()) {
        setFormTab("ciclo");
        return;
      }
      const salaryData = {
        name,
        grossAmount,
        netAmount,
        payCycle: cycle,
        payDay: cycle === "monthly" || cycle === "yearly" ? payDay : undefined,
        customPayDates:
          cycle === "custom"
            ? customDates
            : cycle === "yearly"
              ? { [YEARLY_MONTH_KEY]: payMonth }
              : cycle === "weekly"
                ? { [WEEKLY_MASK_KEY]: weeklyDaysToMask(weeklyDays) }
                : undefined,
        enabled: salaryEnabled,
        autoCredit,
      };

      setFormBusy(true);
      const startedAt = Date.now();
      try {
        if (editingId) {
          await updateSalary(editingId, salaryData);
          setFormNotice({ type: "success", text: "Sueldo actualizado correctamente." });
        } else {
          await addSalary(salaryData);
          setFormNotice({ type: "success", text: "Sueldo registrado correctamente." });
        }
        resetForm();
        scrollPageToTop();
      } catch (err) {
        setFormNotice({ type: "error", text: (err as Error).message || "No se pudo registrar el sueldo." });
      } finally {
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
        setFormBusy(false);
      }
    })();
  };

  const validateSalaryDatos = (): boolean => {
    const netAmountRaw = net.trim();
    const grossAmountRaw = gross.trim();
    const hasNet = netAmountRaw.length > 0;
    const hasGross = grossAmountRaw.length > 0;

    if (!name.trim()) {
      window.alert("Ingresa un nombre para el sueldo.");
      return false;
    }
    if (!hasNet && !hasGross) {
      window.alert("Debes ingresar al menos un valor: sueldo bruto o sueldo neto.");
      return false;
    }
    const parsedNet = hasNet ? Number(netAmountRaw) : NaN;
    const parsedGross = hasGross ? Number(grossAmountRaw) : NaN;
    if (
      (hasNet && (!Number.isFinite(parsedNet) || parsedNet <= 0)) ||
      (hasGross && (!Number.isFinite(parsedGross) || parsedGross <= 0))
    ) {
      window.alert("Los montos ingresados deben ser números mayores que cero.");
      return false;
    }
    return true;
  };

  const validateSalaryCiclo = (): boolean => {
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
      if (!validateSalaryDatos()) return;
      setFormTab("ciclo");
      return;
    }
    if (formTab === "ciclo") {
      if (!validateSalaryCiclo()) return;
      setFormTab("config");
      return;
    }
    handleSubmit();
  };

  const salaryFormPrimaryLabel =
    formTab === "datos"
      ? "Continuar a Ciclo"
      : formTab === "ciclo"
        ? "Continuar a Configuración"
        : formBusy
          ? "Registrando..."
          : editingId
            ? "Guardar Cambios"
            : "Registrar Sueldo";

  const setCustomDateForMonth = (monthIdx: number, day: number) => {
    const year = new Date().getFullYear();
    const key = `${year}-${(monthIdx + 1).toString().padStart(2, '0')}`;
    setCustomDates(prev => ({ ...prev, [key]: day }));
  };

  const salaryPendingDelete = salaryDeleteId ? salaries.find((s) => s.id === salaryDeleteId) : undefined;

  const totalNetMonthly = useMemo(() => {
    return salaries.reduce((acc, s) => {
      if (s.enabled === false) return acc;
      if (s.payCycle === 'weekly') return acc + (s.netAmount * 4.33);
      if (s.payCycle === 'biweekly') return acc + (s.netAmount * 2);
      return acc + s.netAmount;
    }, 0);
  }, [salaries]);

  const editingSalary = editingId ? salaries.find((s) => s.id === editingId) : undefined;

  const getNextPayDate = (s: SalaryType) => {
    const today = new Date();
    const curYear = today.getFullYear();
    const curMonth = today.getMonth();

    if (s.payCycle === 'custom' && s.customPayDates) {
      for (let i = 0; i < 12; i++) {
        const checkMonth = (curMonth + i) % 12;
        const checkYear = curYear + Math.floor((curMonth + i) / 12);
        const key = `${checkYear}-${(checkMonth + 1).toString().padStart(2, '0')}`;
        const day = s.customPayDates[key];
        if (day) {
          const payDate = new Date(checkYear, checkMonth, day);
          if (payDate >= new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
            return payDate.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
          }
        }
      }
    } else if (s.payCycle === "daily") {
      return "Hoy";
    } else if (s.payCycle === "yearly" && s.payDay) {
      const month = s.customPayDates?.[YEARLY_MONTH_KEY] ?? curMonth + 1;
      let payDate = new Date(curYear, month - 1, s.payDay);
      const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      if (payDate < todayStart) payDate = new Date(curYear + 1, month - 1, s.payDay);
      return payDate.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
    } else if (s.payDay) {
       let payDate = new Date(curYear, curMonth, s.payDay);
       if (payDate < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
         payDate = new Date(curYear, curMonth + 1, s.payDay);
       }
       return payDate.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    } else if (s.payCycle === 'last_day') {
      let lastDay = new Date(curYear, curMonth + 1, 0);
      if (lastDay < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
         lastDay = new Date(curYear, curMonth + 2, 0);
      }
      return lastDay.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    }
    return 'N/A';
  };

  useEffect(() => {
    if (!payoutSalary) {
      setPayoutError(null);
      setPayoutBusy(false);
    }
  }, [payoutSalary]);

  const incomeCategoryForSalary = useMemo(() => {
    const e = enabledCategoryNames(budget);
    const sueldo = e.find((name) => name === "Sueldo");
    return sueldo ?? "";
  }, [budget]);

  const performSalaryPayout = useCallback(
    async (salary: SalaryType): Promise<boolean> => {
      if (salary.enabled === false) return false;
      if (isSalaryPaidThisCalendarMonth(salary)) return false;
      const netAmt = salary.netAmount;
      if (!Number.isFinite(netAmt) || netAmt <= 0) return false;
      if (!incomeCategoryForSalary) return false;
      const date = new Date().toISOString().split("T")[0];
      const created = await addTransaction({
        type: "income",
        category: incomeCategoryForSalary,
        amount: netAmt,
        description: salaryPayoutDescription(salary.name),
        date,
        isFixed: true,
        isAnt: false,
        status: "paid",
        bucket: transactionBucketForCategory(budget, incomeCategoryForSalary),
      });
      try {
        await updateSalary(salary.id, { lastPayDate: date });
        return true;
      } catch (err) {
        if (created?.id) {
          try {
            await deleteTransaction(created.id);
          } catch {
            /* rollback */
          }
        }
        throw err;
      }
    },
    [addTransaction, budget, deleteTransaction, incomeCategoryForSalary, updateSalary],
  );

  const handleConfirmSalaryPayout = async () => {
    if (!payoutSalary) return;
    setPayoutError(null);
    if (payoutSalary.enabled === false) {
      setPayoutError("Este sueldo está deshabilitado. Actívalo en Editar Sueldo para registrar cobros.");
      return;
    }
    if (isSalaryPaidThisCalendarMonth(payoutSalary)) {
      setPayoutError("Este sueldo ya tiene un cobro registrado en el mes actual.");
      return;
    }
    if (!Number.isFinite(payoutSalary.netAmount) || payoutSalary.netAmount <= 0) {
      setPayoutError("El neto debe ser mayor que cero para registrar el cobro.");
      return;
    }
    if (!incomeCategoryForSalary) {
      setPayoutError("Activa una categoría de ingreso en el presupuesto (por ejemplo «Sueldo»).");
      return;
    }

    setPayoutBusy(true);
    const startedAt = Date.now();
    try {
      const ok = await performSalaryPayout(payoutSalary);
      if (!ok) {
        setPayoutError("No se pudo registrar el cobro.");
        return;
      }
      setPayoutNotice({ type: "success", text: "Cobro registrado correctamente." });
      setPayoutSalary(null);
      scrollPageToTop();
    } catch (err) {
      setPayoutError((err as Error).message ?? "No se pudo registrar el cobro.");
      setPayoutNotice({ type: "error", text: (err as Error).message ?? "No se pudo registrar el cobro." });
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
      setPayoutBusy(false);
    }
  };

  const handleRevertSalaryPayout = async (salary: SalaryType) => {
    if (!isSalaryPaidThisCalendarMonth(salary)) return;
    setEditRevertBusy(true);
    const startedAt = Date.now();
    const monthPrefix = calendarMonthPrefix();
    try {
      const related = findSalaryPayoutTransactions(salary, transactions);
      const monthTxs = related.filter((t) => t.date.startsWith(monthPrefix));
      const toDelete = monthTxs.length > 0 ? monthTxs : related;
      for (const t of toDelete) {
        await deleteTransaction(t.id);
      }
      await updateSalary(salary.id, { lastPayDate: null });
      autoCreditedRef.current.delete(salary.id);
      setPayoutNotice({ type: "success", text: "Cobro del mes revertido correctamente." });
      setFormNotice({ type: "success", text: "Cobro del mes revertido correctamente." });
      scrollPageToTop();
    } catch (err) {
      const msg = (err as Error).message || "No se pudo revertir el cobro.";
      setPayoutNotice({ type: "error", text: msg });
      setFormNotice({ type: "error", text: msg });
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
      setEditRevertBusy(false);
    }
  };

  useEffect(() => {
    if (!incomeCategoryForSalary) return;
    for (const s of salaries) {
      if (!shouldAutoCreditSalary(s)) continue;
      if (autoCreditedRef.current.has(s.id)) continue;
      autoCreditedRef.current.add(s.id);
      void performSalaryPayout(s)
        .then((ok) => {
          if (!ok) {
            autoCreditedRef.current.delete(s.id);
            return;
          }
          setPayoutNotice({
            type: "success",
            text: `Abono automático registrado: ${s.name || "Sueldo"}.`,
          });
        })
        .catch(() => {
          autoCreditedRef.current.delete(s.id);
        });
    }
  }, [salaries, incomeCategoryForSalary, performSalaryPayout]);

  const handleExport = () => {
    if (salaries.length === 0) {
      window.alert("No hay sueldos para exportar.");
      return;
    }
    const header = [
      "Fuente",
      "Ciclo",
      "Bruto",
      "Neto",
      "Próximo abono",
      "Estado mes",
      "Habilitado",
      "Acreditación automática",
    ];
    const rows = salaries.map((s) => [
      s.name,
      cycleLabel(s.payCycle),
      String(s.grossAmount),
      String(s.netAmount),
      getNextPayDate(s),
      isSalaryPaidThisCalendarMonth(s) ? "Cobrado" : "Pendiente",
      s.enabled === false ? "No" : "Sí",
      s.autoCredit ? "Sí" : "No",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sueldos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full space-y-8 pb-20">
      <MobileFloatingNotice
        open={Boolean((formNotice && formNotice.type === "success") || (payoutNotice && payoutNotice.type === "success"))}
        message={formNotice?.type === "success" ? formNotice.text : payoutNotice?.type === "success" ? payoutNotice.text : "Ya está registrado correctamente."}
      />
      <header className="relative flex flex-col gap-4 overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white p-5 shadow-sm lg:flex-row lg:flex-nowrap lg:items-center lg:gap-4 lg:p-6 xl:p-7">
        <div className="relative z-10 flex min-w-0 shrink-0 items-center gap-4 md:gap-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-100 md:h-14 md:w-14 md:rounded-[1.25rem]">
            <Banknote size={26} />
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-800 md:text-2xl lg:whitespace-nowrap">
            Lista de Sueldos
          </h1>
        </div>

        <div className="relative z-10 shrink-0 lg:ml-2">
          <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-2.5 py-2 md:px-3 md:py-2.5 sm:min-w-[10rem]">
            <p className="text-[8px] font-black uppercase tracking-[0.12em] text-slate-400 md:text-[9px]">
              Capacidad Mensual
            </p>
            <p className="mt-0.5 truncate text-sm font-black tabular-nums text-indigo-600 md:text-base">
              {formatCurrency(totalNetMonthly)}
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
            Añadir Sueldo
          </motion.button>
        </div>
      </header>
      {payoutNotice && (
        <div
          className={cn(
            "rounded-2xl px-4 py-3 text-sm font-semibold",
            payoutNotice.type === "success" ? "border border-emerald-200 bg-emerald-50 text-emerald-800" : "border border-rose-200 bg-rose-50 text-rose-800",
          )}
        >
          {payoutNotice.text}
        </div>
      )}

      {viewMode === "grid" ? (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <AnimatePresence mode="popLayout">
          {salaries.map((salary) => (
            <motion.div 
              key={salary.id}
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              onClick={() => handleEdit(salary)}
              className={cn(
                "bg-white p-5 rounded-2xl border border-slate-100 shadow-sm group relative overflow-hidden flex flex-col justify-between h-full min-h-[240px] cursor-pointer transition-all",
                "hover:border-indigo-200 hover:bg-indigo-50/35 hover:shadow-lg hover:shadow-indigo-100/70",
                salary.enabled === false && "opacity-60",
              )}
            >
              <div>
                <div className="flex justify-between items-start gap-2 mb-3">
                  <div className="min-w-0 space-y-1">
                    <div className="mb-1">
                      <SalaryTagsRow salary={salary} />
                    </div>
                    <h3 className="text-xl font-black text-slate-800 tracking-tight truncate" title={salary.name}>{salary.name}</h3>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEdit(salary);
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
                        setSalaryDeleteId(salary.id);
                      }}
                      title="Eliminar"
                      className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 transition-all hover:bg-rose-100 hover:ring-2 hover:ring-rose-200"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Neto a percibir</p>
                      <h4 className="text-2xl font-black text-slate-900 tabular-nums truncate">{formatCurrency(salary.netAmount)}</h4>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Bruto</p>
                      <p className="text-sm font-bold text-slate-400 tabular-nums">{formatCurrency(salary.grossAmount)}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                    <Calendar size={14} />
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Próximo abono</p>
                    <p className="text-sm font-black text-indigo-600 truncate">{getNextPayDate(salary)}</p>
                  </div>
                </div>

                {isSalaryPaidThisCalendarMonth(salary) ? (
                  <SalaryPaidThisMonthCard salary={salary} />
                ) : (
                  <motion.button
                    type="button"
                    layout
                    whileTap={salary.enabled === false ? undefined : { scale: 0.98 }}
                    disabled={salary.enabled === false || salary.netAmount <= 0 || !incomeCategoryForSalary}
                    title={
                      salary.enabled === false
                        ? "Deshabilitado"
                        : salary.netAmount <= 0
                          ? "Indica un neto mayor que cero"
                          : !incomeCategoryForSalary
                            ? "Activa una categoría de ingreso en el presupuesto"
                            : "Registrar abono en Caja"
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      setPayoutError(null);
                      setPayoutSalary(salary);
                    }}
                    className={cn(
                      "flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 transition-all disabled:cursor-not-allowed",
                      salary.enabled === false
                        ? "border-slate-200 bg-slate-100 text-slate-400 shadow-none"
                        : cn(
                            "border-indigo-300/55 bg-indigo-500/[0.12] text-left backdrop-blur-md shadow-sm shadow-indigo-900/10 ring-1 ring-inset ring-indigo-300/35",
                            "hover:border-indigo-400/60 hover:bg-indigo-500/[0.2] hover:shadow-indigo-500/15",
                            "disabled:opacity-40 disabled:shadow-none",
                          ),
                    )}
                  >
                    <Clock
                      size={14}
                      strokeWidth={2.5}
                      aria-hidden
                      className={cn("shrink-0", salary.enabled === false ? "text-slate-400" : "text-indigo-700")}
                    />
                    <p
                      className={cn(
                        "truncate text-sm font-black tracking-tight",
                        salary.enabled === false ? "text-slate-400" : "text-indigo-950",
                      )}
                    >
                      Efectuar Abono
                    </p>
                  </motion.button>
                )}
              </div>
              
              <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-50/20 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 pointer-events-none group-hover:bg-indigo-100/40 transition-colors" />
            </motion.div>
          ))}
        </AnimatePresence>

        {salaries.length === 0 && (
          <div className="col-span-full py-24 text-center bg-white rounded-[3rem] border-4 border-dashed border-slate-100">
             <Banknote size={48} className="text-slate-100 mx-auto mb-4" />
             <h3 className="text-xl font-black text-slate-400 uppercase tracking-widest">No hay sueldos registrados</h3>
             <p className="text-slate-400 mt-2 text-sm font-medium">Añade tu primer fuente de ingresos para comenzar.</p>
          </div>
        )}
      </div>
      ) : (
        <div className="overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80">
                  <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Fuente</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Bruto</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Neto</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Próximo abono</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Estado</th>
                  <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Abono</th>
                  <th className="px-6 py-4 text-right text-[10px] font-black uppercase tracking-widest text-slate-400">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {salaries.map((salary) => {
                  const paid = isSalaryPaidThisCalendarMonth(salary);
                  return (
                    <tr
                      key={salary.id}
                      onClick={() => handleEdit(salary)}
                      className={cn(
                        "cursor-pointer border-b border-slate-50 last:border-0 transition-colors",
                        "hover:bg-indigo-50/50 hover:shadow-[inset_3px_0_0_0_rgb(99,102,241)]",
                        salary.enabled === false && "opacity-60",
                      )}
                    >
                      <td className="px-6 py-4">
                        <p className="font-black text-slate-800">{salary.name}</p>
                        {salary.enabled === false ? (
                          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Deshabilitado</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-4 text-sm font-bold tabular-nums text-slate-500">{formatCurrency(salary.grossAmount)}</td>
                      <td className="px-4 py-4 text-sm font-black tabular-nums text-slate-900">{formatCurrency(salary.netAmount)}</td>
                      <td className="px-4 py-4 text-sm font-bold text-indigo-600">{getNextPayDate(salary)}</td>
                      <td className="px-4 py-4">
                        <SalaryTagsRow salary={salary} />
                      </td>
                      <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                        {paid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-700">
                            <CheckCircle2 size={12} aria-hidden />
                            Cobrado este mes
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={salary.enabled === false || salary.netAmount <= 0 || !incomeCategoryForSalary}
                            title={
                              salary.enabled === false
                                ? "Deshabilitado"
                                : salary.netAmount <= 0
                                  ? "Indica un neto mayor que cero"
                                  : !incomeCategoryForSalary
                                    ? "Activa una categoría de ingreso en el presupuesto"
                                    : "Registrar abono en Caja"
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setPayoutError(null);
                              setPayoutSalary(salary);
                            }}
                            className={cn(
                              "rounded-xl border px-3 py-2 text-[10px] font-black uppercase tracking-widest transition-colors disabled:cursor-not-allowed",
                              salary.enabled === false
                                ? "border-slate-200 bg-slate-100 text-slate-400"
                                : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-40",
                            )}
                          >
                            Efectuar Abono
                          </button>
                        )}
                      </td>
                      <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEdit(salary);
                            }}
                            title="Editar"
                            className="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 p-2.5 text-indigo-600 transition-all hover:bg-indigo-100 hover:ring-2 hover:ring-indigo-200"
                          >
                            <Settings2 size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSalaryDeleteId(salary.id);
                            }}
                            title="Eliminar"
                            className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-600 transition-all hover:bg-rose-100 hover:ring-2 hover:ring-rose-200"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {salaries.length === 0 && (
            <div className="py-24 text-center">
              <Banknote size={48} className="text-slate-100 mx-auto mb-4" />
              <h3 className="text-xl font-black text-slate-400 uppercase tracking-widest">No hay sueldos registrados</h3>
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
              onClick={resetForm}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-white rounded-[3rem] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="p-8 md:p-10 flex-1 overflow-y-auto">
                <div className="flex justify-between items-center mb-10">
                  <div>
                    <h2 className="text-3xl font-black text-slate-800 tracking-tight">
                      {editingId ? 'Editar Sueldo' : 'Añadir Sueldo'}
                    </h2>
                    <p className="text-slate-400 font-medium text-sm">Configura los detalles de tu remuneración.</p>
                  </div>
                  <button 
                    onClick={resetForm}
                    disabled={formBusy}
                    className="p-3 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400"
                  >
                    <X size={24} />
                  </button>
                </div>

                <form id="salaryForm" onSubmit={handleFormPrimaryAction} className="space-y-6">
                  {formNotice && (
                    <div
                      className={cn(
                        "rounded-2xl px-4 py-3 text-sm font-semibold",
                        formNotice.type === "success"
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border border-rose-200 bg-rose-50 text-rose-800",
                      )}
                    >
                      {formNotice.text}
                    </div>
                  )}

                  <div className="flex gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-1">
                    {SALARY_FORM_TABS.map((tab) => (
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
                        placeholder="Empresa, cargo o nombre del ingreso"
                        className="w-full rounded-3xl border-2 border-slate-50 bg-slate-50 p-6 text-xl font-bold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                        <div className="space-y-2">
                          <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                            Sueldo Bruto
                          </label>
                          <div className="relative">
                            <span className="absolute left-6 top-1/2 -translate-y-1/2 font-black text-slate-300">
                              {getCurrencySymbol()}
                            </span>
                            <input
                              type="number"
                              className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 p-6 pl-10 font-black text-slate-700 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                              value={gross}
                              onChange={(e) => setGross(e.target.value)}
                              placeholder="Opcional"
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-indigo-400">
                            Sueldo Neto (A la cuenta)
                          </label>
                          <div className="relative">
                            <span className="absolute left-6 top-1/2 -translate-y-1/2 font-black text-indigo-300">
                              {getCurrencySymbol()}
                            </span>
                            <input
                              type="number"
                              className="w-full rounded-2xl border-2 border-indigo-100 bg-indigo-50/50 p-6 pl-12 text-3xl font-black text-indigo-600 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                              value={net}
                              onChange={(e) => setNet(e.target.value)}
                              placeholder="Opcional"
                            />
                          </div>
                        </div>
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
                            {SALARY_CYCLE_OPTIONS.map((c) => (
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
                            El abono se programa de forma diaria.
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
                                    title={
                                      day === 0
                                        ? "Domingo"
                                        : day === 1
                                          ? "Lunes"
                                          : day === 2
                                            ? "Martes"
                                            : day === 3
                                              ? "Miércoles"
                                              : day === 4
                                                ? "Jueves"
                                                : day === 5
                                                  ? "Viernes"
                                                  : "Sábado"
                                    }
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
                              Mes del abono anual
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
                              Selecciona el día de abono habitual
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
                      </div>
                    </section>
                  )}

                  {formTab === "config" && (
                    <section className="space-y-4 animate-in fade-in duration-200">
                      <div className="space-y-3 rounded-[2rem] border border-slate-100 bg-slate-50/60 p-6">
                        <label className="flex cursor-pointer items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-black text-slate-800">Sueldo habilitado</p>
                            <p className="text-xs font-medium text-slate-500">
                              Si está deshabilitado, no suma en capacidad ni permite cobros.
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={salaryEnabled}
                            onClick={() => setSalaryEnabled((v) => !v)}
                            className={cn(
                              "relative h-8 w-14 shrink-0 rounded-full transition-colors",
                              salaryEnabled ? "bg-indigo-600" : "bg-slate-300",
                            )}
                          >
                            <span
                              className={cn(
                                "absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all",
                                salaryEnabled ? "left-7" : "left-1",
                              )}
                            />
                          </button>
                        </label>
                        <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-slate-200/80 pt-4">
                          <div>
                            <p className="text-sm font-black text-slate-800">Acreditar automáticamente</p>
                            <p className="text-xs font-medium text-slate-500">
                              Registra el abono en Caja en la fecha programada, sin pulsar «Efectuar Abono».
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
                      {editingSalary && isSalaryPaidThisCalendarMonth(editingSalary) ? (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5">
                          <p className="text-sm font-semibold text-amber-950">
                            Este sueldo ya tiene un cobro registrado en el mes actual. Puedes revertirlo en cualquier momento.
                          </p>
                          <button
                            type="button"
                            disabled={editRevertBusy}
                            onClick={() => void handleRevertSalaryPayout(editingSalary)}
                            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white py-3 text-[10px] font-black uppercase tracking-widest text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50"
                          >
                            <Undo2 size={14} aria-hidden />
                            {editRevertBusy ? "Revirtiendo…" : "Revertir cobro del mes"}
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
                  form="salaryForm"
                  disabled={formBusy}
                  className="flex-[2] bg-indigo-600 text-white font-black py-5 rounded-3xl hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-100 uppercase tracking-widest text-xs flex items-center justify-center gap-2"
                >
                  {formTab === "config" ? <Check size={18} /> : null}
                  {salaryFormPrimaryLabel}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {payoutSalary && (
          <motion.div
            key="salary-payout-overlay"
            role="presentation"
            className="fixed inset-0 z-[60] flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <motion.button
              type="button"
              aria-label="Cerrar"
              disabled={payoutBusy}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/65 backdrop-blur-md"
              onClick={() => !payoutBusy && setPayoutSalary(null)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="salary-payout-title"
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-lg overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white shadow-2xl shadow-slate-300/40"
            >
              <div className="absolute right-0 top-0 h-40 w-40 translate-x-1/3 -translate-y-1/3 rounded-full bg-indigo-100 blur-3xl" />
              <div className="relative border-b border-indigo-100 bg-gradient-to-br from-indigo-600 via-indigo-600 to-indigo-800 px-8 pb-8 pt-8 text-white">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 shadow-inner ring-2 ring-white/20">
                      <Banknote size={26} aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-100">Paso siguiente</p>
                      <h2 id="salary-payout-title" className="mt-1 text-2xl font-black tracking-tight">
                        Efectuar Abono
                      </h2>
                      <p className="mt-2 text-xs font-semibold leading-snug text-indigo-100/95">
                        Revisa el mensaje y confirma para registrar el ingreso en Caja.
                      </p>
                      <p className="mt-2 truncate text-sm font-semibold text-indigo-100" title={payoutSalary.name}>
                        Fuente: {payoutSalary.name || 'Sin nombre'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={payoutBusy}
                    onClick={() => setPayoutSalary(null)}
                    className="rounded-xl p-2.5 text-indigo-100 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                  >
                    <X size={22} aria-hidden />
                  </button>
                </div>
                <div className="mt-5 inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur-sm">
                  <Sparkles size={16} aria-hidden />
                  Neto registrado · {formatCurrency(payoutSalary.netAmount)}
                </div>
              </div>

              <div className="relative space-y-6 px-8 py-8">
                <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-5">
                  <p className="text-sm font-semibold leading-relaxed text-slate-700">
                    Vas a registrar el cobro como <strong className="text-indigo-800">ingresos de sueldo</strong> en tu historial de
                    movimientos. El <strong>monto neto</strong> se acreditará en <strong className="text-indigo-800">Caja</strong>. Después podrás repartirlo entre tus cajas personalizadas desde Categorías.
                  </p>
                  <p className="mt-3 text-xs font-medium leading-relaxed text-slate-600">
                    Categoría del movimiento:{' '}
                    <strong className="text-slate-800">{incomeCategoryForSalary || '—'}</strong>. La fecha será la de hoy.
                  </p>
                  <p className="mt-3 text-xs font-medium leading-relaxed text-slate-600">
                    Si necesitas deshacer el cobro, abre <strong className="text-indigo-800">Editar Sueldo</strong> y usa
                    «Revertir cobro del mes» en cualquier momento.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-white px-5 py-4 shadow-sm">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Monto a Caja</p>
                  <p className="mt-1 text-2xl font-black tabular-nums text-slate-900">
                    {formatCurrency(payoutSalary.netAmount)}
                  </p>
                </div>

                {payoutError && (
                  <div className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900">
                    <AlertCircle size={18} className="shrink-0 text-rose-500" aria-hidden />
                    {payoutError}
                  </div>
                )}

                <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={payoutBusy}
                    onClick={() => setPayoutSalary(null)}
                    className="rounded-2xl border-2 border-slate-100 bg-white px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 disabled:opacity-50"
                  >
                    No, cancelar
                  </button>
                  <motion.button
                    type="button"
                    disabled={payoutBusy || !incomeCategoryForSalary}
                    whileHover={{ scale: payoutBusy ? 1 : 1.02 }}
                    whileTap={{ scale: payoutBusy ? 1 : 0.98 }}
                    onClick={() => void handleConfirmSalaryPayout()}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-8 py-4 text-xs font-black uppercase tracking-widest text-white shadow-xl shadow-slate-200 transition-colors hover:bg-black disabled:pointer-events-none disabled:opacity-50"
                  >
                    <Check size={18} aria-hidden />
                    {payoutBusy ? 'Registrando…' : 'Sí, efectuar cobro'}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={salaryDeleteId !== null}
        onClose={() => setSalaryDeleteId(null)}
        title="¿Eliminar esta fuente de ingreso?"
        description={
          salaryPendingDelete
            ? `Se eliminará «${salaryPendingDelete.name}» (${formatCurrency(salaryPendingDelete.netAmount)} neto). No podrás recuperarla.`
            : "¿Seguro que quieres eliminar este registro?"
        }
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (!salaryDeleteId) return;
          await deleteSalary(salaryDeleteId);
        }}
      />
    </div>
  );
};

export default SalaryPage;
