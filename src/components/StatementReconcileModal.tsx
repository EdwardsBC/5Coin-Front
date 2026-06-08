import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { FileUp, Loader2, Trash2, X, CheckCircle2, AlertTriangle } from "lucide-react";
import { reconcileStatementApi } from "../api/financeApi";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn } from "../lib/utils";
import type { StatementReconcileMatch, StatementReconcileResult, StatementReconcileTx } from "../types/statement";
import { ConfirmDialog } from "./ConfirmDialog";

const MONTH_LABELS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

type Props = {
  open: boolean;
  onClose: () => void;
  defaultYear: number;
  defaultMonth: number;
};

type ResultTab = "coincidencias" | "solo-5coin" | "solo-banco";

function TxChip({ tx, side }: { tx: StatementReconcileTx; side: "system" | "statement" }) {
  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-2",
        side === "system" ? "border-indigo-100 bg-indigo-50/60" : "border-amber-100 bg-amber-50/60",
      )}
    >
      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
        {side === "system" ? "5Coin" : "Estado de cuenta"}
      </p>
      <p className="mt-0.5 text-sm font-bold text-slate-800">{tx.description}</p>
      <p className="text-[11px] text-slate-500">{tx.date}</p>
      <p className="mt-1 text-sm font-black tabular-nums text-slate-900">{formatCurrency(tx.amount)}</p>
    </div>
  );
}

export function StatementReconcileModal({ open, onClose, defaultYear, defaultMonth }: Props) {
  const { accessToken, deleteTransaction } = useFinanceStore();
  const [bank, setBank] = useState("bcp");
  const [year, setYear] = useState(defaultYear);
  const [month, setMonth] = useState(defaultMonth);
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StatementReconcileResult | null>(null);
  const [acceptedMatchIds, setAcceptedMatchIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<StatementReconcileTx | null>(null);
  const [resultTab, setResultTab] = useState<ResultTab>("coincidencias");

  useEffect(() => {
    if (!open) return;
    setYear(defaultYear);
    setMonth(defaultMonth);
  }, [open, defaultYear, defaultMonth]);

  const reset = () => {
    setFile(null);
    setPassword("");
    setShowPassword(false);
    setLoading(false);
    setError(null);
    setResult(null);
    setAcceptedMatchIds(new Set());
    setDeleteTarget(null);
    setResultTab("coincidencias");
  };

  const handleClose = () => {
    if (loading) return;
    reset();
    onClose();
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !file) {
      setError("Selecciona un archivo PDF.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await reconcileStatementApi(accessToken, {
        file,
        bank,
        year,
        month,
        password: showPassword ? password : undefined,
      });
      setResult(data);
      setAcceptedMatchIds(new Set(data.matches.map((m) => m.id)));
      setResultTab("coincidencias");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "No se pudo analizar el estado de cuenta.";
      if (/contraseña|protegido|password/i.test(msg)) {
        setShowPassword(true);
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const activeMatches = useMemo(() => {
    if (!result) return [];
    return result.matches.filter((m) => acceptedMatchIds.has(m.id));
  }, [result, acceptedMatchIds]);

  const observations = useMemo(() => {
    if (!result) return { system: [] as StatementReconcileTx[], statement: [] as StatementReconcileTx[] };
    const rejected = result.matches.filter((m) => !acceptedMatchIds.has(m.id));
    const system = [
      ...result.systemOnly,
      ...rejected.map((m) => m.system),
    ];
    const statement = [
      ...result.statementOnly,
      ...rejected.map((m) => m.statement),
    ];
    return { system, statement };
  }, [result, acceptedMatchIds]);

  const toggleMatch = (matchId: string) => {
    setAcceptedMatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(matchId)) next.delete(matchId);
      else next.add(matchId);
      return next;
    });
  };

  const handleDeleteSystemTx = async () => {
    if (!deleteTarget) return;
    await deleteTransaction(deleteTarget.id);
    if (result) {
      setResult({
        ...result,
        systemOnly: result.systemOnly.filter((t) => t.id !== deleteTarget.id),
        matches: result.matches.filter((m) => m.system.id !== deleteTarget.id),
      });
      setAcceptedMatchIds((prev) => {
        const next = new Set(prev);
        for (const m of result.matches) {
          if (m.system.id === deleteTarget.id) next.delete(m.id);
        }
        return next;
      });
    }
    setDeleteTarget(null);
  };

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => y - i);
  }, []);

  return (
    <>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onMouseDown={handleClose}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 md:px-8">
                <div>
                  <h2 className="text-xl font-black tracking-tight text-slate-800 md:text-2xl">
                    {result ? "Conciliación" : "Cargar estado de cuenta"}
                  </h2>
                  <p className="text-xs font-medium text-slate-400">
                    {result
                      ? `${MONTH_LABELS[result.month - 1]} ${result.year} · BCP`
                      : "Compara tu banco con los movimientos de 5Coin por monto"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={loading}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
                >
                  <X size={22} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-5 md:px-8 md:py-6">
                {!result ? (
                  <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-2">
                        <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                          Banco
                        </label>
                        <select
                          value={bank}
                          onChange={(e) => setBank(e.target.value)}
                          className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                        >
                          <option value="bcp">BCP</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                          Año
                        </label>
                        <select
                          value={year}
                          onChange={(e) => setYear(Number(e.target.value))}
                          className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                        >
                          {yearOptions.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                          Mes
                        </label>
                        <select
                          value={month}
                          onChange={(e) => setMonth(Number(e.target.value))}
                          className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                        >
                          {MONTH_LABELS.map((label, i) => (
                            <option key={label} value={i + 1}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Archivo PDF
                      </label>
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-8 transition hover:border-indigo-300 hover:bg-indigo-50/40">
                        <FileUp size={28} className="text-indigo-500" />
                        <span className="text-sm font-bold text-slate-700">
                          {file ? file.name : "Seleccionar estado de cuenta"}
                        </span>
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          className="sr-only"
                          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                        />
                      </label>
                    </div>

                    {(showPassword || password) && (
                      <div className="space-y-2">
                        <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                          Contraseña del PDF (documento de identidad)
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Ej: 70284412"
                          className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                        />
                      </div>
                    )}

                    {error ? (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                        {error}
                      </p>
                    ) : null}

                    <button
                      type="submit"
                      disabled={loading || !file}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-xs font-black uppercase tracking-widest text-white disabled:opacity-50"
                    >
                      {loading ? <Loader2 size={16} className="animate-spin" /> : null}
                      Analizar y conciliar
                    </button>
                  </form>
                ) : (
                  <div className="space-y-5">
                    <section className="space-y-4">
                      <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Resumen</h3>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {[
                          { label: "En banco", value: String(result.statementCount), color: "text-amber-700" },
                          { label: "En 5Coin", value: String(result.systemCount), color: "text-indigo-700" },
                          { label: "Coincidencias", value: String(activeMatches.length), color: "text-emerald-700" },
                          {
                            label: "Observaciones",
                            value: String(observations.system.length + observations.statement.length),
                            color: "text-rose-700",
                          },
                        ].map((card) => (
                          <div key={card.label} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{card.label}</p>
                            <p className={cn("text-lg font-black", card.color)}>{card.value}</p>
                          </div>
                        ))}
                      </div>
                      <p className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                        La conciliación empareja movimientos por <strong>monto</strong> (no por descripción).
                        Usa las pestañas de abajo para validar coincidencias y observaciones.
                      </p>
                    </section>

                    <div className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50 p-1">
                      {(
                        [
                          { id: "coincidencias" as const, label: "Coincidencias", count: result.matches.length },
                          { id: "solo-5coin" as const, label: "Solo 5Coin", count: observations.system.length },
                          { id: "solo-banco" as const, label: "Solo banco", count: observations.statement.length },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setResultTab(tab.id)}
                          className={cn(
                            "flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2.5 text-[10px] font-black uppercase tracking-widest transition-all",
                            resultTab === tab.id
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-400 hover:text-slate-600",
                          )}
                        >
                          {tab.id === "coincidencias" ? <CheckCircle2 size={12} aria-hidden /> : null}
                          {tab.id === "solo-5coin" || tab.id === "solo-banco" ? (
                            <AlertTriangle size={12} aria-hidden />
                          ) : null}
                          <span>{tab.label}</span>
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-0.5 text-[9px] tabular-nums",
                              resultTab === tab.id ? "bg-slate-100 text-slate-700" : "bg-slate-200/80 text-slate-500",
                            )}
                          >
                            {tab.count}
                          </span>
                        </button>
                      ))}
                    </div>

                    {resultTab === "coincidencias" && (
                      <section className="animate-in fade-in space-y-3 duration-200">
                        {result.matches.length === 0 ? (
                          <p className="py-8 text-center text-sm text-slate-500">
                            No hay coincidencias automáticas en este periodo.
                          </p>
                        ) : (
                          <ul className="space-y-3">
                            {result.matches.map((match: StatementReconcileMatch) => {
                              const accepted = acceptedMatchIds.has(match.id);
                              return (
                                <li
                                  key={match.id}
                                  className={cn(
                                    "rounded-2xl border p-3 transition",
                                    accepted ? "border-emerald-200 bg-emerald-50/30" : "border-slate-200 bg-white",
                                  )}
                                >
                                  <label className="flex cursor-pointer items-start gap-3">
                                    <input
                                      type="checkbox"
                                      checked={accepted}
                                      onChange={() => toggleMatch(match.id)}
                                      className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                                    />
                                    <div className="min-w-0 flex-1 space-y-2">
                                      <p className="text-xs font-black tabular-nums text-emerald-700">
                                        {formatCurrency(match.amount)}
                                      </p>
                                      <div className="grid gap-2 sm:grid-cols-2">
                                        <TxChip tx={match.system} side="system" />
                                        <TxChip tx={match.statement} side="statement" />
                                      </div>
                                    </div>
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        <p className="text-[11px] text-slate-400">
                          Desmarca una coincidencia si no corresponde; pasará a las pestañas de observaciones.
                        </p>
                      </section>
                    )}

                    {resultTab === "solo-5coin" && (
                      <section className="animate-in fade-in space-y-3 duration-200">
                        <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600">
                          Movimientos en 5Coin sin par en el banco
                        </p>
                        {observations.system.length === 0 ? (
                          <p className="py-8 text-center text-sm text-slate-500">Ninguna observación en 5Coin.</p>
                        ) : (
                          <ul className="space-y-2">
                            {observations.system.map((tx) => (
                              <li
                                key={`sys-${tx.id}`}
                                className="flex items-start justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-bold text-slate-800">{tx.description}</p>
                                  <p className="text-[11px] text-slate-500">
                                    {tx.date} · {formatCurrency(tx.amount)}
                                    {tx.category ? ` · ${tx.category}` : ""}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  title="Eliminar de 5Coin"
                                  onClick={() => setDeleteTarget(tx)}
                                  className="shrink-0 rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    )}

                    {resultTab === "solo-banco" && (
                      <section className="animate-in fade-in space-y-3 duration-200">
                        <p className="text-[10px] font-black uppercase tracking-widest text-amber-600">
                          Movimientos en el banco no registrados en 5Coin
                        </p>
                        {observations.statement.length === 0 ? (
                          <p className="py-8 text-center text-sm text-slate-500">Ninguna observación en el banco.</p>
                        ) : (
                          <ul className="space-y-2">
                            {observations.statement.map((tx) => (
                              <li
                                key={`stmt-${tx.id}`}
                                className="rounded-xl border border-amber-100 bg-amber-50/50 p-3"
                              >
                                <p className="truncate text-sm font-bold text-slate-800">{tx.description}</p>
                                <p className="text-[11px] text-slate-500">
                                  {tx.date} · {formatCurrency(tx.amount)}
                                </p>
                                <p className="mt-1 text-[10px] font-semibold text-amber-700">No registrado en 5Coin</p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        setError(null);
                        setAcceptedMatchIds(new Set());
                        setResultTab("coincidencias");
                      }}
                      className="w-full rounded-2xl border border-slate-200 py-3 text-xs font-black uppercase tracking-widest text-slate-600 hover:bg-slate-50"
                    >
                      Cargar otro estado de cuenta
                    </button>
                  </div>
                )}
              </div>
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
            ? `¿Eliminar "${deleteTarget.description}" (${formatCurrency(deleteTarget.amount)}) de 5Coin?`
            : ""
        }
        confirmLabel="Eliminar"
        onConfirm={handleDeleteSystemTx}
      />
    </>
  );
}
