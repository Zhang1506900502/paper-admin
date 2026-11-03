import { request } from '../request';

export function fetchOrderCenter(params: Api.Admin.OrderListParams) {
  return request<Api.Admin.OrderList>({ url: '/api/admin/v1/orders/', params });
}
export function fetchOrderDetail(orderNo: string) {
  return request<Api.Admin.OrderDetail>({ url: `/api/admin/v1/orders/${orderNo}` });
}
export function fetchCloseOrder(orderNo: string, reason: string) {
  return request<null>({ url: `/api/admin/v1/orders/${orderNo}/close`, method: 'put', data: { reason } });
}
export function fetchCharacterAccounts(params: Api.Admin.QuotaUserListParams) {
  return request<Api.Admin.QuotaUserList>({ url: '/api/admin/v1/characters/accounts', params });
}
export function fetchCharacterAccountDetail(userId: number) {
  return request<Api.Admin.CharacterAccountDetail>({ url: `/api/admin/v1/characters/accounts/${userId}` });
}
export function fetchCharacterGrants(userId: number, params: { page: number; page_size: number }) {
  return request<Api.Admin.CharacterGrants>({ url: `/api/admin/v1/characters/accounts/${userId}/grants`, params });
}
export function fetchLiteratureParseUsage(userId: number, params: { page: number; page_size: number }) {
  return request<Api.Admin.LiteratureParseUsage>({
    url: `/api/admin/v1/characters/accounts/${userId}/parse-usage`,
    params
  });
}
export function fetchCharacterLedger(userId: number, params: { page: number; page_size: number }) {
  return request<Api.Admin.CharacterLedger>({ url: `/api/admin/v1/characters/accounts/${userId}/ledger`, params });
}
export function fetchAdjustCharacterAccount(userId: number, data: Api.Admin.AdjustQuotaParams) {
  return request<{ balance: number }>({
    url: `/api/admin/v1/characters/accounts/${userId}/adjust`,
    method: 'post',
    data
  });
}

export function fetchGenerationJobs(params: Api.Admin.ResourceListParams) {
  return request<Api.Admin.GenerationJobList>({ url: '/api/admin/v1/jobs/', params });
}
export function fetchGenerationJobDetail(jobId: string) {
  return request<Api.Admin.GenerationJobItem>({ url: `/api/admin/v1/jobs/${jobId}` });
}
export function fetchGenerationJobFile(jobId: string, kind: 'preview' | 'download', signal?: AbortSignal) {
  return request<Blob, 'blob'>({
    url: `/api/admin/v1/jobs/${encodeURIComponent(jobId)}/${kind}`,
    responseType: 'blob',
    timeout: 60000,
    signal
  });
}
export function fetchDeleteGenerationJob(jobId: string, reason: string) {
  return request<null>({ url: `/api/admin/v1/jobs/${jobId}`, method: 'delete', data: { reason } });
}
export function fetchTranslationJobs(params: Api.Admin.ResourceListParams) {
  return request<Api.Admin.TranslationJobList>({ url: '/api/admin/v1/translation-jobs/', params });
}
export function fetchDeleteTranslationJob(id: string, reason: string) {
  return request<null>({ url: `/api/admin/v1/translation-jobs/${id}`, method: 'delete', data: { reason } });
}
export function fetchTranslationJobFile(id: string, kind: 'view' | 'download') {
  return request<Blob, 'blob'>({ url: `/api/admin/v1/translation-jobs/${id}/${kind}`, responseType: 'blob' });
}
export function fetchRerunGenerationJob(jobId: string, reason: string) {
  return request<Api.Admin.GenerationJobRetryResult>({
    url: `/api/admin/v1/jobs/${jobId}/rerun`,
    method: 'post',
    data: { reason }
  });
}
export function fetchContinueGenerationJob(jobId: string, reason: string) {
  return request<Api.Admin.GenerationJobRetryResult>({
    url: `/api/admin/v1/jobs/${jobId}/continue`,
    method: 'post',
    data: { reason }
  });
}
export function fetchAdminFiles(params: Api.Admin.ResourceListParams) {
  return request<Api.Admin.FileList>({ url: '/api/admin/v1/files/', params });
}
export function fetchAdminFileDetail(fileId: string) {
  return request<Api.Admin.FileItem>({ url: `/api/admin/v1/files/${fileId}` });
}
export function fetchUpdateAdminFileStatus(fileId: string, status: number, reason: string) {
  return request<null>({ url: `/api/admin/v1/files/${fileId}/status`, method: 'put', data: { status, reason } });
}
export function fetchAdminKnowledge(params: Api.Admin.ResourceListParams) {
  return request<Api.Admin.KnowledgeList>({ url: '/api/admin/v1/knowledge/', params });
}
export function fetchAdminKnowledgeDetail(knowledgeId: string) {
  return request<Api.Admin.KnowledgeItem>({ url: `/api/admin/v1/knowledge/${knowledgeId}` });
}
export function fetchUpdateAdminKnowledgeStatus(knowledgeId: string, status: number, reason: string) {
  return request<null>({
    url: `/api/admin/v1/knowledge/${knowledgeId}/status`,
    method: 'put',
    data: { status, reason }
  });
}
export function fetchAdminLiterature(params: Api.Admin.LiteratureListParams) {
  return request<Api.Admin.LiteratureList>({ url: '/api/admin/v1/literature/', params });
}
export function fetchAdminLiteratureDetail(id: number) {
  return request<Api.Admin.LiteratureItem>({ url: `/api/admin/v1/literature/${id}` });
}
export function fetchAdminTeams(params: Api.Admin.ResourceListParams) {
  return request<Api.Admin.TeamList>({ url: '/api/admin/v1/teams/', params });
}
export function fetchAdminTeamDetail(teamId: string) {
  return request<Api.Admin.TeamItem>({ url: `/api/admin/v1/teams/${teamId}` });
}
export function fetchUpdateAdminTeamStatus(teamId: string, status: number, reason: string) {
  return request<null>({ url: `/api/admin/v1/teams/${teamId}/status`, method: 'put', data: { status, reason } });
}

export function fetchAdminRefunds(params: Api.Admin.RefundListParams) {
  return request<Api.Admin.RefundList>({ url: '/api/admin/v1/refunds/', params });
}
export function fetchAdminRefundDetail(refundNo: string) {
  return request<Api.Admin.RefundItem>({ url: `/api/admin/v1/refunds/${refundNo}` });
}
export function fetchCreateAdminRefund(orderNo: string, reason: string) {
  return request<Api.Admin.RefundItem>({
    url: `/api/admin/v1/refunds/orders/${orderNo}`,
    method: 'post',
    data: { reason }
  });
}
export function fetchReviewAdminRefund(refundNo: string, data: Api.Admin.ReviewRefundParams) {
  return request<null>({ url: `/api/admin/v1/refunds/${refundNo}/review`, method: 'put', data });
}

export function fetchAdminTickets(params: Api.Admin.TicketListParams) {
  return request<Api.Admin.TicketList>({ url: '/api/admin/v1/tickets/', params });
}
export function fetchAdminTicketDetail(ticketNo: string) {
  return request<Api.Admin.TicketDetail>({ url: `/api/admin/v1/tickets/${ticketNo}` });
}
export function fetchCreateAdminTicket(data: Api.Admin.CreateTicketParams) {
  return request<Api.Admin.TicketItem>({ url: '/api/admin/v1/tickets/', method: 'post', data });
}
export function fetchUpdateAdminTicket(ticketNo: string, data: Api.Admin.UpdateTicketParams) {
  return request<null>({ url: `/api/admin/v1/tickets/${ticketNo}`, method: 'put', data });
}

export function fetchAdminAnnouncements(params: Api.Admin.AnnouncementListParams) {
  return request<Api.Admin.AnnouncementList>({ url: '/api/admin/v1/announcements/', params });
}
export function fetchAdminAnnouncementDetail(no: string) {
  return request<Api.Admin.AnnouncementItem>({ url: `/api/admin/v1/announcements/${no}` });
}
export function fetchCreateAdminAnnouncement(data: Api.Admin.AnnouncementWriteParams) {
  return request<Api.Admin.AnnouncementItem>({ url: '/api/admin/v1/announcements/', method: 'post', data });
}
export function fetchUpdateAdminAnnouncement(no: string, data: Api.Admin.AnnouncementWriteParams) {
  return request<null>({ url: `/api/admin/v1/announcements/${no}`, method: 'put', data });
}
export function fetchPublishAdminAnnouncement(no: string, reason: string) {
  return request<null>({ url: `/api/admin/v1/announcements/${no}/publish`, method: 'post', data: { reason } });
}
export function fetchWithdrawAdminAnnouncement(no: string, reason: string) {
  return request<null>({ url: `/api/admin/v1/announcements/${no}/withdraw`, method: 'post', data: { reason } });
}

export function fetchAdminReportTrends(params: Api.Admin.ReportParams) {
  return request<Api.Admin.ReportTrend>({ url: '/api/admin/v1/reports/trends', params });
}

export function fetchAdminSystemConfigs(group?: string) {
  return request<Api.Admin.SystemConfigList>({ url: '/api/admin/v1/configs/', params: { group } });
}
export function fetchUpdateAdminSystemConfig(configKey: string, value: string, reason: string) {
  return request<null>({ url: `/api/admin/v1/configs/${configKey}`, method: 'put', data: { value, reason } });
}
export function fetchAdminServiceStatus() {
  return request<Api.Admin.ServiceStatus>({ url: '/api/admin/v1/system/health' });
}

export function uploadWechatQR(file: File, reason: string) {
  const data = new FormData();
  data.append('file', file);
  data.append('reason', reason);
  return request<null>({
    url: '/api/admin/v1/configs/wechat-qr',
    method: 'post',
    data,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000
  });
}
