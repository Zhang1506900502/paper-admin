import { request } from '../request';

/** Update user profile */
export function fetchUpdateUserInfo(data: { nickname: string; email: string; phone: string }) {
  return request<Record<string, unknown>>({ url: '/api/admin/v1/auth/profile', method: 'put', data });
}

/** Change password */
export function fetchChangePassword(data: { old_password: string; new_password: string }) {
  return request<null>({ url: '/api/admin/v1/auth/password', method: 'put', data });
}
