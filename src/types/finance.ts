export type TransactionType = "income" | "expense" | "transfer";

/** Identificador de caja de presupuesto/movimientos. */
export type Bucket = string;

/** Caja de destino/origen para gastos y pagos. */
export type SpendBucket = string;

export interface Transaction {
  id: string;
  type: TransactionType;
  category: string;
  amount: number;
  date: string;
  description: string;
  isFixed: boolean;
  isAnt: boolean; // "Gastos hormiga"
  status: "paid" | "pending";
  bucket: Bucket;
  toBucket?: Bucket | null;
  /** ISO-8601; orden por último agregado en Movimientos. */
  createdAt?: string | null;
  /** Orden manual dentro del mes (menor = más arriba). */
  sortOrder?: number | null;
}

export interface Goal {
  id: string;
  title: string;
  target: number;
  current: number;
  deadline: string;
  category: 'savings' | 'purchase' | 'emergency';
}

/** Metadatos por nombre de categoría (presupuesto / transacciones). */
export type CategoryMeta = Record<
  string,
  { enabled: boolean; color?: string; lockedName?: boolean; bucket?: Bucket | null }
>;

export interface Budget {
  monthlyIncome: number;
  categories: { [key: string]: number }; // categoryName -> limit
  categoryMeta: CategoryMeta;
}

export interface UserAlerts {
  paymentDaysBefore: number;
  salaryDaysBefore: number;
  budgetThreshold: number;
  antExpenseAlert: boolean;
}

export interface SavingsAccount {
  id: string;
  name: string;
  startDate: string;
  amount: number;
  /** Si es una meta de ahorro con monto objetivo. */
  isGoal?: boolean;
  /** Monto final a alcanzar cuando isGoal es true. */
  goalTarget?: number;
}

export interface UserBudgetBox {
  id: string;
  name: string;
}

export interface UserProfile {
  name: string;
  email: string;
  emailVerified?: boolean;
  role?: "admin" | "user" | "premium";
  photoUrl?: string | null;
  preferences: {
    rule: "50/30/20" | "70/20/10" | "60/20/20" | "manual";
    distributionLocked: boolean;
    alerts: UserAlerts;
    /** ISO 3166-1 alpha-2 (Latam). Solo afecta formato visual de moneda. */
    displayCountry: string;
    /** Accesos directos personalizados (máx. 5) */
    favorites: string[];
    boxes: UserBudgetBox[];
    savingsAccounts: SavingsAccount[];
  };
}

export interface AdminSidebarMetric {
  path: string;
  label: string;
  visits: number;
}

export interface AdminCountryCount {
  country: string;
  total: number;
}

export interface AdminDashboard {
  totalUsers: number;
  verifiedUsers: number;
  sidebarUsage: AdminSidebarMetric[];
  usersByCountry: AdminCountryCount[];
  availableYears: number[];
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  emailVerified: boolean;
  role: "admin" | "user" | "premium";
  isBanned: boolean;
  banPermanent: boolean;
  banUntil?: string | null;
  lastLoginAt?: string | null;
  country: string;
}

export interface AdminBackupModule {
  id: string;
  label: string;
  description: string;
}

export interface AdminBackupHistory {
  id: number;
  action: "export" | "import";
  filename: string;
  status: "success" | "failed";
  detail?: string | null;
  createdAt: string;
}
