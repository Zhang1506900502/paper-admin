import { request } from '@/service/request';

export interface FrontendAccessSettings {
  enabled: boolean;
  username: string;
  password: string;
  version: number;
  updated_at: string;
}

export function fetchFrontendAccess() {
  return request<FrontendAccessSettings>({ url: '/api/admin/v1/frontend-access/' });
}

export function saveFrontendAccess(
  settings: Pick<FrontendAccessSettings, 'enabled' | 'password' | 'version'>,
  reason: string
) {
  return request<FrontendAccessSettings>({
    url: '/api/admin/v1/frontend-access/',
    method: 'put',
    data: { ...settings, reason }
  });
}
