import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Coins, Mail, Lock } from 'lucide-react';
import { useFinanceStore } from '../store/useFinanceStore';
import { motion } from 'motion/react';

const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const login = useFinanceStore((state) => state.login);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const registered = searchParams.get('registered') === '1';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email || !password) return;
    setLoading(true);
    try {
      const result = await login(email, password);
      if (result.ok) {
        navigate('/');
      } else {
        setError(result.error ?? 'No se pudo iniciar sesión');
      }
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
          <h1 className="text-3xl font-bold text-slate-800">Bienvenido a 5Coin</h1>
          <p className="text-slate-500 mt-2">Gestiona tus finanzas con inteligencia</p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          {registered && (
            <div className="rounded-2xl bg-indigo-50 text-indigo-800 text-sm font-medium px-4 py-3 border border-indigo-100">
              Cuenta creada. Revisa tu correo y haz clic en el enlace para verificar antes de iniciar sesión.
            </div>
          )}
          {error && (
            <div className="rounded-2xl bg-rose-50 text-rose-700 text-sm font-medium px-4 py-3 border border-rose-100">
              {error}
              {error.toLowerCase().includes('verificar') && (
                <span className="block mt-2">
                  <Link to="/resend-verification" className="text-indigo-700 font-bold underline">
                    Reenviar correo de verificación
                  </Link>
                </span>
              )}
            </div>
          )}
          <div className="space-y-4">
            <div className="relative group">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
              <input 
                type="email" 
                placeholder="usuario@ejemplo.com"
                required
                className="w-full pl-12 pr-4 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 transition-all outline-none"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="relative group">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
              <input 
                type="password" 
                placeholder="••••••••"
                required
                className="w-full pl-12 pr-4 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 transition-all outline-none"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-60 disabled:pointer-events-none"
          >
            {loading ? 'Entrando…' : 'Iniciar Sesión'}
          </button>

          <div className="text-center">
            <Link to="/forgot-password" className="text-sm text-slate-500 hover:text-indigo-600">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
        </form>

        <div className="p-6 bg-slate-50 text-center border-t border-slate-100">
          <p className="text-sm text-slate-500">
            ¿No tienes una cuenta?{' '}
            <Link to="/register" className="text-indigo-600 font-bold hover:underline">
              Regístrate
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
