import React, { useCallback, useEffect, useState } from "react";
import { sendAlertsTestEmailApi } from "../api/financeApi";
import { useFinanceStore } from "../store/useFinanceStore";
import type { UserAlerts } from "../types/finance";
import { isDisplayCountryCode } from "../lib/currencyDisplay";
import { LATAM_COUNTRIES, type DisplayCountryCode } from "../constants";
import { Bell, Mail, ShieldAlert, Zap, CheckCircle2, Database, Globe, Clock, Star, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { NAV_ITEMS } from "../constants/navigation";
import { cn } from "../lib/utils";
import { ConfirmDialog } from "../components/ConfirmDialog";

const defaultAlerts = (): UserAlerts => ({
  paymentDaysBefore: 3,
  salaryDaysBefore: 1,
  budgetThreshold: 80,
  antExpenseAlert: true,
});

const Settings: React.FC = () => {
  const user = useFinanceStore((s) => s.user);
  const accessToken = useFinanceStore((s) => s.accessToken);
  const updateUserProfile = useFinanceStore((s) => s.updateUserProfile);
  const resetMyData = useFinanceStore((s) => s.resetMyData);
  const [error, setError] = useState<string | null>(null);
  const [savingLocalization, setSavingLocalization] = useState(false);
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [savingFavorites, setSavingFavorites] = useState(false);
  const [successLocalization, setSuccessLocalization] = useState(false);
  const [successAlerts, setSuccessAlerts] = useState(false);
  const [successFavorites, setSuccessFavorites] = useState(false);
  const [alerts, setAlerts] = useState<UserAlerts>(() => defaultAlerts());
  const [displayCountry, setDisplayCountry] = useState<DisplayCountryCode>("PE");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [readyToAutosave, setReadyToAutosave] = useState(false);
  const [testEmailBusy, setTestEmailBusy] = useState(false);
  const [testEmailBanner, setTestEmailBanner] = useState<string | null>(null);
  const [resetDataOpen, setResetDataOpen] = useState(false);
  const [resetDataSuccess, setResetDataSuccess] = useState<string | null>(null);

  const saveLocalization = useCallback(
    async (nextDisplayCountry: DisplayCountryCode) => {
      setError(null);
      setSavingLocalization(true);
      try {
        await updateUserProfile({ preferences: { displayCountry: nextDisplayCountry } });
        setSuccessLocalization(true);
        window.setTimeout(() => setSuccessLocalization(false), 1800);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setSavingLocalization(false);
      }
    },
    [updateUserProfile],
  );

  const saveAlerts = useCallback(
    async (nextAlerts: UserAlerts) => {
      setError(null);
      setSavingAlerts(true);
      try {
        await updateUserProfile({ preferences: { alerts: nextAlerts } });
        setSuccessAlerts(true);
        window.setTimeout(() => setSuccessAlerts(false), 1800);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setSavingAlerts(false);
      }
    },
    [updateUserProfile],
  );

  const saveFavorites = useCallback(
    async (nextFavorites: string[]) => {
      setError(null);
      setSavingFavorites(true);
      try {
        await updateUserProfile({ preferences: { favorites: nextFavorites } });
        setSuccessFavorites(true);
        window.setTimeout(() => setSuccessFavorites(false), 1800);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setSavingFavorites(false);
      }
    },
    [updateUserProfile],
  );

  const sendAlertsTestEmail = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    setTestEmailBanner(null);
    setTestEmailBusy(true);
    try {
      const res = await sendAlertsTestEmailApi(accessToken, alerts);
      setTestEmailBanner(res.message);
      window.setTimeout(() => setTestEmailBanner(null), 5000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTestEmailBusy(false);
    }
  }, [accessToken, alerts]);

  useEffect(() => {
    if (user?.preferences?.alerts) {
      setAlerts({ ...defaultAlerts(), ...user.preferences.alerts });
    }
    const dc = user?.preferences?.displayCountry;
    setDisplayCountry(typeof dc === "string" && isDisplayCountryCode(dc) ? dc : "PE");
    setFavorites((user?.preferences?.favorites ?? []).slice(0, 5));
    setReadyToAutosave(true);
  }, [user]);

  useEffect(() => {
    if (!readyToAutosave || !user) return;
    const timer = window.setTimeout(() => {
      if (user.preferences.displayCountry !== displayCountry) {
        void saveLocalization(displayCountry);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [displayCountry, readyToAutosave, saveLocalization, user]);

  useEffect(() => {
    if (!readyToAutosave || !user) return;
    const current = user.preferences.alerts;
    const sameAlerts =
      current.paymentDaysBefore === alerts.paymentDaysBefore &&
      current.salaryDaysBefore === alerts.salaryDaysBefore &&
      current.budgetThreshold === alerts.budgetThreshold &&
      current.antExpenseAlert === alerts.antExpenseAlert;
    if (sameAlerts) return;
    const timer = window.setTimeout(() => void saveAlerts(alerts), 500);
    return () => window.clearTimeout(timer);
  }, [alerts, readyToAutosave, saveAlerts, user]);

  return (
    <div className="w-full space-y-8 pb-12">
      <header>
        <h1 className="text-3xl font-bold text-slate-800">Configuración</h1>
        <p className="text-slate-500">Personaliza tu experiencia, alertas y moneda local.</p>
      </header>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-8">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 p-8">
            <div className="rounded-xl bg-indigo-600 p-3 text-white"><Globe size={24} /></div>
            <div>
              <h3 className="text-xl font-bold text-slate-800">Localización</h3>
              <p className="text-sm text-slate-500">Define tu país para ajustar la moneda del sistema.</p>
            </div>
          </div>
          <div className="p-8">
            <label className="mb-2 block text-[10px] font-black uppercase tracking-widest text-slate-400">País de visualización</label>
            <select
              className="w-full max-w-md cursor-pointer rounded-2xl border-2 border-slate-100 bg-slate-50 px-5 py-4 font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
              value={displayCountry}
              onChange={(e) => setDisplayCountry(e.target.value as DisplayCountryCode)}
            >
              {LATAM_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>{c.name} ({c.symbol} {c.currency})</option>
              ))}
            </select>
            <p className="mt-3 text-xs text-slate-500">Guardado automático activado para Localización.</p>
            {savingLocalization && <p className="mt-2 text-xs font-medium text-indigo-600">Guardando cambios…</p>}
            {successLocalization && <p className="mt-2 text-xs font-bold text-emerald-600">Configuración guardada</p>}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 }} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 p-8">
            <div className="rounded-xl bg-amber-500 p-3 text-white"><Star size={24} /></div>
            <div>
              <h3 className="text-xl font-bold text-slate-800">Favoritos</h3>
              <p className="text-sm text-slate-500">Elige hasta 5 accesos del sidebar para mostrarlos en móvil abajo.</p>
            </div>
          </div>
          <div className="space-y-4 p-8">
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">Seleccionados: {favorites.length}/5</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {NAV_ITEMS.map((item) => {
                const selected = favorites.includes(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => {
                      let nextFavorites: string[] = favorites;
                      if (selected) nextFavorites = favorites.filter((p) => p !== item.path);
                      else if (favorites.length < 5) nextFavorites = [...favorites, item.path];
                      else return;
                      setFavorites(nextFavorites);
                      void saveFavorites(nextFavorites);
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition",
                      selected ? "border-amber-200 bg-amber-50 text-amber-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    <span className="text-sm font-bold">{item.label}</span>
                    <Star size={16} className={cn(selected && "fill-amber-400 text-amber-500")} />
                  </button>
                );
              })}
            </div>
            {favorites.length >= 5 && <p className="text-xs font-medium text-amber-700">Límite alcanzado. Quita uno para agregar otro.</p>}
            <p className="text-xs text-slate-500">Guardado automático activado para Favoritos.</p>
            {savingFavorites && <p className="text-xs font-medium text-indigo-600">Guardando cambios…</p>}
            {successFavorites && <p className="text-xs font-bold text-emerald-600">Configuración guardada</p>}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 p-8">
            <div className="rounded-xl bg-indigo-600 p-3 text-white"><Bell size={24} /></div>
            <div>
              <h3 className="text-xl font-bold text-slate-800">Alertas de Correo</h3>
              <p className="text-sm text-slate-500">Recibe notificaciones importantes en <span className="font-medium text-slate-700">{user?.email}</span></p>
            </div>
          </div>
          <div className="space-y-10 p-8">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-md"><div className="mb-1 flex items-center gap-2"><Clock size={18} className="text-indigo-600" /><h4 className="font-bold text-slate-800">Aviso de Pagos</h4></div><p className="text-sm text-slate-500">¿Cuántos días antes de que venza un pago quieres que te avisemos por correo?</p></div>
              <div className="flex items-center gap-3"><input type="range" min={1} max={10} className="w-48" value={alerts.paymentDaysBefore} onChange={(e) => setAlerts({ ...alerts, paymentDaysBefore: Number(e.target.value) })} /><span className="flex h-10 w-12 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 font-bold text-indigo-700">{alerts.paymentDaysBefore}d</span></div>
            </div>
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-md"><div className="mb-1 flex items-center gap-2"><Clock size={18} className="text-indigo-600" /><h4 className="font-bold text-slate-800">Aviso antes de nómina</h4></div><p className="text-sm text-slate-500">Días de referencia para recordatorios de sueldo.</p></div>
              <div className="flex items-center gap-3"><input type="range" min={0} max={7} className="w-48" value={alerts.salaryDaysBefore} onChange={(e) => setAlerts({ ...alerts, salaryDaysBefore: Number(e.target.value) })} /><span className="flex h-10 w-12 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 font-bold text-indigo-700">{alerts.salaryDaysBefore}d</span></div>
            </div>
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-md"><div className="mb-1 flex items-center gap-2"><ShieldAlert size={18} className="text-rose-500" /><h4 className="font-bold text-slate-800">Límite de Presupuesto</h4></div><p className="text-sm text-slate-500">Avisar cuando mis gastos mensuales lleguen al:</p></div>
              <div className="flex items-center gap-3"><input type="range" min={50} max={100} step={5} className="w-48" value={alerts.budgetThreshold} onChange={(e) => setAlerts({ ...alerts, budgetThreshold: Number(e.target.value) })} /><span className="flex h-10 w-12 items-center justify-center rounded-xl border border-rose-100 bg-rose-50 font-bold text-rose-700">{alerts.budgetThreshold}%</span></div>
            </div>
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-md"><div className="mb-1 flex items-center gap-2"><Zap size={18} className="text-amber-500" /><h4 className="font-bold text-slate-800">Control de Gastos Hormiga</h4></div><p className="text-sm text-slate-500">Enviar reporte diario si detectamos demasiados gastos hormiga.</p></div>
              <label className="relative inline-flex cursor-pointer items-center"><input type="checkbox" className="peer sr-only" checked={alerts.antExpenseAlert} onChange={(e) => setAlerts({ ...alerts, antExpenseAlert: e.target.checked })} /><div className="peer h-6 w-11 rounded-full bg-slate-200 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-indigo-600 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none" /></label>
            </div>
          </div>
          <div className="flex flex-col items-stretch justify-between gap-4 border-t border-slate-100 bg-slate-50 p-8 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              {successAlerts && (<motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-1 text-sm font-bold text-emerald-600"><CheckCircle2 size={16} /> Configuración guardada</motion.div>)}
              {savingAlerts && <p className="text-sm font-medium text-indigo-600">Guardando cambios…</p>}
              {testEmailBanner && (<motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-1 text-sm font-bold text-emerald-700"><Mail size={16} /> {testEmailBanner}</motion.div>)}
              <p className="text-sm text-slate-500">Guardado automático activado para Alertas de Correo.</p>
            </div>
            <button
              type="button"
              disabled={testEmailBusy || !accessToken}
              onClick={() => void sendAlertsTestEmail()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl border-2 border-indigo-200 bg-white px-5 py-3.5 text-sm font-bold text-indigo-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {testEmailBusy ? <Loader2 size={18} className="animate-spin" /> : <Mail size={18} />}
              Enviar correo de prueba
            </button>
          </div>
        </motion.div>

        <div className="flex flex-col gap-6 md:flex-row">
          <div className="flex flex-1 items-center gap-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600"><Mail size={20} /></div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-slate-400">Estado de correo</p><p className="text-sm font-bold text-slate-800">{user?.emailVerified ? "Cuenta verificada" : "Pendiente de verificación"}</p></div>
          </div>
          <div className="flex flex-1 items-center gap-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600"><Database size={20} /></div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-slate-400">Copia de seguridad</p><p className="text-sm font-bold text-slate-800">Sincronizados con el servidor 5Coin</p></div>
          </div>
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="overflow-hidden rounded-3xl border border-rose-200 bg-white shadow-xl">
          <div className="flex items-center gap-3 border-b border-rose-100 bg-rose-50 p-8">
            <div className="rounded-xl bg-rose-600 p-3 text-white"><Database size={24} /></div>
            <div>
              <h3 className="text-xl font-bold text-slate-800">Zona peligrosa</h3>
              <p className="text-sm text-slate-500">Reinicia por completo los datos de esta cuenta sin afectar a otros usuarios.</p>
            </div>
          </div>
          <div className="flex flex-col gap-4 p-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-slate-800">Borrar todo</p>
              <p className="mt-1 text-sm text-slate-500">
                Elimina movimientos, metas, pagos, sueldos, presupuesto, foto y preferencias personalizadas de esta cuenta.
                Tu usuario, correo y acceso seguirán activos.
              </p>
              {resetDataSuccess ? <p className="mt-3 text-sm font-bold text-emerald-600">{resetDataSuccess}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setResetDataSuccess(null);
                setResetDataOpen(true);
              }}
              className="inline-flex shrink-0 items-center justify-center rounded-2xl bg-rose-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-rose-700"
            >
              Borrar todo
            </button>
          </div>
        </motion.div>
      </div>

      <ConfirmDialog
        open={resetDataOpen}
        onClose={() => setResetDataOpen(false)}
        title="¿Borrar todos tus datos?"
        description="Se eliminarán todos los movimientos, metas, pagos, sueldos, presupuesto, foto y preferencias de esta cuenta. Tu usuario seguirá existiendo, pero quedará como recién creado."
        confirmLabel="Sí, borrar todo"
        cancelLabel="Cancelar"
        variant="danger"
        onConfirm={async () => {
          setError(null);
          try {
            const message = await resetMyData();
            setResetDataSuccess(message);
            window.setTimeout(() => setResetDataSuccess(null), 5000);
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      />
    </div>
  );
};

export default Settings;
