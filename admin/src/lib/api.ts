/** Клиент admin-api: JWT сотрудника в localStorage, автообновление токена, единый формат ошибок DRF. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8010").replace(/\/$/, "");

export class ApiError extends Error {
  code: string;
  status: number;
  details: Record<string, unknown>;
  constructor(status: number, body: any) {
    super(body?.error?.message || `Ошибка ${status}`);
    this.status = status;
    this.code = body?.error?.code || "error";
    this.details = body?.error?.details || {};
  }
}

const store = {
  get access() {
    return typeof window === "undefined" ? null : localStorage.getItem("adm_access");
  },
  get refresh() {
    return typeof window === "undefined" ? null : localStorage.getItem("adm_refresh");
  },
  set(access: string, refresh: string) {
    localStorage.setItem("adm_access", access);
    localStorage.setItem("adm_refresh", refresh);
  },
  clear() {
    localStorage.removeItem("adm_access");
    localStorage.removeItem("adm_refresh");
  },
};
export const tokens = store;

async function refresh(): Promise<boolean> {
  if (!store.refresh) return false;
  const r = await fetch(`${API_URL}/api/v1/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: store.refresh }),
  });
  if (!r.ok) {
    store.clear();
    return false;
  }
  const d = await r.json();
  store.set(d.access, d.refresh);
  return true;
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; params?: Record<string, any>; headers?: Record<string, string> } = {}, retry = true): Promise<T> {
  const url = new URL(path.startsWith("http") ? path : `${API_URL}${path.startsWith("/api") ? "" : "/admin-api"}${path}`);
  Object.entries(opts.params || {}).forEach(([k, v]) => v !== undefined && v !== "" && v !== null && url.searchParams.set(k, String(v)));
  const r = await fetch(url, {
    method: opts.method || "GET",
    headers: {
      "Content-Type": "application/json",
      "Accept-Language": "ru",
      ...(store.access ? { Authorization: `Bearer ${store.access}` } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (r.status === 401 && retry && (await refresh())) return api(path, opts, false);
  if (r.status === 401) {
    store.clear();
    if (typeof window !== "undefined" && !location.pathname.startsWith("/login")) location.href = "/login";
  }
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(r.status, data);
  return data as T;
}

export function uuid() {
  return crypto.randomUUID();
}
