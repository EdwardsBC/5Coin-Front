import type {
  AdminBackupHistory,
  AdminBackupModule,
  AdminDashboard,
  AdminUser,
  Budget,
  Goal,
  Transaction,
  UserAlerts,
  UserProfile,
} from "../types/finance";
import type { Payment, Salary } from "../types/planner";
import type { StatementReconcileResult } from "../types/statement";
import { apiFetch } from "./client";

const prefix = "/api/v1";

export type FinanceState = {
  user: UserProfile;
  transactions: Transaction[];
  goals: Goal[];
  budget: Budget;
  payments: Payment[];
  salaries: Salary[];
};

export async function loginRequest(email: string, password: string): Promise<{ access_token: string }> {
  return apiFetch(`${prefix}/auth/login`, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function registerRequest(
  email: string,
  password: string,
  name?: string,
  rule?: UserProfile["preferences"]["rule"],
): Promise<{ message: string; email: string }> {
  return apiFetch(`${prefix}/auth/register`, {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      ...(name ? { name } : {}),
      ...(rule ? { rule } : {}),
    }),
  });
}

export async function verifyEmailRequest(token: string): Promise<{ access_token: string }> {
  return apiFetch(`${prefix}/auth/verify-email`, {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function forgotPasswordRequest(email: string): Promise<{ message: string }> {
  return apiFetch(`${prefix}/auth/forgot-password`, {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordRequest(token: string, password: string): Promise<{ message: string }> {
  return apiFetch(`${prefix}/auth/reset-password`, {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}

export async function resendVerificationRequest(email: string): Promise<{ message: string }> {
  return apiFetch(`${prefix}/auth/resend-verification`, {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function fetchFinanceState(token: string): Promise<FinanceState> {
  return apiFetch(`${prefix}/finance/state`, { method: "GET", token });
}

/** Lista transacciones del usuario desde la BD (mismo origen que /finance/state). */
export async function fetchTransactionsList(token: string): Promise<Transaction[]> {
  return apiFetch<Transaction[]>(`${prefix}/transactions`, { method: "GET", token });
}

export async function createTransactionApi(
  token: string,
  body: Omit<Transaction, "id">,
): Promise<Transaction> {
  return apiFetch(`${prefix}/transactions`, {
    method: "POST",
    token,
    body: JSON.stringify(body),
  });
}

export async function patchTransactionApi(
  token: string,
  id: string,
  body: Partial<{
    description: string;
    category: string;
    amount: number;
    date: string;
    status: "paid" | "pending";
  }>,
): Promise<Transaction> {
  return apiFetch(`${prefix}/transactions/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(body),
  });
}

export async function patchTransactionStatusApi(
  token: string,
  id: string,
  status: "paid" | "pending",
): Promise<Transaction> {
  return patchTransactionApi(token, id, { status });
}

export async function deleteTransactionApi(token: string, id: string): Promise<void> {
  await apiFetch<void>(`${prefix}/transactions/${id}`, { method: "DELETE", token });
}

export async function reorderTransactionApi(
  token: string,
  id: string,
  body: { direction?: "up" | "down"; targetIndex?: number; year: number; month: number },
): Promise<{ message: string }> {
  return apiFetch(`${prefix}/transactions/${id}/reorder`, {
    method: "POST",
    token,
    body: JSON.stringify(body),
  });
}

export async function reconcileStatementApi(
  token: string,
  params: {
    file: File;
    bank: string;
    year: number;
    month: number;
    password?: string;
  },
): Promise<StatementReconcileResult> {
  const body = new FormData();
  body.append("file", params.file);
  body.append("bank", params.bank);
  body.append("year", String(params.year));
  body.append("month", String(params.month));
  if (params.password?.trim()) {
    body.append("password", params.password.trim());
  }
  return apiFetch(`${prefix}/statements/reconcile`, {
    method: "POST",
    token,
    body,
  });
}

export async function createGoalApi(
  token: string,
  body: Omit<Goal, "id">,
): Promise<Goal> {
  return apiFetch(`${prefix}/goals`, {
    method: "POST",
    token,
    body: JSON.stringify(body),
  });
}

export async function contributeGoalApi(token: string, id: string, amount: number): Promise<Goal> {
  return apiFetch(`${prefix}/goals/${id}/contribute`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ amount }),
  });
}

export async function withdrawGoalApi(
  token: string,
  id: string,
  amount: number,
  toBucket: "needs" | "wants",
): Promise<Goal> {
  return apiFetch(`${prefix}/goals/${id}/withdraw`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ amount, toBucket }),
  });
}

export type GoalPatchBody = Partial<{
  title: string;
  target: number;
  deadline: string;
  category: Goal["category"];
}>;

export async function patchGoalApi(token: string, id: string, body: GoalPatchBody): Promise<Goal> {
  return apiFetch(`${prefix}/goals/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(body),
  });
}

export async function deleteGoalApi(token: string, id: string): Promise<void> {
  await apiFetch<void>(`${prefix}/goals/${id}`, { method: "DELETE", token });
}

export async function updateBudgetApi(
  token: string,
  budget: Budget,
): Promise<Budget> {
  return apiFetch(`${prefix}/budget`, {
    method: "PUT",
    token,
    body: JSON.stringify({
      monthlyIncome: budget.monthlyIncome,
      categories: budget.categories,
      categoryMeta: budget.categoryMeta ?? {},
    }),
  });
}

export async function patchUserMe(
  token: string,
  body: { name?: string; photoUrl?: string | null; preferences?: Record<string, unknown> },
): Promise<UserProfile> {
  return apiFetch(`${prefix}/users/me`, {
    method: "PATCH",
    token,
    body: JSON.stringify(body),
  });
}

export async function uploadProfilePhotoApi(token: string, file: File): Promise<UserProfile> {
  const body = new FormData();
  body.append("file", file);
  return apiFetch(`${prefix}/users/me/photo`, {
    method: "POST",
    token,
    body,
  });
}

export async function sendAlertsTestEmailApi(token: string, alerts: UserAlerts): Promise<{ message: string }> {
  return apiFetch(`${prefix}/users/me/alerts-test-email`, {
    method: "POST",
    token,
    body: JSON.stringify(alerts),
  });
}

export async function resetMyDataApi(token: string): Promise<{ message: string }> {
  return apiFetch(`${prefix}/users/me/reset-data`, {
    method: "POST",
    token,
  });
}

export async function createPlannedPaymentApi(
  token: string,
  body: Omit<Payment, "id">,
): Promise<Payment> {
  return apiFetch(`${prefix}/planner/payments`, {
    method: "POST",
    token,
    body: JSON.stringify(body),
  });
}

export async function updatePlannedPaymentApi(
  token: string,
  id: string,
  patch: Partial<Payment>,
): Promise<Payment> {
  return apiFetch(`${prefix}/planner/payments/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(patch),
  });
}

export async function deletePlannedPaymentApi(token: string, id: string): Promise<void> {
  await apiFetch<void>(`${prefix}/planner/payments/${id}`, { method: "DELETE", token });
}

export async function createSalaryApi(token: string, body: Omit<Salary, "id">): Promise<Salary> {
  return apiFetch(`${prefix}/planner/salaries`, {
    method: "POST",
    token,
    body: JSON.stringify(body),
  });
}

export async function updateSalaryApi(
  token: string,
  id: string,
  patch: Partial<Salary>,
): Promise<Salary> {
  return apiFetch(`${prefix}/planner/salaries/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(patch),
  });
}

export async function deleteSalaryApi(token: string, id: string): Promise<void> {
  await apiFetch<void>(`${prefix}/planner/salaries/${id}`, { method: "DELETE", token });
}

export async function trackSidebarVisitApi(token: string, path: string, label: string): Promise<void> {
  await apiFetch<void>(`${prefix}/admin/track-sidebar`, {
    method: "POST",
    token,
    body: JSON.stringify({ path, label }),
  });
}

export async function fetchAdminDashboardApi(token: string, month?: number, year?: number): Promise<AdminDashboard> {
  const params = new URLSearchParams();
  if (typeof month === "number") params.set("month", String(month));
  if (typeof year === "number") params.set("year", String(year));
  const suffix = params.size ? `?${params.toString()}` : "";
  return apiFetch(`${prefix}/admin/dashboard${suffix}`, { method: "GET", token });
}

export async function fetchAdminUsersApi(token: string, showEmails: boolean): Promise<AdminUser[]> {
  const q = showEmails ? "?show_emails=true" : "?show_emails=false";
  return apiFetch(`${prefix}/admin/users${q}`, { method: "GET", token });
}

export async function updateAdminUserRoleApi(
  token: string,
  userId: number,
  role: "admin" | "user" | "premium",
): Promise<AdminUser> {
  return apiFetch(`${prefix}/admin/users/${userId}/role`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ role }),
  });
}

export async function banAdminUserApi(
  token: string,
  userId: number,
  body: { permanent: boolean; minutes?: number },
): Promise<{ message: string }> {
  return apiFetch(`${prefix}/admin/users/${userId}/ban`, {
    method: "PATCH",
    token,
    body: JSON.stringify(body),
  });
}

export async function sendAdminResetEmailApi(token: string, userId: number): Promise<{ message: string }> {
  return apiFetch(`${prefix}/admin/users/${userId}/send-reset`, {
    method: "POST",
    token,
  });
}

export async function fetchBackupModulesApi(token: string): Promise<AdminBackupModule[]> {
  return apiFetch(`${prefix}/admin/backups/modules`, { method: "GET", token });
}

export async function fetchBackupHistoryApi(token: string): Promise<AdminBackupHistory[]> {
  return apiFetch(`${prefix}/admin/backups/history`, { method: "GET", token });
}

export async function exportBackupExcelApi(token: string, module = "full"): Promise<Blob> {
  const url = import.meta.env.VITE_API_URL as string | undefined;
  if (!url) throw new Error("VITE_API_URL no está definido");
  const params = new URLSearchParams({ module });
  const res = await fetch(
    `${url.replace(/\/$/, "")}${prefix}/admin/backups/export-excel?${params.toString()}`,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) throw new Error("No se pudo exportar el backup Excel");
  return res.blob();
}

export async function importBackupExcelApi(
  token: string,
  file: File,
  module = "full",
): Promise<{ message: string }> {
  const url = import.meta.env.VITE_API_URL as string | undefined;
  if (!url) throw new Error("VITE_API_URL no está definido");
  const body = new FormData();
  body.append("file", file);
  const params = new URLSearchParams({ module });
  const res = await fetch(
    `${url.replace(/\/$/, "")}${prefix}/admin/backups/import-excel?${params.toString()}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body,
    },
  );
  const text = await res.text();
  let data: { message?: string; detail?: unknown } = {};
  try {
    data = text ? (JSON.parse(text) as { message?: string; detail?: unknown }) : {};
  } catch {
    data = {};
  }
  if (!res.ok) {
    const detail = typeof data.detail === "string" ? data.detail : "No se pudo importar backup Excel";
    throw new Error(detail);
  }
  return { message: data.message ?? "Importación completada correctamente." };
}
