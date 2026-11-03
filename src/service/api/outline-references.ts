import { request } from '../request';

export const researchTypes = [
  ['cross-sectional', '横断面调查'],
  ['observational-longitudinal', '纵向观察'],
  ['intervention', '干预与实验'],
  ['qualitative', '质性研究'],
  ['case-study', '案例研究'],
  ['problem-solution', '问题与对策'],
  ['narrative-review', '叙述性综述'],
  ['systematic-review', '系统综述'],
  ['system-development', '系统开发'],
  ['algorithm-model', '算法与模型'],
  ['theoretical-textual', '理论与文本分析'],
  ['legal-normative', '法律规范研究'],
  ['design-practice', '设计实践'],
  ['mixed-methods', '混合方法'],
  ['generic', '未明确 / 通用']
].map(([value, label]) => ({ value, label }));
export interface ReferenceOutlineSection {
  title: string;
  desc: string;
}
export interface ReferenceOutlineChapter {
  title: string;
  role: string;
  desc: string;
  covered_roles?: string[];
  children: ReferenceOutlineSection[];
}
export interface ReferenceOutlineMetadata {
  title: string;
  research_type: string;
  disciplines: string[];
  levels: string[];
  keywords: string[];
  methods: string[];
  word_min: number;
  word_max: number;
  applies_when: string;
  source_title: string;
  source_url: string;
  origin: string;
  outline_text: string;
  chapters: ReferenceOutlineChapter[];
  enabled: boolean;
  sort_order: number;
}
export interface ReferenceOutline extends ReferenceOutlineMetadata {
  id: string;
  updated_at: string;
}
const url = '/api/admin/v1/outline-references';
export function fetchReferenceOutlines(params: {
  page: number;
  page_size: number;
  keyword: string;
  research_type: string;
  enabled: string;
}) {
  return request<{ items: ReferenceOutline[]; total: number }>({ url, params });
}
export function saveReferenceOutline(data: ReferenceOutlineMetadata, id?: string) {
  return request<ReferenceOutline>({ url: id ? `${url}/${id}` : url, method: id ? 'put' : 'post', data });
}
export function setReferenceOutlineEnabled(id: string, enabled: boolean) {
  return request<null>({ url: `${url}/${id}/status`, method: 'put', data: { enabled } });
}
export function deleteReferenceOutline(id: string) {
  return request<null>({ url: `${url}/${id}`, method: 'delete' });
}

export function parseReferenceOutline(text: string) {
  return request<{ chapters: ReferenceOutlineChapter[]; outline_text: string }>({
    url: `${url}/parse`,
    method: 'post',
    data: { text }
  });
}
