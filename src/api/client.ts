import { notifySessionInvalidated } from "../auth/sessionInvalidation";

const base = () => {
  const url = import.meta.env.VITE_API_URL as string | undefined;
  if (!url) throw new Error("VITE_API_URL no está definido");
  return url.replace(/\/$/, "");
};

/** Rutas de auth públicas donde un 401/403 puede ser credenciales inválidas, no pérdida de sesión ya abierta. */
function isBearerAuthExcludedPath(apiPath: string): boolean {
  const p = apiPath.split("?")[0] ?? "";
  return (
    p === "/api/v1/auth/login" ||
    p === "/api/v1/auth/register" ||
    p === "/api/v1/auth/verify-email" ||
    p === "/api/v1/auth/resend-verification" ||
    p === "/api/v1/auth/forgot-password" ||
    p === "/api/v1/auth/reset-password"
  );
}

/** Error HTTP con código de estado para distinguir caducidad de sesión de fallos de red. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function isAuthFailureStatus(status: number): boolean {
  return status === 401 || status === 403;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }
  const res = await fetch(`${base()}${path}`, { ...options, headers });
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  let data: { detail?: unknown } | null = null;
  try {
    data = text ? (JSON.parse(text) as { detail?: unknown }) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const hadBearer = Boolean(options.token);
    if (hadBearer && isAuthFailureStatus(res.status) && !isBearerAuthExcludedPath(path)) {
      notifySessionInvalidated();
    }
    const detail = data?.detail;
    const msg =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((d: { msg?: string }) => d.msg).join(", ")
          : res.statusText;
    throw new ApiError(msg || "Error de red", res.status);
  }
  return data as T;
}
