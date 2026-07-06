import { request } from '../request';

/** Get current user stats */
export function fetchUserStats() {
  return request<Api.Stats.UserStats>({ url: '/api/v1/stats/user' });
}
