import { request } from '../request';

export interface RoutingBillingDefaults {
  input_char_rate: number;
  cached_input_char_rate: number;
  output_char_rate: number;
  image_chars_per_call: number;
}

export interface RoutingModel {
  id: string;
  name: string;
  enabled: boolean;
  capabilities?: string[];
  input_char_rate?: number | null;
  cached_input_char_rate?: number | null;
  output_char_rate?: number | null;
  image_chars_per_call?: number | null;
  context_window?: number | null;
  max_output_tokens?: number | null;
  allow_1m_context?: boolean;
}

export interface RoutingProvider {
  id: string;
  name: string;
  type: 'openai-compatible' | 'anthropic';
  api?: 'chat' | 'responses';
  base_url: string;
  credential_env: string;
  credential_configured?: boolean;
  enabled: boolean;
  models: RoutingModel[];
}

export interface RoutingBinding {
  provider_id: string;
  model_id: string;
  enabled: boolean;
  timeout_ms: number;
  max_retries: number;
}

export interface RoutingService {
  code: string;
  name: string;
  kind: 'text' | 'image';
  enabled: boolean;
  required_capabilities: string[];
  bindings: RoutingBinding[];
}

export interface RoutingConfig {
  billing_defaults?: RoutingBillingDefaults;
  providers: RoutingProvider[];
  services: RoutingService[];
}

export interface RoutingState {
  draft: string;
  published: string;
  version: number;
  secrets: Record<string, boolean>;
}

export function fetchModelRouting() {
  return request<RoutingState>({ url: '/api/admin/v1/model-routing/' });
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function fetchSaveModelRoutingDraft(
  config: RoutingConfig,
  reason: string,
  apiKeys: Record<string, string> = {}
) {
  const persistedConfig = {
    ...config,
    providers: config.providers.map(({ credential_configured: _configured, ...provider }) => ({
      ...provider,
      models: provider.models.map(
        ({
          capabilities: _capabilities,
          input_char_rate,
          cached_input_char_rate,
          output_char_rate,
          image_chars_per_call,
          context_window,
          max_output_tokens,
          allow_1m_context,
          ...model
        }) => ({
          ...model,
          ...(typeof input_char_rate === 'number' && Number.isFinite(input_char_rate) ? { input_char_rate } : {}),
          ...(typeof cached_input_char_rate === 'number' && Number.isFinite(cached_input_char_rate)
            ? { cached_input_char_rate }
            : {}),
          ...(typeof output_char_rate === 'number' && Number.isFinite(output_char_rate) ? { output_char_rate } : {}),
          ...(typeof image_chars_per_call === 'number' && Number.isFinite(image_chars_per_call)
            ? { image_chars_per_call }
            : {}),
          ...(isPositiveInteger(context_window) ? { context_window } : {}),
          ...(isPositiveInteger(max_output_tokens) ? { max_output_tokens } : {}),
          ...(allow_1m_context === true ? { allow_1m_context: true } : {})
        })
      )
    }))
  };
  return request<null>({
    url: '/api/admin/v1/model-routing/draft',
    method: 'put',
    data: { config: JSON.stringify(persistedConfig), reason, api_keys: apiKeys }
  });
}

export function fetchPublishModelRouting(reason: string) {
  return request<null>({ url: '/api/admin/v1/model-routing/publish', method: 'post', data: { reason } });
}

export function fetchTestModelRouting(providerId: string, modelId: string) {
  return request<{ latency_ms: number; message: string }>({
    url: '/api/admin/v1/model-routing/test',
    method: 'post',
    data: { provider_id: providerId, model_id: modelId }
  });
}

export function fetchRoutingModels(payload: {
  providerId: string;
  type: RoutingProvider['type'];
  baseUrl: string;
  apiKey?: string;
}) {
  return request<{ models: Array<{ id: string; name: string }> }>({
    url: '/api/admin/v1/model-routing/models',
    method: 'post',
    data: {
      provider_id: payload.providerId,
      type: payload.type,
      base_url: payload.baseUrl,
      api_key: payload.apiKey || ''
    }
  });
}
