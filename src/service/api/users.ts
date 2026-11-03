import { request } from '../request';

export function fetchCreateAdminUser(data: Api.Admin.CreateUserParams) {
  return request<Api.Admin.CreateUserResult>({ url: '/api/admin/v1/users', method: 'post', data });
}

export function fetchAdminUsers(params: Api.Admin.UserListParams) {
  return request<Api.Admin.UserList>({ url: '/api/admin/v1/users', params });
}

export function fetchAdminUserDetail(userId: number) {
  return request<Api.Admin.UserDetail>({ url: `/api/admin/v1/users/${userId}` });
}

export function fetchUpdateAdminUserStatus(userId: number, data: Api.Admin.UpdateUserStatusParams) {
  return request<Api.Admin.UpdateUserStatusResult>({
    url: `/api/admin/v1/users/${userId}/status`,
    method: 'put',
    data
  });
}

export function fetchGrantAdminUserMembership(userId: number, data: Api.Admin.GrantUserMembershipParams) {
  return request<Api.Admin.GrantUserMembershipResult>({
    url: `/api/admin/v1/users/${userId}/membership`,
    method: 'post',
    data
  });
}
