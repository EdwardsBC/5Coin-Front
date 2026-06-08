/**
 * Desacoplado del store para usar desde api/client sin imports circulares.
 * Una sola entrada cuando la API rechaza una petición ya autenticada (401 / 403).
 */
type SessionInvalidListener = () => void;

let listener: SessionInvalidListener | null = null;

export function setSessionInvalidationListener(cb: SessionInvalidListener | null): void {
  listener = cb;
}

/** Notifica que hay que cerrar sesión (token rechazado en una petición con Bearer). */
export function notifySessionInvalidated(): void {
  try {
    listener?.();
  } catch {
    /* noop */
  }
}
