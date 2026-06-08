import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn, getCurrencySymbol } from "../lib/utils";
import { ShoppingBag, BrainCircuit, AlertTriangle, Check, Sparkles, ChevronUp, ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { Bucket, SavingsAccount } from "../types/finance";
import {
  DEFAULT_BOX_ID,
  getBudgetBoxName,
  getBudgetBoxes,
  isPiggyBankBox,
  normalizeBucketId,
} from "../lib/budgetBoxes";

const money2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const Simulator: React.FC = () => {
  const navigate = useNavigate();
  const { goals, transactions, user } = useFinanceStore();
  const [itemName, setItemName] = useState("");
  const [price, setPrice] = useState<number | string>("");
  const [sourceId, setSourceId] = useState<string>(DEFAULT_BOX_ID);
  const [selectedSavingsAccountId, setSelectedSavingsAccountId] = useState<string>("");
  const [installmentMonths, setInstallmentMonths] = useState<number>(6);
  const [installmentTotalInput, setInstallmentTotalInput] = useState<number | string>("");
  const [showInstallments, setShowInstallments] = useState(false);

  const budgetBoxes = useMemo(() => getBudgetBoxes(user), [user]);
  const boxLabel = (boxId: Bucket) => getBudgetBoxName(user, boxId);

  const selectedPrice = Number(price) || 0;
  const safeInstallmentMonths = Math.max(1, Math.floor(installmentMonths || 1));

  const bucketBalances = useMemo(() => {
    const balances: Record<string, number> = Object.fromEntries(budgetBoxes.map((box) => [box.id, 0]));
    for (const t of transactions) {
      const from = normalizeBucketId(t.bucket);
      const to = t.toBucket ? normalizeBucketId(t.toBucket) : null;
      if (!(from in balances)) balances[from] = 0;
      if (t.type === "income") balances[from] += t.amount;
      else if (t.type === "expense") balances[from] -= t.amount;
      else if (t.type === "transfer" && to) {
        if (!(to in balances)) balances[to] = 0;
        balances[from] -= t.amount;
        balances[to] += t.amount;
      }
    }
    return balances;
  }, [budgetBoxes, transactions]);

  const savingsAccounts = useMemo<SavingsAccount[]>(() => {
    if (user?.preferences?.savingsAccounts?.length) return user.preferences.savingsAccounts;
    return [{ id: "default", name: "Ahorros", startDate: new Date().toISOString().split("T")[0], amount: 0 }];
  }, [user?.preferences?.savingsAccounts]);

  const goalIds = useMemo(() => new Set(goals.map((g) => g.id)), [goals]);

  useEffect(() => {
    if (!budgetBoxes.length) return;
    setSourceId((prev) => {
      if (goalIds.has(prev)) return prev;
      if (budgetBoxes.some((box) => box.id === prev)) return prev;
      return budgetBoxes.find((box) => box.id === DEFAULT_BOX_ID)?.id ?? budgetBoxes[0].id;
    });
  }, [budgetBoxes, goalIds]);

  useEffect(() => {
    if (!isPiggyBankBox(sourceId)) return;
    if (savingsAccounts.length <= 1) return;
    setSelectedSavingsAccountId((prev) =>
      savingsAccounts.some((a) => a.id === prev) ? prev : savingsAccounts[0].id,
    );
  }, [sourceId, savingsAccounts]);

  const analysis = useMemo(() => {
    if (selectedPrice <= 0) return null;

    let sourceName = "Origen";
    let currentAvailable = 0;
    let remainingAfter = 0;

    if (goalIds.has(sourceId)) {
      const goal = goals.find((g) => g.id === sourceId);
      if (goal) {
        sourceName = `Meta: ${goal.title}`;
        currentAvailable = goal.current;
        remainingAfter = goal.current - selectedPrice;
      }
    } else if (isPiggyBankBox(sourceId)) {
      if (savingsAccounts.length > 1) {
        const acc = savingsAccounts.find((a) => a.id === selectedSavingsAccountId) ?? savingsAccounts[0];
        sourceName = `${boxLabel(sourceId)}: ${acc.name}`;
        currentAvailable = money2(Math.max(0, acc.amount));
      } else {
        sourceName = boxLabel(sourceId);
        currentAvailable = money2(Math.max(0, bucketBalances[sourceId] ?? 0));
      }
      remainingAfter = currentAvailable - selectedPrice;
    } else if (budgetBoxes.some((box) => box.id === sourceId)) {
      sourceName = boxLabel(sourceId);
      currentAvailable = money2(Math.max(0, bucketBalances[sourceId] ?? 0));
      remainingAfter = currentAvailable - selectedPrice;
    }

    const impactPercent = currentAvailable <= 0 ? (selectedPrice > 0 ? 999 : 0) : (selectedPrice / currentAvailable) * 100;
    const impactLevel =
      selectedPrice > currentAvailable
        ? "Imposible"
        : impactPercent > 80
          ? "Crítico"
          : impactPercent > 50
            ? "Alto"
            : impactPercent > 25
              ? "Medio"
              : "Bajo";

    return { impactPercent, impactLevel, sourceName, remainingAfter, currentAvailable };
  }, [
    selectedPrice,
    sourceId,
    goals,
    goalIds,
    bucketBalances,
    savingsAccounts,
    selectedSavingsAccountId,
    budgetBoxes,
    user,
  ]);

  const installment = useMemo(() => {
    if (selectedPrice <= 0) return null;
    const requestedTotal = Number(installmentTotalInput);
    const total = Math.max(selectedPrice, Number.isFinite(requestedTotal) && requestedTotal > 0 ? requestedTotal : selectedPrice);
    const monthly = total / safeInstallmentMonths;
    const monthlyBase = Math.floor(monthly * 100) / 100;
    const monthlyLast = Number((total - monthlyBase * (safeInstallmentMonths - 1)).toFixed(2));
    const schedule = Array.from({ length: safeInstallmentMonths }, (_, idx) => ({
      month: idx + 1,
      amount: idx === safeInstallmentMonths - 1 ? monthlyLast : monthlyBase,
    }));
    return {
      total,
      monthly,
      extra: total - selectedPrice,
      schedule,
    };
  }, [selectedPrice, installmentTotalInput, safeInstallmentMonths]);

  const handleConfirmPlan = () => {
    if (!analysis) return;
    const isGoal = goalIds.has(sourceId);
    const txBucket: Bucket = isGoal ? DEFAULT_BOX_ID : sourceId;
    let description = itemName.trim() || "Compra simulada";
    if (
      isPiggyBankBox(sourceId) &&
      savingsAccounts.length > 1 &&
      selectedSavingsAccountId &&
      savingsAccounts.some((a) => a.id === selectedSavingsAccountId)
    ) {
      const sn = savingsAccounts.find((a) => a.id === selectedSavingsAccountId)?.name;
      if (sn) description += ` (desde ${sn})`;
    }
    navigate("/expenses", {
      state: {
        expensePrefill: {
          bucket: txBucket,
          amount: selectedPrice,
          description,
          isFixed: safeInstallmentMonths > 1,
          installmentMonths: safeInstallmentMonths,
          installmentTotal: installment?.total ?? selectedPrice,
        },
      },
    });
  };

  return (
    <div className="w-full space-y-8 pb-20">
      <header className="relative flex flex-col gap-6 overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white p-8 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="relative z-10 flex items-center gap-6">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[1.5rem] bg-indigo-600 text-white shadow-xl shadow-indigo-100">
            <BrainCircuit size={32} />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-slate-800">Simulador «What-if»</h1>
          </div>
        </div>
        <div className="relative z-10 hidden items-center gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/80 px-5 py-3 lg:flex">
          <Sparkles size={16} className="text-indigo-600" />
          <p className="text-[10px] font-black uppercase tracking-widest text-indigo-700">Compra consciente</p>
        </div>
        <div className="pointer-events-none absolute right-0 top-0 h-56 w-56 translate-x-1/3 -translate-y-1/2 rounded-full bg-indigo-50 blur-3xl" />
      </header>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-10 rounded-[2.5rem] border border-slate-100 bg-white p-8 shadow-sm md:p-10"
        >
          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50">
                <ShoppingBag size={14} className="text-indigo-600" />
              </div>
              <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">Tu compra</h2>
            </div>
            <div className="space-y-2">
              <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                ¿En qué estás pensando?
              </label>
              <div className="relative">
                <ShoppingBag className="pointer-events-none absolute left-6 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-300" />
                <input
                  type="text"
                  placeholder="Ej: Smart TV 55', Viaje a Cusco..."
                  className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 py-5 pl-14 pr-6 text-lg font-bold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50">
                <span className="text-xs font-black text-emerald-600">{getCurrencySymbol()}</span>
              </div>
              <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">Cifra</h2>
            </div>
            <div className="space-y-2">
              <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                Precio estimado
              </label>
              <div className="relative">
                <span className="absolute left-6 top-1/2 -translate-y-1/2 text-xl font-black text-slate-300">
                  {getCurrencySymbol()}
                </span>
                <input
                  type="number"
                  placeholder="0.00"
                  className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 py-6 pl-12 pr-6 text-3xl font-black text-slate-900 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-50">
                <BrainCircuit size={14} className="text-amber-600" />
              </div>
              <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">Origen del dinero</h2>
            </div>
            <div className="space-y-2">
              <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                ¿De dónde saldría?
              </label>
              <select
                className="w-full cursor-pointer rounded-2xl border-2 border-slate-50 bg-slate-50 p-5 text-sm font-bold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
              >
                <optgroup label="Cajas de categorías">
                  {budgetBoxes.map((box) => (
                    <option key={box.id} value={box.id}>
                      {box.name} — disponible: {formatCurrency(money2(Math.max(0, bucketBalances[box.id] ?? 0)))}
                    </option>
                  ))}
                </optgroup>
                {goals.length > 0 ? (
                  <optgroup label="Mis metas">
                    {goals.map((goal) => (
                      <option key={goal.id} value={goal.id}>
                        Meta: {goal.title} ({formatCurrency(goal.current)})
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </div>
            {isPiggyBankBox(sourceId) && savingsAccounts.length > 1 && (
              <div className="space-y-2 pt-4">
                <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                  ¿De qué chanchito?
                </label>
                <select
                  className="w-full cursor-pointer rounded-2xl border-2 border-slate-50 bg-slate-50 p-5 text-sm font-bold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                  value={selectedSavingsAccountId || savingsAccounts[0]?.id || ""}
                  onChange={(e) => setSelectedSavingsAccountId(e.target.value)}
                >
                  {savingsAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} — {formatCurrency(money2(Math.max(0, acc.amount)))}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>
        </motion.div>

        <div className="flex min-h-[320px] flex-col justify-center lg:min-h-[480px]">
          <AnimatePresence mode="wait">
            {analysis ? (
              <motion.div
                key="analysis"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="space-y-6 rounded-[2.5rem] border border-slate-100 bg-white p-8 shadow-xl md:p-10"
              >
                <div className="mb-2 flex items-center gap-3 text-slate-900">
                  <BrainCircuit size={24} className="text-indigo-600" />
                  <h3 className="text-lg font-black tracking-tight">Impacto en presupuesto</h3>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Nivel de riesgo
                  </span>
                  <span
                    className={cn(
                      "rounded-lg px-3 py-1 text-[10px] font-black uppercase",
                      analysis.impactLevel === "Crítico"
                        ? "bg-rose-100 text-rose-600"
                        : analysis.impactLevel === "Imposible"
                          ? "bg-red-600 text-white"
                          : analysis.impactLevel === "Alto"
                            ? "bg-amber-100 text-amber-600"
                            : analysis.impactLevel === "Medio"
                              ? "bg-orange-100 text-orange-600"
                              : "bg-emerald-100 text-emerald-600",
                    )}
                  >
                    {analysis.impactLevel}
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between text-xs font-black uppercase tracking-tight text-slate-500">
                    <span>Impacto sobre la cantidad actual</span>
                    <span className="text-rose-500">-{analysis.impactPercent.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-rose-500"
                      style={{ width: `${Math.min(analysis.impactPercent, 100)}%` }}
                    />
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-6 text-white">
                  <div className="relative z-10">
                    <p className="mb-1 text-[10px] font-black uppercase opacity-60">
                      Si compras {itemName || "esto"}:
                    </p>
                    <p className="text-sm font-medium italic leading-relaxed text-indigo-100">
                      &quot;Tu balance en{" "}
                      <span className="font-black text-indigo-300 not-italic">{analysis.sourceName}</span> bajaría a{" "}
                      <span className="font-black text-white underline not-italic">
                        {formatCurrency(analysis.remainingAfter)}
                      </span>
                      .&quot;
                    </p>
                  </div>
                  <div className="absolute right-0 top-0 h-24 w-24 translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500 opacity-20 blur-3xl" />
                </div>

                {installment && (
                  <div className="space-y-4 rounded-2xl border border-slate-100 bg-slate-50 p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Pago en cuotas</p>
                      <button
                        type="button"
                        onClick={() => setShowInstallments((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-500 transition hover:bg-slate-200"
                        title={showInstallments ? "Minimizar cuotas" : "Maximizar cuotas"}
                      >
                        {showInstallments ? (
                          <>
                            Minimizar <ChevronUp size={14} />
                          </>
                        ) : (
                          <>
                            Maximizar <ChevronDown size={14} />
                          </>
                        )}
                      </button>
                    </div>
                    {showInstallments ? (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Meses</label>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              value={safeInstallmentMonths}
                              onChange={(e) => setInstallmentMonths(Number(e.target.value) || 1)}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                              Monto final
                            </label>
                            <input
                              type="number"
                              min={selectedPrice || 0}
                              step={0.01}
                              value={installmentTotalInput}
                              onChange={(e) => setInstallmentTotalInput(e.target.value)}
                              placeholder={selectedPrice > 0 ? String(selectedPrice) : "0.00"}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500"
                            />
                          </div>
                        </div>
                        <div className="space-y-1 text-sm font-semibold text-slate-700">
                          <p>
                            Monto final: <span className="font-black">{formatCurrency(installment.total)}</span>
                          </p>
                          <p>
                            Pago mensual ({safeInstallmentMonths} meses):{" "}
                            <span className="font-black">{formatCurrency(installment.monthly)}</span>
                          </p>
                          <p>
                            Costo extra total:{" "}
                            <span className="font-black text-rose-600">{formatCurrency(installment.extra)}</span>
                          </p>
                        </div>
                        <div className="max-h-44 space-y-1 overflow-auto rounded-xl bg-white p-3 ring-1 ring-slate-100">
                          {installment.schedule.map((row) => (
                            <div
                              key={row.month}
                              className="flex items-center justify-between text-xs font-semibold text-slate-700"
                            >
                              <span>Mes {row.month}</span>
                              <span className="font-black">{formatCurrency(row.amount)}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-100">
                        Cuotas ocultas. Pulsa <span className="font-black">Maximizar</span> para ver el detalle.
                      </div>
                    )}
                  </div>
                )}

                {analysis.remainingAfter < 0 && (
                  <div className="flex items-start gap-3 rounded-2xl bg-rose-50 p-4 text-rose-700">
                    <AlertTriangle size={20} className="shrink-0" />
                    <p className="text-xs font-medium">
                      No tienes suficiente saldo disponible en {analysis.sourceName}. Esto causaría un sobregiro.
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-3 pt-2">
                  <button
                    type="button"
                    disabled={analysis.remainingAfter < 0}
                    onClick={handleConfirmPlan}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-4 text-sm font-black text-white shadow-lg shadow-indigo-100 transition-all hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Check size={18} />
                    Confirmar plan de compra
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="rounded-[2.5rem] border border-dashed border-slate-200 bg-slate-50/50 px-8 py-20 text-center"
              >
                <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white text-slate-300 shadow-inner">
                  <BrainCircuit size={40} />
                </div>
                <h3 className="text-xl font-black text-slate-500">Ingresa un monto para analizar</h3>
                <p className="mt-2 text-sm font-medium text-slate-400">
                  Calcularemos el impacto en tus cajas, metas y presupuesto mensual.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default Simulator;
