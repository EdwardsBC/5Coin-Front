import React, { useState } from "react";
import { Search, Plus, Tag, Check, ChevronDown, Eye } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useFinanceStore } from "../store/useFinanceStore";
import { cn } from "../lib/utils";
import {
  expensePickerCategoryNames,
  isCategoryEnabled,
  isHiddenFromExpensePicker,
  mapCategoryMeta,
  sortCategoryNames,
} from "../lib/budgetCategories";

interface CategorySelectorProps {
  selectedName: string;
  onSelect: (name: string) => void;
  /** Solo categorías válidas para el formulario manual de Gastos (excluye Sueldo, Pagos…). */
  expensePickerOnly?: boolean;
}

const CategorySelector: React.FC<CategorySelectorProps> = ({
  selectedName,
  onSelect,
  expensePickerOnly = false,
}) => {
  const budget = useFinanceStore((s) => s.budget);
  const updateBudget = useFinanceStore((s) => s.updateBudget);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [busy, setBusy] = useState(false);
  const [disabledNotice, setDisabledNotice] = useState<string | null>(null);

  const names = sortCategoryNames(Object.keys(budget.categories));
  const enabledNames = names.filter((n) => isCategoryEnabled(budget, n));
  const selectableNames = expensePickerOnly ? expensePickerCategoryNames(budget) : enabledNames;
  const filtered = selectableNames.filter((n) =>
    n.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const toggleCategoryEnabled = async (name: string) => {
    setBusy(true);
    try {
      const cur = isCategoryEnabled(budget, name);
      await updateBudget({
        ...budget,
        categoryMeta: mapCategoryMeta(budget, (k) => (k === name ? !cur : isCategoryEnabled(budget, k))),
      });
      if (cur) {
        setDisabledNotice("Categoría deshabilitada. Puedes habilitarla desde el panel de categorías.");
        if (selectedName === name) {
          const nextEnabled = sortCategoryNames(Object.keys(useFinanceStore.getState().budget.categories))
            .find((n) => isCategoryEnabled(useFinanceStore.getState().budget, n));
          if (nextEnabled) onSelect(nextEnabled);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = async () => {
    const name = newCatName.trim();
    if (!name || budget.categories[name]) return;
    setBusy(true);
    try {
      await updateBudget({
        ...budget,
        categories: { ...budget.categories, [name]: 0 },
        categoryMeta: { ...budget.categoryMeta, [name]: { enabled: true } },
      });
      onSelect(name);
      setNewCatName("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between rounded-2xl border-none bg-slate-50 p-4 text-slate-700 transition-colors hover:bg-slate-100"
      >
        <div className="flex items-center gap-2">
          <Tag size={18} className="text-slate-400" />
          <span className="font-medium">{selectedName || "Seleccionar categoría"}</span>
        </div>
        <ChevronDown size={14} className={cn("text-slate-400 transition-transform", isOpen && "rotate-180")} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute z-50 mt-2 w-full overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl"
          >
            <div className="space-y-3 border-b border-slate-50 p-4">
              {disabledNotice && (
                <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                  {disabledNotice}
                </div>
              )}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar categoría..."
                  className="w-full rounded-xl border-none bg-slate-50 py-2 pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Nueva..."
                  className="flex-1 rounded-xl border-none bg-slate-50 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => void handleAdd()}
                  disabled={!newCatName.trim() || busy}
                  className="rounded-xl bg-indigo-600 p-2 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto p-2 custom-scrollbar">
              {filtered.length === 0 && (
                <div className="px-3 py-6 text-center text-xs font-medium text-slate-400">
                  No hay categorías activas para mostrar.
                </div>
              )}
              {filtered.map((name) => {
                return (
                  <div key={name} className="group flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(name);
                        setIsOpen(false);
                      }}
                      className={cn(
                        "flex flex-1 items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors",
                        name === selectedName ? "bg-indigo-50 text-indigo-700" : "hover:bg-slate-50",
                      )}
                    >
                      <span>{name}</span>
                      {name === selectedName && <Check size={14} />}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleCategoryEnabled(name)}
                      className="p-2 text-slate-300 transition-colors hover:text-rose-500"
                      title="Deshabilitar categoría"
                    >
                      <Eye size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CategorySelector;
