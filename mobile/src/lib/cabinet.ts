import { useQuery } from '@tanstack/react-query';

import { get } from '@/api/client';
import { BusinessRole, useSession } from '@/stores/session';

export const cabinetTitles: Record<BusinessRole, string> = {
  REALTOR: 'Кабинет риелтора',
  AGENCY: 'Кабинет агентства',
  COMPANY: 'Кабинет компании',
  DEVELOPER: 'Кабинет застройщика',
};

/** Подписи источников лида для чипов. */
export const SOURCE_TAG: Record<string, string> = {
  CATALOG_CALL: 'Звонок', CATALOG_WHATSAPP: 'WhatsApp', CATALOG_TELEGRAM: 'Telegram', REELS: 'Reels',
  REALTOR_REQUEST: 'Подбор риелтора', MANUAL: 'Вручную', RECOMMENDATION: 'Рекомендация', COMPLEX_FORM: 'Форма ЖК',
};

export function useBusinessRole() {
  const cabinet = useSession((state) => state.cabinet);
  // Resolve the role for cabinets saved before the organization type was persisted.
  const needsType = cabinet.kind === 'b2b' && cabinet.key.startsWith('org:') && !cabinet.orgType;
  const query = useQuery({
    queryKey: ['cabinet-role', cabinet.key],
    queryFn: () => get<{ cabinets: { key: string; org_type?: Exclude<BusinessRole, 'REALTOR'> }[] }>(
      '/me/cabinets/', undefined, { b2c: true },
    ),
    enabled: needsType,
    staleTime: 60_000,
  });
  const organizationType = cabinet.orgType ?? query.data?.cabinets.find((entry) => entry.key === cabinet.key)?.org_type;
  const role: BusinessRole = organizationType ?? 'REALTOR';
  const error = needsType && !organizationType
    ? query.error ?? (query.isSuccess ? new Error('Кабинет организации недоступен') : null)
    : null;
  return { role, loading: needsType && query.isPending, error, retry: query.refetch };
}
