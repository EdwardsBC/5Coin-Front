import React from "react";
import { NavLink } from "react-router-dom";
import { cn } from "../lib/utils";
import { motion } from "motion/react";
import { useFinanceStore } from "../store/useFinanceStore";
import { NAV_ITEMS } from "../constants/navigation";

const EMPTY_FAVORITES: string[] = [];

const BottomNav: React.FC = () => {
  const favorites = useFinanceStore((s) => s.user?.preferences.favorites ?? EMPTY_FAVORITES);
  const defaultPaths = ["/", "/expenses", "/payments", "/salary", "/savings-review"];
  const paths = (favorites.length ? favorites : defaultPaths).slice(0, 5);
  const navItems = paths
    .map((path) => NAV_ITEMS.find((x) => x.path === path))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white/80 px-1.5 pb-safe-offset-2 pt-1.5 shadow-[0_-4px_20px_-8px_rgba(0,0,0,0.1)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto flex max-w-md items-center justify-around">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              cn(
                "relative flex flex-col items-center gap-0.5 rounded-2xl px-2 py-1 transition-all duration-300",
                isActive ? "scale-110 text-indigo-600" : "text-slate-400 hover:text-slate-600 active:scale-95",
              )
            }
          >
            {({ isActive }) => (
              <>
                <div
                  className={cn(
                    "rounded-xl p-1 transition-colors",
                    isActive ? "bg-indigo-50" : "group-active:bg-slate-100",
                  )}
                >
                  <item.icon size={20} strokeWidth={isActive ? 2.4 : 2} />
                </div>
                <span
                  className={cn(
                    "text-[9px] font-bold uppercase tracking-tight transition-opacity",
                    isActive ? "opacity-100" : "opacity-60",
                  )}
                >
                  {item.mobileLabel}
                </span>
                {isActive && (
                  <motion.div
                    layoutId="bottom-nav-indicator"
                    className="absolute -bottom-1 h-1 w-1 rounded-full bg-indigo-600"
                  />
                )}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};

export default BottomNav;
