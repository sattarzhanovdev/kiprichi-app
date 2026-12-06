/** Клиент API кабинета: JWT пользователя и выбранное рабочее пространство в localStorage, единый формат ошибок. */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const loginPath = "/login";
export const apiOrigin = () => (
  process.env.NEXT_PUBLIC_API_URL || (basePath ? window.location.origin : "http://localhost:8010")
).replace(/\/$/, "");

export class ApiError extends Error {
  code: string;
  status: number;
  details: Record<string, any>;
  constructor(status: number, body: any) {
    super(body?.error?.message || (status ? `Ошибка ${status}` : "Нет соединения с сервером"));
    this.status = status;
    this.code = body?.error?.code || "error";
    this.details = body?.error?.details || {};
  }
}

const read = (k: string) => (typeof window === "undefined" ? null : localStorage.getItem(k));

export const session = {
  get access() { return read("cab_access"); },
  get refresh() { return read("cab_refresh"); },
  get workspace() { return read("cab_ws"); },
  setTokens(access: string, refresh: string) {
    localStorage.setItem("cab_access", access);
    localStorage.setItem("cab_refresh", refresh);
  },
  setWorkspace(id: string) { localStorage.setItem("cab_ws", id); },
  clear() { ["cab_access", "cab_refresh", "cab_ws"].forEach((k) => localStorage.removeItem(k)); },
};

let refreshing: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  if (!session.refresh) return false;
  refreshing = refreshing ?? (async () => {
    const r = await fetch(`${apiOrigin()}/api/v1/auth/token/refresh/`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh: session.refresh }),
    }).catch(() => null);
    if (!r?.ok) return false;
    const d = await r.json();
    session.setTokens(d.access, d.refresh);
    return true;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

type Opts = { method?: string; body?: unknown; params?: Record<string, any>; headers?: Record<string, string>; personal?: boolean };

export async function api<T = any>(path: string, opts: Opts = {}, retry = true): Promise<T> {
  const url = new URL(path.startsWith("http") ? path : `${apiOrigin()}/api/v1${path}`);
  Object.entries(opts.params || {}).forEach(([k, v]) => v !== undefined && v !== "" && v !== null && url.searchParams.set(k, String(v)));
  const r = await fetch(url, {
    method: opts.method || "GET",
    headers: {
      "Content-Type": "application/json",
      "Accept-Language": "ru",
      "X-App-Version": "web-cabinet",
      ...(session.access ? { Authorization: `Bearer ${session.access}` } : {}),
      ...(session.workspace && !opts.personal ? { "X-Workspace-Id": session.workspace } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  }).catch(() => null);
  if (!r) throw new ApiError(0, null);
  if (r.status === 401 && retry && (await refresh())) return api(path, opts, false);
  if (r.status === 401) {
    session.clear();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- полная перезагрузка сбрасывает данные прошлого кабинета
    if (typeof window !== "undefined" && !location.pathname.endsWith(loginPath)) location.assign(`${basePath}${loginPath}`);
  }
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(r.status, data);
  return data as T;
}

export const post = <T = any>(path: string, body?: unknown, opts: Opts = {}) => api<T>(path, { ...opts, method: "POST", body: body ?? {} });
export const patch = <T = any>(path: string, body?: unknown) => api<T>(path, { method: "PATCH", body });
export const del = <T = any>(path: string) => api<T>(path, { method: "DELETE" });
export const idem = () => ({ "Idempotency-Key": crypto.randomUUID() });
