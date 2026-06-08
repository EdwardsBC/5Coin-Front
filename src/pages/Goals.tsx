import React, { useState } from "react";
import { useFinanceStore } from "../store/useFinanceStore";
import { formatCurrency, cn, getCurrencySymbol } from "../lib/utils";
import {
  Target,
  Plus,
  Trophy,
  Star,
  TrendingUp,
  Zap,
  X,
  Check,
  Calendar,
  Pencil,
  Trash2,
  MinusCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import MobileFloatingNotice from "../components/MobileFloatingNotice";
import { getBudgetBoxes } from "../lib/budgetBoxes";

const MIN_ACTION_LOADING_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const scrollPageToTop = () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
};

const Goals: React.FC = () => {
  const { goals, addGoal, patchGoal, deleteGoal, updateGoal, withdrawGoal, user } = useFinanceStore();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [goalDeleteId, setGoalDeleteId] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [goalActionBusy, setGoalActionBusy] = useState<{ id: string; type: "deposit" | "withdraw" } | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);


  const resetForm = () => {
    setTitle("");
    setTarget("");
    setDeadline("");
    setEditingGoalId(null);
  };

  const openCreate = () => {
    resetForm();
    setEditingGoalId(null);
    setIsModalOpen(true);
  };

  const openEdit = (goal: (typeof goals)[0]) => {
    setEditingGoalId(goal.id);
    setTitle(goal.title);
    setTarget(String(goal.target));
    setDeadline(goal.deadline || "");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formBusy) return;
    if (!title || !target) return;

    const tNum = Number(target);
    setNotice(null);
    setFormBusy(true);
    const startedAt = Date.now();
    try {
      if (editingGoalId) {
        await patchGoal(editingGoalId, {
          title,
          target: tNum,
          deadline,
          category: "savings",
        });
        setNotice({ type: "success", text: "Meta actualizada correctamente." });
      } else {
        await addGoal({
          title,
          target: tNum,
          current: 0,
          deadline,
          category: "savings",
        });
        setNotice({ type: "success", text: "Meta creada correctamente." });
      }
      closeModal();
      scrollPageToTop();
    } catch (err) {
      setNotice({ type: "error", text: (err as Error).message || "No se pudo guardar la meta." });
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
      setFormBusy(false);
    }
  };

  const goalPendingDelete = goalDeleteId ? goals.find((g) => g.id === goalDeleteId) : undefined;

  return (
    <div className="w-full space-y-8 pb-20">
      <MobileFloatingNotice open={notice?.type === "success"} message={notice?.text ?? "Ya está registrado correctamente."} />
      <header className="flex flex-col items-start justify-between gap-6 rounded-[2.5rem] border border-slate-100 bg-white p-8 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-6">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[1.5rem] bg-emerald-600 text-white shadow-xl shadow-emerald-100">
            <Target size={32} />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-slate-800">Mis metas</h1>
          </div>
        </div>
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => openCreate()}
          className="flex shrink-0 items-center gap-2 rounded-2xl bg-violet-600 px-8 py-4 text-xs font-black uppercase tracking-widest text-white shadow-lg shadow-violet-200 transition-all hover:bg-violet-700"
        >
          <Plus size={18} />
          Nueva Meta
        </motion.button>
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

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
        {goals.map((goal, i) => {
          const progress = goal.target > 0 ? (goal.current / goal.target) * 100 : 0;
          const pct = Math.min(progress, 100);
          return (
            <motion.div
              key={goal.id}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.06 }}
              className="relative overflow-hidden rounded-3xl border border-slate-100 bg-white p-8 shadow-sm"
            >
              <div className="mb-6 flex items-start justify-between gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Target size={24} />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(goal)}
                    className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                    aria-label="Editar meta"
                  >
                    <Pencil size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setGoalDeleteId(goal.id)}
                    className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                    aria-label="Eliminar meta"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>

              <h3 className="mb-1 text-xl font-bold text-slate-900">{goal.title}</h3>
              <p className="mb-6 text-sm text-slate-500">Límite: {goal.deadline || "—"}</p>

              <div className="mb-4 flex justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Ahorrado</p>
                  <p className="text-xl font-black text-slate-900">{formatCurrency(goal.current)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Meta</p>
                  <p className="text-xl font-black text-slate-900">{formatCurrency(goal.target)}</p>
                </div>
              </div>

              <div className="mb-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  className={cn(
                    "h-full rounded-full transition-all duration-700",
                    progress >= 100 ? "bg-amber-500" : "bg-emerald-500",
                  )}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="text-slate-400">{pct.toFixed(0)}% Completado</span>
                <div className="flex items-center gap-2">
                  {progress >= 100 && (
                    <span className="flex items-center gap-1 text-amber-600">
                      <Trophy size={14} />
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={goalActionBusy?.id === goal.id}
                    onClick={() => {
                      const raw = window.prompt("¿Cuánto quieres aportar a esta meta?");
                      if (!raw) return;
                      const amount = Number(raw);
                      if (Number.isNaN(amount) || amount <= 0) return;
                      setNotice(null);
                      setGoalActionBusy({ id: goal.id, type: "deposit" });
                      const startedAt = Date.now();
                      void updateGoal(goal.id, amount)
                        .then(async () => {
                          setNotice({ type: "success", text: "Aporte registrado correctamente." });
                          scrollPageToTop();
                          const elapsed = Date.now() - startedAt;
                          if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
                        })
                        .catch(async (err) => {
                          setNotice({ type: "error", text: (err as Error).message || "No se pudo registrar el aporte." });
                          const elapsed = Date.now() - startedAt;
                          if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
                        })
                        .finally(() => setGoalActionBusy(null));
                    }}
                    className="flex items-center gap-1 text-violet-600 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                  >
                    <TrendingUp size={14} />
                    {goalActionBusy?.id === goal.id && goalActionBusy.type === "deposit" ? "Aportando..." : "Aportar"}
                  </button>
                  <button
                    type="button"
                    disabled={goalActionBusy?.id === goal.id}
                    onClick={() => {
                      const raw = window.prompt("¿Cuánto quieres retirar de esta meta?");
                      if (!raw) return;
                      const amount = Number(raw);
                      if (Number.isNaN(amount) || amount <= 0) return;
                      const budgetBoxes = getBudgetBoxes(user);
                      const boxOptions = budgetBoxes.map((box) => `${box.name} (${box.id})`).join(", ");
                      const defaultBoxId = budgetBoxes[0]?.id ?? "cash";
                      const to = window.prompt(
                        `¿A qué caja enviarlo? ${boxOptions}`,
                        defaultBoxId,
                      );
                      const normalized = (to ?? "").trim().toLowerCase();
                      const selectedBox =
                        budgetBoxes.find((box) => box.id.toLowerCase() === normalized || box.name.toLowerCase() === normalized)?.id ??
                        defaultBoxId;
                      setNotice(null);
                      setGoalActionBusy({ id: goal.id, type: "withdraw" });
                      const startedAt = Date.now();
                      void withdrawGoal(goal.id, amount, selectedBox)
                        .then(async () => {
                          setNotice({ type: "success", text: "Retiro registrado correctamente." });
                          scrollPageToTop();
                          const elapsed = Date.now() - startedAt;
                          if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
                        })
                        .catch(async (err) => {
                          setNotice({ type: "error", text: (err as Error).message || "No se pudo registrar el retiro." });
                          const elapsed = Date.now() - startedAt;
                          if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
                        })
                        .finally(() => setGoalActionBusy(null));
                    }}
                    className="flex items-center gap-1 text-rose-600 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                  >
                    <MinusCircle size={14} />
                    {goalActionBusy?.id === goal.id && goalActionBusy.type === "withdraw" ? "Retirando..." : "Retirar"}
                  </button>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <section className="rounded-3xl border border-slate-100 bg-white p-8 shadow-sm">
        <h2 className="mb-6 flex items-center gap-2 text-xl font-bold text-slate-800">
          <Trophy className="text-amber-500" />
          Logros y Gamificación
        </h2>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
          {[
            { label: "Ahorrador Novato", desc: "Primera meta creada", icon: Star, unlocked: true },
            { label: "Maestro 50/30/20", desc: "Cumple la regla por 1 mes", icon: Trophy, unlocked: false },
            { label: "Cero Hormiga", desc: "Sin gastos hormiga por 1 semana", icon: Zap, unlocked: true },
            { label: "Visionario", desc: "Ahorro mayor a $10,000", icon: TrendingUp, unlocked: false },
          ].map((badge, idx) => (
            <div
              key={idx}
              className={cn(
                "flex flex-col items-center gap-3 rounded-2xl p-6 text-center transition-all",
                badge.unlocked
                  ? "border border-indigo-100 bg-indigo-50"
                  : "border border-slate-100 bg-slate-50 opacity-50 grayscale",
              )}
            >
              <badge.icon size={32} className={badge.unlocked ? "text-indigo-600" : "text-slate-400"} />
              <div>
                <p className="text-sm font-bold text-slate-800">{badge.label}</p>
                <p className="mt-1 text-[10px] font-medium uppercase text-slate-500">{badge.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <ConfirmDialog
        open={goalDeleteId !== null}
        onClose={() => setGoalDeleteId(null)}
        title="¿Eliminar esta meta?"
        description={
          goalPendingDelete
            ? `Se eliminará «${goalPendingDelete.title}». No podrás recuperarla.`
            : "¿Seguro que quieres eliminar esta meta?"
        }
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (!goalDeleteId) return;
          await deleteGoal(goalDeleteId);
        }}
      />

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => closeModal()}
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
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                    {editingGoalId ? "Editar Meta" : "Nueva Meta"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => closeModal()}
                    className="shrink-0 rounded-xl p-2 text-slate-400 hover:bg-slate-50"
                    aria-label="Cerrar"
                  >
                    <X size={22} />
                  </button>
                </div>

                <form id="goalForm" onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">¿Qué quieres lograr?</label>
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder="Ej: Viaje de aniversario, Meta de inversión…"
                      className="w-full rounded-2xl border-0 bg-slate-100 px-4 py-4 font-semibold text-slate-800 outline-none ring-0 transition-colors placeholder:text-slate-400 focus:bg-slate-50"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Monto Objetivo</label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-violet-400">
                        {getCurrencySymbol()}
                      </span>
                      <input
                        type="number"
                        required
                        min={0.01}
                        step="0.01"
                        placeholder="0.00"
                        className="w-full rounded-2xl border-0 bg-violet-50/80 py-4 pl-14 pr-4 text-2xl font-bold text-violet-500 outline-none transition-colors focus:bg-violet-50"
                        value={target}
                        onChange={(e) => setTarget(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Fecha límite</label>
                    <div className="relative">
                      <input
                        type="date"
                        className="w-full cursor-pointer rounded-2xl border-0 bg-slate-100 py-3.5 pl-4 pr-10 font-semibold text-slate-800 outline-none focus:bg-slate-50"
                        value={deadline}
                        onChange={(e) => setDeadline(e.target.value)}
                      />
                      <Calendar
                        size={18}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                        aria-hidden
                      />
                    </div>
                  </div>
                </form>
              </div>

              <div className="flex gap-3 border-t border-slate-100 bg-white p-6">
                <button
                  type="button"
                  onClick={() => closeModal()}
                  disabled={formBusy}
                  className="flex-1 rounded-2xl bg-slate-100 py-4 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  form="goalForm"
                  disabled={formBusy}
                  className="flex flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-violet-600 py-4 text-sm font-bold text-white shadow-md shadow-violet-200 transition-colors hover:bg-violet-700"
                >
                  <Check size={18} />
                  {formBusy ? "Creando..." : editingGoalId ? "Guardar" : "Crear meta"}
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Goals;
