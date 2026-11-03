import { request } from '../request';

export function fetchAuditLogs(params: Api.Admin.AuditLogListParams) {
  return request<Api.Admin.AuditLogList>({ url: '/api/admin/v1/audit/logs', params });
}

export function fetchAuditLogDetail(id: number) {
  return request<Api.Admin.AuditLogItem>({ url: `/api/admin/v1/audit/logs/${id}` });
}

export function fetchAuditRetention() {
  return request<Api.Admin.AuditRetentionStatus>({ url: '/api/admin/v1/audit/retention' });
}

export function fetchRunAuditRetention(dryRun: boolean) {
  return request<Api.Admin.AuditRetentionRunResult>({
    url: '/api/admin/v1/audit/retention/run',
    method: 'post',
    data: { dry_run: dryRun }
  });
}

export function fetchAdminManagers(params: Api.Admin.AdminManagerListParams) {
  return request<Api.Admin.AdminManagerList>({ url: '/api/admin/v1/admins/', params });
}

export function fetchCreateAdminManager(data: Api.Admin.CreateAdminManagerParams) {
  return request<null>({ url: '/api/admin/v1/admins/', method: 'post', data });
}

export function fetchUpdateAdminManager(userId: number, data: Api.Admin.UpdateAdminManagerParams) {
  return request<null>({ url: `/api/admin/v1/admins/${userId}`, method: 'put', data });
}

export function fetchRevokeAdminSessions(userId: number, reason: string) {
  return request<null>({
    url: `/api/admin/v1/admins/${userId}/revoke-sessions`,
    method: 'post',
    data: { reason }
  });
}
