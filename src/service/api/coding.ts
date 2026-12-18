import { request } from '../request';

export function fetchCodingAccountDetail(userId: number) {
  return request<Api.Admin.CodingAccountSnapshot>({
    url: `/api/admin/v1/coding/accounts/${userId}`
  });
}

export function fetchAdjustCodingQuota(userId: number, data: Api.Admin.AdjustCodingQuotaParams) {
  return request<Api.Admin.AdjustCodingQuotaResult>({
    url: `/api/admin/v1/coding/accounts/${userId}/adjust`,
    method: 'post',
    data
  });
}

export function fetchUpdateCodingAccountStatus(userId: number, data: Api.Admin.UpdateCodingAccountStatusParams) {
  return request<Api.Admin.AdjustCodingQuotaResult>({
    url: `/api/admin/v1/coding/accounts/${userId}/status`,
    method: 'put',
    data
  });
}

export function fetchCodingLedger(userId: number, params: { page: number; page_size: number }) {
  return request<Api.Admin.CodingLedger>({
    url: `/api/admin/v1/coding/accounts/${userId}/ledger`,
    params
  });
}
