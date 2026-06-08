import React, { useMemo, useState } from "react";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn, getCurrencySymbol } from "../lib/utils";
import {
  PiggyBank,
  Trash2,
  Settings2,
  Target,
  X,
  Check,
  LayoutGrid,
  List,
  Download,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { SavingsAccount } from "../types/finance";
import { CHANCHITO_BOX_ID, normalizeBucketId } from "../lib/budgetBoxes";
import MobileFloatingNotice from "../components/MobileFloatingNotice";

const money2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function savingsGoalProgress(acc: SavingsAccount): number {
  if (!acc.isGoal || !acc.goalTarget || acc.goalTarget <= 0) return 0;
  return Math.min(100, (acc.amount / acc.goalTarget) * 100);
}

function goalFieldsFromForm(isGoal: boolean, goalTargetRaw: string): Pick<SavingsAccount, "isGoal" | "goalTarget"> {
  if (!isGoal) return { isGoal: false, goalTarget: undefined };
  const t = Number(goalTargetRaw);
  if (!Number.isFinite(t) || t <= 0) return { isGoal: true, goalTarget: undefined };
  return { isGoal: true, goalTarget: t };
}

/** Barra verde solo visual para chanchitos (no metas). */
function SavingsDecorativeBar({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn(compact ? "space-y-0" : "mt-4 space-y-2")}>
      {!compact && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Saldo en chanchito</span>
        </div>
      )}
      <div className={cn("relative w-full overflow-hidden rounded-full bg-slate-100", compact ? "h-2" : "h-3")}>
        <div className="h-full w-full rounded-full bg-emerald-500/30" aria-hidden />
      </div>
    </div>
  );
}

function SavingsGoalProgressBar({ acc, compact = false }: { acc: SavingsAccount; compact?: boolean }) {
  if (!acc.isGoal || !acc.goalTarget || acc.goalTarget <= 0) return null;
  const pct = savingsGoalProgress(acc);
  const pctLabel = Math.round(pct);
  if (compact) {
    return (
      <div className="space-y-1.5">
        <span className="text-sm font-black tabular-nums text-emerald-600">{pctLabel}%</span>
        <div className="flex items-center gap-2">
          <div className="relative h-2 min-w-[6rem] flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${pct}%`, minWidth: pct > 0 ? "4px" : undefined }}
            />
          </div>
          <span className="shrink-0 text-[10px] font-black tabular-nums text-slate-500">
            {formatCurrency(acc.goalTarget)}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700">Avance de la meta</span>
        <span className="text-sm font-black tabular-nums text-emerald-600">{pctLabel}%</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${pct}%`, minWidth: pct > 0 ? "4px" : undefined }}
          />
        </div>
        <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-slate-500">Meta</span>
        <span className="shrink-0 text-sm font-black tabular-nums text-slate-800">{formatCurrency(acc.goalTarget)}</span>
      </div>
    </div>
  );
}
const MIN_ACTION_LOADING_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const scrollPageToTop = () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
};

type ViewMode = "grid" | "table";

const SavingsReview: React.FC = () => {
  const { transactions, user, updateUserProfile } = useFinanceStore();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [accountAction, setAccountAction] = useState<{
    accountId: string;
    type: "deposit" | "withdraw";
  } | null>(null);
  const [actionAmount, setActionAmount] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [newName, setNewName] = useState("");
  const [newStartDate, setNewStartDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [newIsGoal, setNewIsGoal] = useState(false);
  const [newGoalTarget, setNewGoalTarget] = useState("");
  const [editIsGoal, setEditIsGoal] = useState(false);
  const [editGoalTarget, setEditGoalTarget] = useState("");
  const [accountActionBusy, setAccountActionBusy] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const bucketBalances = useMemo(() => {
    const balances: Record<string, number> = {};
    for (const t of transactions) {
      const from = normalizeBucketId(t.bucket);
      const to = t.toBucket ? normalizeBucketId(t.toBucket) : null;
      if (!(from in balances)) balances[from] = 0;
      if (t.type === "income") {
        balances[from] += t.amount;
      } else if (t.type === "expense") {
        balances[from] -= t.amount;
      } else if (t.type === "transfer" && to) {
        if (!(to in balances)) balances[to] = 0;
        balances[from] -= t.amount;
        balances[to] += t.amount;
      }
    }
    return balances;
  }, [transactions]);

  const accounts = useMemo<SavingsAccount[]>(
    () => user?.preferences?.savingsAccounts?.length
      ? user.preferences.savingsAccounts
      : [{ id: "default", name: "Ahorros", startDate: new Date().toISOString().split("T")[0], amount: 0 }],
    [user?.preferences?.savingsAccounts],
  );
  const assignedSavings = useMemo(() => money2(accounts.reduce((sum, a) => sum + a.amount, 0)), [accounts]);
  const totalSavings = money2(Math.max(0, bucketBalances[CHANCHITO_BOX_ID] ?? 0));
  const unassignedSavings = money2(Math.max(0, totalSavings - assignedSavings));

  const goalsTotalSaved = useMemo(
    () => money2(accounts.filter((a) => a.isGoal).reduce((sum, a) => sum + a.amount, 0)),
    [accounts],
  );

  const persistAccounts = async (next: SavingsAccount[]) => {
    await updateUserProfile({ preferences: { savingsAccounts: next } });
  };

  const handleExport = () => {
    if (accounts.length === 0) {
      window.alert("No hay chanchitos para exportar.");
      return;
    }
    const header = ["Nombre", "Fecha inicio", "Monto acumulado", "Es meta", "Monto meta"];
    const rows = accounts.map((a) => [
      a.name,
      a.startDate || "",
      String(a.amount),
      a.isGoal ? "Sí" : "No",
      a.isGoal && a.goalTarget ? String(a.goalTarget) : "",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chanchitos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetNewForm = () => {
    setNewName("");
    setNewStartDate(new Date().toISOString().split("T")[0]);
    setNewIsGoal(false);
    setNewGoalTarget("");
  };

  const handleEditAccount = (acc: SavingsAccount) => {
    setEditAccountId(acc.id);
    setEditName(acc.name);
    setEditStartDate(acc.startDate || "");
    setEditIsGoal(Boolean(acc.isGoal));
    setEditGoalTarget(acc.isGoal && acc.goalTarget ? String(acc.goalTarget) : "");
  };

  const renderGoalFormFields = (
    isGoal: boolean,
    setIsGoal: (v: boolean) => void,
    goalTarget: string,
    setGoalTarget: (v: string) => void,
  ) => (
    <>
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-4">
        <div>
          <p className="text-sm font-black text-slate-800">Es una meta</p>
          <p className="text-xs font-medium text-slate-500">Define un monto final para alcanzar este ahorro.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isGoal}
          onClick={() => setIsGoal(!isGoal)}
          className={cn(
            "relative h-8 w-14 shrink-0 rounded-full transition-colors",
            isGoal ? "bg-amber-500" : "bg-slate-300",
          )}
        >
          <span
            className={cn(
              "absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all",
              isGoal ? "left-7" : "left-1",
            )}
          />
        </button>
      </label>
      {isGoal && (
        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-widest text-slate-500">Monto final de la meta</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-300">{getCurrencySymbol()}</span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-2xl border-2 border-amber-100 bg-amber-50/50 py-4 pl-10 pr-4 font-black text-amber-900 outline-none transition focus:border-amber-400 focus:bg-white"
            />
          </div>
        </div>
      )}
    </>
  );

  const renderIconActions = (acc: SavingsAccount, compact = false) => (
    <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => handleEditAccount(acc)}
        title="Editar"
        className={cn(
          "cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600 transition-all hover:bg-indigo-100 hover:ring-2 hover:ring-indigo-200",
          compact ? "p-2" : "rounded-xl p-2.5",
        )}
      >
        <Settings2 size={compact ? 15 : 16} />
      </button>
      <button
        type="button"
        disabled={acc.id === "default"}
        title={
          acc.id === "default"
            ? "No se permite borrar este chanchito"
            : "Eliminar"
        }
        onClick={
          acc.id === "default"
            ? undefined
            : async () => {
                const next = accounts.filter((x) => x.id !== acc.id);
                await persistAccounts(next);
              }
        }
        className={cn(
          "rounded-lg border transition-all",
          compact ? "p-2" : "rounded-xl p-2.5",
          acc.id === "default"
            ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
            : "cursor-pointer border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:ring-2 hover:ring-rose-200",
        )}
      >
        <Trash2 size={compact ? 15 : 16} />
      </button>
    </div>
  );

  const renderFundActions = (acc: SavingsAccount) => (
    <div className="flex flex-wrap items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => {
          setAccountAction({ accountId: acc.id, type: "deposit" });
          setActionAmount("");
        }}
        className="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-emerald-700 transition-colors hover:bg-emerald-100"
      >
        Aportar
      </button>
      <button
        type="button"
        onClick={() => {
          setAccountAction({ accountId: acc.id, type: "withdraw" });
          setActionAmount("");
        }}
        className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-rose-700 transition-colors hover:bg-rose-100"
      >
        Retirar
      </button>
    </div>
  );

  return (
    <div className="w-full space-y-8 pb-20">
      <MobileFloatingNotice open={notice?.type === "success"} message={notice?.text ?? "Ya está registrado correctamente."} />
      <header className="relative flex flex-col gap-4 overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white p-5 shadow-sm lg:flex-row lg:flex-nowrap lg:items-center lg:gap-4 lg:p-6 xl:p-7">
        <div className="relative z-10 flex min-w-0 shrink-0 items-center gap-4 md:gap-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-lg shadow-amber-100 md:h-14 md:w-14 md:rounded-[1.25rem]">
            <PiggyBank size={26} />
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-800 md:text-2xl lg:whitespace-nowrap">
            Chanchito de los ahorros
          </h1>
        </div>

        <div className="relative z-10 flex shrink-0 flex-wrap gap-2 lg:ml-2">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/90 px-2.5 py-2 sm:min-w-[10rem] md:px-3 md:py-2.5">
            <p className="text-[8px] font-black uppercase tracking-[0.12em] text-indigo-600/80 md:text-[9px]">
              Total sin asignar
            </p>
            <p className="mt-0.5 truncate text-sm font-black tabular-nums text-indigo-700 md:text-base">
              {formatCurrency(unassignedSavings)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-2.5 py-2 sm:min-w-[10rem] md:px-3 md:py-2.5">
            <p className="text-[8px] font-black uppercase tracking-[0.12em] text-slate-400 md:text-[9px]">Fondo Total</p>
            <p className="mt-0.5 truncate text-sm font-black tabular-nums text-emerald-600 md:text-base">
              {formatCurrency(totalSavings)}
            </p>
          </div>
          <div className="rounded-xl border border-amber-100 bg-amber-50/90 px-2.5 py-2 sm:min-w-[10rem] md:px-3 md:py-2.5">
            <p className="text-[8px] font-black uppercase tracking-[0.12em] text-amber-600/80 md:text-[9px]">Metas Total</p>
            <p className="mt-0.5 truncate text-sm font-black tabular-nums text-amber-700 md:text-base">
              {formatCurrency(goalsTotalSaved)}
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
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              resetNewForm();
              setIsAddOpen(true);
            }}
            className="rounded-2xl bg-slate-900 px-5 py-3 text-xs font-black uppercase tracking-widest text-white shadow-xl shadow-slate-200 transition-all"
          >
            Crear Chanchito
          </motion.button>
        </div>
      </header>
      {notice && (
        <div
          className={cn(
            "rounded-2xl px-4 py-3 text-sm font-semibold",
            notice.type === "success" ? "border border-emerald-200 bg-emerald-50 text-emerald-800" : "border border-rose-200 bg-rose-50 text-rose-800",
          )}
        >
          {notice.text}
        </div>
      )}

      <section className="space-y-4">
        <h2 className="px-1 text-lg font-black tracking-tight text-slate-800 md:text-xl">Chanchitos</h2>

        {viewMode === "grid" ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                role="button"
                tabIndex={0}
                onClick={() => handleEditAccount(acc)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleEditAccount(acc);
                  }
                }}
                className={cn(
                  "relative cursor-pointer overflow-hidden rounded-3xl border p-8 shadow-sm transition-all",
                  acc.isGoal
                    ? "border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-white hover:border-amber-300 hover:shadow-lg hover:shadow-amber-100/80"
                    : "border-slate-100 bg-white hover:border-indigo-200 hover:bg-indigo-50/35 hover:shadow-lg hover:shadow-indigo-100/70",
                )}
              >
                <div className="mb-6 flex items-start justify-between gap-3">
                  <div
                    className={cn(
                      "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl shadow-sm",
                      acc.isGoal ? "bg-amber-500 text-white" : "bg-emerald-50 text-emerald-600",
                    )}
                  >
                    {acc.isGoal ? <Target size={24} strokeWidth={2.5} aria-hidden /> : <PiggyBank size={24} aria-hidden />}
                  </div>
                  {renderIconActions(acc, true)}
                </div>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-bold text-slate-900">{acc.name}</h3>
                  {acc.isGoal && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-amber-700">
                      Meta
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-500">Fecha inicio: {acc.startDate || "—"}</p>
                <div className="mt-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {acc.isGoal ? "Ahorrado hacia la meta" : "Monto acumulado"}
                  </p>
                  <p className="text-2xl font-black text-slate-900">{formatCurrency(acc.amount)}</p>
                </div>
                {acc.isGoal ? (
                  acc.goalTarget && acc.goalTarget > 0 ? (
                    <SavingsGoalProgressBar acc={acc} />
                  ) : (
                    <p className="mt-3 text-xs font-semibold text-amber-700">
                      Edita este chanchito, activa «Es una meta» y define el monto final.
                    </p>
                  )
                ) : (
                  <SavingsDecorativeBar />
                )}
                <div className="mt-4">{renderFundActions(acc)}</div>
                <div
                  className={cn(
                    "pointer-events-none absolute right-0 top-0 h-24 w-24 translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl",
                    acc.isGoal ? "bg-amber-200/60" : "bg-emerald-200/60",
                  )}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80">
                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Nombre</th>
                    <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Fecha inicio
                    </th>
                    <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Monto</th>
                    <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Avance</th>
                    <th className="px-6 py-4 text-right text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acc) => (
                    <tr
                      key={acc.id}
                      onClick={() => handleEditAccount(acc)}
                      className={cn(
                        "cursor-pointer border-b border-slate-50 last:border-0 transition-colors",
                        "hover:bg-indigo-50/50 hover:shadow-[inset_3px_0_0_0_rgb(99,102,241)]",
                      )}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                              acc.isGoal ? "bg-amber-500 text-white" : "bg-emerald-50 text-emerald-600",
                            )}
                          >
                            {acc.isGoal ? <Target size={18} aria-hidden /> : <PiggyBank size={18} aria-hidden />}
                          </div>
                          <div>
                            <p className="font-black text-slate-800">{acc.name}</p>
                            {acc.isGoal ? (
                              <span className="mt-0.5 inline-flex text-[9px] font-black uppercase tracking-widest text-amber-700">
                                Meta
                              </span>
                            ) : (
                              <span className="mt-0.5 inline-flex text-[9px] font-black uppercase tracking-widest text-emerald-600">
                                Chanchito
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-sm font-bold text-slate-600">{acc.startDate || "—"}</td>
                      <td className="px-4 py-4 text-sm font-black tabular-nums text-slate-900">
                        {formatCurrency(acc.amount)}
                      </td>
                      <td className="px-4 py-4">
                        {acc.isGoal && acc.goalTarget && acc.goalTarget > 0 ? (
                          <SavingsGoalProgressBar acc={acc} compact />
                        ) : acc.isGoal ? (
                          <span className="text-xs font-medium text-amber-700">Sin monto meta</span>
                        ) : (
                          <SavingsDecorativeBar compact />
                        )}
                      </td>
                      <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {renderFundActions(acc)}
                          {renderIconActions(acc)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {accounts.length === 0 && (
              <div className="py-16 text-center text-sm font-medium text-slate-400">No hay chanchitos registrados.</div>
            )}
          </div>
        )}
      </section>

      <AnimatePresence>
        {editAccountId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditAccountId(null)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl"
            >
              <div className="p-8 pb-6">
                <div className="mb-6 flex items-start justify-between">
                  <h3 className="text-2xl font-bold tracking-tight text-slate-900">Editar Chanchito</h3>
                  <button
                    type="button"
                    onClick={() => setEditAccountId(null)}
                    className="rounded-xl p-2 text-slate-400 hover:bg-slate-50"
                  >
                    <X size={22} />
                  </button>
                </div>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-widest text-slate-500">
                      Nombre del chanchito
                    </label>
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Nombre"
                      className="w-full rounded-2xl border-2 border-slate-100 bg-slate-50 px-4 py-4 font-semibold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-widest text-slate-500">
                      Fecha de inicio
                    </label>
                    <input
                      value={editStartDate}
                      onChange={(e) => setEditStartDate(e.target.value)}
                      type="date"
                      className="w-full rounded-2xl border-2 border-slate-100 bg-slate-50 px-4 py-4 font-semibold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  {renderGoalFormFields(editIsGoal, setEditIsGoal, editGoalTarget, setEditGoalTarget)}
                  <div className="rounded-2xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-xs text-indigo-700">
                    El monto de este chanchito se modifica solo desde los botones <span className="font-black">Aportar</span> y{" "}
                    <span className="font-black">Retirar</span>.
                  </div>
                </div>
              </div>
              <div className="flex gap-3 border-t border-slate-100 bg-white p-6">
                <button
                  type="button"
                  onClick={() => setEditAccountId(null)}
                  className="flex-1 rounded-2xl bg-slate-100 py-4 text-sm font-bold text-slate-800 hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!editName.trim()) return;
                    if (editIsGoal) {
                      const t = Number(editGoalTarget);
                      if (!Number.isFinite(t) || t <= 0) {
                        window.alert("Indica un monto final mayor que cero para la meta.");
                        return;
                      }
                    }
                    const goalFields = goalFieldsFromForm(editIsGoal, editGoalTarget);
                    const next = accounts.map((x) =>
                      x.id === editAccountId
                        ? { ...x, name: editName.trim(), startDate: editStartDate, ...goalFields }
                        : x,
                    );
                    await persistAccounts(next);
                    setEditAccountId(null);
                  }}
                  className="flex-1 rounded-2xl bg-indigo-600 py-4 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  Guardar cambios
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {accountAction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAccountAction(null)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
            >
              <div className="p-8 pb-6">
                <div className="mb-6 flex items-start justify-between">
                  <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                    {accountAction.type === "deposit" ? "Aportar a cuenta" : "Retirar de cuenta"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setAccountAction(null)}
                    className="rounded-xl p-2 text-slate-400 hover:bg-slate-50"
                  >
                    <X size={22} />
                  </button>
                </div>
                <label className="mb-2 block text-xs font-bold text-slate-700">Monto</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={actionAmount}
                  onChange={(e) => {
                    setActionAmount(e.target.value);
                    setActionError(null);
                  }}
                  className="w-full rounded-2xl border-0 bg-slate-100 px-4 py-4 text-xl font-bold text-slate-800 outline-none"
                  placeholder="0.00"
                />
                <p className="mt-2 text-xs text-slate-500">
                  {accountAction.type === "deposit"
                    ? `Disponible para asignar: ${formatCurrency(unassignedSavings)}`
                    : `Disponible en subcuenta: ${formatCurrency(
                        accounts.find((x) => x.id === accountAction.accountId)?.amount ?? 0,
                      )}`}
                </p>
                {actionError && <p className="mt-2 text-xs font-medium text-rose-600">{actionError}</p>}
              </div>
              <div className="flex gap-3 border-t border-slate-100 bg-white p-6">
                <button
                  type="button"
                  onClick={() => {
                    setAccountAction(null);
                    setActionError(null);
                    setActionAmount("");
                  }}
                  className="flex-1 rounded-2xl bg-slate-100 py-4 text-sm font-bold text-slate-800 hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!actionAmount || Number(actionAmount) <= 0 || accountActionBusy}
                  onClick={async () => {
                    if (accountActionBusy) return;
                    const n = Number(actionAmount);
                    if (Number.isNaN(n) || n <= 0) return;
                    if (accountAction.type === "deposit" && money2(n) - unassignedSavings > 0.000001) {
                      setActionError("No puedes aportar más de lo que está disponible sin asignar.");
                      return;
                    }
                    const account = accounts.find((x) => x.id === accountAction.accountId);
                    const accountAmount = money2(account?.amount ?? 0);
                    if (accountAction.type === "withdraw" && money2(n) - accountAmount > 0.000001) {
                      setActionError("No puedes retirar más de lo disponible en esta subcuenta.");
                      return;
                    }
                    const next = accounts.map((x) =>
                      x.id !== accountAction.accountId
                        ? x
                        : {
                            ...x,
                            amount:
                              accountAction.type === "deposit"
                                ? money2(x.amount + n)
                                : money2(Math.max(0, x.amount - n)),
                          },
                    );
                    setNotice(null);
                    setAccountActionBusy(true);
                    const startedAt = Date.now();
                    try {
                      await persistAccounts(next);
                      setNotice({
                        type: "success",
                        text:
                          accountAction.type === "deposit"
                            ? "Aporte registrado correctamente."
                            : "Retiro registrado correctamente.",
                      });
                      setAccountAction(null);
                      setActionAmount("");
                      setActionError(null);
                      scrollPageToTop();
                    } catch (err) {
                      setNotice({ type: "error", text: (err as Error).message || "No se pudo completar el movimiento." });
                    } finally {
                      const elapsed = Date.now() - startedAt;
                      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
                      setAccountActionBusy(false);
                    }
                  }}
                  className="flex-1 rounded-2xl bg-indigo-600 py-4 text-sm font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {accountActionBusy ? "Procesando..." : "Confirmar"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {isAddOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddOpen(false)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl"
            >
              <div className="p-8 pb-6">
                <div className="mb-8 flex items-start justify-between gap-4">
                  <h3 className="text-2xl font-bold tracking-tight text-slate-900">Nuevo Chanchito</h3>
                  <button
                    type="button"
                    onClick={() => setIsAddOpen(false)}
                    className="shrink-0 rounded-xl p-2 text-slate-400 hover:bg-slate-50"
                  >
                    <X size={22} />
                  </button>
                </div>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-widest text-slate-500">
                      Nombre del chanchito
                    </label>
                    <input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Ej: Ahorros para casa"
                      className="w-full rounded-2xl border-2 border-slate-100 bg-slate-50 px-4 py-4 font-semibold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-widest text-slate-500">
                      Fecha de inicio
                    </label>
                    <input
                      value={newStartDate}
                      onChange={(e) => setNewStartDate(e.target.value)}
                      type="date"
                      className="w-full rounded-2xl border-2 border-slate-100 bg-slate-50 px-4 py-4 font-semibold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  {renderGoalFormFields(newIsGoal, setNewIsGoal, newGoalTarget, setNewGoalTarget)}
                  <div className="rounded-2xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-xs text-indigo-700">
                    Los chanchitos nuevos inician con monto <span className="font-black">0</span>.
                  </div>
                </div>
              </div>
              <div className="flex gap-3 border-t border-slate-100 bg-white p-6">
                <button
                  type="button"
                  disabled={createBusy}
                  onClick={() => {
                    setIsAddOpen(false);
                    resetNewForm();
                  }}
                  className="flex-1 rounded-2xl bg-slate-100 py-4 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={createBusy}
                  onClick={async () => {
                    if (createBusy) return;
                    if (!newName.trim()) return;
                    if (newIsGoal) {
                      const t = Number(newGoalTarget);
                      if (!Number.isFinite(t) || t <= 0) {
                        window.alert("Indica un monto final mayor que cero para la meta.");
                        return;
                      }
                    }
                    const goalFields = goalFieldsFromForm(newIsGoal, newGoalTarget);
                    const next = [
                      ...accounts,
                      {
                        id: crypto.randomUUID(),
                        name: newName.trim(),
                        startDate: newStartDate || new Date().toISOString().split("T")[0],
                        amount: 0,
                        ...goalFields,
                      },
                    ];
                    setNotice(null);
                    setCreateBusy(true);
                    const startedAt = Date.now();
                    try {
                      await persistAccounts(next);
                      setNotice({ type: "success", text: "Chanchito creado correctamente." });
                      resetNewForm();
                      setIsAddOpen(false);
                      scrollPageToTop();
                    } catch (err) {
                      setNotice({ type: "error", text: (err as Error).message || "No se pudo crear la cuenta." });
                    } finally {
                      const elapsed = Date.now() - startedAt;
                      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
                      setCreateBusy(false);
                    }
                  }}
                  className="flex flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-4 text-sm font-bold text-white shadow-md shadow-indigo-200 transition-colors hover:bg-indigo-700"
                >
                  <Check size={18} />
                  {createBusy ? "Creando..." : "Crear Chanchito"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SavingsReview;
