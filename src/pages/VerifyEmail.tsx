import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Coins } from "lucide-react";
import { motion } from "motion/react";
import { verifyEmailRequest } from "../api/financeApi";
import { useFinanceStore } from "../store/useFinanceStore";

const VerifyEmail: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const setSessionFromToken = useFinanceStore((s) => s.setSessionFromToken);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!token) {
        setError("Enlace incompleto. Revisa el correo o solicita uno nuevo.");
        return;
      }
      try {
        const { access_token } = await verifyEmailRequest(token);
        const result = await setSessionFromToken(access_token);
        if (cancelled) return;
        if (result.ok) {
          setMessage("Correo verificado. Entrando…");
          navigate("/", { replace: true });
        } else {
          setError(result.error ?? "No se pudo cargar la sesión");
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, navigate, setSessionFromToken]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden p-8 text-center"
      >
        <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center text-white mx-auto mb-6 shadow-lg shadow-indigo-200">
          <Coins size={32} />
        </div>
        <h1 className="text-2xl font-bold text-slate-800">Verificando correo</h1>
        {message && <p className="text-emerald-700 mt-4 text-sm font-medium">{message}</p>}
        {error && <p className="text-rose-700 mt-4 text-sm font-medium">{error}</p>}
        {!message && !error && token && (
          <p className="text-slate-500 mt-4 text-sm">Un momento, estamos validando tu enlace…</p>
        )}
        <div className="mt-8">
          <Link to="/login" className="text-sm text-indigo-600 font-bold hover:underline">
            Ir al inicio de sesión
          </Link>
        </div>
      </motion.div>
    </div>
  );
};

export default VerifyEmail;
