import { request } from "../request";
export interface ActivityConfig {
  id: number;
  revision: number;
  name: string;
  kind: string;
  title: string;
  description: string;
  rules: string;
  cover_url: string;
  qr_url: string;
  button_text: string;
  starts_at: string;
  ends_at: string;
  reward_chars: number;
  invitee_chars: number;
  validity_days: number;
  budget_chars: number;
  daily_limit: number;
  completion_days: number;
  promoter_only: boolean;
  home_hidden: boolean;
  floating_entry: boolean;
  ambassador_tasks: string;
  ambassador_audience: string;
  review_note: string;
  sort_order: number;
}
export interface ActivityItem {
  id: number;
  status: string;
  version: number;
  revision: number;
  config: ActivityConfig;
  spent_chars: number;
  participants: number;
  updated_at: string;
}
export interface ActivityChannel {
  participants?: number;
  converted?: number;
  granted_chars?: number;
  id: number;
  name: string;
  url: string;
  qr_url: string;
  description: string;
  enabled: boolean;
  sort_order: number;
}
export interface ActivityRecord {
  id: number;
  activity_id: number;
  activity_name: string;
  version: number;
  user_id: number;
  username: string;
  inviter_id: number;
  inviter_name: string;
  channel_name: string;
  status: string;
  note: string;
  reason: string;
  reward_chars: number;
  invitee_chars: number;
  created_at: string;
  issued_at: string;
}
export interface ActivityPromoter {
  id: number;
  user_id: number;
  username: string;
  school: string;
  contact: string;
  introduction: string;
  status: string;
  reason: string;
  invited: number;
  converted: number;
  created_at: string;
}
export interface ActivitySummary {
  published: number;
  participants: number;
  pending: number;
  issued: number;
  failed: number;
  granted_chars: number;
  remaining_chars: number;
}
export interface ActivityResult {
  activities: ActivityItem[];
  channels: ActivityChannel[];
  records: ActivityRecord[];
  promoters: ActivityPromoter[];
  summary: ActivitySummary;
  total: number;
  message: string;
}
export const fetchActivities = () =>
  request<ActivityResult>({ url: "/api/admin/v1/activities" });
export const saveActivity = (data: ActivityConfig) =>
  request<ActivityResult>({
    url: "/api/admin/v1/activities",
    method: "post",
    data,
  });
export const setActivityStatus = (
  id: number,
  status: string,
  revision: number,
) =>
  request<ActivityResult>({
    url: `/api/admin/v1/activities/${id}/status`,
    method: "post",
    data: { status, revision },
  });
export const fetchActivityData = (
  section: string,
  params: Record<string, unknown> = {},
) =>
  request<ActivityResult>({
    url: `/api/admin/v1/activities/${section}`,
    params,
  });
export const saveActivityChannel = (data: ActivityChannel) =>
  request<ActivityResult>({
    url: "/api/admin/v1/activities/channels",
    method: "post",
    data,
  });
export const reviewActivity = (
  section: string,
  id: number,
  status: string,
  reason: string,
) =>
  request<ActivityResult>({
    url: `/api/admin/v1/activities/${section}/${id}/review`,
    method: "post",
    data: { status, reason },
  });
