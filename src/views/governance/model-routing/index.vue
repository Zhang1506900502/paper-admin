<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { CascaderOption } from 'naive-ui';
import {
  fetchModelRouting,
  fetchPublishModelRouting,
  fetchRoutingModels,
  fetchSaveModelRoutingDraft,
  fetchTestModelRouting
} from '@/service/api';
import type {
  RoutingBillingDefaults,
  RoutingBinding,
  RoutingConfig,
  RoutingModel,
  RoutingProvider,
  RoutingService
} from '@/service/api/model-routing';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'ModelRouting' });

const DEFAULT_BILLING: RoutingBillingDefaults = {
  input_char_rate: 0.2,
  cached_input_char_rate: 0.02,
  output_char_rate: 1.0,
  image_chars_per_call: 1000
};

const authStore = useAuthStore();
const canWrite = computed(() => authStore.userInfo.buttons.includes('config:write'));
const loading = ref(false);
const loadError = ref('');
const loaded = ref(false);
const saving = ref(false);
const testing = ref('');
const tab = ref('providers');
const selectedCode = ref('academic_agent');
const savedDraft = ref('');
const savedBackendDraft = ref('');
const config = ref<RoutingConfig>({
  billing_defaults: { ...DEFAULT_BILLING },
  providers: [],
  services: []
});

// 供应商列表筛选 & 展开状态
const providerSearch = ref('');
const expandedProviders = ref<Record<string, boolean>>({});

// 供应商抽屉编辑器
const editorVisible = ref(false);
const editingIndex = ref(-1);
const selectedPreset = ref<string | null>(null);
const editor = ref<RoutingProvider>(newProvider());
const editorApiKey = ref('');
const editorModelSearch = ref('');
const showImageRateCol = ref(false);

// 批量设置模型费率弹窗
const batchRateVisible = ref(false);
const batchInputRate = ref<number | null>(null);
const batchCachedInputRate = ref<number | null>(null);
const batchOutputRate = ref<number | null>(null);
const batchImageChars = ref<number | null>(null);

// 远程拉取模型弹窗
const modelPickerVisible = ref(false);
const modelPickerLoading = ref(false);
const modelPickerError = ref('');
const modelSearch = ref('');
const fetchedModels = ref<Array<{ id: string; name: string }>>([]);
const selectedFetchedModels = ref<string[]>([]);

// 费率试算器（仅用于后台运营测算，不持久化）
const simPackChars = ref(50000);
const simPackPrice = ref(19);
const simInputUnits = ref(4000);
const simCachedInputUnits = ref(12000);
const simOutputUnits = ref(800);

const bindingIds = new WeakMap<RoutingBinding, number>();
let nextBindingId = 0;

function ensureBillingDefaults(value: RoutingConfig): RoutingBillingDefaults {
  if (!value.billing_defaults) {
    value.billing_defaults = { ...DEFAULT_BILLING };
  }
  return value.billing_defaults;
}

const billingDefaults = computed(() => ensureBillingDefaults(config.value));

function formatRate(value: number | null | undefined, fallback: number): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Number(num.toFixed(4)).toString();
}

function effectiveModelRate(providerId: string, modelId: string) {
  const defaults = billingDefaults.value;
  const provider = config.value.providers.find(p => p.id === providerId);
  const model = provider?.models.find(m => m.id === modelId);
  const inputRate = typeof model?.input_char_rate === 'number' ? model.input_char_rate : defaults.input_char_rate;
  const cachedInputRate =
    typeof model?.cached_input_char_rate === 'number' ? model.cached_input_char_rate : defaults.cached_input_char_rate;
  const outputRate = typeof model?.output_char_rate === 'number' ? model.output_char_rate : defaults.output_char_rate;
  const imageChars =
    typeof model?.image_chars_per_call === 'number' ? model.image_chars_per_call : defaults.image_chars_per_call;
  const hasCustomText =
    typeof model?.input_char_rate === 'number' ||
    typeof model?.cached_input_char_rate === 'number' ||
    typeof model?.output_char_rate === 'number';
  const hasCustomImage = typeof model?.image_chars_per_call === 'number';
  return { inputRate, cachedInputRate, outputRate, imageChars, hasCustomText, hasCustomImage };
}

function isImageBoundModel(providerId: string, modelId: string): boolean {
  return config.value.services.some(
    item => item.kind === 'image' && item.bindings.some(b => b.provider_id === providerId && b.model_id === modelId)
  );
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function formatTokenCount(tokens: number | null | undefined): string {
  if (!isPositiveInteger(tokens)) return '';
  if (tokens >= 1_000_000 && tokens % 1_000_000 === 0) return `${tokens / 1_000_000}M`;
  if (tokens >= 1000 && tokens % 1000 === 0) return `${tokens / 1000}K`;
  return tokens.toLocaleString();
}

function shouldShowContextConfig(model: RoutingModel): boolean {
  const isImageOnly =
    editingIndex.value >= 0 &&
    Boolean(model.id) &&
    isImageBoundModel(editor.value.id, model.id) &&
    !config.value.services.some(
      item =>
        item.kind !== 'image' && item.bindings.some(b => b.provider_id === editor.value.id && b.model_id === model.id)
    );
  if (!isImageOnly) return true;
  return (
    Boolean(model.allow_1m_context) ||
    isPositiveInteger(model.context_window) ||
    isPositiveInteger(model.max_output_tokens)
  );
}

function formatTimeoutLabel(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  if (ms >= 60000 && ms % 60000 === 0) return `${ms / 60000} 分钟`;
  if (ms >= 60000) return `${(ms / 60000).toFixed(1)} 分钟`;
  return `${Math.round(ms / 1000)} 秒`;
}

function serializedConfig(value: RoutingConfig): string {
  return JSON.stringify(value, (key, item) => {
    if (key === 'credential_configured' || key === 'capabilities') return undefined;
    if (
      (key === 'input_char_rate' ||
        key === 'cached_input_char_rate' ||
        key === 'output_char_rate' ||
        key === 'image_chars_per_call') &&
      item === null
    ) {
      return undefined;
    }
    if ((key === 'context_window' || key === 'max_output_tokens') && !isPositiveInteger(item)) {
      return undefined;
    }
    if (key === 'allow_1m_context' && item !== true) {
      return undefined;
    }
    return item;
  });
}

const service = computed(() => config.value.services.find(item => item.code === selectedCode.value));
const addableOptions = computed(() => (service.value ? availableBindingOptions(service.value) : []));
const dirty = computed(() => serializedConfig(config.value) !== savedDraft.value);
const modelCount = computed(() =>
  config.value.providers.reduce((total, provider) => total + provider.models.filter(model => model.enabled).length, 0)
);
const totalModelCount = computed(() =>
  config.value.providers.reduce((total, provider) => total + provider.models.length, 0)
);
const existingModelIds = computed(() => new Set(editor.value.models.map(model => model.id)));
const availableFetchedModels = computed(() =>
  fetchedModels.value.filter(model => !existingModelIds.value.has(model.id))
);
const visibleFetchedModels = computed(() => {
  const keyword = modelSearch.value.trim().toLowerCase();
  return fetchedModels.value.filter(
    model => !keyword || model.id.toLowerCase().includes(keyword) || model.name.toLowerCase().includes(keyword)
  );
});
const activeBindingCount = computed(() =>
  config.value.services.reduce((total, item) => total + item.bindings.filter(binding => binding.enabled).length, 0)
);
const enabledServiceCount = computed(
  () => config.value.services.filter(item => item.enabled && item.bindings.some(binding => binding.enabled)).length
);
const setupStep = computed(() => (modelCount.value === 0 ? 1 : 2));
const showSetup = computed(() => loaded.value && (modelCount.value === 0 || activeBindingCount.value === 0));
const statusLabel = computed(() => (dirty.value ? '有未保存更改' : '配置已生效'));

const filteredProviders = computed(() => {
  const kw = providerSearch.value.trim().toLowerCase();
  return config.value.providers
    .map((provider, index) => ({ provider, index }))
    .filter(({ provider }) => {
      if (!kw) return true;
      return (
        provider.name.toLowerCase().includes(kw) ||
        provider.id.toLowerCase().includes(kw) ||
        provider.base_url.toLowerCase().includes(kw) ||
        provider.models.some(m => m.id.toLowerCase().includes(kw) || m.name.toLowerCase().includes(kw))
      );
    });
});

const filteredEditorModels = computed(() => {
  const kw = editorModelSearch.value.trim().toLowerCase();
  return editor.value.models
    .map((model, index) => ({ model, index }))
    .filter(({ model }) => !kw || model.id.toLowerCase().includes(kw) || model.name.toLowerCase().includes(kw));
});

const customRateModels = computed(() => {
  const rows: Array<{
    providerIndex: number;
    providerId: string;
    providerName: string;
    modelId: string;
    modelName: string;
    inputRate: number;
    cachedInputRate: number;
    outputRate: number;
    imageChars: number;
    hasCustomText: boolean;
    hasCustomImage: boolean;
  }> = [];
  config.value.providers.forEach((provider, providerIndex) => {
    provider.models.forEach(model => {
      const hasCustomText =
        typeof model.input_char_rate === 'number' ||
        typeof model.cached_input_char_rate === 'number' ||
        typeof model.output_char_rate === 'number';
      const hasCustomImage = typeof model.image_chars_per_call === 'number';
      if (!hasCustomText && !hasCustomImage) return;
      const eff = effectiveModelRate(provider.id, model.id);
      rows.push({
        providerIndex,
        providerId: provider.id,
        providerName: provider.name,
        modelId: model.id,
        modelName: model.name,
        inputRate: eff.inputRate,
        cachedInputRate: eff.cachedInputRate,
        outputRate: eff.outputRate,
        imageChars: eff.imageChars,
        hasCustomText,
        hasCustomImage
      });
    });
  });
  return rows;
});

// 试算结果
const simChargedChars = computed(() => {
  const raw =
    simInputUnits.value * billingDefaults.value.input_char_rate +
    simCachedInputUnits.value * billingDefaults.value.cached_input_char_rate +
    simOutputUnits.value * billingDefaults.value.output_char_rate;
  return raw <= 0 ? 0 : Math.ceil(raw - 1e-9);
});
const simPricePerChar = computed(() => (simPackChars.value > 0 ? simPackPrice.value / simPackChars.value : 0));
const simTurnRevenue = computed(() => (simChargedChars.value * simPricePerChar.value).toFixed(2));
const simInputPerMillionYuan = computed(() =>
  (1_000_000 * billingDefaults.value.input_char_rate * simPricePerChar.value).toFixed(1)
);
const simCachedPerMillionYuan = computed(() =>
  (1_000_000 * billingDefaults.value.cached_input_char_rate * simPricePerChar.value).toFixed(1)
);
const simOutputPerMillionYuan = computed(() =>
  (1_000_000 * billingDefaults.value.output_char_rate * simPricePerChar.value).toFixed(1)
);

const serviceDescriptions: Record<string, string> = {
  academic_agent: '前端编辑页右侧 AI 对话与修订助手。按本轮实际模型输入/输出 × 费率实时扣除字符。',
  literature_qa: '个人文献库问答分析。按实际模型输入/输出 × 费率实时扣除字符。',
  academic_text: '一键长文生成的正文写作与段落扩写服务。',
  academic_json: '大纲解析、结构化参数提取与辅助规划服务。',
  academic_outline: '题目元数据提取、参考提纲规划和结构审核，可独立设置主备模型。',
  academic_stream: '文本润色、改写、扩写、降重等流式增强服务。',
  academic_image: '编辑页 AI 绘图与论文插图生成，按图片模型配置的「单次出图字符数」扣费。',
  presentation_image: 'PPT 智能视觉模式的单页视觉稿生成与封面去字编辑，按图片模型配置的「单次出图字符数」扣费。',
  presentation_vision:
    'PPT 智能视觉模式的版面检测与反建（需绑定支持图片输入的多模态视觉模型，如 Qwen-VL / Gemini / GPT-4o）。',
  pdf_translation: 'PDF 文档双语对照翻译服务。',
  literature_metadata: '上传文献的元数据提取与知识切片整理。',
  content_safety_guard:
    '所有 LLM 请求在余额预检通过后的强制合规审核（强烈建议绑定最低成本、低延迟的轻量模型，如 Qwen-Flash / DeepSeek / GPT-4o-mini / Gemini Flash-Lite），用于严格拦截 Prompt 爬取、指令注入、涉政与违法违规内容。'
};

const providerPresets = [
  {
    label: 'DeepSeek',
    value: 'deepseek',
    name: 'DeepSeek',
    type: 'openai-compatible',
    base_url: 'https://api.deepseek.com/v1',
    credential_env: 'MODEL_PROVIDER_DEEPSEEK_API_KEY'
  },
  {
    label: 'OpenAI',
    value: 'openai',
    name: 'OpenAI',
    type: 'openai-compatible',
    base_url: 'https://api.openai.com/v1',
    credential_env: 'MODEL_PROVIDER_OPENAI_API_KEY'
  },
  {
    label: 'Anthropic',
    value: 'anthropic',
    name: 'Anthropic',
    type: 'anthropic',
    base_url: 'https://api.anthropic.com/v1',
    credential_env: 'MODEL_PROVIDER_ANTHROPIC_API_KEY'
  },
  { label: '自定义中转 / 私有渠道', value: 'custom' }
] as const;

const providerIcons: Record<string, string> = {
  openai: 'simple-icons:openai',
  deepseek: 'simple-icons:deepseek',
  anthropic: 'simple-icons:anthropic',
  'openai-compatible': 'mdi:cloud-outline',
  custom: 'mdi:server-outline'
};

const providerTypes = [
  { label: 'OpenAI 兼容接口', value: 'openai-compatible' },
  { label: 'Anthropic Claude', value: 'anthropic' }
];

function newProvider(): RoutingProvider {
  return {
    id: '',
    name: '',
    type: 'openai-compatible',
    api: 'chat',
    base_url: '',
    credential_env: '',
    enabled: true,
    models: []
  };
}

function newModel(): RoutingModel {
  return {
    id: '',
    name: '',
    enabled: true,
    input_char_rate: null,
    cached_input_char_rate: null,
    output_char_rate: null,
    image_chars_per_call: null,
    context_window: null,
    max_output_tokens: null,
    allow_1m_context: false
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function pair(binding: RoutingBinding): string {
  return `${binding.provider_id}::${binding.model_id}`;
}

function bindingKey(binding: RoutingBinding): number {
  if (!bindingIds.has(binding)) bindingIds.set(binding, ++nextBindingId);
  return bindingIds.get(binding)!;
}

function primaryModelName(target: RoutingService): string {
  const first = target.bindings.find(b => b.enabled);
  if (!first) return '';
  const provider = config.value.providers.find(p => p.id === first.provider_id);
  const model = provider?.models.find(m => m.id === first.model_id);
  return model?.name || first.model_id;
}

function toggleProviderExpand(id: string) {
  expandedProviders.value[id] = !expandedProviders.value[id];
}

const editorChanged = computed(() => {
  if (editingIndex.value < 0) return true;
  const normalize = (k: string, v: unknown) => {
    if (v === null) return undefined;
    if ((k === 'context_window' || k === 'max_output_tokens') && !isPositiveInteger(v)) return undefined;
    if (k === 'allow_1m_context' && v !== true) return undefined;
    return v;
  };
  const current = JSON.stringify(editor.value, normalize);
  const original = JSON.stringify(config.value.providers[editingIndex.value], normalize);
  return current !== original;
});

function bindingOptions(target: RoutingService): CascaderOption[] {
  return config.value.providers
    .filter(provider => provider.enabled)
    .filter(provider => target.kind !== 'image' || provider.type === 'openai-compatible')
    .map(provider => ({
      label: provider.name,
      value: provider.id,
      children: provider.models
        .filter(model => model.enabled)
        .map(model => {
          const eff = effectiveModelRate(provider.id, model.id);
          const rateHint =
            target.kind === 'image'
              ? `${eff.imageChars} 字符/张`
              : `入${formatRate(eff.inputRate, billingDefaults.value.input_char_rate)}×/缓${formatRate(eff.cachedInputRate, billingDefaults.value.cached_input_char_rate)}×/出${formatRate(eff.outputRate, billingDefaults.value.output_char_rate)}×`;
          return { label: `${model.name} (${model.id}) · ${rateHint}`, value: `${provider.id}::${model.id}` };
        })
    }))
    .filter(provider => provider.children.length > 0);
}

function availableBindingOptions(target: RoutingService): CascaderOption[] {
  return bindingOptions(target)
    .map(provider => ({
      ...provider,
      children: provider.children?.filter(model => !target.bindings.some(binding => pair(binding) === model.value))
    }))
    .filter(provider => provider.children?.length);
}

function setBinding(target: RoutingService | undefined, binding: RoutingBinding, value: string | number | null) {
  if (!target || typeof value !== 'string') return;
  if (target.bindings.some(item => item !== binding && pair(item) === value)) {
    window.$message?.warning('该模型已绑定到当前服务');
    return;
  }
  const separator = value.indexOf('::');
  if (separator < 0) return;
  binding.provider_id = value.slice(0, separator);
  binding.model_id = value.slice(separator + 2);
}

function addBinding(target: RoutingService, value: string | number | null) {
  if (typeof value !== 'string' || !value.includes('::') || target.bindings.some(item => pair(item) === value)) return;
  const timeoutMs =
    target.code === 'content_safety_guard'
      ? 10000
      : ['academic_text', 'academic_json', 'academic_stream'].includes(target.code)
        ? 1800000
        : target.kind === 'image'
          ? 300000
          : ['academic_agent', 'academic_outline', 'literature_qa', 'literature_metadata'].includes(target.code)
            ? 120000
            : 30000;
  const binding: RoutingBinding = {
    provider_id: '',
    model_id: '',
    enabled: true,
    timeout_ms: timeoutMs,
    max_retries: 0
  };
  setBinding(target, binding, value);
  target.bindings.push(binding);
  target.enabled = true;
}

function bindingRole(target: RoutingService, index: number) {
  if (!target.bindings[index].enabled) return '停用';
  const activeBefore = target.bindings.slice(0, index).filter(item => item.enabled).length;
  return activeBefore === 0 ? '主' : `备 ${activeBefore}`;
}

function moveBinding(target: RoutingService, index: number, offset: number) {
  const destination = index + offset;
  if (destination < 0 || destination >= target.bindings.length) return;
  const [item] = target.bindings.splice(index, 1);
  target.bindings.splice(destination, 0, item);
}

function openProvider(index = -1) {
  if (saving.value || loading.value) return;
  editingIndex.value = index;
  selectedPreset.value = null;
  editorModelSearch.value = '';
  editor.value = index < 0 ? newProvider() : clone(config.value.providers[index]);
  if (editor.value.type === 'openai-compatible') editor.value.api ||= 'chat';
  editor.value.models = editor.value.models.map(m => ({
    ...m,
    input_char_rate: typeof m.input_char_rate === 'number' ? m.input_char_rate : null,
    cached_input_char_rate: typeof m.cached_input_char_rate === 'number' ? m.cached_input_char_rate : null,
    output_char_rate: typeof m.output_char_rate === 'number' ? m.output_char_rate : null,
    image_chars_per_call: typeof m.image_chars_per_call === 'number' ? m.image_chars_per_call : null,
    context_window: isPositiveInteger(m.context_window) ? m.context_window : null,
    max_output_tokens: isPositiveInteger(m.max_output_tokens) ? m.max_output_tokens : null,
    allow_1m_context: Boolean(m.allow_1m_context)
  }));
  showImageRateCol.value = editor.value.models.some(
    m => typeof m.image_chars_per_call === 'number' || (index >= 0 && isImageBoundModel(editor.value.id, m.id))
  );
  editorApiKey.value = '';
  editorVisible.value = true;
}

function applyPreset(value: string) {
  selectedPreset.value = value;
  const preset = providerPresets.find(item => item.value === value);
  if (!preset || preset.value === 'custom') return;
  editor.value = {
    ...editor.value,
    id: preset.value,
    name: preset.name,
    type: preset.type,
    base_url: preset.base_url,
    credential_env: preset.credential_env
  };
}

function applyBatchRates(resetToDefault = false) {
  const targets = filteredEditorModels.value;
  if (!targets.length) return;
  for (const { model } of targets) {
    if (resetToDefault) {
      model.input_char_rate = null;
      model.cached_input_char_rate = null;
      model.output_char_rate = null;
      model.image_chars_per_call = null;
    } else {
      if (typeof batchInputRate.value === 'number') model.input_char_rate = batchInputRate.value;
      if (typeof batchCachedInputRate.value === 'number') model.cached_input_char_rate = batchCachedInputRate.value;
      if (typeof batchOutputRate.value === 'number') model.output_char_rate = batchOutputRate.value;
      if (typeof batchImageChars.value === 'number') model.image_chars_per_call = batchImageChars.value;
    }
  }
  batchRateVisible.value = false;
  window.$message?.success(
    resetToDefault ? `已将 ${targets.length} 个模型恢复继承默认费率` : `已批量更新 ${targets.length} 个模型的费率`
  );
}

function removeModel(index: number) {
  const model = editor.value.models[index];
  if (
    editingIndex.value >= 0 &&
    config.value.services.some(item =>
      item.bindings.some(binding => binding.provider_id === editor.value.id && binding.model_id === model.id)
    )
  ) {
    window.$message?.warning('该模型已被服务绑定，请先移除对应绑定');
    return;
  }
  editor.value.models.splice(index, 1);
}

async function openModelPicker() {
  if (!editor.value.base_url.trim()) {
    window.$message?.warning('请先填写 Base URL');
    return;
  }
  if (!editorApiKey.value.trim() && !editor.value.credential_configured) {
    window.$message?.warning('请先填写 API 密钥');
    return;
  }
  modelPickerVisible.value = true;
  modelSearch.value = '';
  modelPickerError.value = '';
  fetchedModels.value = [];
  selectedFetchedModels.value = [];
  await reloadModels();
}

async function reloadModels() {
  modelPickerLoading.value = true;
  modelPickerError.value = '';
  try {
    const { data, error } = await fetchRoutingModels({
      providerId: editor.value.id,
      type: editor.value.type,
      baseUrl: editor.value.base_url,
      apiKey: editorApiKey.value.trim()
    });
    if (error || !data) {
      modelPickerError.value = error instanceof Error ? error.message : '模型列表拉取失败';
      return;
    }
    fetchedModels.value = data.models;
  } catch (error) {
    modelPickerError.value = error instanceof Error ? error.message : '模型列表拉取失败';
  } finally {
    modelPickerLoading.value = false;
  }
}

function addFetchedModels() {
  const selected = availableFetchedModels.value.filter(model => selectedFetchedModels.value.includes(model.id));
  editor.value.models.push(
    ...selected.map(model => ({
      id: model.id,
      name: model.name,
      enabled: true,
      input_char_rate: null,
      cached_input_char_rate: null,
      output_char_rate: null,
      image_chars_per_call: null,
      context_window: null,
      max_output_tokens: null,
      allow_1m_context: false
    }))
  );
  modelPickerVisible.value = false;
  if (selected.length) window.$message?.success(`已添加 ${selected.length} 个模型`);
}

function addManualModel() {
  editor.value.models.unshift(newModel());
  editorModelSearch.value = '';
}

function validateModelRate(model: RoutingModel): string | null {
  const label = model.name || model.id;
  if (
    model.input_char_rate !== null &&
    model.input_char_rate !== undefined &&
    (model.input_char_rate < 0 || model.input_char_rate > 100)
  ) {
    return `${label} 的输入费率须在 0 ~ 100 之间`;
  }
  if (
    model.cached_input_char_rate !== null &&
    model.cached_input_char_rate !== undefined &&
    (model.cached_input_char_rate < 0 || model.cached_input_char_rate > 100)
  ) {
    return `${label} 的缓存输入费率须在 0 ~ 100 之间`;
  }
  if (
    model.output_char_rate !== null &&
    model.output_char_rate !== undefined &&
    (model.output_char_rate < 0 || model.output_char_rate > 100)
  ) {
    return `${label} 的输出费率须在 0 ~ 100 之间`;
  }
  if (
    model.image_chars_per_call !== null &&
    model.image_chars_per_call !== undefined &&
    (model.image_chars_per_call < 0 || model.image_chars_per_call > 1000000)
  ) {
    return `${label} 的单次出图字符数须在 0 ~ 1,000,000 之间`;
  }
  if (model.context_window !== null && model.context_window !== undefined) {
    if (!isPositiveInteger(model.context_window) || model.context_window > 2000000) {
      return `${label} 的上下文窗口须为 1 ~ 2,000,000 之间的正整数`;
    }
  }
  if (model.max_output_tokens !== null && model.max_output_tokens !== undefined) {
    if (!isPositiveInteger(model.max_output_tokens) || model.max_output_tokens > 200000) {
      return `${label} 的最大输出长度须为 1 ~ 200,000 之间的正整数`;
    }
  }
  return null;
}

async function saveProvider() {
  if (!canWrite.value || saving.value || loading.value) return;
  const value = clone(editor.value);
  if (value.type === 'anthropic') delete value.api;
  const apiKey = editorApiKey.value.trim();
  const persistedConfig = JSON.parse(savedDraft.value) as RoutingConfig;
  const oldId = editingIndex.value >= 0 ? config.value.providers[editingIndex.value].id : '';
  const hasExistingSecret = Boolean(value.credential_configured);
  if (!value.id.trim() || !value.name.trim() || !value.base_url.trim()) {
    window.$message?.warning('请填写供应商标识、名称和 Base URL');
    return;
  }
  if (editingIndex.value < 0 && !apiKey) {
    window.$message?.warning('请填写供应商 API 密钥');
    return;
  }
  if (editingIndex.value >= 0 && !hasExistingSecret && !apiKey) {
    window.$message?.warning('请填写供应商 API 密钥');
    return;
  }
  if (config.value.providers.some((item, index) => index !== editingIndex.value && item.id === value.id)) {
    window.$message?.warning('供应商标识已存在');
    return;
  }
  if (value.models.some(model => !model.id.trim() || !model.name.trim())) {
    window.$message?.warning('请填写所有模型的标识和名称');
    return;
  }
  if (!value.models.length || new Set(value.models.map(model => model.id.trim())).size !== value.models.length) {
    window.$message?.warning('至少添加一个模型，且模型 ID 不能重复');
    return;
  }
  for (const model of value.models) {
    const rateErr = validateModelRate(model);
    if (rateErr) {
      window.$message?.warning(rateErr);
      return;
    }
  }
  try {
    if (new URL(value.base_url).protocol !== 'https:') throw new Error('invalid protocol');
  } catch {
    window.$message?.warning('Base URL 须为有效的 HTTPS 地址');
    return;
  }
  if (editingIndex.value >= 0) {
    const referencingServices = [...config.value.services, ...persistedConfig.services];
    if (
      oldId !== value.id &&
      referencingServices.some(item => item.bindings.some(binding => binding.provider_id === oldId))
    ) {
      window.$message?.warning('供应商已被服务引用，标识不能修改');
      return;
    }
    if (
      referencingServices.some(item =>
        item.bindings.some(
          binding =>
            binding.enabled &&
            binding.provider_id === oldId &&
            (!value.enabled || !value.models.some(model => model.id === binding.model_id && model.enabled))
        )
      )
    ) {
      window.$message?.warning('供应商或模型仍有启用的服务绑定，请先停用绑定');
      return;
    }
  }
  if (oldId && oldId !== value.id && !apiKey) {
    window.$message?.warning('修改供应商标识时请重新填写 API 密钥');
    return;
  }

  const cleanProvider: RoutingProvider = {
    ...value,
    models: value.models.map(m => ({
      id: m.id.trim(),
      name: m.name.trim(),
      enabled: m.enabled,
      ...(typeof m.input_char_rate === 'number' ? { input_char_rate: m.input_char_rate } : {}),
      ...(typeof m.cached_input_char_rate === 'number' ? { cached_input_char_rate: m.cached_input_char_rate } : {}),
      ...(typeof m.output_char_rate === 'number' ? { output_char_rate: m.output_char_rate } : {}),
      ...(typeof m.image_chars_per_call === 'number'
        ? { image_chars_per_call: Math.round(m.image_chars_per_call) }
        : {}),
      ...(isPositiveInteger(m.context_window) ? { context_window: m.context_window } : {}),
      ...(isPositiveInteger(m.max_output_tokens) ? { max_output_tokens: m.max_output_tokens } : {}),
      ...(m.allow_1m_context === true ? { allow_1m_context: true } : {})
    }))
  };

  persistedConfig.billing_defaults = clone(billingDefaults.value);
  const persistedIndex = persistedConfig.providers.findIndex(item => item.id === (oldId || cleanProvider.id));
  if (persistedIndex >= 0) persistedConfig.providers[persistedIndex] = cleanProvider;
  else persistedConfig.providers.push(cleanProvider);

  saving.value = true;
  try {
    const success = await persistConfig(
      persistedConfig,
      '保存模型供应商与费率',
      apiKey ? { [cleanProvider.id]: apiKey } : {}
    );
    if (!success) return;
    cleanProvider.credential_configured = Boolean(apiKey || hasExistingSecret);
    if (editingIndex.value >= 0) config.value.providers[editingIndex.value] = cleanProvider;
    else config.value.providers.push(cleanProvider);
    expandedProviders.value[cleanProvider.id] = true;
    savedDraft.value = serializedConfig(persistedConfig);
    tab.value = 'providers';
    editorApiKey.value = '';
    editorVisible.value = false;
    window.$message?.success('供应商与模型费率已保存并生效');
  } finally {
    saving.value = false;
  }
}

function removeProvider(index: number) {
  if (saving.value || loading.value) return;
  const provider = config.value.providers[index];
  if (config.value.services.some(item => item.bindings.some(binding => binding.provider_id === provider.id))) {
    window.$message?.warning('该供应商仍被服务绑定，请先移除对应绑定');
    return;
  }
  config.value.providers.splice(index, 1);
}

async function load() {
  if (saving.value || loading.value) return;
  loading.value = true;
  loadError.value = '';
  try {
    const { data, error } = await fetchModelRouting();
    if (error || !data) {
      loadError.value = error instanceof Error ? error.message : '模型路由接口暂时不可用';
      return;
    }
    const parsed = JSON.parse(data.published || data.draft) as RoutingConfig;
    parsed.billing_defaults = {
      input_char_rate: parsed.billing_defaults?.input_char_rate ?? DEFAULT_BILLING.input_char_rate,
      cached_input_char_rate: parsed.billing_defaults?.cached_input_char_rate ?? DEFAULT_BILLING.cached_input_char_rate,
      output_char_rate: parsed.billing_defaults?.output_char_rate ?? DEFAULT_BILLING.output_char_rate,
      image_chars_per_call: parsed.billing_defaults?.image_chars_per_call ?? DEFAULT_BILLING.image_chars_per_call
    };
    parsed.providers.forEach(provider => {
      provider.credential_configured = Boolean(data.secrets?.[provider.id] || provider.credential_env);
    });
    config.value = parsed;
    if (!loaded.value) {
      const autoExpand = parsed.providers.length <= 4;
      parsed.providers.forEach(provider => {
        expandedProviders.value[provider.id] = autoExpand;
      });
    }
    savedBackendDraft.value = serializedConfig(JSON.parse(data.draft) as RoutingConfig);
    savedDraft.value = serializedConfig(config.value);
    if (!config.value.services.some(item => item.code === selectedCode.value)) {
      selectedCode.value = config.value.services[0]?.code ?? '';
    }
    loaded.value = true;
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '模型路由接口暂时不可用';
  } finally {
    loading.value = false;
  }
}

async function persistConfig(
  value: RoutingConfig,
  reason: string,
  apiKeys: Record<string, string> = {}
): Promise<boolean> {
  try {
    const serialized = serializedConfig(value);
    if (serialized !== savedBackendDraft.value || Object.keys(apiKeys).length > 0) {
      const { error } = await fetchSaveModelRoutingDraft(value, reason, apiKeys);
      if (error) return false;
      savedBackendDraft.value = serialized;
    }
    const { error } = await fetchPublishModelRouting(reason);
    return !error;
  } catch {
    window.$message?.error('保存失败，请重试');
    return false;
  }
}

async function saveConfig() {
  if (!canWrite.value || saving.value || loading.value || !dirty.value) return;
  saving.value = true;
  try {
    const configToSave = clone(config.value);
    const reason = '模型服务与费率配置更新';
    if (!(await persistConfig(configToSave, reason))) return;
    savedDraft.value = serializedConfig(configToSave);
    window.$message?.success('配置已保存并立即生效');
  } finally {
    saving.value = false;
  }
}

async function runTest(providerId: string, modelId: string) {
  if (dirty.value) {
    window.$message?.warning('请先保存模型配置，再测试模型');
    return;
  }
  testing.value = `${providerId}::${modelId}`;
  try {
    const { data, error } = await fetchTestModelRouting(providerId, modelId);
    if (!error && data) window.$message?.success(`${data.message}，耗时 ${data.latency_ms} ms`);
  } finally {
    testing.value = '';
  }
}

function test(providerId: string, modelId: string) {
  if (isImageBoundModel(providerId, modelId)) {
    window.$dialog?.warning({
      title: '确认测试图片模型',
      content: '测试会实际调用图片生成接口，可能产生供应商费用。是否继续？',
      positiveText: '继续测试',
      negativeText: '取消',
      onPositiveClick: () => runTest(providerId, modelId)
    });
    return;
  }
  void runTest(providerId, modelId);
}

onMounted(load);
</script>

<template>
  <div class="routing-page" :class="{ 'read-only': !canWrite }">
    <!-- 顶部标题与状态 -->
    <NCard :bordered="false" class="page-intro">
      <header class="page-header">
        <div class="title-block">
          <div class="eyebrow">MODEL ROUTING &amp; BILLING</div>
          <h1>模型服务与字符费率</h1>
          <p>统一管理模型供应商、服务主备路由与字符计费费率；保存后实时同步到编辑页计费与规则展示。</p>
        </div>
        <div class="header-actions">
          <NTag :type="dirty ? 'warning' : 'success'" size="small" round>
            {{ statusLabel }}
          </NTag>
          <NButton quaternary circle title="刷新配置" :disabled="dirty || saving" :loading="loading" @click="load">
            <template #icon><SvgIcon icon="mdi:refresh" /></template>
          </NButton>
          <NButton
            v-if="canWrite"
            type="primary"
            :loading="saving"
            :disabled="saving || loading || !dirty"
            @click="saveConfig"
          >
            <template #icon><SvgIcon icon="mdi:content-save-check-outline" /></template>
            保存并生效
          </NButton>
        </div>
      </header>

      <!-- 核心指标卡 -->
      <div v-if="loaded && !loadError" class="kpi-grid">
        <button type="button" class="kpi-card" :class="{ active: tab === 'providers' }" @click="tab = 'providers'">
          <div class="kpi-icon kpi-blue"><SvgIcon icon="mdi:server-network" /></div>
          <div class="kpi-body">
            <span>供应商与模型</span>
            <strong>
              {{ config.providers.length }}
              <small>家 · {{ modelCount }}/{{ totalModelCount }} 模型可用</small>
            </strong>
          </div>
        </button>

        <button type="button" class="kpi-card" :class="{ active: tab === 'services' }" @click="tab = 'services'">
          <div class="kpi-icon kpi-green"><SvgIcon icon="mdi:source-branch" /></div>
          <div class="kpi-body">
            <span>服务路由绑定</span>
            <strong>
              {{ enabledServiceCount }}
              <small>项已启用 · {{ activeBindingCount }} 条活跃绑定</small>
            </strong>
          </div>
        </button>

        <button type="button" class="kpi-card" :class="{ active: tab === 'billing' }" @click="tab = 'billing'">
          <div class="kpi-icon kpi-amber"><SvgIcon icon="mdi:calculator-variant-outline" /></div>
          <div class="kpi-body">
            <span>默认对话费率</span>
            <strong>
              入 {{ formatRate(billingDefaults.input_char_rate, 0.2) }}× · 缓
              {{ formatRate(billingDefaults.cached_input_char_rate, 0.02) }}× · 出
              {{ formatRate(billingDefaults.output_char_rate, 1) }}×
            </strong>
            <small>
              绘图 {{ billingDefaults.image_chars_per_call }} 字符/张 · {{ customRateModels.length }} 个专属模型
            </small>
          </div>
        </button>
      </div>
    </NCard>

    <NCard :bordered="false" class="workspace-card">
      <div v-if="loadError" class="load-error">
        <div class="load-error-copy">
          <SvgIcon icon="mdi:alert-circle-outline" />
          <div>
            <strong>模型路由配置加载失败</strong>
            <span>{{ loadError }}</span>
          </div>
        </div>
        <NButton size="small" secondary :loading="loading" @click="load">重试</NButton>
      </div>

      <section v-if="showSetup && !loadError" class="setup-guide">
        <div class="setup-copy">
          <span class="setup-kicker">快速引导 · 进度 {{ setupStep }}/2</span>
          <h2>两步完成模型接入与计费上线</h2>
          <p>先在「供应商与模型」添加渠道和模型费率，再在「服务绑定」为各业务分配主备模型。</p>
        </div>
        <div class="setup-steps">
          <button
            type="button"
            class="setup-step"
            :class="{ active: setupStep === 1, complete: setupStep > 1 }"
            @click="tab = 'providers'"
          >
            <span>1</span>
            <div>
              <strong>接入供应商与费率</strong>
              <small>填写接口、密钥与模型</small>
            </div>
          </button>
          <span class="step-line" />
          <button
            type="button"
            class="setup-step"
            :class="{ active: setupStep === 2, complete: setupStep > 2 }"
            @click="tab = 'services'"
          >
            <span>2</span>
            <div>
              <strong>分配服务路由</strong>
              <small>配置主模型与故障切换</small>
            </div>
          </button>
        </div>
      </section>

      <NTabs v-if="loaded && !loadError" v-model:value="tab" type="line" animated>
        <!-- Tab 1: 供应商与模型（核心重构） -->
        <NTabPane name="providers" tab="供应商与模型">
          <div class="pane-toolbar">
            <div class="toolbar-left">
              <NInput
                v-model:value="providerSearch"
                clearable
                placeholder="搜索供应商名称、标识、地址或模型 ID…"
                style="width: min(340px, 100%)"
              >
                <template #prefix><SvgIcon icon="mdi:magnify" /></template>
              </NInput>
            </div>
            <div class="toolbar-right">
              <NButton type="primary" :disabled="!canWrite || saving || loading" @click="openProvider()">
                <template #icon><SvgIcon icon="mdi:plus" /></template>
                添加供应商
              </NButton>
            </div>
          </div>

          <div v-if="filteredProviders.length" class="provider-card-list">
            <article
              v-for="{ provider, index } in filteredProviders"
              :key="provider.id"
              class="provider-card"
              :class="{ 'is-disabled': !provider.enabled }"
            >
              <div class="provider-card-head">
                <button
                  type="button"
                  class="provider-expand-btn"
                  :aria-expanded="Boolean(expandedProviders[provider.id])"
                  @click="toggleProviderExpand(provider.id)"
                >
                  <SvgIcon :icon="expandedProviders[provider.id] ? 'mdi:chevron-down' : 'mdi:chevron-right'" />
                </button>

                <div class="provider-mark">
                  <SvgIcon :icon="providerIcons[provider.id] || providerIcons[provider.type]" />
                </div>

                <div class="provider-meta" @click="toggleProviderExpand(provider.id)">
                  <div class="provider-title-row">
                    <strong>{{ provider.name }}</strong>
                    <code>{{ provider.id }}</code>
                    <NTag size="small" :bordered="false" type="info">
                      {{
                        provider.type === 'anthropic'
                          ? 'Anthropic'
                          : provider.api === 'responses'
                            ? 'OpenAI Responses'
                            : 'OpenAI Chat'
                      }}
                    </NTag>
                    <NTag size="small" :bordered="false" :type="provider.credential_configured ? 'success' : 'warning'">
                      {{ provider.credential_configured ? '密钥已配置' : '未配密钥' }}
                    </NTag>
                    <NTag v-if="!provider.enabled" size="small" :bordered="false">已停用</NTag>
                  </div>
                  <div class="provider-sub-row">
                    <span class="url-text">{{ provider.base_url }}</span>
                    <span class="dot">·</span>
                    <span>
                      {{ provider.models.filter(m => m.enabled).length }} / {{ provider.models.length }} 个模型启用
                    </span>
                  </div>
                </div>

                <div class="provider-card-actions">
                  <NButton size="small" secondary :disabled="!canWrite" @click="openProvider(index)">
                    <template #icon><SvgIcon icon="mdi:tune-variant" /></template>
                    管理模型与费率
                  </NButton>
                  <NButton
                    quaternary
                    circle
                    size="small"
                    title="删除供应商"
                    :disabled="!canWrite || saving || loading"
                    @click="removeProvider(index)"
                  >
                    <template #icon><SvgIcon icon="mdi:delete-outline" /></template>
                  </NButton>
                </div>
              </div>

              <!-- 展开后的模型费率速览表 -->
              <div v-if="expandedProviders[provider.id]" class="provider-models-panel">
                <div v-if="provider.models.length" class="mini-table">
                  <div class="mini-table-head mini-table-6">
                    <span>模型名称 / ID</span>
                    <span>输入费率</span>
                    <span>缓存输入费率</span>
                    <span>输出费率</span>
                    <span>出图 / 状态</span>
                    <span class="col-right">操作</span>
                  </div>
                  <div
                    v-for="model in provider.models"
                    :key="model.id"
                    class="mini-table-row mini-table-6"
                    :class="{ 'row-disabled': !model.enabled }"
                  >
                    <div class="model-cell">
                      <strong>{{ model.name }}</strong>
                      <div class="model-meta-line">
                        <code>{{ model.id }}</code>
                        <NTag v-if="model.allow_1m_context" size="tiny" :bordered="false" type="info">1M 上下文</NTag>
                        <NTag v-if="isPositiveInteger(model.context_window)" size="tiny" :bordered="false">
                          窗口 {{ formatTokenCount(model.context_window) }}
                        </NTag>
                        <NTag v-if="isPositiveInteger(model.max_output_tokens)" size="tiny" :bordered="false">
                          输出 {{ formatTokenCount(model.max_output_tokens) }}
                        </NTag>
                      </div>
                    </div>
                    <div class="rate-cell">
                      <span class="rate-num">
                        {{ formatRate(model.input_char_rate, billingDefaults.input_char_rate) }}×
                      </span>
                      <NTag
                        v-if="typeof model.input_char_rate === 'number'"
                        size="tiny"
                        :bordered="false"
                        type="warning"
                      >
                        专属
                      </NTag>
                      <span v-else class="rate-inherit">默认</span>
                    </div>
                    <div class="rate-cell">
                      <span class="rate-num">
                        {{ formatRate(model.cached_input_char_rate, billingDefaults.cached_input_char_rate) }}×
                      </span>
                      <NTag
                        v-if="typeof model.cached_input_char_rate === 'number'"
                        size="tiny"
                        :bordered="false"
                        type="warning"
                      >
                        专属
                      </NTag>
                      <span v-else class="rate-inherit">默认</span>
                    </div>
                    <div class="rate-cell">
                      <span class="rate-num">
                        {{ formatRate(model.output_char_rate, billingDefaults.output_char_rate) }}×
                      </span>
                      <NTag
                        v-if="typeof model.output_char_rate === 'number'"
                        size="tiny"
                        :bordered="false"
                        type="warning"
                      >
                        专属
                      </NTag>
                      <span v-else class="rate-inherit">默认</span>
                    </div>
                    <div class="status-cell">
                      <NTag
                        v-if="
                          typeof model.image_chars_per_call === 'number' || isImageBoundModel(provider.id, model.id)
                        "
                        size="small"
                        :bordered="false"
                        type="primary"
                      >
                        {{ effectiveModelRate(provider.id, model.id).imageChars }} 字符/张
                      </NTag>
                      <NTag size="small" :bordered="false" :type="model.enabled ? 'success' : 'default'">
                        {{ model.enabled ? '启用' : '停用' }}
                      </NTag>
                    </div>
                    <div class="col-right">
                      <NButton
                        size="tiny"
                        secondary
                        :disabled="dirty || !provider.enabled || !model.enabled"
                        :loading="testing === `${provider.id}::${model.id}`"
                        @click="test(provider.id, model.id)"
                      >
                        测试连接
                      </NButton>
                    </div>
                  </div>
                </div>
                <div v-else class="mini-table-empty">该供应商还没有配置模型，点击右上角「管理模型与费率」添加。</div>
              </div>
            </article>
          </div>

          <div v-else-if="config.providers.length === 0" class="workspace-empty provider-empty">
            <SvgIcon icon="mdi:server-plus-outline" />
            <h2>供应商池还是空的</h2>
            <p>先添加一个供应商并配置模型和费率，服务绑定页就能直接复用它。</p>
            <NButton v-if="canWrite" type="primary" size="small" @click="openProvider()">添加第一个供应商</NButton>
          </div>
          <div v-else class="workspace-empty provider-empty">
            <SvgIcon icon="mdi:magnify-close" />
            <h2>没有匹配的供应商或模型</h2>
            <p>请更换关键词，或清空搜索框查看全部渠道。</p>
          </div>
        </NTabPane>

        <!-- Tab 2: 服务绑定 -->
        <NTabPane name="services" tab="服务路由绑定">
          <div class="service-layout">
            <nav class="service-list" aria-label="模型服务">
              <button
                v-for="item in config.services"
                :key="item.code"
                type="button"
                class="service-item"
                :class="{ selected: item.code === selectedCode }"
                @click="selectedCode = item.code"
              >
                <div class="service-item-top">
                  <span class="service-dot" :class="{ on: item.enabled && item.bindings.some(b => b.enabled) }" />
                  <span class="service-item-name">{{ item.name }}</span>
                </div>
                <small class="service-item-sub">
                  {{
                    !item.enabled && item.bindings.some(b => b.enabled)
                      ? '服务已停用'
                      : primaryModelName(item) || '待绑定模型'
                  }}
                </small>
              </button>
            </nav>

            <section v-if="service" class="service-detail">
              <div class="section-heading">
                <div>
                  <div class="service-title-line">
                    <h2>{{ service.name }}</h2>
                    <code>{{ service.code }}</code>
                    <NTag size="small" :bordered="false">{{ service.kind === 'image' ? '图片模型' : '文本模型' }}</NTag>
                  </div>
                  <p v-if="serviceDescriptions[service.code]">{{ serviceDescriptions[service.code] }}</p>
                </div>
                <div class="service-switch">
                  <span>{{ service.enabled ? '服务已启用' : '服务未启用' }}</span>
                  <NSwitch
                    v-model:value="service.enabled"
                    :disabled="!canWrite || (!service.enabled && !service.bindings.some(binding => binding.enabled))"
                    aria-label="启用服务"
                  />
                </div>
              </div>

              <div class="binding-head">
                <span>故障切换顺序 &amp; 供应商 / 模型</span>
                <span>生效计费费率</span>
                <span>超时 / 重试</span>
                <span class="col-right">状态 / 操作</span>
              </div>

              <div v-for="(binding, index) in service.bindings" :key="bindingKey(binding)" class="binding-row">
                <div class="binding-main">
                  <span class="priority" :class="{ standby: bindingRole(service, index) !== '主' }">
                    {{ bindingRole(service, index) }}
                  </span>
                  <NCascader
                    :value="pair(binding)"
                    :options="bindingOptions(service)"
                    :disabled="!canWrite"
                    :show-path="true"
                    check-strategy="child"
                    placeholder="选择供应商 / 模型"
                    @update:value="value => setBinding(service, binding, value)"
                  />
                </div>

                <div class="binding-rate">
                  <template v-if="service.kind === 'image'">
                    <NTag size="small" :bordered="false" type="primary">
                      {{ effectiveModelRate(binding.provider_id, binding.model_id).imageChars }} 字符 / 张
                    </NTag>
                  </template>
                  <template v-else>
                    <NTag
                      size="small"
                      :bordered="false"
                      :type="
                        effectiveModelRate(binding.provider_id, binding.model_id).hasCustomText ? 'warning' : 'default'
                      "
                    >
                      入
                      {{
                        formatRate(
                          effectiveModelRate(binding.provider_id, binding.model_id).inputRate,
                          billingDefaults.input_char_rate
                        )
                      }}× · 缓
                      {{
                        formatRate(
                          effectiveModelRate(binding.provider_id, binding.model_id).cachedInputRate,
                          billingDefaults.cached_input_char_rate
                        )
                      }}× · 出
                      {{
                        formatRate(
                          effectiveModelRate(binding.provider_id, binding.model_id).outputRate,
                          billingDefaults.output_char_rate
                        )
                      }}×
                    </NTag>
                  </template>
                </div>

                <div class="binding-settings">
                  <NTooltip trigger="hover">
                    <template #trigger>
                      <NInputNumber
                        v-model:value="binding.timeout_ms"
                        :min="1000"
                        :max="1800000"
                        :step="5000"
                        :disabled="!canWrite"
                        size="small"
                        aria-label="超时（毫秒）"
                      />
                    </template>
                    当前超时：{{ formatTimeoutLabel(binding.timeout_ms) }}（最长 30
                    分钟；流式调用按无新内容空闲时长计算）
                  </NTooltip>
                  <NInputNumber
                    v-model:value="binding.max_retries"
                    :min="0"
                    :max="2"
                    :disabled="!canWrite"
                    size="small"
                    title="失败重试次数（0~2）"
                  />
                </div>

                <div class="binding-actions">
                  <NSwitch v-model:value="binding.enabled" :disabled="!canWrite" size="small" aria-label="启用绑定" />
                  <NButton
                    quaternary
                    circle
                    size="small"
                    title="上移"
                    :disabled="!canWrite || index === 0"
                    @click="moveBinding(service, index, -1)"
                  >
                    <template #icon><SvgIcon icon="mdi:arrow-up" /></template>
                  </NButton>
                  <NButton
                    quaternary
                    circle
                    size="small"
                    title="下移"
                    :disabled="!canWrite || index === service.bindings.length - 1"
                    @click="moveBinding(service, index, 1)"
                  >
                    <template #icon><SvgIcon icon="mdi:arrow-down" /></template>
                  </NButton>
                  <NButton
                    quaternary
                    circle
                    size="small"
                    title="移除绑定"
                    :disabled="!canWrite"
                    @click="service.bindings.splice(index, 1)"
                  >
                    <template #icon><SvgIcon icon="mdi:close" /></template>
                  </NButton>
                </div>
              </div>

              <div v-if="service.bindings.length === 0" class="binding-empty">
                <SvgIcon icon="mdi:link-variant-plus" />
                <div>
                  <strong>还没有绑定模型</strong>
                  <span>先选择一个供应商模型作为主模型。</span>
                </div>
              </div>

              <div class="binding-add">
                <NCascader
                  v-if="addableOptions.length"
                  :options="addableOptions"
                  :disabled="!canWrite"
                  :show-path="true"
                  check-strategy="child"
                  placeholder="选择供应商 / 模型后添加"
                  @update:value="value => addBinding(service!, value)"
                />
                <NButton v-else size="small" secondary :disabled="!canWrite" @click="tab = 'providers'">
                  {{ config.providers.length ? '去供应商池添加模型' : '先添加供应商和模型' }}
                </NButton>
                <span v-if="service.bindings.length">下一项将作为备用模型按序切换</span>
              </div>
            </section>
          </div>
        </NTabPane>

        <!-- Tab 3: 全局默认字符计费费率与测算 -->
        <NTabPane name="billing" tab="全局字符费率">
          <div class="billing-grid">
            <section class="billing-panel">
              <div class="panel-head">
                <h2>全局默认字符费率</h2>
                <p>
                  所有未单独设置费率的模型均自动继承此配置；单轮扣除字符 = ⌈ 非缓存输入 × 输入费率 + 缓存输入 × 缓存费率
                  + 输出 × 输出费率 ⌉。
                </p>
              </div>

              <NForm label-placement="top" :disabled="!canWrite || saving">
                <NGrid cols="1 s:2 m:4" responsive="screen" :x-gap="14">
                  <NFormItemGi label="默认输入费率（非缓存）">
                    <NInputNumber
                      v-model:value="billingDefaults.input_char_rate"
                      :min="0"
                      :max="100"
                      :step="0.05"
                      :precision="4"
                      style="width: 100%"
                    >
                      <template #suffix>× 输入</template>
                    </NInputNumber>
                  </NFormItemGi>
                  <NFormItemGi label="默认缓存输入费率">
                    <NInputNumber
                      v-model:value="billingDefaults.cached_input_char_rate"
                      :min="0"
                      :max="100"
                      :step="0.01"
                      :precision="4"
                      style="width: 100%"
                    >
                      <template #suffix>× 缓存</template>
                    </NInputNumber>
                  </NFormItemGi>
                  <NFormItemGi label="默认输出费率">
                    <NInputNumber
                      v-model:value="billingDefaults.output_char_rate"
                      :min="0"
                      :max="100"
                      :step="0.1"
                      :precision="4"
                      style="width: 100%"
                    >
                      <template #suffix>× 输出</template>
                    </NInputNumber>
                  </NFormItemGi>
                  <NFormItemGi label="AI 绘图单次扣费">
                    <NInputNumber
                      v-model:value="billingDefaults.image_chars_per_call"
                      :min="0"
                      :max="1000000"
                      :step="100"
                      :precision="0"
                      style="width: 100%"
                    >
                      <template #suffix>字符/张</template>
                    </NInputNumber>
                  </NFormItemGi>
                </NGrid>
              </NForm>

              <NAlert type="info" :bordered="false" class="billing-note">
                系统自动识别模型返回的 Prompt Cache 命中 Token（
                <code>cacheRead</code>
                ）并按低倍率计费；未返回 Token 时自动回退到实际字符数。服务端异常失败全额退回。
              </NAlert>

              <!-- 专属费率覆写总览 -->
              <div class="custom-rates-block">
                <div class="panel-head-inline">
                  <h3>已配置独立费率的模型（{{ customRateModels.length }}）</h3>
                  <span>可在「供应商与模型」抽屉中为贵价或特惠模型单独覆写</span>
                </div>
                <div v-if="customRateModels.length" class="mini-table">
                  <div class="mini-table-head mini-table-6">
                    <span>供应商 / 模型</span>
                    <span>输入费率</span>
                    <span>缓存费率</span>
                    <span>输出费率</span>
                    <span>出图字符</span>
                    <span class="col-right">操作</span>
                  </div>
                  <div
                    v-for="row in customRateModels"
                    :key="`${row.providerId}::${row.modelId}`"
                    class="mini-table-row mini-table-6"
                  >
                    <div class="model-cell">
                      <strong>{{ row.providerName }} / {{ row.modelName }}</strong>
                      <code>{{ row.modelId }}</code>
                    </div>
                    <div class="rate-cell">
                      <span class="rate-num">{{ formatRate(row.inputRate, billingDefaults.input_char_rate) }}×</span>
                    </div>
                    <div class="rate-cell">
                      <span class="rate-num">
                        {{ formatRate(row.cachedInputRate, billingDefaults.cached_input_char_rate) }}×
                      </span>
                    </div>
                    <div class="rate-cell">
                      <span class="rate-num">{{ formatRate(row.outputRate, billingDefaults.output_char_rate) }}×</span>
                    </div>
                    <div class="rate-cell">
                      <span class="rate-num">{{ row.hasCustomImage ? `${row.imageChars} 字符` : '默认' }}</span>
                    </div>
                    <div class="col-right">
                      <NButton size="tiny" secondary :disabled="!canWrite" @click="openProvider(row.providerIndex)">
                        调整
                      </NButton>
                    </div>
                  </div>
                </div>
                <div v-else class="mini-table-empty">当前全部模型均继承上方全局默认费率。</div>
              </div>
            </section>

            <!-- 实时成本/售价模拟器 -->
            <aside class="sim-card">
              <div class="sim-head">
                <SvgIcon icon="mdi:chart-areaspline" />
                <div>
                  <h3>费率与售价试算</h3>
                  <small>仅作即时参考，不写入配置</small>
                </div>
              </div>

              <div class="sim-inputs">
                <label>
                  <span>参考字符包容量</span>
                  <NInputNumber v-model:value="simPackChars" :min="1000" :step="10000" size="small" />
                </label>
                <label>
                  <span>参考售价（元）</span>
                  <NInputNumber v-model:value="simPackPrice" :min="0.1" :step="1" size="small" />
                </label>
                <label>
                  <span>非缓存输入（tokens）</span>
                  <NInputNumber v-model:value="simInputUnits" :min="0" :step="1000" size="small" />
                </label>
                <label>
                  <span>缓存命中（tokens）</span>
                  <NInputNumber v-model:value="simCachedInputUnits" :min="0" :step="1000" size="small" />
                </label>
                <label style="grid-column: 1 / -1">
                  <span>模拟单轮输出（tokens）</span>
                  <NInputNumber v-model:value="simOutputUnits" :min="0" :step="200" size="small" />
                </label>
              </div>

              <div class="sim-results">
                <div class="sim-metric">
                  <span>本轮应扣字符</span>
                  <strong>
                    {{ simChargedChars.toLocaleString() }}
                    <small>字符</small>
                  </strong>
                  <em>折合收入约 ¥{{ simTurnRevenue }}</em>
                </div>
                <div class="sim-metric-triple">
                  <div>
                    <span>输入等效</span>
                    <strong>
                      ¥{{ simInputPerMillionYuan }}
                      <small>/M</small>
                    </strong>
                  </div>
                  <div>
                    <span>缓存等效</span>
                    <strong>
                      ¥{{ simCachedPerMillionYuan }}
                      <small>/M</small>
                    </strong>
                  </div>
                  <div>
                    <span>输出等效</span>
                    <strong>
                      ¥{{ simOutputPerMillionYuan }}
                      <small>/M</small>
                    </strong>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </NTabPane>
      </NTabs>

      <footer v-if="loaded && !loadError" class="publish-bar">
        <div class="publish-copy">
          <strong>{{ dirty ? '有未保存的配置更改' : '当前配置已生效' }}</strong>
          <span>
            {{ dirty ? '点击保存后立即同步到模型路由、计费结算和前端规则弹窗' : '线上服务正在使用当前已发布配置' }}
          </span>
        </div>
        <div class="publish-actions">
          <NButton v-if="dirty" :disabled="saving" @click="load">放弃更改</NButton>
          <NButton type="primary" :loading="saving" :disabled="!canWrite || saving || !dirty" @click="saveConfig">
            保存并生效
          </NButton>
        </div>
      </footer>
    </NCard>

    <!-- 宽侧滑抽屉：供应商与模型费率配置 -->
    <NDrawer
      v-model:show="editorVisible"
      :width="920"
      :mask-closable="!saving"
      :close-on-esc="!saving"
      placement="right"
      class="provider-drawer"
    >
      <NDrawerContent
        :title="editingIndex < 0 ? '添加供应商与模型' : `编辑供应商 · ${editor.name || editor.id}`"
        :closable="!saving"
      >
        <NForm label-placement="top" :disabled="!canWrite || saving">
          <!-- 快速预设 -->
          <div v-if="editingIndex < 0" class="preset-strip">
            <span class="preset-label">快速预设</span>
            <div class="preset-pills">
              <button
                v-for="preset in providerPresets"
                :key="preset.value"
                type="button"
                class="preset-pill"
                :class="{ active: selectedPreset === preset.value }"
                @click="applyPreset(preset.value)"
              >
                <SvgIcon :icon="providerIcons[preset.value] || 'mdi:server-outline'" />
                <span>{{ preset.label }}</span>
              </button>
            </div>
          </div>

          <!-- 基础连接信息 -->
          <div class="drawer-section">
            <div class="drawer-section-title">
              <h3>基础连接信息</h3>
              <div class="switch-inline">
                <span>{{ editor.enabled ? '渠道启用中' : '渠道已停用' }}</span>
                <NSwitch v-model:value="editor.enabled" size="small" />
              </div>
            </div>

            <NGrid cols="1 s:3" responsive="screen" :x-gap="12">
              <NFormItemGi label="供应商名称">
                <NInput v-model:value="editor.name" placeholder="例如 DeepSeek" />
              </NFormItemGi>
              <NFormItemGi label="唯一标识">
                <NInput v-model:value="editor.id" placeholder="例如 deepseek" />
              </NFormItemGi>
              <NFormItemGi label="接口类型">
                <NSelect v-model:value="editor.type" :options="providerTypes" />
              </NFormItemGi>
            </NGrid>

            <NGrid cols="1 s:2" responsive="screen" :x-gap="12">
              <NFormItemGi label="Base URL">
                <NInput v-model:value="editor.base_url" placeholder="https://api.example.com/v1" />
              </NFormItemGi>
              <NFormItemGi v-if="editor.type === 'openai-compatible'" label="请求协议">
                <NSelect
                  v-model:value="editor.api"
                  :options="[
                    { label: 'Chat Completions（通用，兼容 PDF/图片）', value: 'chat' },
                    { label: 'Responses API（原生多格式附件）', value: 'responses' }
                  ]"
                />
              </NFormItemGi>
            </NGrid>

            <NFormItem label="API 密钥">
              <NInput
                v-model:value="editorApiKey"
                type="password"
                show-password-on="click"
                :placeholder="editor.credential_configured ? '已配置安全密钥，留空保持不变' : '请输入供应商 API 密钥'"
              />
            </NFormItem>
            <p class="form-note">
              <span v-if="editor.credential_configured" class="secret-state">
                <SvgIcon icon="mdi:check-circle-outline" />
                已配置加密凭据
              </span>
              <span v-else>密钥仅存储在受控密钥空间中，不会出现在配置 JSON 或审计日志里。</span>
            </p>
          </div>

          <!-- 模型与字符费率表 -->
          <div class="drawer-section">
            <div class="drawer-section-title">
              <div>
                <h3>模型列表、字符费率与上下文长度（{{ editor.models.length }}）</h3>
                <p>
                  费率与上下文长度留空时自动按系统默认处理（默认费率：输入
                  {{ formatRate(billingDefaults.input_char_rate, 0.2) }}× / 缓存
                  {{ formatRate(billingDefaults.cached_input_char_rate, 0.02) }}× / 输出
                  {{ formatRate(billingDefaults.output_char_rate, 1) }}×）。
                </p>
              </div>
              <NSpace size="small" align="center">
                <NCheckbox v-model:checked="showImageRateCol" size="small">显示出图字符列</NCheckbox>
                <NPopover v-model:show="batchRateVisible" trigger="click" placement="bottom-end">
                  <template #trigger>
                    <NButton size="small" secondary :disabled="!filteredEditorModels.length">
                      <template #icon><SvgIcon icon="mdi:flash-outline" /></template>
                      批量设费率
                    </NButton>
                  </template>
                  <div class="batch-rate-popover">
                    <strong>对当前列表 {{ filteredEditorModels.length }} 个模型生效</strong>
                    <div class="batch-rate-fields">
                      <label>
                        <span>输入费率（非缓存）</span>
                        <NInputNumber
                          v-model:value="batchInputRate"
                          :min="0"
                          :max="100"
                          :step="0.05"
                          size="small"
                          placeholder="不修改"
                          clearable
                        />
                      </label>
                      <label>
                        <span>缓存输入费率</span>
                        <NInputNumber
                          v-model:value="batchCachedInputRate"
                          :min="0"
                          :max="100"
                          :step="0.01"
                          size="small"
                          placeholder="不修改"
                          clearable
                        />
                      </label>
                      <label>
                        <span>输出费率</span>
                        <NInputNumber
                          v-model:value="batchOutputRate"
                          :min="0"
                          :max="100"
                          :step="0.1"
                          size="small"
                          placeholder="不修改"
                          clearable
                        />
                      </label>
                      <label v-if="showImageRateCol">
                        <span>出图字符/张</span>
                        <NInputNumber
                          v-model:value="batchImageChars"
                          :min="0"
                          :max="1000000"
                          :step="100"
                          size="small"
                          placeholder="不修改"
                          clearable
                        />
                      </label>
                    </div>
                    <div class="batch-rate-actions">
                      <NButton size="tiny" quaternary @click="applyBatchRates(true)">全部恢复默认</NButton>
                      <NButton size="tiny" type="primary" @click="applyBatchRates(false)">应用</NButton>
                    </div>
                  </div>
                </NPopover>
                <NButton size="small" secondary @click="addManualModel">
                  <template #icon><SvgIcon icon="mdi:plus" /></template>
                  手动添加
                </NButton>
                <NButton size="small" type="primary" @click="openModelPicker">
                  <template #icon><SvgIcon icon="mdi:cloud-download-outline" /></template>
                  获取模型
                </NButton>
              </NSpace>
            </div>

            <div v-if="editor.models.length > 4" class="editor-model-filter">
              <NInput v-model:value="editorModelSearch" size="small" clearable placeholder="按名称或 ID 过滤当前模型…">
                <template #prefix><SvgIcon icon="mdi:magnify" /></template>
              </NInput>
            </div>

            <div
              v-if="filteredEditorModels.length"
              class="drawer-model-table"
              :class="{ 'has-image-col': showImageRateCol }"
            >
              <div class="drawer-model-head">
                <span>显示名称</span>
                <span>模型 ID</span>
                <span>输入费率（×）</span>
                <span>缓存费率（×）</span>
                <span>输出费率（×）</span>
                <span v-if="showImageRateCol">出图（字符）</span>
                <span class="col-right">启用 / 操作</span>
              </div>

              <div v-for="{ model, index } in filteredEditorModels" :key="index" class="drawer-model-item">
                <div class="drawer-model-row">
                  <NInput v-model:value="model.name" size="small" placeholder="如 DeepSeek Chat" />
                  <NInput v-model:value="model.id" size="small" placeholder="如 deepseek-chat" />
                  <NInputNumber
                    v-model:value="model.input_char_rate"
                    size="small"
                    :min="0"
                    :max="100"
                    :step="0.05"
                    :precision="4"
                    :show-button="false"
                    clearable
                    :placeholder="`默认 ${formatRate(billingDefaults.input_char_rate, 0.2)}`"
                  />
                  <NInputNumber
                    v-model:value="model.cached_input_char_rate"
                    size="small"
                    :min="0"
                    :max="100"
                    :step="0.01"
                    :precision="4"
                    :show-button="false"
                    clearable
                    :placeholder="`默认 ${formatRate(billingDefaults.cached_input_char_rate, 0.02)}`"
                  />
                  <NInputNumber
                    v-model:value="model.output_char_rate"
                    size="small"
                    :min="0"
                    :max="100"
                    :step="0.1"
                    :precision="4"
                    :show-button="false"
                    clearable
                    :placeholder="`默认 ${formatRate(billingDefaults.output_char_rate, 1)}`"
                  />
                  <NInputNumber
                    v-if="showImageRateCol"
                    v-model:value="model.image_chars_per_call"
                    size="small"
                    :min="0"
                    :max="1000000"
                    :step="100"
                    :precision="0"
                    :show-button="false"
                    clearable
                    :placeholder="`默认 ${billingDefaults.image_chars_per_call}`"
                  />
                  <div class="drawer-model-actions">
                    <NSwitch v-model:value="model.enabled" size="small" :aria-label="`启用模型 ${index + 1}`" />
                    <NButton
                      v-if="editingIndex >= 0"
                      quaternary
                      circle
                      size="small"
                      title="测试连接（保存后可用）"
                      :disabled="dirty || editorChanged || !model.id || !model.enabled"
                      :loading="testing === `${editor.id}::${model.id}`"
                      @click="test(editor.id, model.id)"
                    >
                      <template #icon><SvgIcon icon="mdi:lan-connect" /></template>
                    </NButton>
                    <NButton quaternary circle size="small" title="移除模型" @click="removeModel(index)">
                      <template #icon><SvgIcon icon="mdi:delete-outline" /></template>
                    </NButton>
                  </div>
                </div>

                <div v-if="shouldShowContextConfig(model)" class="drawer-model-context">
                  <div class="context-fields">
                    <label class="context-field">
                      <span>上下文窗口 (tokens)</span>
                      <NInputNumber
                        v-model:value="model.context_window"
                        size="small"
                        :min="1"
                        :max="2000000"
                        :step="32000"
                        :precision="0"
                        :show-button="false"
                        clearable
                        :placeholder="model.allow_1m_context ? '1000000（默认 1M）' : '默认（如 128000 / 200000）'"
                      />
                    </label>
                    <label class="context-field">
                      <span>最大输出 (tokens)</span>
                      <NInputNumber
                        v-model:value="model.max_output_tokens"
                        size="small"
                        :min="1"
                        :max="200000"
                        :step="4096"
                        :precision="0"
                        :show-button="false"
                        clearable
                        placeholder="默认（如 8192 / 16384 / 32768）"
                      />
                    </label>
                    <div class="context-switch">
                      <span>允许 1M 上下文</span>
                      <NSwitch
                        v-model:value="model.allow_1m_context"
                        size="small"
                        :aria-label="`允许 ${model.name || model.id || `模型 ${index + 1}`} 使用 1M 上下文`"
                      />
                    </div>
                  </div>
                  <div v-if="model.allow_1m_context" class="context-1m-hint">
                    <SvgIcon icon="mdi:information-outline" />
                    <span>
                      允许扩展至 1M 上下文窗口，仅对支持 1M 的模型生效，长上下文将增加 token 消耗。{{
                        !isPositiveInteger(model.context_window) ? '上下文窗口留空时默认按 1,000,000 tokens 处理。' : ''
                      }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div v-else class="mini-table-empty">
              {{
                editor.models.length
                  ? '没有匹配筛选条件的模型'
                  : '还没有模型，可点击「获取模型」一键拉取或「手动添加」。'
              }}
            </div>
          </div>
        </NForm>

        <template #footer>
          <NSpace justify="space-between" align="center" style="width: 100%">
            <span class="drawer-footer-hint">保存后会立即发布该供应商及其模型费率</span>
            <NSpace>
              <NButton :disabled="saving" @click="editorVisible = false">取消</NButton>
              <NButton
                type="primary"
                :loading="saving"
                :disabled="!canWrite || saving || loading"
                @click="saveProvider"
              >
                保存并生效
              </NButton>
            </NSpace>
          </NSpace>
        </template>
      </NDrawerContent>
    </NDrawer>

    <!-- 拉取模型弹窗 -->
    <NModal
      v-model:show="modelPickerVisible"
      preset="card"
      title="从接口选择模型"
      style="width: min(540px, calc(100vw - 32px))"
      class="model-picker-modal"
    >
      <div class="model-picker-copy">
        <strong>{{ editor.name || editor.base_url || '当前供应商' }}</strong>
        <small>{{ editor.base_url }}</small>
      </div>
      <NInput v-if="fetchedModels.length" v-model:value="modelSearch" clearable placeholder="搜索模型名称或 ID">
        <template #prefix><SvgIcon icon="mdi:magnify" /></template>
      </NInput>
      <div v-if="modelPickerLoading" class="model-picker-state">
        <NSpin size="small" />
        正在获取模型列表…
      </div>
      <div v-else-if="modelPickerError" class="model-picker-state">
        <SvgIcon icon="mdi:alert-circle-outline" />
        <span>{{ modelPickerError }}</span>
        <NButton size="small" secondary @click="reloadModels">重试</NButton>
      </div>
      <div v-else-if="!fetchedModels.length" class="model-picker-state">
        <SvgIcon icon="mdi:playlist-remove" />
        <span>接口没有返回模型，可手动添加。</span>
      </div>
      <div v-else-if="!visibleFetchedModels.length" class="model-picker-state">没有匹配的模型</div>
      <NCheckboxGroup v-else v-model:value="selectedFetchedModels">
        <div class="model-picker-list">
          <label
            v-for="model in visibleFetchedModels"
            :key="model.id"
            class="model-picker-row"
            :class="{ 'is-added': existingModelIds.has(model.id) }"
          >
            <NCheckbox :value="model.id" :disabled="existingModelIds.has(model.id)" />
            <span class="model-picker-name">
              <strong>{{ model.name }}</strong>
              <small>{{ model.id }}</small>
            </span>
            <span v-if="existingModelIds.has(model.id)" class="model-picker-added">已添加</span>
          </label>
        </div>
      </NCheckboxGroup>
      <template #footer>
        <div class="model-picker-footer">
          <span>{{ availableFetchedModels.length }} 个可添加 · 已选择 {{ selectedFetchedModels.length }} 个</span>
          <NSpace>
            <NButton @click="modelPickerVisible = false">取消</NButton>
            <NButton type="primary" :disabled="!selectedFetchedModels.length" @click="addFetchedModels">
              添加所选模型
            </NButton>
          </NSpace>
        </div>
      </template>
    </NModal>
  </div>
</template>

<style scoped>
.routing-page {
  --ink: var(--n-text-color, #1e293b);
  --muted: var(--n-text-color-3, #64748b);
  --line: var(--n-border-color, #e2e8f0);
  --surface: color-mix(in srgb, var(--n-color, #fff) 95%, var(--ink));
  --accent: rgb(var(--primary-500-color));
  width: 100%;
  min-width: 0;
  padding: 0 0 24px;
  color: var(--ink);
}
.page-intro {
  margin-bottom: 16px;
}
.page-intro :deep(.n-card__content) {
  padding: 20px 24px;
}
.workspace-card :deep(.n-card__content) {
  padding: 16px 24px 18px;
}
.page-header,
.section-heading,
.header-actions,
.pane-toolbar,
.drawer-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.page-header {
  align-items: flex-start;
}
.title-block {
  min-width: 0;
}
.eyebrow {
  margin-bottom: 4px;
  color: var(--accent);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
h1,
h2,
h3 {
  margin: 0;
  font-weight: 650;
}
h1 {
  font-size: 22px;
}
h2 {
  font-size: 16px;
}
h3 {
  font-size: 14px;
}
p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 12px;
}
code {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--surface);
  color: var(--muted);
  font-size: 11px;
}
.header-actions {
  flex: 0 0 auto;
}

/* KPI 卡片条 */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 18px;
}
.kpi-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--n-color, #fff);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.18s,
    box-shadow 0.18s,
    background 0.18s;
}
.kpi-card:hover {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--line));
}
.kpi-card.active {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 5%, var(--n-color, #fff));
  box-shadow: 0 2px 10px color-mix(in srgb, var(--accent) 10%, transparent);
}
.kpi-icon {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 10px;
  font-size: 20px;
}
.kpi-blue {
  background: rgba(59, 130, 246, 0.12);
  color: #2563eb;
}
.kpi-green {
  background: rgba(16, 185, 129, 0.12);
  color: #059669;
}
.kpi-amber {
  background: rgba(245, 158, 11, 0.14);
  color: #d97706;
}
.kpi-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.kpi-body > span {
  color: var(--muted);
  font-size: 12px;
}
.kpi-body > strong {
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.kpi-body > strong small,
.kpi-body > small {
  color: var(--muted);
  font-size: 11px;
  font-weight: 400;
}

.load-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  margin-bottom: 16px;
  border: 1px solid var(--n-error-color);
  border-radius: 8px;
  background: color-mix(in srgb, var(--n-error-color) 7%, var(--n-color));
}
.load-error-copy {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--n-error-color);
}
.load-error-copy > .svg-icon {
  font-size: 20px;
}
.load-error-copy div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.load-error-copy span {
  color: var(--muted);
  font-size: 12px;
}

.setup-guide {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 14px 18px;
  margin-bottom: 16px;
  border-left: 3px solid var(--accent);
  border-radius: 6px;
  background: var(--surface);
}
.setup-kicker {
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
}
.setup-copy h2 {
  margin-top: 2px;
  font-size: 15px;
}
.setup-steps {
  display: flex;
  align-items: center;
  gap: 8px;
}
.setup-step {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  text-align: left;
}
.setup-step > span {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 50%;
  font-size: 11px;
  font-weight: 700;
}
.setup-step.active > span {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.setup-step.complete > span {
  border-color: #10b981;
  color: #059669;
}
.setup-step strong {
  display: block;
  color: var(--ink);
  font-size: 12px;
}
.setup-step small {
  font-size: 11px;
}
.step-line {
  width: 16px;
  height: 1px;
  background: var(--line);
}

/* 供应商卡片列表 */
.pane-toolbar {
  padding: 14px 0 12px;
}
.toolbar-left {
  flex: 1;
  min-width: 0;
}
.provider-card-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.provider-card {
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--n-color, #fff);
  overflow: hidden;
  transition: border-color 0.16s;
}
.provider-card:hover {
  border-color: color-mix(in srgb, var(--accent) 35%, var(--line));
}
.provider-card.is-disabled {
  opacity: 0.72;
}
.provider-card-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
}
.provider-expand-btn {
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-size: 18px;
}
.provider-expand-btn:hover {
  background: var(--surface);
  color: var(--ink);
}
.provider-mark {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface);
  color: var(--ink);
  font-size: 19px;
}
.provider-meta {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}
.provider-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.provider-title-row strong {
  font-size: 14px;
}
.provider-sub-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  color: var(--muted);
  font-size: 12px;
}
.url-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 420px;
}
.dot {
  opacity: 0.5;
}
.provider-card-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}

.provider-models-panel {
  border-top: 1px solid var(--line);
  background: color-mix(in srgb, var(--surface) 55%, var(--n-color, #fff));
  padding: 10px 16px 12px;
}
.mini-table {
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--n-color, #fff);
  overflow: hidden;
}
.mini-table-head,
.mini-table-row {
  display: grid;
  grid-template-columns: minmax(200px, 1.5fr) 120px 120px 150px 96px;
  align-items: center;
  gap: 12px;
  padding: 9px 14px;
}
.mini-table-head.mini-table-6,
.mini-table-row.mini-table-6 {
  grid-template-columns: minmax(180px, 1.4fr) 104px 104px 104px 136px 88px;
}
.mini-table-head {
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
}
.mini-table-row {
  border-bottom: 1px solid var(--line);
  font-size: 12px;
}
.mini-table-row:last-child {
  border-bottom: 0;
}
.mini-table-row.row-disabled {
  opacity: 0.55;
}
.model-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.model-cell strong,
.model-cell code {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.model-cell code {
  align-self: flex-start;
}
.model-meta-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}
.rate-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}
.rate-num {
  font-weight: 650;
  color: var(--ink);
}
.rate-inherit {
  color: var(--muted);
  font-size: 11px;
}
.status-cell {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.col-right {
  display: flex;
  justify-content: flex-end;
}
.mini-table-empty {
  padding: 18px;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
  border: 1px dashed var(--line);
  border-radius: 8px;
}

/* 服务绑定 Tab */
.service-layout {
  display: grid;
  grid-template-columns: 224px minmax(0, 1fr);
  border-top: 1px solid var(--line);
  margin-top: 8px;
}
.service-list {
  padding: 10px 10px 10px 0;
  border-right: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.service-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  padding: 10px 12px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  text-align: left;
}
.service-item.selected {
  background: color-mix(in srgb, var(--accent) 10%, var(--n-color, #fff));
  color: var(--accent);
}
.service-item:hover:not(.selected) {
  background: var(--surface);
}
.service-item-top {
  display: flex;
  align-items: center;
  gap: 8px;
}
.service-item-name {
  font-size: 13px;
  font-weight: 600;
}
.service-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #cbd5e1;
  flex: 0 0 auto;
}
.service-dot.on {
  background: #10b981;
}
.service-item-sub {
  padding-left: 15px;
  color: var(--muted);
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.service-detail {
  min-width: 0;
  padding: 18px 0 18px 22px;
}
.service-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.service-switch {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 12px;
  flex: 0 0 auto;
}

.binding-head,
.binding-row {
  display: grid;
  grid-template-columns: minmax(200px, 1.3fr) 185px 190px 138px;
  align-items: center;
  gap: 10px;
}
.binding-head {
  margin-top: 14px;
  padding: 9px 10px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  border-radius: 6px 6px 0 0;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
}
.binding-row {
  min-height: 56px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
}
.binding-row:hover {
  background: color-mix(in srgb, var(--surface) 60%, transparent);
}
.binding-main,
.binding-settings,
.binding-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.binding-main :deep(.n-cascader) {
  flex: 1;
  min-width: 0;
}
.binding-settings :deep(.n-input-number) {
  width: 110px;
}
.binding-settings :deep(.n-input-number:last-child) {
  width: 76px;
}
.priority {
  display: grid;
  width: 38px;
  height: 24px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 5px;
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
  font-size: 11px;
  font-weight: 700;
}
.priority.standby {
  background: color-mix(in srgb, var(--accent) 12%, var(--n-color, #fff));
  color: var(--accent);
}
.binding-actions {
  justify-content: flex-end;
}
.binding-empty {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 10px;
  border-bottom: 1px solid var(--line);
}
.binding-empty > .svg-icon {
  color: #94a3b8;
  font-size: 24px;
}
.binding-empty strong {
  display: block;
  font-size: 13px;
}
.binding-empty span {
  color: var(--muted);
  font-size: 11px;
}
.binding-add {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 10px;
}
.binding-add :deep(.n-cascader) {
  width: min(360px, 100%);
}
.binding-add span {
  color: var(--muted);
  font-size: 11px;
}

/* 全局费率 Tab */
.billing-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 310px;
  gap: 20px;
  padding-top: 14px;
  align-items: start;
}
.billing-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.panel-head p {
  margin-top: 4px;
}
.panel-head-inline {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.panel-head-inline span {
  color: var(--muted);
  font-size: 12px;
}
.billing-note {
  font-size: 12px;
}
.custom-rates-block {
  margin-top: 6px;
}

.sim-card {
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 16px;
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sim-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.sim-head > .svg-icon {
  font-size: 22px;
  color: var(--accent);
}
.sim-head small {
  color: var(--muted);
  font-size: 11px;
}
.sim-inputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.sim-inputs label {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sim-inputs label span {
  color: var(--muted);
  font-size: 11px;
}
.sim-results {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}
.sim-metric {
  padding: 12px;
  border-radius: 8px;
  background: var(--n-color, #fff);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sim-metric span {
  color: var(--muted);
  font-size: 11px;
}
.sim-metric strong {
  font-size: 20px;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.sim-metric strong small {
  font-size: 12px;
  color: var(--muted);
  font-weight: 400;
}
.sim-metric em {
  font-style: normal;
  color: var(--muted);
  font-size: 11px;
}
.sim-metric-triple {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.sim-metric-triple > div {
  padding: 9px 8px;
  border-radius: 8px;
  background: var(--n-color, #fff);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sim-metric-triple span {
  color: var(--muted);
  font-size: 10.5px;
}
.sim-metric-triple strong {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.sim-metric-triple small {
  font-size: 10.5px;
  color: var(--muted);
  font-weight: 400;
}

/* 底部发布栏 */
.publish-bar {
  position: sticky;
  bottom: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 0 0;
  margin-top: 20px;
  border-top: 1px solid var(--line);
  background: var(--n-color);
}
.publish-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.publish-copy strong {
  font-size: 13px;
}
.publish-copy span {
  color: var(--muted);
  font-size: 11px;
}
.publish-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

/* 侧滑抽屉 */
.preset-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 14px;
  margin-bottom: 16px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
}
.preset-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.preset-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.preset-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--n-color, #fff);
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
}
.preset-pill.active,
.preset-pill:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 7%, var(--n-color, #fff));
}
.drawer-section {
  padding: 14px 16px;
  margin-bottom: 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
}
.drawer-section-title {
  margin-bottom: 14px;
  align-items: flex-start;
  flex-wrap: wrap;
}
.switch-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  font-size: 12px;
}
.form-note {
  margin: -8px 0 0;
  color: var(--muted);
  font-size: 11px;
}
.secret-state {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #059669;
}
.editor-model-filter {
  margin-bottom: 10px;
}

.drawer-model-table {
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
}
.drawer-model-head,
.drawer-model-row {
  display: grid;
  grid-template-columns: minmax(115px, 1fr) minmax(135px, 1.2fr) 92px 92px 92px 112px;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
}
.drawer-model-table.has-image-col .drawer-model-head,
.drawer-model-table.has-image-col .drawer-model-row {
  grid-template-columns: minmax(105px, 1fr) minmax(120px, 1.1fr) 82px 82px 82px 88px 108px;
}
.drawer-model-head {
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
}
.drawer-model-item {
  border-bottom: 1px solid var(--line);
}
.drawer-model-item:last-child {
  border-bottom: 0;
}
.drawer-model-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}
.drawer-model-context {
  padding: 6px 10px 9px;
  background: color-mix(in srgb, var(--surface) 55%, var(--n-color, #fff));
  border-top: 1px dashed color-mix(in srgb, var(--line) 80%, transparent);
}
.context-fields {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 16px;
}
.context-field {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--muted);
}
.context-field > span {
  white-space: nowrap;
}
.context-field :deep(.n-input-number) {
  width: 185px;
}
.context-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  font-size: 11px;
  color: var(--ink);
  font-weight: 500;
}
.context-1m-hint {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 6px;
  padding: 5px 8px;
  border-radius: 6px;
  background: rgba(245, 158, 11, 0.1);
  color: #b45309;
  font-size: 11px;
  line-height: 1.45;
}
.context-1m-hint > .svg-icon {
  flex: 0 0 auto;
  margin-top: 1px;
  font-size: 14px;
}
.drawer-footer-hint {
  color: var(--muted);
  font-size: 12px;
}

.batch-rate-popover {
  width: 240px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 2px;
}
.batch-rate-popover strong {
  font-size: 12px;
}
.batch-rate-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.batch-rate-fields label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
  color: var(--muted);
}
.batch-rate-actions {
  display: flex;
  justify-content: space-between;
  padding-top: 6px;
  border-top: 1px solid var(--line);
}

.model-picker-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 10px;
}
.model-picker-copy strong {
  font-size: 13px;
}
.model-picker-copy small {
  color: var(--muted);
  font-size: 11px;
}
.model-picker-state {
  display: flex;
  min-height: 140px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--muted);
  font-size: 12px;
}
.model-picker-list {
  max-height: min(360px, 42vh);
  overflow-y: auto;
  margin-top: 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.model-picker-row {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  cursor: pointer;
}
.model-picker-row + .model-picker-row {
  border-top: 1px solid var(--line);
}
.model-picker-row:hover {
  background: var(--surface);
}
.model-picker-row.is-added {
  cursor: default;
  opacity: 0.65;
}
.model-picker-name {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.model-picker-name strong,
.model-picker-name small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.model-picker-name strong {
  font-size: 12px;
}
.model-picker-name small,
.model-picker-added {
  color: var(--muted);
  font-size: 11px;
}
.model-picker-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}
.model-picker-footer > span {
  color: var(--muted);
  font-size: 11px;
}

.workspace-empty {
  display: flex;
  min-height: 170px;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 7px;
  padding: 24px 16px;
  color: var(--muted);
}
.workspace-empty > .svg-icon {
  font-size: 26px;
}
.workspace-empty h2 {
  color: var(--ink);
  font-size: 15px;
}

@media (max-width: 1100px) {
  .kpi-grid {
    grid-template-columns: 1fr;
  }
  .billing-grid {
    grid-template-columns: 1fr;
  }
  .service-layout {
    grid-template-columns: 1fr;
  }
  .service-list {
    flex-direction: row;
    overflow-x: auto;
    border-right: 0;
    border-bottom: 1px solid var(--line);
    padding: 6px 0;
  }
  .service-item {
    min-width: 150px;
  }
  .service-detail {
    padding: 16px 0;
  }
  .binding-head,
  .binding-row {
    grid-template-columns: minmax(180px, 1fr) 125px 175px 128px;
  }
}
@media (max-width: 760px) {
  .mini-table-head,
  .binding-head,
  .drawer-model-head {
    display: none;
  }
  .mini-table-row,
  .binding-row,
  .drawer-model-row,
  .drawer-model-table.has-image-col .drawer-model-row {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .provider-card-head {
    flex-wrap: wrap;
  }
  .context-switch {
    margin-left: 0;
  }
  .context-field {
    width: 100%;
    justify-content: space-between;
  }
  .context-field :deep(.n-input-number) {
    flex: 1;
    max-width: 220px;
  }
}
</style>
