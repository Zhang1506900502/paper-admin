<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { CascaderOption } from 'naive-ui';
import {
  fetchModelRouting,
  fetchRoutingModels,
  fetchPublishModelRouting,
  fetchSaveModelRoutingDraft,
  fetchTestModelRouting
} from '@/service/api';
import type { RoutingBinding, RoutingConfig, RoutingModel, RoutingProvider, RoutingService } from '@/service/api/model-routing';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'ModelRouting' });
const authStore = useAuthStore();
const canWrite = computed(() => authStore.userInfo.buttons.includes('config:write'));
const loading = ref(false);
const loadError = ref('');
const loaded = ref(false);
const saving = ref(false);
const testing = ref('');
const tab = ref('services');
const selectedCode = ref('academic_text');
const savedDraft = ref('');
const savedBackendDraft = ref('');
const config = ref<RoutingConfig>({ providers: [], services: [] });
const editorVisible = ref(false);
const editingIndex = ref(-1);
const selectedPreset = ref<string | null>(null);
const editor = ref<RoutingProvider>(newProvider());
const editorApiKey = ref('');
const modelPickerVisible = ref(false);
const modelPickerLoading = ref(false);
const modelPickerError = ref('');
const modelSearch = ref('');
const fetchedModels = ref<Array<{ id: string; name: string }>>([]);
const selectedFetchedModels = ref<string[]>([]);
const bindingIds = new WeakMap<RoutingBinding, number>();
let nextBindingId = 0;

const service = computed(() => config.value.services.find(item => item.code === selectedCode.value));
const addableOptions = computed(() => service.value ? availableBindingOptions(service.value) : []);
function serializedConfig(value: RoutingConfig): string {
  return JSON.stringify(value, (key, item) => key === 'credential_configured' || key === 'capabilities' ? undefined : item);
}
const dirty = computed(() => serializedConfig(config.value) !== savedDraft.value);
const modelCount = computed(() => config.value.providers.reduce((total, provider) => total + provider.models.filter(model => model.enabled).length, 0));
const existingModelIds = computed(() => new Set(editor.value.models.map(model => model.id)));
const availableFetchedModels = computed(() => fetchedModels.value.filter(model => !existingModelIds.value.has(model.id)));
const visibleFetchedModels = computed(() => {
  const keyword = modelSearch.value.trim().toLowerCase();
  return fetchedModels.value.filter(model => !keyword || model.id.toLowerCase().includes(keyword) || model.name.toLowerCase().includes(keyword));
});
const activeBindingCount = computed(() => config.value.services.reduce((total, item) => total + item.bindings.filter(binding => binding.enabled).length, 0));
const setupStep = computed(() => modelCount.value === 0 ? 1 : 2);
const showSetup = computed(() => loaded.value && (modelCount.value === 0 || activeBindingCount.value === 0));
const statusLabel = computed(() => dirty.value ? '有未保存更改' : '配置已生效');
const providerPresets = [
  { label: 'DeepSeek', value: 'deepseek', name: 'DeepSeek', type: 'openai-compatible', base_url: 'https://api.deepseek.com/v1', credential_env: 'MODEL_PROVIDER_DEEPSEEK_API_KEY' },
  { label: 'OpenAI', value: 'openai', name: 'OpenAI', type: 'openai-compatible', base_url: 'https://api.openai.com/v1', credential_env: 'MODEL_PROVIDER_OPENAI_API_KEY' },
  { label: 'Anthropic', value: 'anthropic', name: 'Anthropic', type: 'anthropic', base_url: 'https://api.anthropic.com/v1', credential_env: 'MODEL_PROVIDER_ANTHROPIC_API_KEY' },
  { label: '自定义', value: 'custom' }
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
  return { id: '', name: '', type: 'openai-compatible', api: 'chat', base_url: '', credential_env: '', enabled: true, models: [] };
}
function newModel(): RoutingModel {
  return { id: '', name: '', enabled: true };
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
const editorChanged = computed(() => {
  if (editingIndex.value < 0) return true;
  return JSON.stringify(editor.value) !== JSON.stringify(config.value.providers[editingIndex.value]);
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
        .map(model => ({ label: `${model.name} (${model.id})`, value: `${provider.id}::${model.id}` }))
    }))
    .filter(provider => provider.children.length > 0);
}
function availableBindingOptions(target: RoutingService): CascaderOption[] {
  return bindingOptions(target)
    .map(provider => ({ ...provider, children: provider.children?.filter(model => !target.bindings.some(binding => pair(binding) === model.value)) }))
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
  const timeoutMs = ['academic_text', 'academic_json', 'academic_stream'].includes(target.code) ? 1800000 : target.kind === 'image' ? 300000 : ['academic_agent', 'academic_outline', 'literature_qa', 'literature_metadata'].includes(target.code) ? 120000 : 30000;
  const binding: RoutingBinding = { provider_id: '', model_id: '', enabled: true, timeout_ms: timeoutMs, max_retries: 0 };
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
  editor.value = index < 0 ? newProvider() : clone(config.value.providers[index]);
  if (editor.value.type === 'openai-compatible') editor.value.api ||= 'chat';
  editorApiKey.value = '';
  editorVisible.value = true;
}
function applyPreset(value: string) {
  selectedPreset.value = value;
  const preset = providerPresets.find(item => item.value === value);
  if (!preset || preset.value === 'custom') return;
  editor.value = { ...editor.value, id: preset.value, name: preset.name, type: preset.type, base_url: preset.base_url, credential_env: preset.credential_env };
}
function removeModel(index: number) {
  const model = editor.value.models[index];
  if (editingIndex.value >= 0 && config.value.services.some(item => item.bindings.some(binding => binding.provider_id === editor.value.id && binding.model_id === model.id))) {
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
  editor.value.models.push(...selected.map(model => ({ id: model.id, name: model.name, enabled: true })));
  modelPickerVisible.value = false;
  if (selected.length) window.$message?.success(`已添加 ${selected.length} 个模型`);
}
function addManualModel() {
  editor.value.models.push(newModel());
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
  if (editingIndex.value < 0 && !editorApiKey.value.trim()) {
    window.$message?.warning('请填写供应商 API 密钥');
    return;
  }
  if (editingIndex.value >= 0 && !hasExistingSecret && !editorApiKey.value.trim()) {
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
  try {
    if (new URL(value.base_url).protocol !== 'https:') throw new Error('invalid protocol');
  } catch {
    window.$message?.warning('Base URL 须为有效的 HTTPS 地址');
    return;
  }
  if (editingIndex.value >= 0) {
    const referencingServices = [...config.value.services, ...persistedConfig.services];
    if (oldId !== value.id && referencingServices.some(item => item.bindings.some(binding => binding.provider_id === oldId))) {
      window.$message?.warning('供应商已被服务引用，标识不能修改');
      return;
    }
    if (referencingServices.some(item => item.bindings.some(binding => binding.enabled && binding.provider_id === oldId && (!value.enabled || !value.models.some(model => model.id === binding.model_id && model.enabled))))) {
      window.$message?.warning('供应商或模型仍有启用的服务绑定，请先停用绑定');
      return;
    }
  }
  if (oldId && oldId !== value.id && !apiKey) {
    window.$message?.warning('修改供应商标识时请重新填写 API 密钥');
    return;
  }
  const persistedIndex = persistedConfig.providers.findIndex(item => item.id === (oldId || value.id));
  if (persistedIndex >= 0) persistedConfig.providers[persistedIndex] = value;
  else persistedConfig.providers.push(value);

  saving.value = true;
  try {
    const success = await persistConfig(persistedConfig, '保存模型供应商', apiKey ? { [value.id]: apiKey } : {});
    if (!success) return;
    value.credential_configured = Boolean(apiKey || hasExistingSecret);
    if (editingIndex.value >= 0) config.value.providers[editingIndex.value] = value;
    else config.value.providers.push(value);
    savedDraft.value = serializedConfig(persistedConfig);
    tab.value = 'providers';
    editorApiKey.value = '';
    editorVisible.value = false;
    window.$message?.success('供应商已保存并生效');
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
    // The page edits the effective configuration directly. Keep the legacy
    // draft field as a fallback for installations that have never published
    // a configuration, but do not expose the draft/published split in the UI.
    config.value = JSON.parse(data.published || data.draft) as RoutingConfig;
    config.value.providers.forEach(provider => { provider.credential_configured = Boolean(data.secrets?.[provider.id] || provider.credential_env); });
    savedBackendDraft.value = serializedConfig(JSON.parse(data.draft) as RoutingConfig);
    savedDraft.value = serializedConfig(config.value);
    if (!config.value.services.some(item => item.code === selectedCode.value)) selectedCode.value = config.value.services[0]?.code ?? '';
    if (!loaded.value && modelCount.value === 0) tab.value = 'providers';
    loaded.value = true;
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '模型路由接口暂时不可用';
  } finally {
    loading.value = false;
  }
}
async function persistConfig(value: RoutingConfig, reason: string, apiKeys: Record<string, string> = {}): Promise<boolean> {
  try {
    const serialized = serializedConfig(value);
    // A failed publish can be retried without resubmitting an unchanged draft.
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
    const reason = '模型服务配置更新';
    if (!await persistConfig(configToSave, reason)) return;
    savedDraft.value = serializedConfig(configToSave);
    window.$message?.success('模型配置已保存并生效');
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
  if (config.value.services.some(item => item.kind === 'image' && item.bindings.some(binding => binding.provider_id === providerId && binding.model_id === modelId))) {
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
    <NCard :bordered="false" class="page-intro">
    <header class="page-header">
      <div class="title-block">
        <div class="eyebrow">MODEL ROUTING</div>
        <h1>模型服务</h1>
        <p>先接入供应商，再把模型分配给服务。服务故障时会按顺序自动切换。</p>
      </div>
      <div class="header-actions">
        <NTag :type="dirty ? 'warning' : 'success'" size="small">
          {{ statusLabel }}
        </NTag>
        <NButton quaternary circle title="刷新配置" :disabled="dirty || saving" :loading="loading" @click="load">
          <template #icon><SvgIcon icon="mdi:refresh" /></template>
        </NButton>
      </div>
    </header>
    </NCard>

    <NCard :bordered="false" class="workspace-card">
    <div v-if="loadError" class="load-error">
      <div class="load-error-copy">
        <SvgIcon icon="mdi:alert-circle-outline" />
        <div><strong>模型路由配置加载失败</strong><span>{{ loadError }}</span></div>
      </div>
      <NButton size="small" secondary :loading="loading" @click="load">重试</NButton>
    </div>

    <div v-else-if="loaded" class="status-strip">
      <div class="status-item"><span>供应商</span><strong>{{ config.providers.length }}</strong><small>{{ modelCount }} 个可用模型</small></div>
      <div class="status-item"><span>服务绑定</span><strong>{{ activeBindingCount }}</strong><small>{{ config.services.filter(item => item.enabled && item.bindings.some(binding => binding.enabled)).length }} 个服务已启用</small></div>
      <div class="status-item"><span>配置状态</span><strong>{{ dirty ? '待保存' : '已生效' }}</strong><small>{{ dirty ? '保存后立即应用' : '当前配置正在使用' }}</small></div>
      <div v-if="showSetup" class="status-item status-action"><span>配置进度</span><strong>{{ setupStep }}/2</strong><small>还有一步待完成</small></div>
    </div>

    <section v-if="showSetup && !loadError" class="setup-guide">
      <div class="setup-copy"><span class="setup-kicker">首次配置</span><h2>两步完成模型接入</h2><p>供应商只需配置一次，之后可以被多个服务复用。</p></div>
      <div class="setup-steps">
        <button type="button" class="setup-step" :class="{ active: setupStep === 1, complete: setupStep > 1 }" @click="tab = 'providers'">
          <span>1</span><div><strong>添加供应商</strong><small>填写接口和 API 密钥</small></div>
        </button>
        <span class="step-line" />
        <button type="button" class="setup-step" :class="{ active: setupStep === 2, complete: setupStep > 2 }" @click="tab = 'services'">
          <span>2</span><div><strong>绑定模型</strong><small>选择主模型和备用模型</small></div>
        </button>
      </div>
    </section>

    <NTabs v-if="loaded && !loadError" v-model:value="tab" type="line" animated>
      <NTabPane name="services" tab="服务绑定">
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
              <span>{{ item.name }}</span>
              <small>{{ !item.enabled && item.bindings.some(binding => binding.enabled) ? '未启用' : item.bindings.filter(binding => binding.enabled).length ? `${item.bindings.filter(binding => binding.enabled).length} 个模型` : '待配置' }}</small>
            </button>
          </nav>
          <section v-if="service" class="service-detail">
            <div class="section-heading">
              <div><h2>{{ service.name }}</h2><code>{{ service.code }}</code></div>
              <div class="service-switch"><span>{{ service.enabled ? '服务已启用' : '服务未启用' }}</span><NSwitch v-model:value="service.enabled" :disabled="!canWrite || (!service.enabled && !service.bindings.some(binding => binding.enabled))" aria-label="启用服务" /></div>
            </div>
            <div class="service-meta">
              <span v-if="service.code === 'academic_outline'">用于题目元数据提取、参考提纲规划和结构审核，可独立设置主模型与备用模型。</span>
              <NTag size="small" :bordered="false">{{ service.kind === 'image' ? '图片模型' : '文本模型' }}</NTag>
            </div>
            <div class="binding-head"><span>故障切换顺序</span><span>超时（毫秒）/ 重试（次）</span><span>状态 / 操作</span></div>
            <div v-for="(binding, index) in service.bindings" :key="bindingKey(binding)" class="binding-row">
              <div class="binding-main">
                <span class="priority" :class="{ standby: bindingRole(service, index) !== '主' }">{{ bindingRole(service, index) }}</span>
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
              <div class="binding-settings">
                <NInputNumber v-model:value="binding.timeout_ms" :min="1000" :max="1800000" :step="1000" :disabled="!canWrite" size="small" title="超时（毫秒），最长 1800000 毫秒（30 分钟）；文本流式调用按无新内容的等待时长计算" aria-label="超时（毫秒）" />
                <NInputNumber v-model:value="binding.max_retries" :min="0" :max="2" :disabled="!canWrite" size="small" title="重试次数" />
              </div>
              <div class="binding-actions">
                <NSwitch v-model:value="binding.enabled" :disabled="!canWrite" size="small" aria-label="启用绑定" />
                <NButton quaternary circle size="small" title="上移" :disabled="!canWrite || index === 0" @click="moveBinding(service, index, -1)"><template #icon><SvgIcon icon="mdi:arrow-up" /></template></NButton>
                <NButton quaternary circle size="small" title="下移" :disabled="!canWrite || index === service.bindings.length - 1" @click="moveBinding(service, index, 1)"><template #icon><SvgIcon icon="mdi:arrow-down" /></template></NButton>
                <NButton quaternary circle size="small" title="移除绑定" :disabled="!canWrite" @click="service.bindings.splice(index, 1)"><template #icon><SvgIcon icon="mdi:close" /></template></NButton>
              </div>
            </div>
            <div v-if="service.bindings.length === 0" class="binding-empty">
              <SvgIcon icon="mdi:link-variant-plus" /><div><strong>还没有绑定模型</strong><span>先选择一个供应商模型作为主模型。</span></div>
            </div>
            <div class="binding-add">
              <NCascader v-if="addableOptions.length"
                :options="addableOptions"
                :disabled="!canWrite"
                :show-path="true"
                check-strategy="child"
                placeholder="选择供应商 / 模型后添加"
                @update:value="value => addBinding(service!, value)"
              />
              <NButton v-else size="small" secondary :disabled="!canWrite" @click="tab = 'providers'">{{ config.providers.length ? '管理供应商模型' : '添加供应商和模型' }}</NButton>
              <span v-if="service.bindings.length">下一项将作为备用模型</span>
            </div>
          </section>
          <section v-else class="workspace-empty">
            <SvgIcon icon="mdi:layers-outline" />
            <h2>还没有模型服务</h2>
            <p>配置服务后，可以在这里按优先级绑定供应商模型。</p>
          </section>
        </div>
      </NTabPane>

      <NTabPane name="providers" tab="供应商池">
        <div class="section-heading provider-heading">
          <div><div class="eyebrow">共享资源</div><h2>供应商池</h2><p>一个供应商下的模型可复用于多个服务。</p></div>
          <NButton type="primary" :disabled="!canWrite || saving || loading" @click="openProvider()"><template #icon><SvgIcon icon="mdi:plus" /></template>添加供应商</NButton>
        </div>
        <div v-for="(provider, index) in config.providers" :key="provider.id" class="provider-row">
          <div class="provider-identity"><span class="provider-mark"><SvgIcon :icon="providerIcons[provider.id] || providerIcons[provider.type]" /></span><div><strong>{{ provider.name }}</strong><code>{{ provider.id }}</code></div></div>
          <div class="provider-url"><NTag size="small" :bordered="false">{{ provider.type === 'anthropic' ? 'Anthropic' : 'OpenAI 兼容' }}</NTag><span>{{ provider.base_url }}</span></div>
          <div class="provider-models"><strong>{{ provider.models.filter(model => model.enabled).length }}</strong><span>/ {{ provider.models.length }} 个模型可用</span></div>
          <NTag :type="provider.enabled ? 'success' : 'default'" size="small">{{ provider.enabled ? '启用' : '停用' }}</NTag>
          <div class="provider-actions">
            <NButton quaternary circle title="编辑供应商" :disabled="!canWrite" @click="openProvider(index)"><template #icon><SvgIcon icon="mdi:pencil-outline" /></template></NButton>
            <NButton quaternary circle title="删除供应商" :disabled="!canWrite || saving || loading" @click="removeProvider(index)"><template #icon><SvgIcon icon="mdi:delete-outline" /></template></NButton>
          </div>
        </div>
        <div v-if="config.providers.length === 0" class="workspace-empty provider-empty">
          <SvgIcon icon="mdi:server-plus-outline" />
          <h2>供应商池还是空的</h2>
          <p>先添加一个供应商和模型，服务绑定页就能直接复用它。</p>
          <NButton v-if="canWrite" type="primary" size="small" @click="openProvider()">添加第一个供应商</NButton>
        </div>
      </NTabPane>
    </NTabs>

    <footer v-if="loaded && !loadError" class="publish-bar">
      <div class="publish-copy"><strong>{{ dirty ? '配置有未保存更改' : '当前配置已生效' }}</strong><span>{{ dirty ? '保存后立即应用到对应模型服务' : '模型服务正在使用当前配置' }}</span></div>
      <div class="publish-actions"><NButton type="primary" :loading="saving" :disabled="!canWrite || saving || !dirty" @click="saveConfig">保存配置</NButton></div>
    </footer>
    </NCard>

    <NModal v-model:show="editorVisible" preset="card" :closable="!saving" :mask-closable="!saving" :close-on-esc="!saving" :title="editingIndex < 0 ? '添加供应商' : '编辑供应商'" style="width: min(640px, calc(100vw - 32px)); height: min(720px, calc(100vh - 48px));" class="provider-modal" content-scrollable>
      <NForm label-placement="top" :disabled="!canWrite || saving">
        <NFormItem v-if="editingIndex < 0" label="供应商模板">
          <NSelect v-model:value="selectedPreset" :options="providerPresets.map(item => ({ label: item.label, value: item.value }))" placeholder="选择模板自动填充接口信息" @update:value="applyPreset" />
        </NFormItem>
        <NGrid cols="1 s:2" responsive="screen" :x-gap="12">
          <NFormItemGi label="供应商名称"><NInput v-model:value="editor.name" placeholder="例如 DeepSeek" /></NFormItemGi>
          <NFormItemGi label="唯一标识"><NInput v-model:value="editor.id" placeholder="例如 deepseek" /></NFormItemGi>
          <NFormItemGi label="接口类型"><NSelect v-model:value="editor.type" :options="providerTypes" /></NFormItemGi>
          <NFormItemGi label="状态"><NSwitch v-model:value="editor.enabled" /><span class="switch-label">{{ editor.enabled ? '启用' : '停用' }}</span></NFormItemGi>
        </NGrid>
        <NFormItem v-if="editor.type === 'openai-compatible'" label="请求协议">
          <NSelect v-model:value="editor.api" :options="[{ label: 'Chat Completions（PDF、图片）', value: 'chat' }, { label: 'Responses（支持更多附件格式）', value: 'responses' }]" />
        </NFormItem>
        <NFormItem label="Base URL"><NInput v-model:value="editor.base_url" placeholder="https://api.example.com/v1" /></NFormItem>
        <NFormItem label="API 密钥">
          <NInput v-model:value="editorApiKey" type="password" show-password-on="click" :placeholder="editor.credential_configured ? '已配置密钥，留空保持不变' : '请输入供应商 API 密钥'" />
        </NFormItem>
        <p class="form-note"><span v-if="editor.credential_configured" class="secret-state"><SvgIcon icon="mdi:check-circle-outline" /> 已配置</span><span v-else>密钥仅用于服务调用，不会显示在配置内容或审计记录中。</span></p>
        <div class="model-heading"><div><h3>模型</h3><p>{{ editor.models.length ? `已添加 ${editor.models.length} 个模型` : '可从接口获取模型列表' }}</p></div><NSpace size="small"><NButton size="small" secondary @click="addManualModel"><template #icon><SvgIcon icon="mdi:plus" /></template>手动添加</NButton><NButton size="small" type="primary" @click="openModelPicker"><template #icon><SvgIcon icon="mdi:cloud-download-outline" /></template>获取模型</NButton></NSpace></div>
        <div v-for="(model, index) in editor.models" :key="index" class="model-editor">
          <div class="model-editor-head"><strong>模型 {{ index + 1 }}</strong><div class="model-editor-actions"><NSwitch v-model:value="model.enabled" size="small" :aria-label="`启用模型 ${index + 1}`" /><span>{{ model.enabled ? '启用' : '停用' }}</span><NButton quaternary circle size="small" title="移除模型" @click="removeModel(index)"><template #icon><SvgIcon icon="mdi:delete-outline" /></template></NButton></div></div>
          <NGrid cols="1 s:2" responsive="screen" :x-gap="12">
            <NFormItemGi label="显示名称"><NInput v-model:value="model.name" placeholder="例如 DeepSeek Chat" /></NFormItemGi>
            <NFormItemGi label="模型 ID"><NInput v-model:value="model.id" placeholder="例如 deepseek-chat" /></NFormItemGi>
          </NGrid>
          <div class="model-test-row"><NButton v-if="editingIndex >= 0" size="small" secondary title="保存配置后可测试" :disabled="dirty || editorChanged || !model.id" :loading="testing === `${editor.id}::${model.id}`" @click="test(editor.id, model.id)">测试连接</NButton></div>
        </div>
      </NForm>
      <template #footer><NSpace justify="end"><NButton :disabled="saving" @click="editorVisible = false">取消</NButton><NButton type="primary" :loading="saving" :disabled="!canWrite || saving || loading" @click="saveProvider">保存供应商</NButton></NSpace></template>
    </NModal>
    <NModal v-model:show="modelPickerVisible" preset="card" title="选择模型" style="width: min(520px, calc(100vw - 32px));" class="model-picker-modal">
      <div class="model-picker-copy"><strong>{{ editor.name || editor.base_url || '当前供应商' }}</strong><small>{{ editor.base_url }}</small></div>
      <NInput v-if="fetchedModels.length" v-model:value="modelSearch" clearable placeholder="搜索模型名称或 ID"><template #prefix><SvgIcon icon="mdi:magnify" /></template></NInput>
      <div v-if="modelPickerLoading" class="model-picker-state"><NSpin size="small" />正在获取模型列表</div>
      <div v-else-if="modelPickerError" class="model-picker-state"><SvgIcon icon="mdi:alert-circle-outline" /><span>{{ modelPickerError }}</span><NButton size="small" secondary @click="reloadModels">重试</NButton></div>
      <div v-else-if="!fetchedModels.length" class="model-picker-state"><SvgIcon icon="mdi:playlist-remove" /><span>接口没有返回模型，可手动添加。</span></div>
      <div v-else-if="!visibleFetchedModels.length" class="model-picker-state">没有匹配的模型</div>
      <NCheckboxGroup v-else v-model:value="selectedFetchedModels">
        <div class="model-picker-list">
          <label v-for="model in visibleFetchedModels" :key="model.id" class="model-picker-row" :class="{ 'is-added': existingModelIds.has(model.id) }">
            <NCheckbox :value="model.id" :disabled="existingModelIds.has(model.id)" />
            <span class="model-picker-name"><strong>{{ model.name }}</strong><small>{{ model.id }}</small></span>
            <span v-if="existingModelIds.has(model.id)" class="model-picker-added">已添加</span>
          </label>
        </div>
      </NCheckboxGroup>
      <template #footer><div class="model-picker-footer"><span>{{ availableFetchedModels.length }} 个可添加 · 已选择 {{ selectedFetchedModels.length }} 个</span><NSpace><NButton @click="modelPickerVisible = false">取消</NButton><NButton type="primary" :disabled="!selectedFetchedModels.length" @click="addFetchedModels">添加模型</NButton></NSpace></div></template>
    </NModal>
  </div>
</template>

<style scoped>
.routing-page { --ink: var(--n-text-color, #253342); --muted: var(--n-text-color-3, #758290); --line: var(--n-border-color, #e3e9ed); --surface: color-mix(in srgb, var(--n-color, #fff) 94%, var(--ink)); --accent: rgb(var(--primary-500-color)); width: 100%; min-width: 0; padding: 0 0 24px; color: var(--ink); }
.page-intro { margin-bottom: 16px; }
.page-intro :deep(.n-card__content) { padding: 22px 24px; }
.workspace-card :deep(.n-card__content) { padding: 18px 24px 16px; }
.page-header, .section-heading, .header-actions, .provider-actions, .model-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.page-header { align-items: flex-start; }
.title-block { min-width: 0; }
.eyebrow { margin-bottom: 6px; color: var(--accent); font-size: 10px; font-weight: 700; letter-spacing: .16em; }
h1, h2, h3 { margin: 0; font-weight: 650; }
h1 { font-size: 24px; }
h2 { font-size: 17px; }
h3 { font-size: 14px; }
p { margin: 4px 0 0; color: var(--muted); font-size: 12px; }
code { color: var(--muted); font-size: 11px; }
.header-actions { flex: 0 0 auto; padding-top: 5px; }
.load-error { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 16px; margin-bottom: 16px; border: 1px solid var(--n-error-color); border-radius: 6px; background: color-mix(in srgb, var(--n-error-color) 7%, var(--n-color)); }
.load-error-copy { display: flex; align-items: center; gap: 10px; min-width: 0; color: var(--n-error-color); }
.load-error-copy > .svg-icon { flex: 0 0 auto; font-size: 20px; }
.load-error-copy div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.load-error-copy span { color: var(--muted); font-size: 12px; }
.status-strip { display: flex; align-items: stretch; flex-wrap: wrap; gap: 0; margin-bottom: 16px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.status-item { display: flex; min-width: 155px; align-items: baseline; gap: 8px; padding: 11px 24px 11px 0; margin-right: 24px; }
.status-item:not(:last-child) { border-right: 1px solid var(--line); }
.status-item span, .status-item small { color: var(--muted); font-size: 11px; }
.status-item strong { color: var(--ink); font-size: 17px; }
.status-action strong { color: var(--accent); }
.setup-guide { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 16px 20px; margin-bottom: 18px; border-left: 3px solid var(--accent); background: var(--surface); }
.setup-copy { min-width: 210px; }
.setup-kicker { color: var(--accent); font-size: 11px; font-weight: 700; }
.setup-copy h2 { margin-top: 3px; font-size: 15px; }
.setup-steps { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; }
.setup-step { display: flex; align-items: center; gap: 9px; padding: 5px; border: 0; border-radius: 4px; background: transparent; color: var(--muted); cursor: pointer; text-align: left; }
.setup-step > span { display: grid; width: 26px; height: 26px; flex: 0 0 auto; place-items: center; border: 1px solid #bac5ce; border-radius: 50%; font-size: 11px; font-weight: 700; }
.setup-step div { display: flex; flex-direction: column; gap: 2px; white-space: nowrap; }
.setup-step strong { color: var(--ink); font-size: 12px; }
.setup-step small { font-size: 11px; }
.setup-step.active > span { border-color: var(--accent); background: var(--accent); color: white; }
.setup-step.complete > span { border-color: #3d916d; color: #2b815e; }
.setup-step:hover, .setup-step:focus-visible { background: color-mix(in srgb, var(--accent) 8%, var(--n-color, #fff)); }
.step-line { width: 16px; height: 1px; flex: 0 0 auto; background: #c5ced5; }
.routing-page :deep(.n-tabs-nav) { margin-bottom: 0; }
.service-layout { display: grid; grid-template-columns: 218px minmax(0, 1fr); border-top: 1px solid var(--line); }
.service-list { padding: 10px 10px 10px 0; border-right: 1px solid var(--line); }
.service-item { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 12px; border: 0; border-radius: 5px; background: transparent; color: var(--ink); cursor: pointer; text-align: left; }
.service-item.selected { background: color-mix(in srgb, var(--accent) 11%, var(--n-color, #fff)); color: var(--accent); font-weight: 650; }
.service-item:hover:not(.selected), .service-item:focus-visible { background: var(--surface); }
.service-item small { flex: 0 0 auto; color: var(--muted); font-size: 11px; font-weight: 400; }
.service-detail { min-width: 0; padding: 20px 0 22px 24px; }
.service-switch { display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 12px; }
.service-meta { display: flex; align-items: center; gap: 7px; min-height: 30px; margin: 4px 0 12px; color: var(--muted); font-size: 11px; }
.binding-head, .binding-row { display: grid; grid-template-columns: minmax(230px, 1fr) 210px 155px; align-items: center; gap: 12px; }
.binding-head { padding: 9px 10px; border-bottom: 1px solid var(--line); background: var(--surface); color: var(--muted); font-size: 11px; font-weight: 600; }
.binding-row { min-height: 58px; padding: 8px 10px; border-bottom: 1px solid var(--line); }
.binding-row:hover { background: var(--surface); }
.binding-main, .binding-settings, .binding-actions { display: flex; align-items: center; gap: 7px; min-width: 0; }
.binding-main :deep(.n-cascader) { flex: 1; min-width: 0; }
.binding-settings :deep(.n-input-number) { width: 112px; }
.binding-settings :deep(.n-input-number:last-child) { width: 84px; }
.priority { display: grid; width: 38px; height: 25px; flex: 0 0 auto; place-items: center; border-radius: 4px; background: color-mix(in srgb, #2b815e 14%, var(--n-color, #fff)); color: #287955; font-size: 11px; font-weight: 700; }
.priority.standby { background: color-mix(in srgb, var(--accent) 11%, var(--n-color, #fff)); color: var(--accent); }
.binding-actions { justify-content: flex-end; }
.binding-empty { display: flex; align-items: center; gap: 12px; padding: 20px 10px; border-bottom: 1px solid var(--line); }
.binding-empty > .svg-icon { color: #91a4b1; font-size: 26px; }
.binding-empty div { display: flex; flex-direction: column; gap: 3px; }
.binding-empty strong { font-size: 13px; }
.binding-empty span { color: var(--muted); font-size: 11px; }
.binding-add { display: flex; align-items: center; gap: 12px; padding: 14px 10px; }
.binding-add :deep(.n-cascader) { width: min(310px, 100%); }
.binding-add span { color: var(--muted); font-size: 11px; }
.provider-heading { padding: 17px 0; border-bottom: 1px solid var(--line); }
.provider-row { display: grid; grid-template-columns: 180px minmax(230px, 1fr) 125px 60px 76px; align-items: center; gap: 18px; min-height: 68px; border-bottom: 1px solid var(--line); }
.provider-identity { display: flex; align-items: center; gap: 10px; min-width: 0; }
.provider-identity > div { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.provider-mark { display: grid; width: 30px; height: 30px; flex: 0 0 auto; place-items: center; border: 1px solid var(--line); border-radius: 7px; background: var(--surface); color: var(--ink); font-size: 17px; }
.secret-state { display: inline-flex; align-items: center; gap: 4px; color: #2b815e; }
.provider-identity strong { overflow: hidden; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.provider-url { display: flex; align-items: center; gap: 8px; min-width: 0; }
.provider-url span { overflow: hidden; color: var(--muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.provider-models { display: flex; align-items: baseline; gap: 4px; color: var(--muted); font-size: 11px; }
.provider-models strong { color: var(--ink); font-size: 15px; }
.publish-bar { position: sticky; bottom: 0; z-index: 3; display: flex; align-items: center; gap: 14px; padding: 13px 0 0; margin-top: 18px; border-top: 1px solid var(--line); background: var(--n-color); }
.publish-copy { display: flex; min-width: 190px; flex-direction: column; gap: 2px; }
.publish-copy strong { font-size: 12px; }
.publish-copy span { color: var(--muted); font-size: 11px; }
.publish-bar :deep(.n-input) { width: min(390px, 100%); }
.publish-actions { display: flex; gap: 8px; margin-left: auto; }
:global(.provider-modal.n-card) { --ink: var(--n-text-color, #253342); --muted: var(--n-text-color-3, #758290); --line: var(--n-border-color, #e3e9ed); max-height: min(720px, calc(100vh - 48px)); overflow: hidden; }
:global(.provider-modal .n-card__content-scrollbar), :global(.provider-modal .n-card__content) { min-height: 0; }
:global(.provider-modal .n-card__content) { overflow-y: auto; }
.form-note { margin: -12px 0 16px; color: var(--muted); font-size: 11px; }
.switch-label { margin-left: 8px; color: var(--muted); font-size: 12px; }
.model-heading { margin: 4px 0 12px; padding-top: 16px; border-top: 1px solid var(--line); }
.model-editor { margin-bottom: 12px; padding: 12px 14px 0; border: 1px solid var(--line); border-radius: 8px; background: var(--n-color, #fff); }
.model-editor-head, .model-editor-actions { display: flex; align-items: center; gap: 10px; }
.model-editor-head { justify-content: space-between; margin-bottom: 10px; }
.model-editor-head strong { font-size: 12px; }
.model-editor-actions { color: var(--muted); font-size: 11px; }
.model-test-row { display: flex; justify-content: flex-end; padding-bottom: 12px; }
.model-picker-copy { display: flex; flex-direction: column; gap: 3px; margin-bottom: 12px; }
.model-picker-copy small { overflow: hidden; color: var(--muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.model-picker-copy strong { font-size: 13px; }
.model-picker-state { display: flex; min-height: 160px; align-items: center; justify-content: center; gap: 9px; color: var(--muted); font-size: 12px; text-align: center; }
.model-picker-state > .svg-icon { flex: 0 0 auto; font-size: 20px; }
.model-picker-list { max-height: min(360px, 42vh); overflow-y: auto; margin-top: 10px; border: 1px solid var(--line); border-radius: 5px; }
.model-picker-row { display: flex; min-height: 51px; align-items: center; gap: 10px; padding: 8px 12px; cursor: pointer; }
.model-picker-row + .model-picker-row { border-top: 1px solid var(--line); }
.model-picker-row:hover { background: var(--surface); }
.model-picker-row.is-added { cursor: default; }
.model-picker-name { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
.model-picker-name strong, .model-picker-name small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.model-picker-name strong { font-size: 12px; font-weight: 600; }
.model-picker-name small, .model-picker-added { color: var(--muted); font-size: 11px; }
.model-picker-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; }
.model-picker-footer > span { color: var(--muted); font-size: 11px; }
.workspace-empty { display: flex; min-height: 170px; flex-direction: column; align-items: flex-start; justify-content: center; gap: 7px; padding: 24px 16px; color: var(--muted); }
.workspace-empty > .svg-icon { font-size: 25px; }
.workspace-empty h2 { color: var(--ink); font-size: 15px; }
.workspace-empty p { max-width: 460px; }
.provider-empty { min-height: 180px; padding-left: 0; border-bottom: 1px solid var(--line); }
.provider-empty :deep(.n-button) { margin-top: 5px; }
@media (max-width: 1180px) { .setup-guide { align-items: flex-start; flex-direction: column; gap: 10px; } .setup-steps { width: 100%; justify-content: flex-start; } .binding-head, .binding-row { grid-template-columns: minmax(200px, 1fr) 190px 135px; gap: 8px; } }
@media (max-width: 900px) { .service-layout { grid-template-columns: 1fr; } .service-list { display: flex; overflow-x: auto; padding: 6px 0; border-right: 0; border-bottom: 1px solid var(--line); } .service-item { min-width: 155px; } .service-detail { padding: 18px 0; } .provider-row { grid-template-columns: minmax(0, 1fr) 120px 72px; gap: 8px; padding: 11px 0; } .provider-url { grid-column: 1 / -1; grid-row: 2; } .provider-actions { grid-column: 3; grid-row: 1; } .provider-models { grid-column: 2; grid-row: 1; } .provider-row > .n-tag { display: none; } }
@media (max-width: 700px) { .page-intro :deep(.n-card__content), .workspace-card :deep(.n-card__content) { padding: 16px; } .page-header { flex-wrap: wrap; } .header-actions { padding: 0; } .status-item { min-width: 125px; padding-right: 12px; margin-right: 12px; } .status-action { display: none; } .setup-steps { align-items: stretch; flex-direction: column; gap: 2px; } .setup-step { width: 100%; } .step-line { width: 1px; height: 10px; margin-left: 18px; } .binding-head { display: none; } .binding-row { grid-template-columns: 1fr; gap: 8px; } .binding-actions { justify-content: flex-start; } .publish-bar { flex-wrap: wrap; } .publish-copy, .publish-bar :deep(.n-input) { width: 100%; } .publish-actions { width: 100%; justify-content: flex-end; } }
@media (max-width: 480px) { .status-item { min-width: 0; flex: 1; margin-right: 8px; } .status-item small { display: none; } .provider-row { grid-template-columns: 1fr auto; } .provider-models { grid-column: 1; grid-row: 3; } .provider-actions { grid-column: 2; } .model-heading { align-items: flex-start; flex-direction: column; gap: 10px; } .model-picker-footer { align-items: flex-start; flex-direction: column; } }
</style>
