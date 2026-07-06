import { request } from '../request';

/** Get my team list */
export function fetchGetTeamList() {
  return request<Api.Team.TeamInfo[]>({ url: '/api/v1/team/list' });
}

/** Create a team */
export function fetchCreateTeam(data: Api.Team.CreateTeamParams) {
  return request<{ team_id: string }>({ url: '/api/v1/team/create', method: 'post', data });
}

/** Get team detail */
export function fetchGetTeamDetail(teamId: string) {
  return request<Api.Team.TeamInfo>({ url: `/api/v1/team/${teamId}` });
}

/** Get team members */
export function fetchGetTeamMembers(teamId: string) {
  return request<Api.Team.TeamMember[]>({ url: `/api/v1/team/${teamId}/members` });
}

/** Invite a member to team */
export function fetchInviteTeamMember(data: Api.Team.InviteMemberParams) {
  return request<null>({ url: '/api/v1/team/invite', method: 'post', data });
}

/** Remove a member from team */
export function fetchRemoveTeamMember(teamId: string, userId: number) {
  return request<null>({ url: `/api/v1/team/${teamId}/member/${userId}`, method: 'delete' });
}

/** Leave a team */
export function fetchLeaveTeam(teamId: string) {
  return request<null>({ url: `/api/v1/team/${teamId}/leave`, method: 'delete' });
}
