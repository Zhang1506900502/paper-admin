import { request } from '../request';

export interface WritingModelItem {
  id: string;
  name: string;
  provider_id: string;
  model_id: string;
  enabled: boolean;
}

export interface WritingModelCandidate {
  provider_id: string;
  provider_name: string;
  model_id: string;
  model_name: string;
  input_char_rate: number;
  cached_input_char_rate: number;
  output_char_rate: number;
}

export interface WritingModelState {
  models: WritingModelItem[];
  candidates: WritingModelCandidate[];
  version: number;
}

export function fetchWritingModels() {
  return request<WritingModelState>({ url: '/api/admin/v1/writing-models/' });
}

export function fetchSaveWritingModels(models: WritingModelItem[], version: number) {
  return request<null>({
    url: '/api/admin/v1/writing-models/',
    method: 'put',
    data: { models, version, reason: '更新写作模型展示列表' }
  });
}
