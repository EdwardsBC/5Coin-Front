import React, { useLayoutEffect, useRef, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useFinanceStore } from './store/useFinanceStore';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Savings from './pages/Savings';
import Simulator from './pages/Simulator';
import SavingsReview from './pages/SavingsReview';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import VerifyEmail from './pages/VerifyEmail';
import ResendVerification from './pages/ResendVerification';
import { motion, AnimatePresence } from 'motion/react';
import { Menu } from 'lucide-react';

import BottomNav from './components/BottomNav';
import UserMenu from './components/UserMenu';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import Expenses from './pages/Expenses';
import Payments from './pages/Payments';
import Salary from './pages/Salary';
import SideHustles from './pages/SideHustles';
import { setCurrencyDisplayFromCountry } from './lib/currencyDisplay';
import { setSessionInvalidationListener } from './auth/sessionInvalidation';
import AdminPanel from './pages/AdminPanel';
import { trackSidebarVisitApi } from './api/financeApi';
import { NAV_ITEMS } from './constants/navigation';

/** Cierre de sesión global cuando cualquier llamada API con Bearer recibe 401 o 403. */
function SyncAuthInvalidationLogout() {
  useLayoutEffect(() => {
    setSessionInvalidationListener(() => {
      useFinanceStore.getState().logout();
    });
    return () => setSessionInvalidationListener(null);
  }, []);
  return null;
}

// Protected Layout component
const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 1024,
  );
  const mainRef = useRef<HTMLElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const displayCountry = useFinanceStore((s) => s.user?.preferences.displayCountry ?? "PE");
  const role = useFinanceStore((s) => s.user?.role ?? "user");
  const token = useFinanceStore((s) => s.accessToken);
  const isInAdminPanel = location.pathname.startsWith("/admin");
  useLayoutEffect(() => {
    setCurrencyDisplayFromCountry(displayCountry);
  }, [displayCountry]);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth >= 1024) return;
    mainRef.current?.scrollTo({ top: 0, behavior: "auto" });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  useLayoutEffect(() => {
    if (!token) return;
    const hit = NAV_ITEMS.find((x) => x.path === location.pathname);
    if (!hit) return;
    void trackSidebarVisitApi(token, hit.path, hit.label);
  }, [location.pathname, token]);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      <Sidebar isOpen={isSidebarOpen} setIsOpen={setIsSidebarOpen} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/80 px-3 py-2.5 backdrop-blur-md md:px-8 md:py-3">
          <div className="flex items-center gap-3 md:gap-4">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="rounded-xl p-1.5 text-slate-600 transition-colors hover:bg-slate-100 md:p-2"
              aria-label={isSidebarOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={isSidebarOpen}
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-2 lg:hidden" aria-hidden>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white shadow-sm md:h-8 md:w-8 md:text-sm">
                5
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {role === "admin" && (
              <button
                type="button"
                onClick={() => navigate(isInAdminPanel ? "/" : "/admin/dashboard")}
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
              >
                {isInAdminPanel ? "Panel de Usuario" : "Panel de Administrador"}
              </button>
            )}
            <UserMenu />
          </div>
        </header>

        <main ref={mainRef} className="flex-1 overflow-y-auto p-3 pb-24 md:p-8 lg:pb-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>

        <BottomNav />
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const isAuthenticated = useFinanceStore((state) => state.isAuthenticated);

  return (
    <Router>
      <SyncAuthInvalidationLogout />
      <Routes>
        <Route
          path="/login"
          element={!isAuthenticated ? <Login /> : <Navigate to="/" replace />}
        />
        <Route
          path="/register"
          element={!isAuthenticated ? <Register /> : <Navigate to="/" replace />}
        />
        <Route
          path="/forgot-password"
          element={!isAuthenticated ? <ForgotPassword /> : <Navigate to="/" replace />}
        />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route
          path="/resend-verification"
          element={!isAuthenticated ? <ResendVerification /> : <Navigate to="/" replace />}
        />

        <Route
          path="/"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Dashboard />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          path="/transactions"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Transactions />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route path="/historico" element={<Navigate to="/transactions" replace />} />

        <Route
          path="/expenses"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Expenses />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          path="/payments"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Payments />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          path="/salary"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Salary />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          path="/side-hustles"
          element={
            isAuthenticated ? (
              <AppLayout>
                <SideHustles />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          path="/savings"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Savings />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          path="/categories"
          element={<Navigate to="/savings" replace />}
        />

        <Route
          path="/simulator"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Simulator />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route path="/goals" element={<Navigate to="/savings-review" replace />} />

        <Route
          path="/savings-review"
          element={
            isAuthenticated ? (
              <AppLayout>
                <SavingsReview />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          path="/profile"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Profile />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          path="/settings"
          element={
            isAuthenticated ? (
              <AppLayout>
                <Settings />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            isAuthenticated ? (
              <AppLayout>
                <AdminPanel />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/admin/users"
          element={
            isAuthenticated ? (
              <AppLayout>
                <AdminPanel />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/admin/backups"
          element={
            isAuthenticated ? (
              <AppLayout>
                <AdminPanel />
              </AppLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
};

export default App;
