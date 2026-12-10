import { getServiceBaseURL } from '@/utils/service';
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

export type PresentationTemplateStatus = 'pending' | 'processing' | 'ready' | 'failed';
export type PresentationTemplateColorFamily = 'blue' | 'dark' | 'green' | 'amber' | 'red' | 'neutral' | string;
export type PresentationTemplateTone = 'light' | 'dark' | string;
export type PresentationTemplateSourceKind = 'ooxml_pack' | 'ai_generated' | string;
export type PresentationTemplateOwnerType = 'system' | 'org' | 'user' | string;

export interface PresentationTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  categories: string[];
  badge: string;
  tags: string[];
  color_family: PresentationTemplateColorFamily;
  tone: PresentationTemplateTone;
  aspect_ratio: string;
  slide_count: number;
  featured: boolean;
  enabled: boolean;
  status: PresentationTemplateStatus;
  error_message: string;
  source_kind: PresentationTemplateSourceKind;
  owner_type: PresentationTemplateOwnerType;
  cover_image_url: string;
  cover_data_url?: string;
  composite_image_url: string;
  sort_order: number;
  usage_count: number;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface PresentationTemplateMetadata {
  name: string;
  description: string;
  category?: string;
  categories: string[];
  tags: string[];
  color_family: string;
  tone: 'light' | 'dark';
  badge?: string;
  featured: boolean;
  enabled: boolean;
  sort_order: number;
}

export interface PresentationTemplateListParams {
  keyword?: string;
  category?: string;
  color?: string;
  tone?: string;
  status?: string;
  owner_type?: string;
  page?: number;
  page_size?: number;
}

export interface PresentationTemplateListResponse {
  items: PresentationTemplate[];
  total: number;
  page: number;
  page_size: number;
}

export interface PresentationTemplateSlide {
  slide_index: number;
  layout_role: string;
  slot_schema?: Record<string, unknown>;
  thumbnail_url: string;
  supports_image: boolean;
  supports_table: boolean;
  text_capacity: number;
}

export interface PresentationTemplateSlidesResponse {
  template_id: string;
  version: number;
  aspect_ratio: string;
  slide_count: number;
  slides: PresentationTemplateSlide[];
}

export function resolvePresentationAssetUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('data:') || /^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/')) {
    const isHttpProxy = import.meta.env.DEV && import.meta.env.VITE_HTTP_PROXY === 'Y';
    const { baseURL } = getServiceBaseURL(import.meta.env, isHttpProxy);
    const normalizedBase = baseURL.replace(/\/+$/, '');
    if (normalizedBase && normalizedBase !== '/') {
      return `${normalizedBase}${url}`;
    }
  }
  return url;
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

export function deleteTemplate(id: string) {
  return request<{ id: string; deleted: boolean }>({
    url: `/api/admin/v1/templates/${encodeURIComponent(id)}`,
    method: 'delete'
  });
}

export function fetchPresentationTemplates(params?: PresentationTemplateListParams) {
  const query: Record<string, string | number> = {};
  if (params) {
    if (params.keyword?.trim()) query.keyword = params.keyword.trim();
    if (params.category) query.category = params.category;
    if (params.color) query.color = params.color;
    if (params.tone) query.tone = params.tone;
    if (params.status) query.status = params.status;
    if (params.owner_type) query.owner_type = params.owner_type;
    if (params.page) query.page = params.page;
    if (params.page_size) query.page_size = params.page_size;
  }
  return request<PresentationTemplateListResponse>({
    url: '/api/admin/v1/presentation-templates',
    params: query
  });
}

export function uploadPresentationTemplate(file: File, metadata: PresentationTemplateMetadata) {
  const data = new FormData();
  data.append('file', file);
  data.append('metadata', JSON.stringify(metadata));
  return request<PresentationTemplate>({
    url: '/api/admin/v1/presentation-templates',
    method: 'post',
    data,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000
  });
}

export function updatePresentationTemplate(id: string, data: PresentationTemplateMetadata) {
  return request<PresentationTemplate>({
    url: `/api/admin/v1/presentation-templates/${encodeURIComponent(id)}`,
    method: 'put',
    data
  });
}

export function deletePresentationTemplate(id: string) {
  return request<{ id: string; deleted: boolean }>({
    url: `/api/admin/v1/presentation-templates/${encodeURIComponent(id)}`,
    method: 'delete'
  });
}

export function fetchPresentationTemplateSlides(id: string) {
  return request<PresentationTemplateSlidesResponse>({
    url: `/api/admin/v1/presentation-templates/${encodeURIComponent(id)}/slides`
  });
}
