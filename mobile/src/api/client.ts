import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { useSession } from '@/stores/session';

/** Адрес API: EXPO_PUBLIC_API_URL или хост Metro (работает на симуляторе и на телефоне в той же сети). */
function resolveBaseUrl() {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:8010`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:8010' : 'http://localhost:8010';
}

export const API_URL = resolveBaseUrl();
export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

export const api = axios.create({ baseURL: `${API_URL}/api/v1`, timeout: 20000 });

export type ApiErrorBody = {
  error: { code: string; message: string; details?: Record<string, any>; fields?: Record<string, string[]> };
};

export class ApiError extends Error {
  code: string;
  status: number;
  details: Record<string, any>;
  fields: Record<string, string[]>;
  constructor(status: number, body?: ApiErrorBody) {
    super(body?.error?.message || (status ? `Ошибка ${status}` : 'Нет соединения с сервером'));
    this.status = status;
    this.code = body?.error?.code || (status ? 'error' : 'network');
    this.details = body?.error?.details || {};
    this.fields = body?.error?.fields || body?.error?.details?.fields || {};
  }
}

api.interceptors.request.use((config) => {
  const s = useSession.getState();
  config.headers = config.headers ?? {};
  if (s.access) config.headers.Authorization = `Bearer ${s.access}`;
  config.headers['Accept-Language'] = s.language;
  config.headers['X-Device-Id'] = s.deviceId;
  config.headers['X-App-Version'] = APP_VERSION;
  if (s.cabinet.kind === 'b2b' && s.cabinet.workspaceId && !(config as any).b2c) {
    config.headers['X-Workspace-Id'] = s.cabinet.workspaceId;
  }
  return config;
});

let refreshing: Promise<string | null> | null = null;

async function doRefresh(): Promise<string | null> {
  const s = useSession.getState();
  if (!s.refresh) return null;
  try {
    const { data } = await axios.post(`${API_URL}/api/v1/auth/token/refresh/`, { refresh: s.refresh });
    await s.setTokens(data.access, data.refresh);
    return data.access;
  } catch {
    await s.logout();
    return null;
  }
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError<ApiErrorBody>) => {
    const original = error.config as AxiosRequestConfig & { _retry?: boolean };
    if (error.response?.status === 401 && original && !original._retry && useSession.getState().refresh) {
      original._retry = true;
      refreshing = refreshing ?? doRefresh().finally(() => (refreshing = null));
      const token = await refreshing;
      if (token) {
        original.headers = { ...(original.headers || {}), Authorization: `Bearer ${token}` };
        return api(original);
      }
    }
    throw new ApiError(error.response?.status ?? 0, error.response?.data);
  },
);

export function idem() {
  return 'xxxxxxxxxxxx4xxxyxxxxxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export const get = <T = any>(url: string, params?: any, cfg?: any) =>
  api.get<T>(url, { params, ...cfg }).then((r) => r.data);
export const post = <T = any>(url: string, body?: any, cfg?: any) => api.post<T>(url, body, cfg).then((r) => r.data);
export const patch = <T = any>(url: string, body?: any, cfg?: any) => api.patch<T>(url, body, cfg).then((r) => r.data);
export const del = <T = any>(url: string, body?: any, cfg?: any) =>
  api.delete<T>(url, { data: body, ...cfg }).then((r) => r.data);

/** Загрузка файла: presign → upload → complete (ТЗ 9.2, медиа). */
export async function uploadMedia(
  file: { uri: string; mimeType?: string | null; fileName?: string | null; fileSize?: number | null; duration?: number | null },
  kind: 'photo' | 'video' | 'plan',
  propertyId?: string,
  onProgress?: (fraction: number) => void,
) {
  const mime = file.mimeType || (kind === 'video' ? 'video/mp4' : 'image/jpeg');
  const pre = await post('/media/presign/', { kind, mime, size: file.fileSize || 0, property_id: propertyId });
  const form = new FormData();
  form.append('file', { uri: file.uri, name: file.fileName || `upload.${kind === 'video' ? 'mp4' : 'jpg'}`, type: mime } as any);
  await api.post(`/media/${pre.media_id}/upload/`, form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 300000,
    onUploadProgress: onProgress ? ({ progress, loaded, total }) => {
      const fraction = progress ?? (total ? loaded / total : undefined);
      if (fraction !== undefined) onProgress(Math.max(0, Math.min(1, fraction)));
    } : undefined,
  });
  onProgress?.(1);
  return post(`/media/${pre.media_id}/complete/`, { duration: file.duration ? file.duration / 1000 : undefined }, { timeout: 300000 });
}
