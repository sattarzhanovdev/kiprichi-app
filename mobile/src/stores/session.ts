import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

export type Account = {
  id: string;
  phone: string;
  name: string;
  email: string;
  avatar_url: string | null;
  city: string | null;
  city_name: string | null;
  language: string;
  display_currency: string;
  last_active_role: string;
  last_workspace_id: string | null;
  referral_code: string;
  initials: string;
  balance: number;
  has_pro: boolean;
};

export type BusinessRole = 'REALTOR' | 'AGENCY' | 'COMPANY' | 'DEVELOPER';
export type Cabinet = {
  key: string; kind: 'b2c' | 'b2b'; workspaceId: string | null; title?: string;
  orgType?: Exclude<BusinessRole, 'REALTOR'>;
};

type PendingAction = (() => void) | null;

type State = {
  ready: boolean;
  access: string | null;
  refresh: string | null;
  account: Account | null;
  cabinet: Cabinet;
  cityId: string | null;
  cityName: string;
  language: string;
  onboardingDone: boolean;
  deviceId: string;
  authSheet: { open: boolean; reason?: string };
  cabinetSheet: boolean;
  pendingAction: PendingAction;
  hydrate: () => Promise<void>;
  setTokens: (access: string, refresh: string) => Promise<void>;
  setAccount: (a: Account | null) => void;
  setCabinet: (c: Cabinet) => Promise<void>;
  setCity: (id: string, name: string) => Promise<void>;
  setLanguage: (l: string) => Promise<void>;
  finishOnboarding: () => Promise<void>;
  logout: () => Promise<void>;
  requireAuth: (action: () => void, reason?: string) => void;
  closeAuth: () => void;
  runPending: () => void;
  openCabinets: (v: boolean) => void;
};

const B2C: Cabinet = { key: 'b2c', kind: 'b2c', workspaceId: null };

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export const useSession = create<State>((set, get) => ({
  ready: false,
  access: null,
  refresh: null,
  account: null,
  cabinet: B2C,
  cityId: null,
  cityName: 'Бишкек',
  language: 'ru',
  onboardingDone: false,
  deviceId: '',
  authSheet: { open: false },
  cabinetSheet: false,
  pendingAction: null,

  hydrate: async () => {
    const [access, refresh] = await Promise.all([
      SecureStore.getItemAsync('access'),
      SecureStore.getItemAsync('refresh'),
    ]);
    const raw = await AsyncStorage.multiGet(['cabinet', 'cityId', 'cityName', 'language', 'onboardingDone', 'deviceId']);
    const m = Object.fromEntries(raw);
    let deviceId = m.deviceId;
    if (!deviceId) {
      deviceId = uuid();
      await AsyncStorage.setItem('deviceId', deviceId);
    }
    set({
      access,
      refresh,
      cabinet: m.cabinet ? JSON.parse(m.cabinet) : B2C,
      cityId: m.cityId || null,
      cityName: m.cityName || 'Бишкек',
      language: m.language || 'ru',
      onboardingDone: m.onboardingDone === '1',
      deviceId,
      ready: true,
    });
  },
  setTokens: async (access, refresh) => {
    await SecureStore.setItemAsync('access', access);
    await SecureStore.setItemAsync('refresh', refresh);
    set({ access, refresh });
  },
  setAccount: (account) => set({ account }),
  setCabinet: async (cabinet) => {
    await AsyncStorage.setItem('cabinet', JSON.stringify(cabinet));
    set({ cabinet });
  },
  setCity: async (id, name) => {
    await AsyncStorage.multiSet([['cityId', id], ['cityName', name]]);
    set({ cityId: id, cityName: name });
  },
  setLanguage: async (language) => {
    await AsyncStorage.setItem('language', language);
    set({ language });
  },
  finishOnboarding: async () => {
    await AsyncStorage.setItem('onboardingDone', '1');
    set({ onboardingDone: true });
  },
  logout: async () => {
    await SecureStore.deleteItemAsync('access');
    await SecureStore.deleteItemAsync('refresh');
    await AsyncStorage.setItem('cabinet', JSON.stringify(B2C));
    set({ access: null, refresh: null, account: null, cabinet: B2C });
  },
  requireAuth: (action, reason) => {
    if (get().access) action();
    else set({ pendingAction: action, authSheet: { open: true, reason } });
  },
  closeAuth: () => set({ authSheet: { open: false } }),
  runPending: () => {
    const a = get().pendingAction;
    set({ pendingAction: null });
    if (a) setTimeout(a, 300);
  },
  openCabinets: (v) => set({ cabinetSheet: v }),
}));
