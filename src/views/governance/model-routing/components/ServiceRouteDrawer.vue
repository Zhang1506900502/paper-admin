<script setup lang="ts">
import { computed, ref } from 'vue';
import { VueDraggable } from 'vue-draggable-plus';
import type { CascaderOption, SelectOption } from 'naive-ui';
import type {
  RoutingBillingDefaults,
  RoutingBinding,
  RoutingProvider,
  RoutingService
} from '@/service/api/model-routing';
import {
  RETRY_OPTIONS,
  TIMEOUT_PRESETS,
  bindingPairKey,
  formatTimeoutLabel,
  getCapabilityLabel,
  getServiceDescription,
  getServiceDomainMeta,
  recommendedTimeoutMs
} from '../service-domains';
import type { EffectiveModelRateInfo } from '../service-domains';

interface Props {
  show: boolean;
  service: RoutingService | null;
  allServices: RoutingService[];
  orderedServices: RoutingService[];
  providers: RoutingProvider[];
  billingDefaults: RoutingBillingDefaults;
  canWrite: boolean;
  dirty: boolean;
  serviceDirty: boolean;
  saving: boolean;
  testing: string;
  effectiveModelRate: (providerId: string, modelId: string) => EffectiveModelRateInfo;
  formatRate: (value: number | null | undefined, fallback: number) => string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  'update:show': [value: boolean];
  selectService: [code: string];
  updateBindings: [bindings: RoutingBinding[]];
  updateEnabled: [enabled: boolean];
  openProviders: [];
  testModel: [providerId: string, modelId: string];
  saveConfig: [];
  resetService: [code: string];
  openSyncModal: [sourceCode: string];
}>();

const copyPopoverVisible = ref(false);
const copyKeepRecommendedTimeout = ref(true);
const pendingAddPair = ref<string | null>(null);

const draggableBindings = computed<RoutingBinding[]>({
  get: () => props.service?.bindings ?? [],
  set: next => {
    emit('updateBindings', next);
  }
});

const serviceEnabled = computed<boolean>({
  get: () => Boolean(props.service?.enabled),
  set: next => {
    emit('updateEnabled', next);
  }
});

const domainMeta = computed(() => (props.service ? getServiceDomainMeta(props.service) : null));
const description = computed(() => (props.service ? getServiceDescription(props.service) : ''));

const currentIndex = computed(() => {
  if (!props.service) return -1;
  return props.orderedServices.findIndex(item => item.code === props.service?.code);
});

const hasPrev = computed(() => currentIndex.value > 0);
const hasNext = computed(() => currentIndex.value >= 0 && currentIndex.value < props.orderedServices.length - 1);

const quickSwitchOptions = computed<SelectOption[]>(() =>
  props.orderedServices.map(item => ({
    label: `${item.name} (${item.code})`,
    value: item.code
  }))
);

const activeBindingCount = computed(() => props.service?.bindings.filter(b => b.enabled).length ?? 0);

const hasActiveWarning = computed(() =>
  Boolean(props.service && props.service.enabled && activeBindingCount.value === 0)
);

const copyableSources = computed(() => {
  if (!props.service) return [];
  return props.allServices.filter(
    item => item.code !== props.service?.code && item.kind === props.service?.kind && item.bindings.length > 0
  );
});

function buildCascaderOptions(target: RoutingService): CascaderOption[] {
  return props.providers
    .filter(provider => provider.enabled)
    .filter(provider => target.kind !== 'image' || provider.type === 'openai-compatible')
    .map(provider => ({
      label: provider.name,
      value: provider.id,
      children: provider.models
        .filter(model => model.enabled)
        .map(model => ({
          label: `${model.name} (${model.id})`,
          value: `${provider.id}::${model.id}`
        }))
    }))
    .filter(provider => provider.children.length > 0);
}

const allBindingOptions = computed(() => (props.service ? buildCascaderOptions(props.service) : []));

const addableBindingOptions = computed(() => {
  if (!props.service) return [];
  const boundSet = new Set(props.service.bindings.map(b => bindingPairKey(b)));
  return allBindingOptions.value
    .map(provider => ({
      ...provider,
      children: provider.children?.filter(model => !boundSet.has(String(model.value)))
    }))
    .filter(provider => provider.children?.length);
});

function bindingRole(index: number): { label: string; kind: 'primary' | 'standby' | 'disabled' } {
  if (!props.service) return { label: '停用', kind: 'disabled' };
  const target = props.service.bindings[index];
  if (!target?.enabled) return { label: '停用', kind: 'disabled' };
  const activeBefore = props.service.bindings.slice(0, index).filter(item => item.enabled).length;
  if (activeBefore === 0) return { label: '主模型', kind: 'primary' };
  return { label: `备 ${activeBefore}`, kind: 'standby' };
}

function showFailoverConnector(index: number): boolean {
  if (!props.service) return false;
  if (index >= props.service.bindings.length - 1) return false;
  const current = props.service.bindings[index];
  if (!current?.enabled) return false;
  return props.service.bindings.slice(index + 1).some(item => item.enabled);
}

function updateBindingAt(index: number, patch: Partial<RoutingBinding>) {
  if (!props.service) return;
  const next = props.service.bindings.map((item, i) => (i === index ? { ...item, ...patch } : item));
  emit('updateBindings', next);
}

function setBindingModel(index: number, value: string | number | null) {
  if (!props.service || typeof value !== 'string') return;
  if (props.service.bindings.some((item, i) => i !== index && bindingPairKey(item) === value)) {
    window.$message?.warning('该模型已绑定到当前服务');
    return;
  }
  const sep = value.indexOf('::');
  if (sep < 0) return;
  updateBindingAt(index, {
    provider_id: value.slice(0, sep),
    model_id: value.slice(sep + 2)
  });
}

function addBinding(value: string | number | null) {
  pendingAddPair.value = null;
  if (!props.service || typeof value !== 'string' || !value.includes('::')) return;
  if (props.service.bindings.some(item => bindingPairKey(item) === value)) {
    window.$message?.warning('该模型已绑定到当前服务');
    return;
  }
  const sep = value.indexOf('::');
  const binding: RoutingBinding = {
    provider_id: value.slice(0, sep),
    model_id: value.slice(sep + 2),
    enabled: true,
    timeout_ms: recommendedTimeoutMs(props.service),
    max_retries: 0
  };
  emit('updateBindings', [...props.service.bindings, binding]);
  emit('updateEnabled', true);
}

function moveBinding(index: number, offset: number) {
  if (!props.service) return;
  const dest = index + offset;
  if (dest < 0 || dest >= props.service.bindings.length) return;
  const next = [...props.service.bindings];
  const [item] = next.splice(index, 1);
  next.splice(dest, 0, item);
  emit('updateBindings', next);
}

function promoteToPrimary(index: number) {
  if (!props.service || index <= 0 || index >= props.service.bindings.length) return;
  const next = [...props.service.bindings];
  const [item] = next.splice(index, 1);
  next.unshift({ ...item, enabled: true });
  emit('updateBindings', next);
}

function removeBinding(index: number) {
  if (!props.service) return;
  const next = props.service.bindings.filter((_, i) => i !== index);
  emit('updateBindings', next);
}

function timeoutSeconds(ms: number): number {
  return Math.max(1, Math.min(1800, Math.round(ms / 1000)));
}

function setTimeoutSeconds(index: number, seconds: number | null) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return;
  const clamped = Math.max(1, Math.min(1800, Math.round(seconds)));
  updateBindingAt(index, { timeout_ms: clamped * 1000 });
}

function copyFromService(source: RoutingService) {
  if (!props.service) return;
  const defaultTimeout = recommendedTimeoutMs(props.service);
  const nextBindings = source.bindings.map(b => ({
    provider_id: b.provider_id,
    model_id: b.model_id,
    enabled: b.enabled,
    timeout_ms: copyKeepRecommendedTimeout.value ? defaultTimeout : b.timeout_ms,
    max_retries: b.max_retries
  }));
  emit('updateBindings', nextBindings);
  if (nextBindings.some(b => b.enabled)) {
    emit('updateEnabled', true);
  }
  copyPopoverVisible.value = false;
  window.$message?.success(`已从「${source.name}」复制 ${source.bindings.length} 条路由绑定`);
}

function bindingSummaryNames(svc: RoutingService): string {
  const active = svc.bindings.filter(b => b.enabled);
  if (!active.length) return '暂无活跃模型';
  return active
    .slice(0, 2)
    .map(b => {
      const p = props.providers.find(item => item.id === b.provider_id);
      const m = p?.models.find(item => item.id === b.model_id);
      return m?.name || b.model_id;
    })
    .join(' → ')
    .concat(active.length > 2 ? ` 等 ${active.length} 项` : '');
}

function stepService(offset: number) {
  const next = props.orderedServices[currentIndex.value + offset];
  if (next) emit('selectService', next.code);
}

function isProviderModelMissing(binding: RoutingBinding): boolean {
  const p = props.providers.find(item => item.id === binding.provider_id);
  if (!p || !p.enabled) return true;
  const m = p.models.find(item => item.id === binding.model_id);
  return !m || !m.enabled;
}
</script>

<template>
  <NDrawer
    :show="show"
    :width="780"
    style="max-width: 100vw"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    placement="right"
    class="route-drawer"
    @update:show="val => emit('update:show', val)"
  >
    <NDrawerContent v-if="service" :closable="!saving">
      <template #header>
        <div class="drawer-head-bar">
          <div class="drawer-head-title">
            <span class="drawer-title-text">{{ service.name }}</span>
            <code>{{ service.code }}</code>
            <NTag v-if="domainMeta" size="small" :bordered="false" type="info">{{ domainMeta.name }}</NTag>
            <NTag size="small" :bordered="false">
              {{ service.kind === 'image' ? '图片模型' : '文本模型' }}
            </NTag>
            <NTag v-for="cap in service.required_capabilities" :key="cap" size="small" :bordered="false" type="default">
              {{ getCapabilityLabel(cap) }}
            </NTag>
          </div>
          <div v-if="orderedServices.length > 1" class="drawer-stepper">
            <NButton quaternary circle size="small" title="上一个服务" :disabled="!hasPrev" @click="stepService(-1)">
              <template #icon><SvgIcon icon="mdi:chevron-left" /></template>
            </NButton>
            <NSelect
              :value="service.code"
              :options="quickSwitchOptions"
              size="small"
              filterable
              style="width: 185px"
              @update:value="val => emit('selectService', String(val))"
            />
            <NButton quaternary circle size="small" title="下一个服务" :disabled="!hasNext" @click="stepService(1)">
              <template #icon><SvgIcon icon="mdi:chevron-right" /></template>
            </NButton>
          </div>
        </div>
      </template>

      <div class="drawer-body">
        <!-- 服务概览与快捷操作 -->
        <section class="service-overview-box">
          <div class="overview-top">
            <div class="overview-desc">
              <p v-if="description">{{ description }}</p>
              <p v-else>按优先级顺序调度下方模型；主模型超时或异常时自动降级到下一可用备用模型。</p>
            </div>
            <div class="overview-switch">
              <span :class="{ 'is-on': service.enabled }">{{ service.enabled ? '服务已启用' : '服务已停用' }}</span>
              <NTooltip :disabled="service.enabled || activeBindingCount > 0">
                <template #trigger>
                  <NSwitch
                    v-model:value="serviceEnabled"
                    :disabled="!canWrite || (!service.enabled && activeBindingCount === 0)"
                    aria-label="启用服务"
                  />
                </template>
                请先绑定并启用至少一个模型
              </NTooltip>
            </div>
          </div>

          <NAlert v-if="hasActiveWarning" type="warning" :bordered="false" class="overview-alert">
            该服务处于启用状态，但当前没有已启用的绑定模型。保存发布前请至少启用一个模型，或先停用该服务。
          </NAlert>

          <div v-if="canWrite" class="overview-actions">
            <NPopover v-model:show="copyPopoverVisible" trigger="click" placement="bottom-start" :width="340">
              <template #trigger>
                <NButton size="small" secondary :disabled="!copyableSources.length">
                  <template #icon><SvgIcon icon="mdi:content-copy" /></template>
                  从其他服务复制路由
                </NButton>
              </template>
              <div class="copy-popover">
                <div class="copy-popover-head">
                  <strong>选择同类服务以复制其主备链路</strong>
                  <NCheckbox v-model:checked="copyKeepRecommendedTimeout" size="small">
                    保持当前服务推荐超时（{{ formatTimeoutLabel(recommendedTimeoutMs(service)) }}）
                  </NCheckbox>
                </div>
                <div class="copy-source-list">
                  <button
                    v-for="src in copyableSources"
                    :key="src.code"
                    type="button"
                    class="copy-source-item"
                    @click="copyFromService(src)"
                  >
                    <div class="copy-source-top">
                      <strong>{{ src.name }}</strong>
                      <NTag size="tiny" :bordered="false">{{ src.bindings.length }} 节点</NTag>
                    </div>
                    <small>{{ bindingSummaryNames(src) }}</small>
                  </button>
                </div>
              </div>
            </NPopover>

            <NButton
              size="small"
              secondary
              :disabled="!service.bindings.length"
              @click="emit('openSyncModal', service.code)"
            >
              <template #icon><SvgIcon icon="mdi:sync" /></template>
              同步此路由到其他服务
            </NButton>

            <NButton
              v-if="serviceDirty"
              size="small"
              quaternary
              type="warning"
              @click="emit('resetService', service.code)"
            >
              <template #icon><SvgIcon icon="mdi:undo" /></template>
              还原此服务修改
            </NButton>
          </div>
        </section>

        <!-- 故障切换链路 -->
        <section class="chain-section">
          <div class="chain-header">
            <div class="chain-header-left">
              <h3>故障切换链路</h3>
              <NTag size="small" :bordered="false" :type="activeBindingCount >= 2 ? 'success' : 'default'">
                {{ activeBindingCount }} / {{ service.bindings.length }} 节点活跃
              </NTag>
              <NTag v-if="activeBindingCount === 1" size="small" :bordered="false" type="warning">无备用容灾</NTag>
            </div>
            <span v-if="service.bindings.length > 1 && canWrite" class="drag-hint">
              <SvgIcon icon="mdi:drag-vertical" />
              拖拽左侧手柄调整切换顺序
            </span>
          </div>

          <VueDraggable
            v-if="service.bindings.length"
            v-model="draggableBindings"
            :animation="180"
            handle=".drag-handle"
            :disabled="!canWrite"
            class="binding-card-list"
          >
            <div v-for="(binding, index) in service.bindings" :key="bindingPairKey(binding)" class="binding-node-wrap">
              <div
                class="binding-card"
                :class="{
                  'is-primary': bindingRole(index).kind === 'primary',
                  'is-disabled': !binding.enabled
                }"
              >
                <div class="binding-card-top">
                  <button
                    v-if="canWrite"
                    type="button"
                    class="drag-handle"
                    title="拖拽调整优先级"
                    :disabled="service.bindings.length <= 1"
                  >
                    <SvgIcon icon="mdi:drag-vertical" />
                  </button>

                  <span class="role-badge" :class="`role-${bindingRole(index).kind}`">
                    {{ bindingRole(index).label }}
                  </span>

                  <div class="binding-cascader-wrap">
                    <NCascader
                      :value="bindingPairKey(binding)"
                      :options="allBindingOptions"
                      :disabled="!canWrite"
                      :show-path="true"
                      filterable
                      size="small"
                      check-strategy="child"
                      placeholder="搜索并选择供应商 / 模型"
                      @update:value="val => setBindingModel(index, val)"
                    />
                  </div>

                  <div class="binding-card-ops">
                    <NTooltip v-if="index > 0 && canWrite" trigger="hover">
                      <template #trigger>
                        <NButton quaternary circle size="small" @click="promoteToPrimary(index)">
                          <template #icon><SvgIcon icon="mdi:arrow-collapse-up" /></template>
                        </NButton>
                      </template>
                      设为主模型
                    </NTooltip>

                    <NTooltip trigger="hover">
                      <template #trigger>
                        <NButton
                          quaternary
                          circle
                          size="small"
                          :disabled="dirty || !binding.enabled || isProviderModelMissing(binding)"
                          :loading="testing === `${binding.provider_id}::${binding.model_id}`"
                          @click="emit('testModel', binding.provider_id, binding.model_id)"
                        >
                          <template #icon><SvgIcon icon="mdi:lan-connect" /></template>
                        </NButton>
                      </template>
                      {{ dirty ? '请先保存配置再测试连接' : '测试此模型连通性' }}
                    </NTooltip>

                    <NButton
                      v-if="canWrite"
                      quaternary
                      circle
                      size="small"
                      title="上移"
                      :disabled="index === 0"
                      @click="moveBinding(index, -1)"
                    >
                      <template #icon><SvgIcon icon="mdi:arrow-up" /></template>
                    </NButton>
                    <NButton
                      v-if="canWrite"
                      quaternary
                      circle
                      size="small"
                      title="下移"
                      :disabled="index === service.bindings.length - 1"
                      @click="moveBinding(index, 1)"
                    >
                      <template #icon><SvgIcon icon="mdi:arrow-down" /></template>
                    </NButton>

                    <NSwitch
                      :value="binding.enabled"
                      :disabled="!canWrite"
                      size="small"
                      aria-label="启用绑定"
                      @update:value="val => updateBindingAt(index, { enabled: val })"
                    />

                    <NButton
                      v-if="canWrite"
                      quaternary
                      circle
                      size="small"
                      title="移除此绑定"
                      @click="removeBinding(index)"
                    >
                      <template #icon><SvgIcon icon="mdi:close" /></template>
                    </NButton>
                  </div>
                </div>

                <!-- 第二行：清晰的参数与生效费率条 -->
                <div class="binding-card-meta">
                  <div class="meta-param-group">
                    <span class="meta-label">超时</span>
                    <NInputNumber
                      :value="timeoutSeconds(binding.timeout_ms)"
                      :min="1"
                      :max="1800"
                      :step="10"
                      :precision="0"
                      :show-button="false"
                      :disabled="!canWrite"
                      size="tiny"
                      style="width: 82px"
                      aria-label="超时（秒）"
                      @update:value="val => setTimeoutSeconds(index, val)"
                    >
                      <template #suffix>秒</template>
                    </NInputNumber>
                    <span class="timeout-readable">{{ formatTimeoutLabel(binding.timeout_ms) }}</span>

                    <div v-if="canWrite" class="preset-mini-group">
                      <button
                        v-for="preset in TIMEOUT_PRESETS"
                        :key="preset.ms"
                        type="button"
                        class="preset-mini-btn"
                        :class="{ active: binding.timeout_ms === preset.ms }"
                        @click="updateBindingAt(index, { timeout_ms: preset.ms })"
                      >
                        {{ preset.label }}
                      </button>
                    </div>
                  </div>

                  <div class="meta-right-group">
                    <div class="meta-param-group">
                      <span class="meta-label">重试</span>
                      <div class="retry-segment">
                        <button
                          v-for="opt in RETRY_OPTIONS"
                          :key="opt.value"
                          type="button"
                          class="retry-seg-btn"
                          :class="{ active: binding.max_retries === opt.value }"
                          :disabled="!canWrite"
                          @click="updateBindingAt(index, { max_retries: opt.value })"
                        >
                          {{ opt.short }}
                        </button>
                      </div>
                    </div>

                    <div class="meta-rate-pill">
                      <template v-if="service.kind === 'image'">
                        <NTag size="small" :bordered="false" type="primary">
                          {{ effectiveModelRate(binding.provider_id, binding.model_id).imageChars }} 字符/张
                        </NTag>
                      </template>
                      <template v-else>
                        <NTag
                          size="small"
                          :bordered="false"
                          :type="
                            effectiveModelRate(binding.provider_id, binding.model_id).hasCustomText
                              ? 'warning'
                              : 'default'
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
                  </div>
                </div>

                <div v-if="binding.enabled && isProviderModelMissing(binding)" class="binding-warn-line">
                  <SvgIcon icon="mdi:alert-outline" />
                  <span>所选供应商或模型当前处于停用或已删除状态，保存发布将被拦截，请更换模型或先停用此节点。</span>
                </div>
              </div>

              <div v-if="showFailoverConnector(index)" class="failover-connector">
                <SvgIcon icon="mdi:arrow-down-thin" />
                <span>超时或异常时自动降级切换</span>
              </div>
            </div>
          </VueDraggable>

          <div v-else class="chain-empty">
            <SvgIcon icon="mdi:source-branch-plus" />
            <div>
              <strong>尚未绑定模型</strong>
              <span>在下方添加一个供应商模型作为主模型，可继续添加多个备用模型实现自动容灾。</span>
            </div>
          </div>

          <!-- 添加新模型节点 -->
          <div class="chain-add-box">
            <div class="chain-add-row">
              <NCascader
                v-if="addableBindingOptions.length"
                :value="pendingAddPair"
                :options="addableBindingOptions"
                :disabled="!canWrite"
                :show-path="true"
                filterable
                check-strategy="child"
                :placeholder="
                  activeBindingCount === 0
                    ? '搜索并添加主模型（供应商 / 模型）…'
                    : `搜索并添加备用模型（将作为 备 ${activeBindingCount}）…`
                "
                @update:value="addBinding"
              />
              <NButton v-else size="small" secondary :disabled="!canWrite" @click="emit('openProviders')">
                <template #icon><SvgIcon icon="mdi:server-plus-outline" /></template>
                {{ providers.length ? '所有可用模型均已绑定 · 去供应商池新增' : '先去添加供应商和模型' }}
              </NButton>
            </div>
            <p class="chain-add-hint">
              超时按单次请求计算（流式调用按无新内容空闲时长计算，最长 30 分钟）；默认自动填入该服务推荐超时。
            </p>
          </div>
        </section>
      </div>

      <template #footer>
        <div class="drawer-footer">
          <span class="drawer-footer-status">
            <template v-if="dirty">
              <span class="dirty-dot" />
              有未保存的配置更改，保存后立即同步线上
            </template>
            <template v-else>当前配置已与线上一致</template>
          </span>
          <NSpace>
            <NButton :disabled="saving" @click="emit('update:show', false)">关闭</NButton>
            <NButton
              v-if="canWrite"
              type="primary"
              :loading="saving"
              :disabled="!dirty || saving"
              @click="emit('saveConfig')"
            >
              <template #icon><SvgIcon icon="mdi:content-save-check-outline" /></template>
              保存并生效
            </NButton>
          </NSpace>
        </div>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.drawer-head-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  width: 100%;
  padding-right: 8px;
}
.drawer-head-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.drawer-title-text {
  font-size: 16px;
  font-weight: 650;
  color: var(--n-text-color, #1e293b);
}
.drawer-head-title code {
  padding: 1px 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--n-color, #fff) 92%, var(--n-text-color, #1e293b));
  color: var(--n-text-color-3, #64748b);
  font-size: 11px;
}
.drawer-stepper {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}

.drawer-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  --ink: var(--n-text-color, #1e293b);
  --muted: var(--n-text-color-3, #64748b);
  --line: var(--n-border-color, #e2e8f0);
  --surface: color-mix(in srgb, var(--n-color, #fff) 95%, var(--ink));
  --accent: rgb(var(--primary-500-color));
}

.service-overview-box {
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.overview-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.overview-desc p {
  margin: 0;
  color: var(--muted);
  font-size: 12.5px;
  line-height: 1.55;
}
.overview-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--muted);
}
.overview-switch .is-on {
  color: #059669;
  font-weight: 600;
}
.overview-alert {
  font-size: 12px;
}
.overview-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px dashed var(--line);
}

.copy-popover {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.copy-popover-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.copy-popover-head strong {
  font-size: 12.5px;
}
.copy-source-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 260px;
  overflow-y: auto;
}
.copy-source-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--n-border-color, #e2e8f0);
  border-radius: 7px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s;
}
.copy-source-item:hover {
  border-color: rgb(var(--primary-500-color));
  background: color-mix(in srgb, rgb(var(--primary-500-color)) 6%, transparent);
}
.copy-source-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.copy-source-top strong {
  font-size: 12.5px;
  color: var(--n-text-color, #1e293b);
}
.copy-source-item small {
  color: var(--n-text-color-3, #64748b);
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chain-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.chain-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.chain-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.chain-header-left h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}
.drag-hint {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
  font-size: 11.5px;
}

.binding-card-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.binding-node-wrap {
  display: flex;
  flex-direction: column;
}
.binding-card {
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--n-color, #fff);
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition:
    border-color 0.16s,
    box-shadow 0.16s;
}
.binding-card.is-primary {
  border-color: color-mix(in srgb, #10b981 45%, var(--line));
  box-shadow: 0 2px 10px rgba(16, 185, 129, 0.06);
}
.binding-card.is-disabled {
  opacity: 0.62;
  background: var(--surface);
}
.binding-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
}
.drag-handle {
  display: grid;
  width: 24px;
  height: 28px;
  place-items: center;
  flex: 0 0 auto;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  cursor: grab;
  font-size: 16px;
}
.drag-handle:hover:not(:disabled) {
  background: var(--surface);
  color: var(--ink);
}
.drag-handle:disabled {
  opacity: 0.35;
  cursor: default;
}
.role-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 50px;
  height: 24px;
  padding: 0 8px;
  flex: 0 0 auto;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
}
.role-primary {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}
.role-standby {
  background: color-mix(in srgb, var(--accent) 12%, var(--n-color, #fff));
  color: var(--accent);
}
.role-disabled {
  background: var(--surface);
  color: var(--muted);
}

.binding-cascader-wrap {
  flex: 1;
  min-width: 0;
}
.binding-card-ops {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}

.binding-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding-top: 9px;
  border-top: 1px dashed color-mix(in srgb, var(--line) 85%, transparent);
}
.meta-param-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.meta-right-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.meta-label {
  color: var(--muted);
  font-size: 11.5px;
  font-weight: 500;
}
.timeout-readable {
  color: var(--muted);
  font-size: 11px;
  min-width: 44px;
  font-variant-numeric: tabular-nums;
}
.preset-mini-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.preset-mini-btn {
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: transparent;
  color: var(--muted);
  font-size: 10.5px;
  cursor: pointer;
  transition:
    border-color 0.14s,
    color 0.14s,
    background 0.14s;
}
.preset-mini-btn:hover {
  border-color: color-mix(in srgb, var(--accent) 50%, var(--line));
  color: var(--ink);
}
.preset-mini-btn.active {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, var(--n-color, #fff));
  color: var(--accent);
  font-weight: 600;
}

.retry-segment {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 5px;
  overflow: hidden;
}
.retry-seg-btn {
  padding: 2px 7px;
  border: 0;
  border-right: 1px solid var(--line);
  background: transparent;
  color: var(--muted);
  font-size: 11px;
  cursor: pointer;
}
.retry-seg-btn:last-child {
  border-right: 0;
}
.retry-seg-btn.active {
  background: color-mix(in srgb, var(--accent) 12%, var(--n-color, #fff));
  color: var(--accent);
  font-weight: 600;
}
.retry-seg-btn:disabled {
  cursor: not-allowed;
}

.binding-warn-line {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(245, 158, 11, 0.12);
  color: #b45309;
  font-size: 11.5px;
}
.binding-warn-line > .svg-icon {
  flex: 0 0 auto;
  margin-top: 2px;
}

.failover-connector {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 0 3px 32px;
  color: var(--muted);
  font-size: 11px;
}

.chain-empty {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 16px;
  border: 1px dashed var(--line);
  border-radius: 10px;
  background: var(--surface);
}
.chain-empty > .svg-icon {
  font-size: 26px;
  color: var(--muted);
}
.chain-empty strong {
  display: block;
  font-size: 13px;
}
.chain-empty span {
  color: var(--muted);
  font-size: 12px;
}

.chain-add-box {
  padding: 12px 14px;
  border: 1px dashed color-mix(in srgb, var(--accent) 35%, var(--line));
  border-radius: 10px;
  background: color-mix(in srgb, var(--accent) 3%, var(--n-color, #fff));
}
.chain-add-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.chain-add-row :deep(.n-cascader) {
  width: 100%;
}
.chain-add-hint {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 11px;
}

.drawer-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  flex-wrap: wrap;
}
.drawer-footer-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--n-text-color-3, #64748b);
  font-size: 12px;
}
.dirty-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f59e0b;
}

@media (max-width: 640px) {
  .binding-card-top {
    flex-wrap: wrap;
  }
  .binding-cascader-wrap {
    order: 3;
    flex-basis: 100%;
  }
  .binding-card-ops {
    margin-left: auto;
  }
}
</style>
