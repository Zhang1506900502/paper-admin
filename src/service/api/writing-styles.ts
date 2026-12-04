import { request } from '../request';

export interface WritingStyleExemplar {
  sourceType: string;
  text: string;
}

export interface WritingStyleContrast {
  bad: string;
  good: string;
}

export interface WritingStyleItem {
  id: string;
  name: string;
  enabled: boolean;
  description: string;
  tags: string[];
  guidance: string[];
  exemplars: WritingStyleExemplar[];
  contrast: WritingStyleContrast;
}

export interface WritingStyleCatalog {
  styles: WritingStyleItem[];
  version: number;
}

export function fetchWritingStyles() {
  return request<WritingStyleCatalog>({ url: '/api/admin/v1/writing-styles/' });
}

export function publishWritingStyles(state: WritingStyleCatalog, reason: string) {
  return request<WritingStyleCatalog>({
    url: '/api/admin/v1/writing-styles/',
    method: 'put',
    data: { ...state, reason },
  });
}
