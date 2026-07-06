import { request } from '../request';

/** Update user profile */
export function fetchUpdateUserInfo(data: { nickname?: string; email?: string; phone?: string }) {
  return request<null>({ url: '/api/v1/user/info', method: 'put', data });
}

/** Change password */
export function fetchChangePassword(data: { old_password: string; new_password: string }) {
  return request<null>({ url: '/api/v1/user/password', method: 'put', data });
}
