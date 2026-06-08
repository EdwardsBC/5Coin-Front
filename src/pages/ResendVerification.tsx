import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Coins, Mail } from "lucide-react";
import { motion } from "motion/react";
import { resendVerificationRequest } from "../api/financeApi";

const ResendVerification: React.FC = () => {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!email) return;
    setLoading(true);
    try {
      const { message } = await resendVerificationRequest(email);
      setSuccess(message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden"
      >
        <div className="p-8 pb-0 text-center">
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center text-white mx-auto mb-6 shadow-lg shadow-indigo-200">
            <Coins size={32} />
          </div>
          <h1 className="text-3xl font-bold text-slate-800">Reenviar verificación</h1>
          <p className="text-slate-500 mt-2">Te enviaremos otro enlace si el correo no está verificado</p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          {error && (
            <div className="rounded-2xl bg-rose-50 text-rose-700 text-sm font-medium px-4 py-3 border border-rose-100">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-2xl bg-emerald-50 text-emerald-800 text-sm font-medium px-4 py-3 border border-emerald-100">
              {success}
            </div>
          )}
          <div className="relative group">
            <Mail
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors"
              size={20}
            />
            <input
              type="email"
              placeholder="usuario@ejemplo.com"
              required
              className="w-full pl-12 pr-4 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 transition-all outline-none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-60 disabled:pointer-events-none"
          >
            {loading ? "Enviando…" : "Reenviar correo"}
          </button>
        </form>

        <div className="p-6 bg-slate-50 text-center border-t border-slate-100">
          <Link to="/login" className="text-sm text-indigo-600 font-bold hover:underline">
            Volver al inicio de sesión
          </Link>
        </div>
      </motion.div>
    </div>
  );
};

export default ResendVerification;
