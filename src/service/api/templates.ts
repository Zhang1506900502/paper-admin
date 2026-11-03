import { request } from '../request';

export interface TemplateMetadata {
  purpose?: 'template' | 'draft-example';
  draft_type?: string;
  name: string;
  school: string;
  category: string;
  summary: string;
  sort_order: number;
  enabled: boolean;
}

export interface TemplatePage {
  title: string;
  imageUrl: string;
}

export interface DocumentTemplate extends TemplateMetadata {
  id: string;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  error: string;
  page_count: number;
  previewPages: TemplatePage[];
}

export interface PresentationTemplate {
  id: string;
  name: string;
  description: string;
  category: 'business' | 'academic' | 'technology' | 'creative' | 'education';
  badge: string;
  featured: boolean;
  enabled: boolean;
  sort_order: number;
}

export function fetchTemplates(params: { page: number; keyword: string; category: string; purpose?: string }) {
  return request<{ items: DocumentTemplate[]; total: number }>({ url: '/api/admin/v1/templates', params });
}

export function uploadTemplate(file: File, metadata: TemplateMetadata) {
  const data = new FormData();
  data.append('file', file);
  data.append('metadata', JSON.stringify(metadata));
  return request<{ id: string }>({
    url: '/api/admin/v1/templates',
    method: 'post',
    data,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000
  });
}

export function updateTemplate(id: string, data: TemplateMetadata) {
  return request<null>({ url: `/api/admin/v1/templates/${id}`, method: 'put', data });
}

export function fetchTemplatePreview(id: string) {
  return request<TemplatePage[]>({ url: `/api/admin/v1/templates/${id}/preview` });
}

export function retryTemplate(id: string) {
  return request<null>({ url: `/api/admin/v1/templates/${id}/retry`, method: 'post' });
}

export function fetchPresentationTemplates() {
  return request<{ items: PresentationTemplate[] }>({ url: '/api/admin/v1/presentation-templates' });
}

export function updatePresentationTemplate(id: string, data: PresentationTemplate) {
  return request<PresentationTemplate>({
    url: `/api/admin/v1/presentation-templates/${encodeURIComponent(id)}`,
    method: 'put',
    data
  });
}
