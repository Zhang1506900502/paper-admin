import { request } from '../request';

export interface AnalyticsReport {
  geography: {
    unique_ips: number;
    located_page_views: number;
    unknown_page_views: number;
    not_collected_page_views: number;
  };
  regions: {
    level: string;
    country: string;
    country_code: string;
    province: string;
    city: string;
    status: string;
    visitors: number;
    page_views: number;
    unique_ips: number;
  }[];
  summary: {
    page_views: number;
    visitors: number;
    active_users: number;
    new_users: number;
    purchases: number;
    buyers: number;
    repeat_buyers: number;
    all_buyers: number;
    all_repeat_buyers: number;
    total_events: number;
  };
  daily: {
    date: string;
    page_views: number;
    visitors: number;
    active_users: number;
    purchases: number;
    buyers: number;
  }[];
  features: {
    feature: string;
    visitors: number;
    submissions: number;
    tasks: number;
    succeeded: number;
    failed: number;
    pending: number;
    average_seconds: number;
  }[];
  funnel: { viewed: number; clicked: number; purchased: number; observing: number };
  cohorts: { days: number; first_buyers: number; eligible: number; repurchased: number; observing: number }[];
  products: {
    product_type: string;
    product_code: string;
    product_name: string;
    billing_cycle: string;
    purchases: number;
    buyers: number;
    repeat_buyers: number;
  }[];
  retention: {
    date: string;
    users: number;
    eligible_d1: number;
    retained_d1: number;
    eligible_d7: number;
    retained_d7: number;
    eligible_d30: number;
    retained_d30: number;
  }[];
  channels: { channel: string; visitors: number; page_views: number }[];
  transitions: { from_product: string; to_product: string; users: number; average_days: number }[];
  as_of: string;
  collection_started_at: string;
  last_received_at: string;
  timezone: string;
  purchase_basis: string;
}
export function fetchAnalyticsReport(params: { start_date: string; end_date: string; app: string }) {
  return request<AnalyticsReport>({ url: '/api/admin/v1/analytics/report', params });
}
