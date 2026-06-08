import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  banAdminUserApi,
  exportBackupExcelApi,
  fetchBackupHistoryApi,
  fetchAdminDashboardApi,
  fetchAdminUsersApi,
  importBackupExcelApi,
  sendAdminResetEmailApi,
  updateAdminUserRoleApi,
} from "../api/financeApi";
import type { AdminDashboard, AdminUser } from "../types/finance";
import { useFinanceStore } from "../store/useFinanceStore";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "../lib/utils";
import { Ban, Calendar, ChevronDown, Database, Eye, EyeOff, Mail, Search, Send, ShieldAlert, ShieldCheck, Star, User, UserPen, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ConfirmDialog } from "../components/ConfirmDialog";

type BackupRow = {
  id: number;
  name: string;
  date: string;
  status: "success" | "failed";
  action: "export" | "import";
};

const MONTH_LABELS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

function formatLastLogin(iso: string | null | undefined): string {
  if (!iso) return "Sin registro";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AdminDashboardView({
  data,
  filterMonth,
  filterYear,
  onMonthChange,
  onYearChange,
}: {
  data: AdminDashboard | null;
  filterMonth: number;
  filterYear: number;
  onMonthChange: (month: number) => void;
  onYearChange: (year: number) => void;
}) {
  const usage = (data?.sidebarUsage ?? []).map((row) => ({ name: row.label, clicks: row.visits }));
  const countries = (data?.usersByCountry ?? []).map((row) => ({ name: row.country, value: row.total }));
  const yearOptions = data?.availableYears?.length ? data.availableYears : [filterYear];
  const periodLabel = `${MONTH_LABELS[Math.max(0, Math.min(MONTH_LABELS.length - 1, filterMonth - 1))]} ${filterYear}`;
  const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#94a3b8"];

  const stats = [
    { label: "Usuarios Registrados", value: String(data?.totalUsers ?? 0), icon: Users, color: "text-indigo-600", bg: "bg-indigo-50" },
    { label: "Correo Verificado", value: String(data?.verifiedUsers ?? 0), icon: Mail, color: "text-emerald-600", bg: "bg-emerald-50" },
    { label: "Países Activos", value: String(countries.length), icon: Database, color: "text-amber-600", bg: "bg-amber-50" },
    {
      label: "Accesos del Periodo",
      value: String(usage.reduce((acc, row) => acc + row.clicks, 0)),
      icon: User,
      color: "text-slate-600",
      bg: "bg-slate-50",
    },
  ];

  return (
    <div className="space-y-8 pb-12">
      <header className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-800">Dashboard de Admin</h1>
          <p className="font-medium text-slate-500">Estadísticas generales y actividad de {periodLabel}</p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
          <label className="sr-only" htmlFor="admin-dashboard-filter-year">
            Año
          </label>
          <div className="relative">
            <select
              id="admin-dashboard-filter-year"
              value={filterYear}
              onChange={(e) => onYearChange(Number(e.target.value))}
              className={cn(
                "cursor-pointer appearance-none rounded-lg border border-transparent bg-transparent py-1.5 pl-2 pr-7",
                "text-sm font-semibold text-slate-800 outline-none",
                "hover:bg-slate-50 focus:border-indigo-200 focus:bg-indigo-50/50",
              )}
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
          </div>
          <span className="text-slate-200" aria-hidden>
            |
          </span>
          <label className="sr-only" htmlFor="admin-dashboard-filter-month">
            Mes
          </label>
          <div className="relative min-w-[7rem]">
            <select
              id="admin-dashboard-filter-month"
              value={filterMonth}
              onChange={(e) => onMonthChange(Number(e.target.value))}
              className={cn(
                "w-full min-w-[7rem] cursor-pointer appearance-none rounded-lg border border-transparent bg-transparent py-1.5 pl-2 pr-7",
                "text-sm font-semibold text-slate-800 outline-none",
                "hover:bg-slate-50 focus:border-indigo-200 focus:bg-indigo-50/50",
              )}
            >
              {MONTH_LABELS.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
          </div>
        </div>
      </header>

      {!data && <p className="text-sm text-slate-500">Cargando métricas…</p>}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="group flex h-[180px] flex-col justify-between rounded-[2.5rem] border border-slate-100 bg-white p-8 shadow-xl shadow-slate-200/50 transition-colors hover:border-indigo-100"
          >
            <div className="flex justify-between">
              <div
                className={cn(
                  "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-slate-100 transition-transform duration-300 group-hover:scale-110",
                  stat.bg,
                  stat.color,
                )}
              >
                <stat.icon size={28} />
              </div>
            </div>
            <div>
              <p className="mb-1 text-[10px] font-black uppercase tracking-widest text-slate-400">{stat.label}</p>
              <h3 className="tabular-nums text-4xl font-black tracking-tighter text-slate-800">{stat.value}</h3>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="min-w-0 rounded-[2.5rem] border border-slate-100 bg-white p-8 shadow-xl shadow-slate-200/50 lg:col-span-2">
          <h4 className="mb-8 text-sm font-black uppercase tracking-[0.2em] text-slate-800">Accesos por sección</h4>
          <div className="h-80 w-full min-w-0">
            {usage.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={280}>
                <BarChart data={usage}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 900, fill: "#94a3b8" }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 900, fill: "#94a3b8" }} />
                  <Tooltip
                    cursor={{ fill: "#f8fafc" }}
                    contentStyle={{ borderRadius: "16px", border: "none", boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.1)" }}
                    itemStyle={{ fontWeight: "900", fontSize: "12px", color: "#6366f1" }}
                  />
                  <Bar dataKey="clicks" fill="#6366f1" radius={[6, 6, 0, 0]} barSize={40} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-3xl border border-dashed border-slate-200 text-sm font-medium text-slate-500">
                Sin accesos registrados en este periodo.
              </div>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col rounded-[2.5rem] border border-slate-100 bg-white p-8 shadow-xl shadow-slate-200/50">
          <h4 className="mb-8 text-sm font-black uppercase tracking-[0.2em] text-slate-800">Países activos</h4>
          <div className="h-64 min-h-64 w-full min-w-0 flex-1">
            {countries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
                <PieChart>
                  <Pie data={countries} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value" stroke="none">
                    {countries.map((entry, index) => (
                      <Cell key={`cell-${entry.name}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: "16px", border: "none", boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.1)" }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-3xl border border-dashed border-slate-200 text-sm font-medium text-slate-500">
                Sin usuarios activos en este periodo.
              </div>
            )}
          </div>
          <div className="mt-4 space-y-3">
            {countries.map((country, i) => (
              <div key={country.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span className="text-xs font-bold uppercase tracking-tight text-slate-500">{country.name}</span>
                </div>
                <span className="text-xs font-black text-slate-800">{country.value}</span>
              </div>
            ))}
            {countries.length === 0 && <p className="text-sm text-slate-500">Sin datos todavía.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminUsersView({
  users,
  onSendReset,
  onBan,
  onRole,
}: {
  users: AdminUser[];
  onSendReset: (userId: number) => Promise<void>;
  onBan: (userId: number, permanent: boolean, minutes?: number) => Promise<void>;
  onRole: (userId: number, role: "admin" | "user" | "premium") => Promise<void>;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [revealedEmails, setRevealedEmails] = useState<Record<number, boolean>>({});
  const [resetUser, setResetUser] = useState<AdminUser | null>(null);
  const [banUser, setBanUser] = useState<AdminUser | null>(null);
  const [banMode, setBanMode] = useState<"temporary" | "permanent" | "remove">("temporary");
  const [banMinutes, setBanMinutes] = useState(60);
  const [roleUser, setRoleUser] = useState<AdminUser | null>(null);
  const [nextRole, setNextRole] = useState<"admin" | "user" | "premium">("user");

  const filteredUsers = users.filter(
    (u) => u.name.toLowerCase().includes(searchTerm.toLowerCase()) || u.email.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const toggleEmail = (id: number) => setRevealedEmails((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="space-y-8 pb-12">
      <header className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-800">Gestión de Usuarios</h1>
          <p className="font-medium text-slate-500">Panel de control de acceso y perfiles</p>
        </div>

        <div className="relative w-full group md:w-80">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 transition-colors group-focus-within:text-indigo-600" size={18} />
          <input
            type="text"
            placeholder="Buscar por nombre o email..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-12 pr-4 text-sm font-bold text-slate-800 shadow-sm outline-none transition-all focus:border-indigo-400"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </header>

      <div className="overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white shadow-xl shadow-slate-200/50">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-50">
                <th className="px-8 py-5 text-[10px] font-black uppercase tracking-widest text-slate-400">Usuario</th>
                <th className="px-8 py-5 text-[10px] font-black uppercase tracking-widest text-slate-400">Rol</th>
                <th className="px-8 py-5 text-[10px] font-black uppercase tracking-widest text-slate-400">Estado Login</th>
                <th className="px-8 py-5 text-[10px] font-black uppercase tracking-widest text-slate-400">País</th>
                <th className="px-8 py-5 text-[10px] font-black uppercase tracking-widest text-slate-400">Última conexión</th>
                <th className="px-8 py-5 text-right text-[10px] font-black uppercase tracking-widest text-slate-400">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="group transition-colors hover:bg-slate-50/50">
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 font-bold uppercase text-slate-500">
                        {user.name.charAt(0)}
                      </div>
                      <div className="flex max-w-[220px] flex-col">
                        <span className="truncate text-sm font-black uppercase tracking-tight text-slate-800">{user.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums text-[10px] font-bold text-slate-400">
                            {revealedEmails[user.id] ? user.email : user.email.replace(/(.{3})(.*)(?=@)/, "$1***")}
                          </span>
                          <button onClick={() => toggleEmail(user.id)} className="text-slate-300 transition-colors hover:text-indigo-600">
                            {revealedEmails[user.id] ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <span
                      className={cn(
                        "flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-black uppercase tracking-widest",
                        user.role === "admin"
                          ? "border-indigo-100 bg-indigo-50 text-indigo-600"
                          : user.role === "premium"
                            ? "border-amber-100 bg-amber-50 text-amber-600"
                            : "border-slate-100 bg-slate-50 text-slate-500",
                      )}
                    >
                      {user.role === "admin" ? <ShieldCheck size={10} /> : user.role === "premium" ? <Star size={10} /> : <User size={10} />}
                      {user.role}
                    </span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-2">
                      <div className={cn("h-2 w-2 rounded-full", user.emailVerified ? "bg-emerald-500" : "bg-amber-500")} />
                      <span className="text-[10px] font-black uppercase tracking-tight text-slate-400">
                        {user.emailVerified ? "Mail Confirmado" : "Pendiente"}
                      </span>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500">
                      <Calendar size={14} className="text-slate-300" />
                      {user.country}
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <span className="text-xs font-bold tabular-nums text-slate-500">
                      {formatLastLogin(user.lastLoginAt)}
                    </span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex justify-end gap-2">
                      <button
                        title="Reestablecer Contraseña"
                        className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600 transition-all active:scale-95 hover:bg-indigo-100"
                        onClick={() => setResetUser(user)}
                      >
                        <Send size={16} />
                      </button>
                      <button
                        title="Vetar Usuario"
                        className="rounded-xl bg-rose-50 p-2.5 text-rose-600 transition-all active:scale-95 hover:bg-rose-100"
                        onClick={() => {
                          setBanUser(user);
                          setBanMode("temporary");
                          setBanMinutes(60);
                        }}
                      >
                        <Ban size={16} />
                      </button>
                      <button
                        title="Editar Rol"
                        className="rounded-xl bg-slate-900 p-2.5 text-white transition-all active:scale-95 hover:bg-slate-800"
                        onClick={() => {
                          setRoleUser(user);
                          setNextRole(user.role);
                        }}
                      >
                        <UserPen size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        title="Enviar correo de recuperación"
        description={
          resetUser
            ? `Se enviará un correo de restablecimiento a ${resetUser.email}.`
            : ""
        }
        confirmLabel="Enviar correo"
        cancelLabel="Cancelar"
        variant="default"
        onConfirm={async () => {
          if (!resetUser) return;
          await onSendReset(resetUser.id);
          setResetUser(null);
        }}
      />

      <AnimatePresence>
        {banUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.button
              type="button"
              aria-label="Cerrar"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setBanUser(null)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl"
            >
              <h3 className="text-lg font-bold text-slate-900">Confirmar acción de veto</h3>
              <p className="mt-2 text-sm font-medium text-slate-500">
                Selecciona el tipo de acción para <span className="font-bold text-slate-700">{banUser.name}</span>.
              </p>
              <div className="mt-6 space-y-4">
                <select
                  value={banMode}
                  onChange={(e) => setBanMode(e.target.value as "temporary" | "permanent" | "remove")}
                  className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 outline-none focus:border-indigo-400"
                >
                  <option value="temporary">Ban temporal</option>
                  <option value="permanent">Ban permanente</option>
                  <option value="remove">Quitar veto</option>
                </select>
                {banMode === "temporary" && (
                  <input
                    type="number"
                    min={1}
                    value={banMinutes}
                    onChange={(e) => setBanMinutes(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 outline-none focus:border-indigo-400"
                    placeholder="Minutos"
                  />
                )}
              </div>
              <div className="mt-8 flex gap-3">
                <button
                  type="button"
                  onClick={() => setBanUser(null)}
                  className="flex-1 rounded-2xl bg-slate-100 py-3.5 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!banUser) return;
                    if (banMode === "permanent") void onBan(banUser.id, true);
                    if (banMode === "remove") void onBan(banUser.id, false);
                    if (banMode === "temporary") void onBan(banUser.id, false, banMinutes);
                    setBanUser(null);
                  }}
                  className="flex-1 rounded-2xl bg-rose-600 py-3.5 text-sm font-bold text-white transition-colors hover:bg-rose-700"
                >
                  Confirmar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {roleUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.button
              type="button"
              aria-label="Cerrar"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRoleUser(null)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl"
            >
              <h3 className="text-lg font-bold text-slate-900">Confirmar cambio de rol</h3>
              <p className="mt-2 text-sm font-medium text-slate-500">
                Selecciona el nuevo rol para <span className="font-bold text-slate-700">{roleUser.name}</span>.
              </p>
              <div className="mt-6">
                <select
                  value={nextRole}
                  onChange={(e) => setNextRole(e.target.value as "admin" | "user" | "premium")}
                  className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 outline-none focus:border-indigo-400"
                >
                  <option value="user">Usuario</option>
                  <option value="premium">Premium</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              <div className="mt-8 flex gap-3">
                <button
                  type="button"
                  onClick={() => setRoleUser(null)}
                  className="flex-1 rounded-2xl bg-slate-100 py-3.5 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!roleUser) return;
                    void onRole(roleUser.id, nextRole);
                    setRoleUser(null);
                  }}
                  className="flex-1 rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white transition-colors hover:bg-slate-800"
                >
                  Guardar rol
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AdminBackupsView({
  history,
  onExport,
  onImport,
}: {
  history: BackupRow[];
  onExport: () => Promise<void>;
  onImport: (file: File) => Promise<void>;
}) {
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  return (
    <motion.div className="space-y-8 pb-12">
      <header className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-800">Copias de Seguridad</h1>
          <p className="font-medium text-slate-500">Historial y gestión de backups del sistema</p>
        </div>
        <div className="flex items-center gap-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => void onExport()}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-[9px] font-black uppercase tracking-widest text-white shadow-lg shadow-indigo-200"
          >
            <Database size={16} />
            Exportar Excel
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-[9px] font-black uppercase tracking-widest text-white shadow-lg shadow-slate-200"
          >
            <Database size={16} />
            Importar Excel
          </motion.button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              void onImport(f);
              e.currentTarget.value = "";
            }}
          />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <div className="flex items-start gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-6">
          <ShieldAlert className="shrink-0 text-amber-600" size={24} />
          <div className="space-y-2">
            <h4 className="text-[11px] font-black uppercase tracking-widest text-amber-900">Información Crítica</h4>
            <p className="text-[11px] font-bold leading-relaxed text-amber-700">
              Los backups incluyen la data de transacciones, presupuestos y perfiles. Descarga una copia local de seguridad al menos una vez por semana.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-6">
          <Database className="shrink-0 text-indigo-600" size={24} />
          <div className="space-y-2">
            <h4 className="text-[11px] font-black uppercase tracking-widest text-indigo-900">Auto-Mantenimiento</h4>
            <p className="text-[11px] font-bold leading-relaxed text-indigo-700">
              El sistema genera automáticamente un backup diario a las 03:00 AM. Los backups de más de 30 días son eliminados automáticamente.
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-[2rem] border border-slate-100 bg-white shadow-xl shadow-slate-200/50">
        <div className="border-b border-slate-50 px-8 py-5">
          <h3 className="text-[11px] font-black uppercase tracking-[0.18em] text-slate-800">Historial de Backups</h3>
        </div>
        <div className="divide-y divide-slate-50">
          {history.map((backup) => (
            <div key={backup.id} className="group flex flex-col items-center justify-between gap-6 px-8 py-6 transition-colors hover:bg-slate-50/50 md:flex-row">
              <div className="flex items-center gap-6">
                <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl", backup.status === "success" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600")}>
                  <Database size={18} />
                </div>
                <div>
                  <h4 className="mb-1 text-[13px] font-black uppercase tracking-tight text-slate-800">{backup.name}</h4>
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">
                      <Calendar size={12} /> {backup.date}
                    </span>
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">{backup.action === "export" ? "EXPORTACIÓN" : "IMPORTACIÓN"}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className={cn("flex items-center gap-2 rounded-full border px-4 py-1.5 text-[8px] font-black uppercase tracking-[0.2em]", backup.status === "success" ? "border-emerald-100 bg-emerald-50 text-emerald-600" : "border-rose-100 bg-rose-50 text-rose-600")}>
                  {backup.status === "success" ? "Completado" : "Fallido"}
                </div>
              </div>
            </div>
          ))}
          {history.length === 0 && (
            <div className="px-8 py-8 text-sm font-medium text-slate-500">Sin historial todavía.</div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

const AdminPanel: React.FC = () => {
  const token = useFinanceStore((s) => s.accessToken);
  const user = useFinanceStore((s) => s.user);
  const navigate = useNavigate();
  const location = useLocation();
  const today = useMemo(() => new Date(), []);
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [backupHistory, setBackupHistory] = useState<BackupRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [filterMonth, setFilterMonth] = useState(today.getMonth() + 1);
  const [filterYear, setFilterYear] = useState(today.getFullYear());

  const section = useMemo(() => {
    if (location.pathname.startsWith("/admin/users")) return "users";
    if (location.pathname.startsWith("/admin/backups")) return "backups";
    return "dashboard";
  }, [location.pathname]);

  const loadDashboard = async (accessToken: string, month = filterMonth, year = filterYear) => {
    const d = await fetchAdminDashboardApi(accessToken, month, year);
    setDashboard(d);
  };

  const loadSupportData = async (accessToken: string) => {
    const [u, h] = await Promise.all([
      fetchAdminUsersApi(accessToken, true),
      fetchBackupHistoryApi(accessToken),
    ]);
    setUsers(u);
    setBackupHistory(
      h.map((row) => ({
        id: row.id,
        name: row.filename,
        date: row.createdAt.slice(0, 19).replace("T", " "),
        status: row.status,
        action: row.action,
      })),
    );
  };

  useEffect(() => {
    if (user?.role !== "admin") {
      navigate("/", { replace: true });
      return;
    }
  }, [navigate, user?.role]);

  useEffect(() => {
    if (!token || user?.role !== "admin") return;
    void loadDashboard(token, filterMonth, filterYear);
  }, [filterMonth, filterYear, token, user?.role]);

  useEffect(() => {
    if (!token || user?.role !== "admin") return;
    void loadSupportData(token);
  }, [token, user?.role]);

  if (user?.role !== "admin") return null;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-700">
        Panel de Administrador
      </div>
      {msg && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{msg}</div>}
      {section === "dashboard" && (
        <AdminDashboardView
          data={dashboard}
          filterMonth={filterMonth}
          filterYear={filterYear}
          onMonthChange={setFilterMonth}
          onYearChange={setFilterYear}
        />
      )}
      {section === "users" && (
        <AdminUsersView
          users={users}
          onSendReset={async (userId) => {
            if (!token) return;
            const res = await sendAdminResetEmailApi(token, userId);
            setMsg(res.message);
          }}
          onBan={async (userId, permanent, minutes) => {
            if (!token) return;
            const res = await banAdminUserApi(token, userId, permanent ? { permanent: true } : { permanent: false, minutes });
            setMsg(res.message);
            await loadSupportData(token);
          }}
          onRole={async (userId, role) => {
            if (!token) return;
            await updateAdminUserRoleApi(token, userId, role);
            setMsg("Rol actualizado");
            await loadSupportData(token);
          }}
        />
      )}
      {section === "backups" && (
        <AdminBackupsView
          history={backupHistory}
          onExport={async () => {
            if (!token) return;
            try {
              const blob = await exportBackupExcelApi(token);
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `backup_full_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.xlsx`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              URL.revokeObjectURL(url);
              setMsg("Backup exportado en Excel.");
              await loadSupportData(token);
            } catch (e) {
              setMsg((e as Error).message || "No se pudo exportar backup Excel.");
            }
          }}
          onImport={async (file) => {
            if (!token) return;
            try {
              const res = await importBackupExcelApi(token, file);
              setMsg(res.message);
              await loadSupportData(token);
            } catch (e) {
              setMsg((e as Error).message || "No se pudo importar backup Excel.");
            }
          }}
        />
      )}
    </div>
  );
};

export default AdminPanel;
