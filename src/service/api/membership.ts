import { request } from '../request';

export function fetchAdminSummary() {
  return request<Api.Admin.DashboardSummary>({ url: '/api/admin/v1/dashboard/summary' });
}

export function fetchMembershipPlans() {
  return request<Api.Admin.MembershipPlan[]>({ url: '/api/admin/v1/membership/plans' });
}

export function fetchUpdateMembershipPlan(code: string, data: Api.Admin.UpdateMembershipPlanParams) {
  return request<null>({ url: `/api/admin/v1/membership/plans/${code}`, method: 'put', data });
}

export function fetchFuelPacks() {
  return request<Api.Admin.FuelPack[]>({ url: '/api/admin/v1/membership/fuel-packs' });
}

export function fetchUpdateFuelPack(code: string, data: Api.Admin.UpdateFuelPackParams) {
  return request<null>({ url: `/api/admin/v1/membership/fuel-packs/${code}`, method: 'put', data });
}

export function fetchMembershipOrders(params: Api.Admin.OrderListParams) {
  return request<Api.Admin.OrderList>({ url: '/api/admin/v1/membership/orders', params });
}

export function fetchQuotaUsers(params: Api.Admin.QuotaUserListParams) {
  return request<Api.Admin.QuotaUserList>({ url: '/api/admin/v1/membership/users', params });
}

export function fetchAdjustUserQuota(userId: number, data: Api.Admin.AdjustQuotaParams) {
  return request<{ balance: number }>({
    url: `/api/admin/v1/membership/users/${userId}/adjust`,
    method: 'post',
    data
  });
}

export function fetchRedemptionCodes(params: Api.Admin.RedemptionCodeListParams) {
  return request<Api.Admin.RedemptionCodeList>({ url: '/api/admin/v1/membership/redemption-codes', params });
}

export function fetchCreateRedemptionCode(data: Api.Admin.RedemptionCodeParams) {
  return request<Api.Admin.RedemptionCode>({ url: '/api/admin/v1/membership/redemption-codes', method: 'post', data });
}

export function fetchDisableRedemptionCode(code: string) {
  return request<null>({ url: `/api/admin/v1/membership/redemption-codes/${code}/disable`, method: 'put' });
}
