import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "../lib/utils";

type MobileActionLoadingOverlayProps = {
  open: boolean;
  variant?: "expense" | "income";
};

const SPINNER_RING: Record<NonNullable<MobileActionLoadingOverlayProps["variant"]>, string> = {
  expense: "border-t-rose-600 border-r-rose-500",
  income: "border-t-emerald-600 border-r-emerald-500",
};

const MobileActionLoadingOverlay: React.FC<MobileActionLoadingOverlayProps> = ({
  open,
  variant = "expense",
}) => {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/20 backdrop-blur-[3px] lg:hidden"
          aria-busy="true"
          aria-live="polite"
          aria-label="Registrando movimiento"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 8 }}
            transition={{ duration: 0.22 }}
            className="flex flex-col items-center gap-4 rounded-[2rem] border border-white/90 bg-white/95 px-10 py-8 shadow-2xl shadow-slate-300/40"
          >
            <motion.div className="relative h-16 w-16" aria-hidden>
              <div className="absolute inset-0 rounded-full border-[5px] border-slate-100" />
              <div
                className={cn(
                  "absolute inset-0 animate-spin rounded-full border-[5px] border-transparent",
                  SPINNER_RING[variant],
                )}
              />
              <div className="absolute inset-[18px] rounded-full bg-slate-50" />
            </motion.div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Registrando...</p>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};

export default MobileActionLoadingOverlay;
