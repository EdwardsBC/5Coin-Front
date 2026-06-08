import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFinanceStore } from "../store/useFinanceStore";
import {
  Trash2,
  Tag,
  X,
  Check,
  AlertCircle,
  Palette,
  Pencil,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmDialog } from "./ConfirmDialog";
import MobileFloatingNotice from "./MobileFloatingNotice";
import { cn, formatCurrency, getCurrencySymbol } from "../lib/utils";
import { categoryUsesBudgetLimit, isCategoryEnabled, isCategoryNameLocked, isHiddenSystemCategory, mapCategoryMeta, sortCategoryNames } from "../lib/budgetCategories";

const PRESET_COLORS = [
  "#f59e0b",
  "#3b82f6",
  "#ec4899",
  "#6366f1",
  "#8b5cf6",
  "#10b981",
  "#ef4444",
  "#06b6d4",
  "#f97316",
  "#84cc16",
  "#64748b",
  "#2dd4bf",
];

const MIN_ACTION_LOADING_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function defaultColorForName(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return PRESET_COLORS[Math.abs(h) % PRESET_COLORS.length];
}

type CategoryManagementPanelProps = {
  initialEditCategory?: string | null;
  onInitialEditConsumed?: () => void;
};

type CategoryViewMode = "grid" | "table";

const CategoryManagementPanel: React.FC<CategoryManagementPanelProps> = ({
  initialEditCategory,
  onInitialEditConsumed,
}) => {
  const budget = useFinanceStore((s) => s.budget);
  const transactions = useFinanceStore((s) => s.transactions);
  const updateBudget = useFinanceStore((s) => s.updateBudget);

  const [isAdding, setIsAdding] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [limit, setLimit] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [categoryDeleteName, setCategoryDeleteName] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [viewMode, setViewMode] = useState<CategoryViewMode>("grid");

  const modalEditingLocked = Boolean(isAdding && editingKey && isCategoryNameLocked(budget, editingKey));

  const sortedNames = useMemo(
    () => sortCategoryNames(Object.keys(budget.categories ?? {}).filter((n) => !isHiddenSystemCategory(n))),
    [budget.categories],
  );

  const getTransactionCount = (categoryName: string) =>
    transactions.filter((t) => t.category === categoryName).length;

  const closeModal = () => {
    setIsAdding(false);
    setEditingKey(null);
    setName("");
    setColor(PRESET_COLORS[0]);
    setLimit("");
    setFormError(null);
  };

  const openCreate = () => {
    setEditingKey(null);
    setName("");
    setColor(PRESET_COLORS[0]);
    setLimit("");
    setFormError(null);
    setIsAdding(true);
  };

  const handleEdit = (catName: string) => {
    setEditingKey(catName);
    setName(catName);
    setColor(budget.categoryMeta[catName]?.color ?? defaultColorForName(catName));
    const catLimit = budget.categories[catName] ?? 0;
    setLimit(categoryUsesBudgetLimit(budget, catName) && catLimit > 0 ? String(catLimit) : "");
    setFormError(null);
    setIsAdding(true);
  };

  const consumedNavEditRef = useRef<string | null>(null);

  useEffect(() => {
    const catName = initialEditCategory?.trim();
    if (!catName || budget.categories[catName] === undefined) return;
    if (consumedNavEditRef.current === catName) return;
    consumedNavEditRef.current = catName;
    handleEdit(catName);
    onInitialEditConsumed?.();
  }, [initialEditCategory, budget.categories, budget.categoryMeta, onInitialEditConsumed]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const limitEnabled = !editingKey || categoryUsesBudgetLimit(budget, editingKey);
    const limitValue = limit.trim() === "" ? 0 : Number(limit);
    if (limitEnabled && limit.trim() !== "" && (!Number.isFinite(limitValue) || limitValue < 0)) {
      setFormError("El límite debe ser un número mayor o igual a cero.");
      return;
    }
    const effectiveLimitValue = limitEnabled ? limitValue : 0;
    setFormError(null);
    setSaving(true);
    setNotice(null);
    const startedAt = Date.now();
    try {
      if (editingKey) {
        if (isCategoryNameLocked(budget, editingKey)) {
          await updateBudget({
            ...budget,
            categories: { ...budget.categories, [editingKey]: 0 },
            categoryMeta: {
              ...budget.categoryMeta,
              [editingKey]: { enabled: true, lockedName: true, color },
            },
          });
          closeModal();
          setNotice({ type: "success", text: "Categoria actualizada correctamente." });
          return;
        }
        if (trimmed !== editingKey) {
          if (budget.categories[trimmed]) {
            setFormError("Ya existe una categoría con ese nombre.");
            return;
          }
          const cats = { ...budget.categories };
          delete cats[editingKey];
          cats[trimmed] = effectiveLimitValue;
          const meta = { ...budget.categoryMeta };
          const prev = meta[editingKey] ?? { enabled: true };
          delete meta[editingKey];
          meta[trimmed] = {
            enabled: prev.enabled !== false,
            color,
          };
          await updateBudget({ ...budget, categories: cats, categoryMeta: meta });
          setNotice({ type: "success", text: "Categoria actualizada correctamente." });
        } else {
          await updateBudget({
            ...budget,
            categories: { ...budget.categories, [editingKey]: effectiveLimitValue },
            categoryMeta: {
              ...budget.categoryMeta,
              [editingKey]: {
                enabled: isCategoryEnabled(budget, editingKey),
                color,
              },
            },
          });
          setNotice({ type: "success", text: "Categoria actualizada correctamente." });
        }
        closeModal();
        return;
      }

      if (budget.categories[trimmed]) {
        setFormError("Ya existe una categoría con ese nombre.");
        return;
      }
      await updateBudget({
        ...budget,
        categories: { ...budget.categories, [trimmed]: effectiveLimitValue },
        categoryMeta: { ...budget.categoryMeta, [trimmed]: { enabled: true, color } },
      });
      setNotice({ type: "success", text: "Categoria creada correctamente." });
      closeModal();
    } catch (err) {
      setFormError((err as Error).message);
      setNotice({ type: "error", text: (err as Error).message || "No se pudo guardar la categoria." });
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_ACTION_LOADING_MS) await sleep(MIN_ACTION_LOADING_MS - elapsed);
      setSaving(false);
    }
  };

  const toggleCategory = async (catName: string) => {
    setSaving(true);
    try {
      const cur = isCategoryEnabled(budget, catName);
      await updateBudget({
        ...budget,
        categoryMeta: mapCategoryMeta(budget, (k) =>
          k === catName ? !cur : isCategoryEnabled(budget, k),
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async (catName: string) => {
    if (isCategoryNameLocked(budget, catName)) return;
    if (getTransactionCount(catName) > 0) return;
    setSaving(true);
    try {
      const cats = { ...budget.categories };
      delete cats[catName];
      const meta = { ...budget.categoryMeta };
      delete meta[catName];
      await updateBudget({ ...budget, categories: cats, categoryMeta: meta });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <MobileFloatingNotice open={notice?.type === "success"} message={notice?.text ?? "Ya está registrado correctamente."} />
      <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm md:rounded-[2.5rem]">
        <div className="flex flex-col gap-3 border-b border-slate-50 px-4 py-4 md:gap-4 md:p-8 md:flex-row md:items-center md:justify-between">
          <h2 className="text-lg font-black tracking-tight text-slate-800 md:text-xl">Categorías</h2>
          <div className="flex flex-wrap items-center gap-2 md:gap-3">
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
              disabled={saving}
              onClick={openCreate}
              className="rounded-2xl bg-slate-900 px-5 py-3 text-xs font-black uppercase tracking-widest text-white shadow-xl shadow-slate-200 transition-all disabled:opacity-60"
            >
              Nueva Categoría
            </motion.button>
          </div>
        </div>

        {notice && notice.type === "error" ? (
          <div className="border-b border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 md:px-8">
            {notice.text}
          </div>
        ) : null}

        <div className="p-4 md:p-8">
          {viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {sortedNames.map((catName) => {
              const count = getTransactionCount(catName);
              const locked = isCategoryNameLocked(budget, catName);
              const isDeletable = count === 0 && !locked;
              const active = isCategoryEnabled(budget, catName);
              const usesLimit = categoryUsesBudgetLimit(budget, catName);
              const catLimit = usesLimit ? budget.categories[catName] ?? 0 : 0;
              const dotColor = budget.categoryMeta[catName]?.color ?? defaultColorForName(catName);

              return (
                <motion.div
                  key={catName}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className={cn(
                    "group relative flex h-full flex-col justify-between overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white p-6 shadow-sm",
                    !active && "opacity-75",
                  )}
                >
                  <div className="mb-6 flex items-start justify-between">
                    <div className="flex items-center gap-4">
                      <motion.div
                        className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg"
                        style={{ backgroundColor: dotColor }}
                      >
                        <Tag size={20} />
                      </motion.div>
                      <div>
                        <h3 className="text-lg font-black tracking-tight text-slate-800">{catName}</h3>
                        <div className="mt-1 flex flex-wrap gap-2">
                          {locked ? (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-indigo-600">
                              Protegida
                            </span>
                          ) : null}
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-widest",
                              active ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-400",
                            )}
                          >
                            {active ? "Activa" : "Pausada"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={locked || saving}
                        onClick={() => void toggleCategory(catName)}
                        className={cn(
                          "rounded-xl p-2 transition-all",
                          active
                            ? "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                            : "bg-rose-50 text-rose-600 hover:bg-rose-100",
                        )}
                        title={
                          locked ? "Esta categoría es obligatoria" : active ? "Pausar categoría" : "Activar categoría"
                        }
                      >
                        {active ? <Eye size={16} /> : <EyeOff size={16} />}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleEdit(catName)}
                        className="rounded-xl p-2 text-slate-400 transition-all hover:bg-indigo-50 hover:text-indigo-600"
                        title={locked ? "Cambiar color" : "Editar categoría"}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        disabled={!isDeletable || saving}
                        onClick={() => setCategoryDeleteName(catName)}
                        className={cn(
                          "rounded-xl p-2 transition-all",
                          isDeletable
                            ? "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            : "cursor-not-allowed text-slate-200",
                        )}
                        title={
                          locked
                            ? "Categoría reservada: no se puede eliminar"
                            : isDeletable
                              ? "Eliminar categoría"
                              : "No se puede eliminar: tiene registros"
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between border-t border-slate-50 pt-4">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <span className="block text-slate-500">
                        {usesLimit ? `Límite: ${catLimit > 0 ? formatCurrency(catLimit) : "Sin límite"}` : "Categoría principal"}
                      </span>
                      <span className="mt-1 block">
                        {count} {count === 1 ? "Movimiento" : "Movimientos"}
                      </span>
                    </div>
                    {!isDeletable && (
                      <div className="flex items-center gap-1.5 text-amber-500">
                        <AlertCircle size={12} />
                        <span className="text-[9px] font-black uppercase tracking-widest">En uso</span>
                      </div>
                    )}
                  </div>

                  <div
                    className="pointer-events-none absolute right-0 top-0 h-24 w-24 translate-x-1/2 -translate-y-1/2 rounded-full opacity-10 blur-2xl"
                    style={{ backgroundColor: dotColor }}
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-50">
                    <th className="px-3 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 md:px-4 md:py-4 md:text-[10px]">
                      Categoría
                    </th>
                    <th className="px-3 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 md:px-4 md:py-4 md:text-[10px]">
                      Estado
                    </th>
                    <th className="hidden px-3 py-3 text-center text-[9px] font-black uppercase tracking-widest text-slate-400 sm:table-cell md:px-4 md:py-4 md:text-[10px]">
                      Límite
                    </th>
                    <th className="px-3 py-3 text-center text-[9px] font-black uppercase tracking-widest text-slate-400 md:px-4 md:py-4 md:text-[10px]">
                      Movimientos
                    </th>
                    <th className="px-3 py-3 text-right text-[9px] font-black uppercase tracking-widest text-slate-400 md:px-4 md:py-4 md:text-[10px]">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {sortedNames.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500 md:py-12 md:text-sm">
                        No hay categorías. Pulsa «Nueva Categoría» para crear una.
                      </td>
                    </tr>
                  ) : (
                    sortedNames.map((catName) => {
                      const count = getTransactionCount(catName);
                      const locked = isCategoryNameLocked(budget, catName);
                      const isDeletable = count === 0 && !locked;
                      const active = isCategoryEnabled(budget, catName);
                      const usesLimit = categoryUsesBudgetLimit(budget, catName);
                      const catLimit = usesLimit ? budget.categories[catName] ?? 0 : 0;
                      const dotColor = budget.categoryMeta[catName]?.color ?? defaultColorForName(catName);

                      return (
                        <tr key={catName} className={cn("transition-colors hover:bg-slate-50/50", !active && "opacity-75")}>
                          <td className="max-w-[140px] px-3 py-3 md:max-w-none md:px-4 md:py-4">
                            <div className="flex min-w-0 items-center gap-2 md:gap-3">
                              <motion.div
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-sm"
                                style={{ backgroundColor: dotColor }}
                              >
                                <Tag size={14} />
                              </motion.div>
                              <div className="min-w-0">
                                <span className="block truncate text-xs font-bold text-slate-700 md:text-sm">{catName}</span>
                                {locked ? (
                                  <span className="text-[9px] font-black uppercase tracking-widest text-indigo-600">
                                    Protegida
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 md:px-4 md:py-4">
                            <span
                              className={cn(
                                "rounded-lg px-2.5 py-1 text-[9px] font-black uppercase tracking-widest",
                                active ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-400",
                              )}
                            >
                              {active ? "Activa" : "Pausada"}
                            </span>
                          </td>
                          <td className="hidden px-3 py-3 text-center sm:table-cell md:px-4 md:py-4">
                            <span className="text-xs font-bold tabular-nums text-slate-600 md:text-sm">
                              {usesLimit ? (catLimit > 0 ? formatCurrency(catLimit) : "Sin límite") : "—"}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center md:px-4 md:py-4">
                            <span className="text-xs font-black tabular-nums text-slate-900 md:text-sm">{count}</span>
                          </td>
                          <td className="px-3 py-3 md:px-4 md:py-4">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={locked || saving}
                                onClick={() => void toggleCategory(catName)}
                                className={cn(
                                  "rounded-lg p-2 transition-all",
                                  active
                                    ? "text-emerald-600 hover:bg-emerald-50"
                                    : "text-rose-600 hover:bg-rose-50",
                                )}
                                title={
                                  locked
                                    ? "Esta categoría es obligatoria"
                                    : active
                                      ? "Pausar categoría"
                                      : "Activar categoría"
                                }
                              >
                                {active ? <Eye size={15} /> : <EyeOff size={15} />}
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleEdit(catName)}
                                className="rounded-lg p-2 text-slate-400 transition-all hover:bg-indigo-50 hover:text-indigo-600"
                                title={locked ? "Cambiar color" : "Editar categoría"}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={!isDeletable || saving}
                                onClick={() => setCategoryDeleteName(catName)}
                                className={cn(
                                  "rounded-lg p-2 transition-all",
                                  isDeletable
                                    ? "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    : "cursor-not-allowed text-slate-200",
                                )}
                                title={
                                  locked
                                    ? "Categoría reservada"
                                    : isDeletable
                                      ? "Eliminar categoría"
                                      : "No se puede eliminar: tiene registros"
                                }
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !saving && closeModal()}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg overflow-hidden rounded-[3rem] bg-white shadow-2xl"
            >
              <motion.div className="space-y-10 p-10">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-black tracking-tight text-slate-800">
                    {editingKey
                      ? modalEditingLocked
                        ? "Color de categoría"
                        : "Editar Categoría"
                      : "Nueva Categoría"}
                  </h2>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => closeModal()}
                    className="rounded-xl p-2 text-slate-400 hover:bg-slate-50"
                  >
                    <X size={24} />
                  </button>
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-8">
                  {formError && (
                    <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                      {formError}
                    </p>
                  )}
                  <div className="space-y-2">
                    <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Nombre
                    </label>
                    <input
                      autoFocus={!modalEditingLocked}
                      type="text"
                      required
                      readOnly={modalEditingLocked}
                      disabled={saving}
                      placeholder="Ej: Suscripciones, Mascotas..."
                      className={cn(
                        "w-full rounded-2xl border-2 border-slate-50 bg-slate-50 p-5 font-bold uppercase text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white",
                        modalEditingLocked && "cursor-not-allowed opacity-80",
                      )}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                    {modalEditingLocked ? (
                      <p className="mt-2 text-xs font-medium text-slate-500">
                        Este nombre está reservado para funciones internas de la app. Solo puedes personalizar el
                        color.
                      </p>
                    ) : null}
                  </div>

                  {!modalEditingLocked ? (
                    <div className="space-y-2">
                      <label className="block px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Límite mensual (opcional)
                      </label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-slate-300">
                          {getCurrencySymbol()}
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          disabled={saving}
                          placeholder="0 = sin límite"
                          className="w-full rounded-2xl border-2 border-slate-50 bg-slate-50 py-4 pl-10 pr-4 font-bold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white"
                          value={limit}
                          onChange={(e) => setLimit(e.target.value)}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
                      Las categorías base no manejan límite de presupuesto.
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="flex items-center gap-2 px-1">
                      <Palette size={14} className="text-slate-400" />
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Color distintivo
                      </label>
                    </div>
                    <div className="grid grid-cols-6 gap-3">
                      {PRESET_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          disabled={saving}
                          onClick={() => setColor(c)}
                          className={cn(
                            "aspect-square w-full rounded-xl border-4 transition-all",
                            color === c ? "scale-110 border-slate-900 shadow-lg" : "border-transparent",
                          )}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={saving}
                    className="flex w-full items-center justify-center gap-2 rounded-3xl bg-indigo-600 py-5 text-xs font-black uppercase tracking-widest text-white shadow-xl shadow-indigo-100 transition-all hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <Check size={18} />
                    {saving ? "Guardando..." : editingKey ? "Guardar Cambios" : "Crear categoria"}
                  </motion.button>
                </form>
              </motion.div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={categoryDeleteName !== null}
        onClose={() => setCategoryDeleteName(null)}
        title="¿Eliminar esta categoría?"
        description={
          categoryDeleteName
            ? `Se eliminará la categoría «${categoryDeleteName}» del presupuesto. Solo puedes hacerlo si no tiene movimientos.`
            : "¿Seguro que quieres eliminar esta categoría?"
        }
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (!categoryDeleteName) return;
          await deleteCategory(categoryDeleteName);
        }}
      />
    </>
  );
};

export default CategoryManagementPanel;
