import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { useFinanceStore } from './store/useFinanceStore';

/**
 * Persist de Zustand hidrata de forma asíncrona desde localStorage.
 * Si montamos <App /> antes, el primer pintado ve accessToken/isAuthenticated vacíos → te manda al login al F5.
 * Rehidratamos primero y luego iniciamos sesión desde el servidor si hay token guardado.
 */
async function bootstrap() {
  try {
    await useFinanceStore.persist.rehydrate();
  } catch (e) {
    console.warn('Error al restaurar sesión desde almacenamiento:', e);
  }
  const s = useFinanceStore.getState();
  if (s.accessToken) {
    if (!s.isAuthenticated) {
      useFinanceStore.setState({ isAuthenticated: true });
    }
    void s.hydrate();
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
