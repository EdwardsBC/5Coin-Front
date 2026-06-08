import React, { useEffect, useState } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  LogOut,
  X,
  Coins,
  Star,
} from "lucide-react";
import { useFinanceStore } from "../store/useFinanceStore";
import { cn } from "../lib/utils";
import { motion, AnimatePresence } from "motion/react";
import { ADMIN_SIDEBAR_GROUPS, SIDEBAR_GROUPS } from "../constants/navigation";

interface SidebarProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

const EMPTY_FAVORITES: string[] = [];

const Sidebar: React.FC<SidebarProps> = ({ isOpen, setIsOpen }) => {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 1024,
  );
  const logout = useFinanceStore((state) => state.logout);
  const favorites = useFinanceStore((state) => state.user?.preferences.favorites ?? EMPTY_FAVORITES);
  const role = useFinanceStore((state) => state.user?.role ?? "user");
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminMode = role === "admin" && location.pathname.startsWith("/admin");
  const groups = isAdminMode ? ADMIN_SIDEBAR_GROUPS : SIDEBAR_GROUPS;

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  useEffect(() => {
    if (isMobile) {
      setIsOpen(false);
    }
  }, [location.pathname, setIsOpen, isMobile]);

  const sidebarVariants = {
    open: {
      x: 0,
      width: "256px",
      transition: { duration: 0.3, ease: "easeInOut" },
    },
    closed: {
      x: isMobile ? "-100%" : 0,
      width: isMobile ? "256px" : "0px",
      transition: { duration: 0.3, ease: "easeInOut" },
    },
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={false}
        animate={isOpen ? "open" : "closed"}
        variants={sidebarVariants}
        className={cn(
          "fixed bottom-0 left-0 top-0 z-50 flex flex-col overflow-hidden border-r border-slate-200 bg-white lg:sticky lg:translate-x-0",
          !isOpen && "pointer-events-none lg:border-r-0",
        )}
      >
        <div className="flex items-center justify-between p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-100">
              <Coins size={20} />
            </div>
            <span className="whitespace-nowrap text-xl font-bold tracking-tight text-slate-900">5Coin</span>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-50 lg:hidden"
            aria-label="Cerrar menú"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="custom-scrollbar flex-1 space-y-6 overflow-y-auto px-4 py-2">
          {groups.map((group) => (
            <div key={group.label} className="space-y-1">
              <h3 className="mb-2 mt-4 px-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 first:mt-0">
                {group.label}
              </h3>
              {group.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    cn(
                      "group relative flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200",
                      isActive
                        ? "bg-indigo-50 text-indigo-700 shadow-sm"
                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-900",
                      group.label && "ml-4",
                    )
                  }
                >
                  <item.icon size={18} className="shrink-0 transition-transform duration-200" />
                  <span className="whitespace-nowrap">{item.label}</span>
                  {!isAdminMode && favorites.includes(item.path) && <Star size={12} className="ml-auto fill-amber-400 text-amber-400" />}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="mt-auto space-y-2 border-t border-slate-100 p-4">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 font-medium text-rose-500 transition-colors duration-200 hover:bg-rose-50"
          >
            <LogOut size={20} className="shrink-0" />
            <span className="text-sm">Cerrar Sesión</span>
          </button>
        </div>
      </motion.aside>
    </>
  );
};

export default Sidebar;
