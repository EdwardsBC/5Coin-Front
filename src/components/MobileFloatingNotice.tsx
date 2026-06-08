import React from "react";
import { CheckCircle2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

type MobileFloatingNoticeProps = {
  open: boolean;
  message: string;
};

const MobileFloatingNotice: React.FC<MobileFloatingNoticeProps> = ({ open, message }) => {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0, y: -12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.98 }}
          transition={{ duration: 0.2 }}
          className="pointer-events-none fixed left-1/2 top-20 z-[120] w-[92%] max-w-sm -translate-x-1/2 rounded-2xl border border-emerald-200 bg-emerald-50/95 px-4 py-3 text-emerald-900 shadow-xl backdrop-blur md:hidden"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
            <p className="text-sm font-bold">{message}</p>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};

export default MobileFloatingNotice;
