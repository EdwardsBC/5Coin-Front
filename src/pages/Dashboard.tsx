import React, { useEffect, useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { TooltipProps } from "recharts";
import {
  ArrowUpCircle,
  ArrowDownCircle,
  LayoutGrid,
  AlertCircle,
  CheckCircle2,
  CreditCard,
} from "lucide-react";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn } from "../lib/utils";
import { isPiggyBankBox, normalizeBucketId } from "../lib/budgetBoxes";
import { motion } from "motion/react";
import type { Payment } from "../types/planner";

const CHART_PALETTE = [
  "#6366f1",
  "#ec4899",
  "#14b8a6",
  "#f59e0b",
  "#8b5cf6",
  "#10b981",
  "#ef4444",
  "#64748b",
  "#0ea5e9",
  "#d946ef",
];

const MONTH_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const STACKED_CHART_MONTHS = 6;

function buildMonthWindow(endYear: number, endMonth: number) {
  const months: { key: string; label: string; tooltipTitle: string }[] = [];
  for (let i = STACKED_CHART_MONTHS - 1; i >= 0; i--) {
    let m = endMonth - i;
    let y = endYear;
    while (m <= 0) {
      m += 12;
      y -= 1;
    }
    months.push({
      key: `${y}-${String(m).padStart(2, "0")}`,
      label: `${MONTH_SHORT[m - 1]} ${String(y).slice(-2)}`,
      tooltipTitle: MONTH_SHORT[m - 1].charAt(0).toUpperCase() + MONTH_SHORT[m - 1].slice(1),
    });
  }
  return months;
}

function CategoryStackTooltip({
  active,
  payload,
  label,
}: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  const items = payload
    .filter((p) => typeof p.value === "number" && p.value > 0)
    .sort((a, b) => Number(b.value) - Number(a.value));
  if (!items.length) return null;
  const title =
    (payload[0]?.payload as { tooltipTitle?: string } | undefined)?.tooltipTitle ??
    (typeof label === "string" && label.length >= 3
      ? label.slice(0, 3).charAt(0).toUpperCase() + label.slice(1, 3)
      : String(label ?? ""));

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="min-w-[10rem] rounded-xl border border-slate-100 bg-white px-3 py-2.5 shadow-lg"
    >
      <p className="mb-2 text-sm font-black capitalize text-slate-800">{title}</p>
      <motion.div className="space-y-1.5">
        {items.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center gap-2 text-xs">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: entry.color ?? "#64748b" }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate font-semibold text-slate-700">{entry.name}</span>
            <span className="shrink-0 font-black tabular-nums text-slate-900">
              {formatCurrency(Number(entry.value))}
            </span>
          </div>
        ))}
      </motion.div>
    </motion.div>
  );
}

function stableColorForIndex(i: number): string {
  return CHART_PALETTE[i % CHART_PALETTE.length];
}

const Dashboard: React.FC = () => {
  const { transactions, budget, user, payments } = useFinanceStore();
  const displayName = user?.name ?? "Usuario";
  const avatarSrc =
    user?.photoUrl?.trim() ||
    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(displayName)}`;

  const now = new Date();
  const chartEndYear = now.getFullYear();
  const chartEndMonth = now.getMonth() + 1;
  const currentMonthPrefix = `${chartEndYear}-${String(chartEndMonth).padStart(2, "0")}`;

  useEffect(() => {
    void useFinanceStore.getState().refreshFinance();
  }, []);

  const currentMonthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(currentMonthPrefix)),
    [transactions, currentMonthPrefix],
  );

  const stats = useMemo(() => {
    const income = transactions.filter((t) => t.type === "income").reduce((a, t) => a + t.amount, 0);
    const expenses = transactions.filter((t) => t.type === "expense").reduce((a, t) => a + t.amount, 0);
    const antExpenses = transactions
      .filter((t) => t.type === "expense" && t.isAnt)
      .reduce((a, t) => a + t.amount, 0);
    const fixedIncome = transactions
      .filter((t) => t.type === "income" && t.isFixed)
      .reduce((a, t) => a + t.amount, 0);

    let disponibleBalance = 0;
    for (const t of transactions) {
      const fromBucket = normalizeBucketId(t.bucket);
      const toBucket = t.toBucket ? normalizeBucketId(t.toBucket) : null;
      const fromPiggy = isPiggyBankBox(fromBucket);
      const toPiggy = toBucket ? isPiggyBankBox(toBucket) : false;

      if (t.type === "income") {
        if (!fromPiggy) disponibleBalance += t.amount;
      } else if (t.type === "expense") {
        if (!fromPiggy) disponibleBalance -= t.amount;
      } else if (t.type === "transfer" && toBucket) {
        if (!fromPiggy && toPiggy) disponibleBalance -= t.amount;
        if (fromPiggy && !toPiggy) disponibleBalance += t.amount;
      }
    }

    return { income, expenses, balance: disponibleBalance, antExpenses, fixedIncome };
  }, [transactions]);

  const pendingPaymentsTotal = useMemo(
    () =>
      payments
        .filter((p) => p.enabled && (p.status === "pending" || p.status === "overdue"))
        .reduce((sum, p) => sum + p.amount + (p.status === "overdue" ? p.lateFee : 0), 0),
    [payments],
  );

  const expenseStackChart = useMemo(() => {
    const windowMonths = buildMonthWindow(chartEndYear, chartEndMonth);
    const totalsByCategory: Record<string, number> = {};

    const rows = windowMonths.map(({ key, label, tooltipTitle }) => {
      const row: Record<string, string | number> = { label, tooltipTitle };
      transactions
        .filter((t) => t.type === "expense" && t.date.startsWith(key))
        .forEach((t) => {
          const cat = t.category?.trim() || "Sin categoría";
          row[cat] = (Number(row[cat]) || 0) + t.amount;
          totalsByCategory[cat] = (totalsByCategory[cat] || 0) + t.amount;
        });
      return row;
    });

    const categories = Object.entries(totalsByCategory)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);

    const categoryColors = Object.fromEntries(
      categories.map((name, i) => [name, stableColorForIndex(i)]),
    ) as Record<string, string>;

    const hasData = categories.length > 0;

    return { rows, categories, categoryColors, hasData, totalsByCategory };
  }, [transactions, chartEndYear, chartEndMonth]);

  const categoryLegend = useMemo(() => {
    return expenseStackChart.categories.map((name) => ({
      name,
      color: expenseStackChart.categoryColors[name] ?? stableColorForIndex(0),
      value: expenseStackChart.totalsByCategory[name] ?? 0,
    }));
  }, [expenseStackChart.categories, expenseStackChart.categoryColors, expenseStackChart.totalsByCategory]);

  const budgetDenominator = useMemo(() => {
    if (budget.monthlyIncome > 0) return budget.monthlyIncome;
    const monthIncome = currentMonthTransactions
      .filter((t) => t.type === "income")
      .reduce((a, t) => a + t.amount, 0);
    if (monthIncome > 0) return monthIncome;
    return 1;
  }, [budget.monthlyIncome, currentMonthTransactions]);

  const monthExpenses = useMemo(
    () =>
      currentMonthTransactions.filter((t) => t.type === "expense").reduce((a, t) => a + t.amount, 0),
    [currentMonthTransactions],
  );

  const budgetProgress = (monthExpenses / budgetDenominator) * 100;

  const upcomingPlanner = useMemo(() => {
    return [...payments]
      .filter((p) => p.enabled && (p.status === "pending" || p.status === "overdue"))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [payments]);

  const upcomingPlannerVisible = upcomingPlanner.slice(0, 8);
  const upcomingPlannerExtra = Math.max(0, upcomingPlanner.length - upcomingPlannerVisible.length);

  const upcomingFromTx = useMemo(() => {
    return transactions
      .filter((t) => t.type === "expense" && t.status === "pending")
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 6);
  }, [transactions]);

  const budgetAlertPct = user?.preferences?.alerts?.budgetThreshold ?? 80;
  const overBudgetAlert = budgetProgress >= budgetAlertPct;

  const incomeSubtitle =
    stats.fixedIncome > 0
      ? `Ingresos fijos: ${formatCurrency(stats.fixedIncome)}`
      : stats.income > 0
        ? "Sin ingresos marcados como fijos"
        : "Sin ingresos registrados";

  return (
    <motion.div className="space-y-6 pb-12">
      <header className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <h2 className="text-2xl font-bold text-slate-900">Hola, {displayName}</h2>
          <p className="text-sm text-slate-500">Resumen acumulado de todos tus movimientos</p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="flex flex-wrap items-center gap-3"
        >
          {overBudgetAlert ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-800"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              Has superado el {budgetAlertPct}% del presupuesto
            </motion.div>
          ) : null}
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-white bg-slate-200 shadow-sm ring-1 ring-slate-100">
            <img src={avatarSrc} alt="" className="h-full w-full object-cover" />
          </div>
        </motion.div>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Saldo",
            value: stats.balance,
            icon: LayoutGrid,
            color: "text-slate-900",
            border: "border-slate-200",
            desc: "Disponible actual (sin Chanchito)",
          },
          {
            label: "Pagos restantes",
            value: pendingPaymentsTotal,
            icon: CreditCard,
            color: "text-amber-700",
            border: "border-slate-200",
            desc:
              pendingPaymentsTotal > 0
                ? "Suma de todos los pagos planificados pendientes o vencidos"
                : "Sin pagos pendientes",
          },
          {
            label: "Ingresos",
            value: stats.income,
            icon: ArrowUpCircle,
            color: "text-emerald-600",
            border: "border-slate-200",
            desc: incomeSubtitle,
          },
          {
            label: "Egresos",
            value: stats.expenses,
            icon: ArrowDownCircle,
            color: "text-rose-600",
            border: "border-slate-200",
            desc: `Gastos hormiga: ${formatCurrency(stats.antExpenses)}`,
          },
        ].map((item, i) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className={cn("flex flex-col rounded-2xl border bg-white p-5 shadow-sm", item.border)}
          >
            <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">{item.label}</p>
            <h3 className={cn("text-2xl font-bold", item.color)}>{formatCurrency(item.value)}</h3>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 + i * 0.05 }}
              className="mt-2 text-[10px] font-medium text-slate-400"
            >
              {item.desc}
            </motion.div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3"
        >
          <h4 className="mb-6 font-bold text-slate-800">Gastos por categoría</h4>
          {!expenseStackChart.hasData ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex h-64 flex-col items-center justify-center text-center text-sm text-slate-400"
            >
              <p>No hay gastos en los últimos {STACKED_CHART_MONTHS} meses.</p>
            </motion.div>
          ) : (
            <>
              <motion.div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={expenseStackChart.rows}
                    margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                    barCategoryGap="22%"
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      allowDecimals={false}
                    />
                    <Tooltip content={<CategoryStackTooltip />} cursor={{ fill: "rgba(148, 163, 184, 0.12)" }} />
                    {expenseStackChart.categories.map((cat, idx) => (
                      <Bar
                        key={cat}
                        dataKey={cat}
                        name={cat}
                        stackId="expenses"
                        fill={expenseStackChart.categoryColors[cat]}
                        stroke="#fff"
                        strokeWidth={2}
                        radius={idx === expenseStackChart.categories.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </motion.div>
              <div className="mt-4 grid grid-cols-2 gap-4">
                {categoryLegend.slice(0, 6).map((entry, idx) => (
                  <motion.div
                    key={entry.name}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.25 + idx * 0.04 }}
                    className="flex items-center justify-between rounded-xl bg-slate-50 p-2"
                  >
                    <motion.div className="flex min-w-0 items-center gap-2">
                      <motion.div className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />
                      <span className="max-w-[120px] truncate text-[10px] font-bold uppercase tracking-tight text-slate-500">
                        {entry.name}
                      </span>
                    </motion.div>
                    <span className="shrink-0 text-xs font-bold">{formatCurrency(entry.value)}</span>
                  </motion.div>
                ))}
              </div>
            </>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="flex flex-col gap-6 lg:col-span-2"
        >
          <div className="flex-1 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h4 className="mb-1 font-bold text-slate-800">Próximos pagos</h4>
            <p className="mb-4 text-[10px] font-medium text-slate-400">
              Todos los cobros pendientes, ordenados por fecha de vencimiento
            </p>
            <motion.div className="space-y-3">
              {upcomingPlannerVisible.length > 0 ? (
                upcomingPlannerVisible.map((p: Payment, idx) => (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3 + idx * 0.05 }}
                    className="group flex cursor-default items-center justify-between rounded-xl bg-slate-50 p-3 transition-colors hover:bg-slate-100"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full transition-transform group-hover:scale-125",
                          p.status === "overdue" ? "bg-rose-500" : "bg-amber-500",
                        )}
                      />
                      <span className="truncate text-sm font-medium text-slate-700">{p.title}</span>
                    </div>
                    <motion.div className="shrink-0 text-right">
                      <p className="text-xs font-bold text-slate-900">{formatCurrency(p.amount)}</p>
                      <p className="text-[10px] text-slate-400">Vence: {p.dueDate}</p>
                    </motion.div>
                  </motion.div>
                ))
              ) : null}
              {upcomingPlannerExtra > 0 ? (
                <p className="pt-1 text-center text-[10px] font-bold text-indigo-600">
                  +{upcomingPlannerExtra} más en Pagos
                </p>
              ) : null}
              {upcomingPlannerVisible.length === 0 && upcomingFromTx.length > 0 ? (
                upcomingFromTx.map((item, idx) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3 + idx * 0.05 }}
                    className="group flex items-center justify-between rounded-xl bg-slate-50 p-3 transition-colors hover:bg-slate-100"
                  >
                    <div className="flex items-center gap-3">
                      <motion.div className="h-2 w-2 shrink-0 rounded-full bg-rose-500 transition-transform group-hover:scale-125" />
                      <span className="text-sm font-medium text-slate-700">{item.description}</span>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-slate-900">{formatCurrency(item.amount)}</p>
                      <p className="text-[10px] text-slate-400">Vence: {item.date}</p>
                    </div>
                  </motion.div>
                ))
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="py-8 text-center"
                >
                  <CheckCircle2 size={32} className="mx-auto mb-2 text-emerald-500 opacity-20" />
                  <p className="text-xs text-slate-400">Sin pagos planificados ni gastos pendientes</p>
                </motion.div>
              )}
            </motion.div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};

export default Dashboard;
