import type { ComponentType } from "react";
import {
  LayoutDashboard,
  FileText,
  Banknote,
  TrendingUp,
  CreditCard,
  Wallet,
  PiggyBank,
  Tag,
  Calculator,
  Users,
  DatabaseBackup,
} from "lucide-react";

export type NavItemDef = {
  icon: ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
  label: string;
  mobileLabel: string;
  path: string;
};

export const SIDEBAR_GROUPS: { label: string; items: NavItemDef[] }[] = [
  {
    label: "General",
    items: [
      { icon: LayoutDashboard, label: "Dashboard", mobileLabel: "Inicio", path: "/" },
      { icon: FileText, label: "Movimientos", mobileLabel: "Movs", path: "/transactions" },
    ],
  },
  {
    label: "Ingresos",
    items: [
      { icon: Banknote, label: "Sueldo", mobileLabel: "Sueldo", path: "/salary" },
      { icon: TrendingUp, label: "Extras", mobileLabel: "Extras", path: "/side-hustles" },
    ],
  },
  {
    label: "Egresos",
    items: [
      { icon: CreditCard, label: "Pagos", mobileLabel: "Pagos", path: "/payments" },
      { icon: Wallet, label: "Gastos", mobileLabel: "Gastos", path: "/expenses" },
    ],
  },
  {
    label: "Ahorros",
    items: [{ icon: PiggyBank, label: "Chanchito", mobileLabel: "Ahorros", path: "/savings-review" }],
  },
  {
    label: "Planificación",
    items: [
      { icon: Tag, label: "Categorías", mobileLabel: "Categor", path: "/savings" },
      { icon: Calculator, label: "Simulador", mobileLabel: "Simul", path: "/simulator" },
    ],
  },
];

export const NAV_ITEMS: NavItemDef[] = SIDEBAR_GROUPS.flatMap((g) => g.items);
export const NAV_PATHS = NAV_ITEMS.map((n) => n.path);

export const ADMIN_SIDEBAR_GROUPS: { label: string; items: NavItemDef[] }[] = [
  {
    label: "Administrador",
    items: [
      { icon: LayoutDashboard, label: "Dashboard", mobileLabel: "Dash", path: "/admin/dashboard" },
      { icon: Users, label: "Usuarios", mobileLabel: "Users", path: "/admin/users" },
      { icon: DatabaseBackup, label: "Backups", mobileLabel: "Backup", path: "/admin/backups" },
    ],
  },
];
