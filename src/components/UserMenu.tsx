import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Settings, User } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useFinanceStore } from "../store/useFinanceStore";
import { cn } from "../lib/utils";

const UserMenu: React.FC = () => {
  const user = useFinanceStore((s) => s.user);
  const logout = useFinanceStore((s) => s.logout);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const displayName = (user?.name && user.name.trim()) || user?.email?.split("@")[0] || "Usuario";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open]);

  const handleLogout = () => {
    setOpen(false);
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-3 rounded-2xl p-1.5 pr-4 transition-colors hover:bg-slate-100"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white bg-indigo-100 shadow-sm">
          {user?.photoUrl?.trim() ? (
            <img src={user.photoUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <User size={20} className="text-indigo-600" />
          )}
        </div>
        <div className="hidden min-w-0 text-left sm:block">
          <p className="truncate text-sm font-bold leading-tight text-slate-900">{displayName}</p>
          <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{user?.email}</p>
        </div>
        <ChevronDown
          size={14}
          className={cn("shrink-0 text-slate-400 transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl"
            role="menu"
          >
            <div className="border-b border-slate-50 p-4">
              <p className="mb-1 text-xs font-bold uppercase text-slate-400">Cuenta</p>
              <p className="truncate text-sm font-bold text-slate-900">{displayName}</p>
            </div>
            <div className="p-2">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  navigate("/profile");
                }}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-indigo-600"
              >
                <User size={18} />
                Mi perfil
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  navigate("/settings");
                }}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-indigo-600"
              >
                <Settings size={18} />
                Configuración
              </button>
            </div>
            <div className="border-t border-slate-50 p-2">
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-medium text-rose-500 transition-colors hover:bg-rose-50"
              >
                <LogOut size={18} />
                Cerrar Sesión
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default UserMenu;
