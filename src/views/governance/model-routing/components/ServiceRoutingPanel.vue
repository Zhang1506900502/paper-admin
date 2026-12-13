<script setup lang="ts">
import { computed, ref } from 'vue';
import type { CascaderOption, SelectOption } from 'naive-ui';
import type {
  RoutingBillingDefaults,
  RoutingBinding,
  RoutingProvider,
  RoutingService
} from '@/service/api/model-routing';
import {
  bindingPairKey,
  formatTimeoutLabel,
  getCapabilityLabel,
  getServiceDescription,
  getServiceHealth,
  groupServicesByDomain,
  recommendedTimeoutMs
} from '../service-domains';
import type { EffectiveModelRateInfo } from '../service-domains';
import ServiceRouteDrawer from './ServiceRouteDrawer.vue';

interface Props {
  services: RoutingService[];
  providers: RoutingProvider[];
  billingDefaults: RoutingBillingDefaults;
  savedServiceSnapshots: Record<string, string>;
  canWrite: boolean;
  dirty: boolean;
  saving: boolean;
  testing: string;
  effectiveModelRate: (providerId: string, modelId: string) => EffectiveModelRateInfo;
  formatRate: (value: number | null | undefined, fallback: number) => string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  openProviders: [];
  testModel: [providerId: string, modelId: string];
  saveConfig: [];
  resetService: [code: string];
}>();

// 筛选与视图状态
const activeDomainId = ref<string>('all');
const searchQuery = ref('');
const statusFilter = ref<'all' | 'active' | 'attention' | 'single' | 'disabled' | 'dirty'>('all');
const kindFilter = ref<'all' | 'text' | 'image'>('all');
const providerFilter = ref<string | null>(null);
const collapsedDomains = ref<Record<string, boolean>>({});

// 抽屉编辑状态
const drawerVisible = ref(false);
const activeServiceCode = ref<string>('');

// 多选批量操作状态
const selectedCodes = ref<string[]>([]);

// 同步 / 批量应用路由弹窗
const syncModalVisible = ref(false);
const syncSourceCode = ref<string | null>(null);
const syncTargetCodes = ref<string[]>([]);
const syncKeepTimeout = ref(true);

// 批量替换模型弹窗
const replaceModalVisible = ref(false);
const replaceFromPair = ref<string | null>(null);
const replaceToPair = ref<string | null>(null);
const replaceSelectedCodes = ref<string[]>([]);

function isServiceDirty(svc: RoutingService): boolean {
  const baseline = props.savedServiceSnapshots[svc.code];
  if (baseline === undefined) return false;
  return JSON.stringify(svc) !== baseline;
}

function resolveProviderName(providerId: string): string {
  return props.providers.find(p => p.id === providerId)?.name || providerId;
}

function resolveModelName(providerId: string, modelId: string): string {
  const provider = props.providers.find(p => p.id === providerId);
  const model = provider?.models.find(m => m.id === modelId);
  return model?.name || modelId;
}

function isBindingBroken(binding: RoutingBinding): boolean {
  const provider = props.providers.find(p => p.id === binding.provider_id);
  if (!provider || !provider.enabled) return true;
  const model = provider.models.find(m => m.id === binding.model_id);
  return !model || !model.enabled;
}

// 领域分组（全量，用于顶部领域统计胶囊）
const allDomainGroups = computed(() => groupServicesByDomain(props.services));

const domainPills = computed(() =>
  allDomainGroups.value.map(group => {
    const enabledCount = group.services.filter(s => s.enabled && s.bindings.some(b => b.enabled)).length;
    const attentionCount = group.services.filter(s => getServiceHealth(s) === 'warning' || !s.bindings.length).length;
    const dirtyCount = group.services.filter(s => isServiceDirty(s)).length;
    return {
      domain: group.domain,
      total: group.services.length,
      enabledCount,
      attentionCount,
      dirtyCount
    };
  })
);

const providerFilterOptions = computed<SelectOption[]>(() =>
  props.providers.map(p => ({
    label: `${p.name} (${p.id})`,
    value: p.id
  }))
);

const statusFilterOptions: SelectOption[] = [
  { label: '全部状态', value: 'all' },
  { label: '正常运行', value: 'active' },
  { label: '待配置 / 异常', value: 'attention' },
  { label: '仅单模型（无备援）', value: 'single' },
  { label: '已停用', value: 'disabled' },
  { label: '有未保存修改', value: 'dirty' }
];

const kindFilterOptions: SelectOption[] = [
  { label: '全部类型', value: 'all' },
  { label: '文本模型', value: 'text' },
  { label: '图片模型', value: 'image' }
];

function matchesFilters(svc: RoutingService): boolean {
  if (kindFilter.value !== 'all' && svc.kind !== kindFilter.value) return false;

  if (providerFilter.value) {
    const usesProvider = svc.bindings.some(b => b.provider_id === providerFilter.value);
    if (!usesProvider) return false;
  }

  const health = getServiceHealth(svc);
  if (statusFilter.value === 'active' && health !== 'healthy' && health !== 'single') return false;
  if (statusFilter.value === 'attention' && health !== 'warning' && svc.bindings.length > 0) return false;
  if (statusFilter.value === 'single' && health !== 'single') return false;
  if (statusFilter.value === 'disabled' && health !== 'disabled') return false;
  if (statusFilter.value === 'dirty' && !isServiceDirty(svc)) return false;

  const kw = searchQuery.value.trim().toLowerCase();
  if (!kw) return true;
  if (svc.name.toLowerCase().includes(kw) || svc.code.toLowerCase().includes(kw)) return true;
  const desc = getServiceDescription(svc).toLowerCase();
  if (desc.includes(kw)) return true;
  return svc.bindings.some(b => {
    const pName = resolveProviderName(b.provider_id).toLowerCase();
    const mName = resolveModelName(b.provider_id, b.model_id).toLowerCase();
    return (
      b.provider_id.toLowerCase().includes(kw) ||
      b.model_id.toLowerCase().includes(kw) ||
      pName.includes(kw) ||
      mName.includes(kw)
    );
  });
}

const filteredDomainGroups = computed(() =>
  allDomainGroups.value
    .filter(group => activeDomainId.value === 'all' || group.domain.id === activeDomainId.value)
    .map(group => ({
      domain: group.domain,
      services: group.services.filter(matchesFilters)
    }))
    .filter(group => group.services.length > 0)
);

const visibleOrderedServices = computed(() => filteredDomainGroups.value.flatMap(group => group.services));

const totalFilteredCount = computed(() => visibleOrderedServices.value.length);

const hasActiveFilters = computed(
  () =>
    activeDomainId.value !== 'all' ||
    Boolean(searchQuery.value.trim()) ||
    statusFilter.value !== 'all' ||
    kindFilter.value !== 'all' ||
    Boolean(providerFilter.value)
);

const allExpanded = computed(() => filteredDomainGroups.value.every(g => !collapsedDomains.value[g.domain.id]));

function toggleAllDomains() {
  const nextCollapsed = allExpanded.value;
  for (const g of filteredDomainGroups.value) {
    collapsedDomains.value[g.domain.id] = nextCollapsed;
  }
}

function toggleDomainCollapse(domainId: string) {
  collapsedDomains.value[domainId] = !collapsedDomains.value[domainId];
}

function clearFilters() {
  activeDomainId.value = 'all';
  searchQuery.value = '';
  statusFilter.value = 'all';
  kindFilter.value = 'all';
  providerFilter.value = null;
}

// 抽屉交互
const activeService = computed(() => props.services.find(s => s.code === activeServiceCode.value) ?? null);

function openServiceDrawer(code: string) {
  activeServiceCode.value = code;
  drawerVisible.value = true;
}

function handleDrawerUpdateBindings(bindings: RoutingBinding[]) {
  if (!activeService.value) return;
  activeService.value.bindings = bindings;
}

function handleDrawerUpdateEnabled(enabled: boolean) {
  if (!activeService.value) return;
  activeService.value.enabled = enabled;
}

// 多选逻辑
const selectedCodeSet = computed(() => new Set(selectedCodes.value));

function toggleServiceSelect(code: string, checked: boolean) {
  if (checked) {
    if (!selectedCodeSet.value.has(code)) selectedCodes.value.push(code);
  } else {
    selectedCodes.value = selectedCodes.value.filter(c => c !== code);
  }
}

function isDomainAllSelected(domainServices: RoutingService[]): boolean {
  return domainServices.length > 0 && domainServices.every(s => selectedCodeSet.value.has(s.code));
}

function isDomainIndeterminate(domainServices: RoutingService[]): boolean {
  const count = domainServices.filter(s => selectedCodeSet.value.has(s.code)).length;
  return count > 0 && count < domainServices.length;
}

function toggleDomainSelect(domainServices: RoutingService[], checked: boolean) {
  const codes = domainServices.map(s => s.code);
  if (checked) {
    const next = new Set(selectedCodes.value);
    for (const c of codes) next.add(c);
    selectedCodes.value = Array.from(next);
  } else {
    const removeSet = new Set(codes);
    selectedCodes.value = selectedCodes.value.filter(c => !removeSet.has(c));
  }
}

function batchSetEnabled(enabled: boolean) {
  let changed = 0;
  let skipped = 0;
  for (const svc of props.services) {
    if (!selectedCodeSet.value.has(svc.code)) continue;
    if (enabled && !svc.bindings.some(b => b.enabled)) {
      skipped += 1;
      continue;
    }
    if (svc.enabled !== enabled) {
      svc.enabled = enabled;
      changed += 1;
    }
  }
  if (changed > 0) {
    window.$message?.success(
      `已批量${enabled ? '启用' : '停用'} ${changed} 项服务${skipped ? `（跳过 ${skipped} 项未绑定模型的服务）` : ''}`
    );
  } else if (skipped > 0) {
    window.$message?.warning(`所选 ${skipped} 项服务均未绑定活跃模型，无法启用`);
  }
}

// 同步 / 批量应用路由链弹窗
const syncSourceOptions = computed<SelectOption[]>(() =>
  props.services
    .filter(s => s.bindings.length > 0)
    .map(s => ({
      label: `${s.name} (${s.kind === 'image' ? '图片' : '文本'} · ${s.bindings.length} 节点)`,
      value: s.code
    }))
);

const syncSourceService = computed(() => props.services.find(s => s.code === syncSourceCode.value) ?? null);

const syncCompatibleTargets = computed(() => {
  if (!syncSourceService.value) return [];
  return allDomainGroups.value
    .map(g => ({
      domain: g.domain,
      services: g.services.filter(
        s => s.code !== syncSourceService.value?.code && s.kind === syncSourceService.value?.kind
      )
    }))
    .filter(g => g.services.length > 0);
});

const allSyncCompatibleCodes = computed(() => syncCompatibleTargets.value.flatMap(g => g.services.map(s => s.code)));

function openSyncModal(sourceCode?: string) {
  if (sourceCode) {
    syncSourceCode.value = sourceCode;
    syncTargetCodes.value = [];
  } else {
    const firstSelectedWithBindings = props.services.find(
      s => selectedCodeSet.value.has(s.code) && s.bindings.length > 0
    );
    const fallbackSource = props.services.find(s => s.bindings.length > 0);
    syncSourceCode.value = firstSelectedWithBindings?.code ?? fallbackSource?.code ?? null;
    const srcKind = props.services.find(s => s.code === syncSourceCode.value)?.kind;
    syncTargetCodes.value = selectedCodes.value.filter(code => {
      if (code === syncSourceCode.value) return false;
      const svc = props.services.find(s => s.code === code);
      return Boolean(svc && svc.kind === srcKind);
    });
  }
  syncKeepTimeout.value = true;
  syncModalVisible.value = true;
}

function handleSyncSourceChange(code: string | null) {
  syncSourceCode.value = code;
  const srcKind = props.services.find(s => s.code === code)?.kind;
  syncTargetCodes.value = syncTargetCodes.value.filter(targetCode => {
    if (targetCode === code) return false;
    const svc = props.services.find(s => s.code === targetCode);
    return Boolean(svc && svc.kind === srcKind);
  });
}

function toggleAllSyncTargets() {
  if (syncTargetCodes.value.length === allSyncCompatibleCodes.value.length) {
    syncTargetCodes.value = [];
  } else {
    syncTargetCodes.value = [...allSyncCompatibleCodes.value];
  }
}

function applySyncRoute() {
  const source = syncSourceService.value;
  if (!source || !syncTargetCodes.value.length) return;
  let updated = 0;
  for (const code of syncTargetCodes.value) {
    const target = props.services.find(s => s.code === code);
    if (!target || target.kind !== source.kind) continue;
    const existingTimeout = target.bindings[0]?.timeout_ms || recommendedTimeoutMs(target);
    target.bindings = source.bindings.map(b => ({
      provider_id: b.provider_id,
      model_id: b.model_id,
      enabled: b.enabled,
      timeout_ms: syncKeepTimeout.value ? existingTimeout : b.timeout_ms,
      max_retries: b.max_retries
    }));
    if (target.bindings.some(b => b.enabled)) {
      target.enabled = true;
    }
    updated += 1;
  }
  syncModalVisible.value = false;
  selectedCodes.value = [];
  window.$message?.success(`已将「${source.name}」的路由链路同步至 ${updated} 项服务（记得保存生效）`);
}

// 批量替换模型/渠道弹窗
const boundModelUsageOptions = computed<SelectOption[]>(() => {
  const counts = new Map<string, { providerId: string; modelId: string; count: number }>();
  for (const svc of props.services) {
    for (const b of svc.bindings) {
      const key = bindingPairKey(b);
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { providerId: b.provider_id, modelId: b.model_id, count: 1 });
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .map(([key, item]) => ({
      label: `${resolveProviderName(item.providerId)} / ${resolveModelName(item.providerId, item.modelId)}（被 ${item.count} 个服务引用）`,
      value: key
    }));
});

const allEnabledModelCascaderOptions = computed<CascaderOption[]>(() =>
  props.providers
    .filter(p => p.enabled)
    .map(p => ({
      label: p.name,
      value: p.id,
      children: p.models
        .filter(m => m.enabled)
        .map(m => ({
          label: `${m.name} (${m.id})`,
          value: `${p.id}::${m.id}`
        }))
    }))
    .filter(p => p.children.length > 0)
);

const replaceAffectedItems = computed(() => {
  if (!replaceFromPair.value) return [];
  const toPair = replaceToPair.value;
  const toProviderId = toPair ? toPair.slice(0, toPair.indexOf('::')) : '';
  const toProvider = toProviderId ? props.providers.find(p => p.id === toProviderId) : null;

  return props.services
    .filter(svc => svc.bindings.some(b => bindingPairKey(b) === replaceFromPair.value))
    .map(svc => {
      let blockedReason = '';
      if (toPair) {
        if (toPair === replaceFromPair.value) {
          blockedReason = '目标模型与原模型相同';
        } else if (svc.bindings.some(b => bindingPairKey(b) === toPair)) {
          blockedReason = '该服务已绑定目标模型（避免重复）';
        } else if (svc.kind === 'image' && toProvider?.type === 'anthropic') {
          blockedReason = '图片服务不支持 Anthropic 渠道';
        }
      }
      return {
        service: svc,
        blockedReason
      };
    });
});

function openReplaceModal() {
  replaceFromPair.value = boundModelUsageOptions.value[0]?.value ? String(boundModelUsageOptions.value[0].value) : null;
  replaceToPair.value = null;
  replaceSelectedCodes.value = replaceAffectedItems.value
    .filter(item => !item.blockedReason)
    .map(item => item.service.code);
  replaceModalVisible.value = true;
}

function refreshReplaceSelection() {
  replaceSelectedCodes.value = replaceAffectedItems.value
    .filter(item => !item.blockedReason)
    .map(item => item.service.code);
}

function handleReplaceFromChange(val: string | null) {
  replaceFromPair.value = val;
  refreshReplaceSelection();
}

function handleReplaceToChange(val: string | number | null) {
  replaceToPair.value = typeof val === 'string' ? val : null;
  refreshReplaceSelection();
}

function executeBatchReplace() {
  if (!replaceFromPair.value || !replaceToPair.value || !replaceSelectedCodes.value.length) return;
  const sep = replaceToPair.value.indexOf('::');
  if (sep < 0) return;
  const newProviderId = replaceToPair.value.slice(0, sep);
  const newModelId = replaceToPair.value.slice(sep + 2);
  const allowedCodes = new Set(replaceSelectedCodes.value);

  let replacedCount = 0;
  for (const item of replaceAffectedItems.value) {
    if (item.blockedReason || !allowedCodes.has(item.service.code)) continue;
    for (const b of item.service.bindings) {
      if (bindingPairKey(b) === replaceFromPair.value) {
        b.provider_id = newProviderId;
        b.model_id = newModelId;
        replacedCount += 1;
      }
    }
  }
  replaceModalVisible.value = false;
  window.$message?.success(`已完成 ${replacedCount} 处模型绑定替换（记得点击「保存并生效」）`);
}
</script>

<template>
  <div class="routing-workbench">
    <!-- 1. 领域快捷切换胶囊条 -->
    <div class="domain-nav-bar" role="tablist" aria-label="业务领域筛选">
      <button
        type="button"
        class="domain-pill"
        :class="{ active: activeDomainId === 'all' }"
        @click="activeDomainId = 'all'"
      >
        <SvgIcon icon="mdi:view-grid-outline" />
        <span>全部领域</span>
        <span class="pill-count">{{ services.length }}</span>
      </button>

      <button
        v-for="item in domainPills"
        :key="item.domain.id"
        type="button"
        class="domain-pill"
        :class="{ active: activeDomainId === item.domain.id }"
        @click="activeDomainId = activeDomainId === item.domain.id ? 'all' : item.domain.id"
      >
        <SvgIcon :icon="item.domain.icon" />
        <span>{{ item.domain.name }}</span>
        <span class="pill-count">{{ item.enabledCount }}/{{ item.total }}</span>
        <span v-if="item.attentionCount > 0" class="pill-warn-dot" title="存在待配置或异常服务" />
        <span v-else-if="item.dirtyCount > 0" class="pill-dirty-dot" title="存在未保存更改" />
      </button>
    </div>

    <!-- 2. 搜索、多维筛选与高效工具栏 -->
    <div class="workbench-toolbar">
      <div class="toolbar-filters">
        <NInput
          v-model:value="searchQuery"
          clearable
          size="small"
          placeholder="搜索服务名、code、供应商或模型 ID…"
          style="width: min(280px, 100%)"
        >
          <template #prefix><SvgIcon icon="mdi:magnify" /></template>
        </NInput>

        <NSelect v-model:value="statusFilter" :options="statusFilterOptions" size="small" style="width: 148px" />

        <NSelect v-model:value="kindFilter" :options="kindFilterOptions" size="small" style="width: 112px" />

        <NSelect
          v-model:value="providerFilter"
          :options="providerFilterOptions"
          clearable
          filterable
          size="small"
          placeholder="按渠道排查…"
          style="width: 156px"
        />

        <NButton v-if="hasActiveFilters" size="small" quaternary @click="clearFilters">重置筛选</NButton>
      </div>

      <div class="toolbar-actions">
        <NButton
          v-if="canWrite"
          size="small"
          secondary
          :disabled="!boundModelUsageOptions.length"
          @click="openReplaceModal"
        >
          <template #icon><SvgIcon icon="mdi:swap-horizontal" /></template>
          批量替换模型
        </NButton>

        <NButton v-if="canWrite" size="small" secondary :disabled="!syncSourceOptions.length" @click="openSyncModal()">
          <template #icon><SvgIcon icon="mdi:sync" /></template>
          批量同步路由
        </NButton>

        <NButton v-if="filteredDomainGroups.length > 1" size="small" quaternary @click="toggleAllDomains">
          <template #icon>
            <SvgIcon :icon="allExpanded ? 'mdi:unfold-less-horizontal' : 'mdi:unfold-more-horizontal'" />
          </template>
          {{ allExpanded ? '全部收起' : '全部展开' }}
        </NButton>
      </div>
    </div>

    <!-- 3. 多选批量操作浮条 -->
    <div v-if="canWrite && selectedCodes.length > 0" class="batch-bar">
      <div class="batch-bar-left">
        <SvgIcon icon="mdi:checkbox-marked-circle-outline" />
        <strong>已选择 {{ selectedCodes.length }} 项服务</strong>
      </div>
      <div class="batch-bar-actions">
        <NButton size="tiny" type="primary" secondary :disabled="!syncSourceOptions.length" @click="openSyncModal()">
          <template #icon><SvgIcon icon="mdi:sync" /></template>
          批量应用路由链
        </NButton>
        <NButton size="tiny" secondary @click="batchSetEnabled(true)">批量启用</NButton>
        <NButton size="tiny" secondary @click="batchSetEnabled(false)">批量停用</NButton>
        <NButton size="tiny" quaternary @click="selectedCodes = []">取消选择</NButton>
      </div>
    </div>

    <!-- 4. 分领域服务路由清单 -->
    <div v-if="filteredDomainGroups.length" class="domain-group-list">
      <section v-for="group in filteredDomainGroups" :key="group.domain.id" class="domain-section">
        <header class="domain-section-head">
          <div class="domain-head-left">
            <button
              type="button"
              class="domain-toggle-btn"
              :aria-expanded="!collapsedDomains[group.domain.id]"
              @click="toggleDomainCollapse(group.domain.id)"
            >
              <SvgIcon :icon="collapsedDomains[group.domain.id] ? 'mdi:chevron-right' : 'mdi:chevron-down'" />
            </button>

            <NCheckbox
              v-if="canWrite"
              :checked="isDomainAllSelected(group.services)"
              :indeterminate="isDomainIndeterminate(group.services)"
              @update:checked="val => toggleDomainSelect(group.services, val)"
            />

            <span class="domain-icon" :class="`tone-${group.domain.tone}`">
              <SvgIcon :icon="group.domain.icon" />
            </span>

            <div class="domain-title-block" @click="toggleDomainCollapse(group.domain.id)">
              <div class="domain-title-row">
                <h3>{{ group.domain.name }}</h3>
                <span class="domain-count-badge">{{ group.services.length }} 项</span>
                <span class="domain-health-text">
                  {{ group.services.filter(s => s.enabled && s.bindings.some(b => b.enabled)).length }} 运行中
                </span>
              </div>
              <small>{{ group.domain.description }}</small>
            </div>
          </div>
        </header>

        <div v-if="!collapsedDomains[group.domain.id]" class="service-rows">
          <div
            v-for="svc in group.services"
            :key="svc.code"
            class="service-row"
            :class="{
              'is-selected': selectedCodeSet.has(svc.code),
              'is-disabled': !svc.enabled,
              'is-dirty': isServiceDirty(svc)
            }"
            @click="openServiceDrawer(svc.code)"
          >
            <!-- 左：勾选 + 身份信息 -->
            <div class="row-identity">
              <div v-if="canWrite" class="row-check" @click.stop>
                <NCheckbox
                  :checked="selectedCodeSet.has(svc.code)"
                  @update:checked="val => toggleServiceSelect(svc.code, val)"
                />
              </div>

              <span class="health-dot" :class="`health-${getServiceHealth(svc)}`" />

              <div class="identity-copy">
                <div class="identity-title">
                  <strong>{{ svc.name }}</strong>
                  <code>{{ svc.code }}</code>
                  <NTag size="tiny" :bordered="false" :type="svc.kind === 'image' ? 'primary' : 'default'">
                    {{ svc.kind === 'image' ? '图片' : '文本' }}
                  </NTag>
                  <NTag v-for="cap in svc.required_capabilities" :key="cap" size="tiny" :bordered="false">
                    {{ getCapabilityLabel(cap) }}
                  </NTag>
                  <NTag v-if="isServiceDirty(svc)" size="tiny" :bordered="false" type="warning">未保存</NTag>
                </div>
                <NTooltip v-if="getServiceDescription(svc)" trigger="hover" :delay="450">
                  <template #trigger>
                    <p class="identity-desc">{{ getServiceDescription(svc) }}</p>
                  </template>
                  <div style="max-width: 340px">{{ getServiceDescription(svc) }}</div>
                </NTooltip>
              </div>
            </div>

            <!-- 中：可视化主备故障切换链路 -->
            <div class="row-chain">
              <template v-if="svc.bindings.filter(b => b.enabled).length > 0">
                <div class="chain-pills">
                  <template
                    v-for="(binding, bIdx) in svc.bindings.filter(b => b.enabled).slice(0, 3)"
                    :key="`${svc.code}-${binding.provider_id}-${binding.model_id}`"
                  >
                    <SvgIcon v-if="bIdx > 0" icon="mdi:chevron-right" class="chain-arrow" />
                    <NTooltip trigger="hover" :delay="200">
                      <template #trigger>
                        <span
                          class="node-pill"
                          :class="{
                            'is-primary': bIdx === 0,
                            'is-broken': isBindingBroken(binding)
                          }"
                        >
                          <em class="node-role">{{ bIdx === 0 ? '主' : `备${bIdx}` }}</em>
                          <span class="node-provider">{{ resolveProviderName(binding.provider_id) }}</span>
                          <span class="node-sep">/</span>
                          <span class="node-model">{{ resolveModelName(binding.provider_id, binding.model_id) }}</span>
                        </span>
                      </template>
                      <div class="node-tooltip">
                        <div>
                          <strong>{{ resolveProviderName(binding.provider_id) }}</strong>
                          / {{ binding.model_id }}
                        </div>
                        <div>
                          超时：{{ formatTimeoutLabel(binding.timeout_ms) }} · 重试：{{ binding.max_retries }} 次
                        </div>
                        <div v-if="svc.kind === 'image'">
                          计费：{{ effectiveModelRate(binding.provider_id, binding.model_id).imageChars }} 字符/张
                        </div>
                        <div v-else>
                          计费：入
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
                        </div>
                        <div v-if="isBindingBroken(binding)" style="color: #fbbf24">注意：该供应商或模型当前未启用</div>
                      </div>
                    </NTooltip>
                  </template>

                  <NTooltip v-if="svc.bindings.filter(b => b.enabled).length > 3" trigger="hover">
                    <template #trigger>
                      <span class="node-extra">+{{ svc.bindings.filter(b => b.enabled).length - 3 }} 备</span>
                    </template>
                    <div>
                      <div
                        v-for="(extra, eIdx) in svc.bindings.filter(b => b.enabled).slice(3)"
                        :key="bindingPairKey(extra)"
                      >
                        备{{ eIdx + 3 }}：{{ resolveProviderName(extra.provider_id) }} /
                        {{ resolveModelName(extra.provider_id, extra.model_id) }}
                      </div>
                    </div>
                  </NTooltip>

                  <span v-if="svc.bindings.some(b => !b.enabled)" class="node-muted-count">
                    {{ svc.bindings.filter(b => !b.enabled).length }} 停用
                  </span>
                </div>
              </template>
              <div v-else class="chain-unbound">
                <SvgIcon icon="mdi:link-variant-plus" />
                <span>{{ svc.bindings.length ? '全部绑定已停用，点击调整' : '待绑定主模型，点击配置' }}</span>
              </div>
            </div>

            <!-- 右：主模型费率/超时速览 + 开关 + 配置入口 -->
            <div class="row-right">
              <div v-if="svc.bindings.find(b => b.enabled)" class="row-metrics">
                <template v-for="primary in [svc.bindings.find(b => b.enabled)!]" :key="bindingPairKey(primary)">
                  <span
                    class="metric-rate"
                    :class="{
                      'is-custom':
                        svc.kind === 'image'
                          ? effectiveModelRate(primary.provider_id, primary.model_id).hasCustomImage
                          : effectiveModelRate(primary.provider_id, primary.model_id).hasCustomText
                    }"
                  >
                    <template v-if="svc.kind === 'image'">
                      {{ effectiveModelRate(primary.provider_id, primary.model_id).imageChars }} 字符/张
                    </template>
                    <template v-else>
                      入{{
                        formatRate(
                          effectiveModelRate(primary.provider_id, primary.model_id).inputRate,
                          billingDefaults.input_char_rate
                        )
                      }}× / 出{{
                        formatRate(
                          effectiveModelRate(primary.provider_id, primary.model_id).outputRate,
                          billingDefaults.output_char_rate
                        )
                      }}×
                    </template>
                  </span>
                  <span class="metric-timeout">{{ formatTimeoutLabel(primary.timeout_ms) }}</span>
                </template>
              </div>

              <div class="row-controls" @click.stop>
                <NTooltip :disabled="svc.enabled || svc.bindings.some(b => b.enabled)">
                  <template #trigger>
                    <NSwitch
                      v-model:value="svc.enabled"
                      size="small"
                      :disabled="!canWrite || (!svc.enabled && !svc.bindings.some(b => b.enabled))"
                      :aria-label="`启用服务 ${svc.name}`"
                    />
                  </template>
                  请先绑定至少一个模型
                </NTooltip>

                <NButton size="tiny" secondary @click="openServiceDrawer(svc.code)">
                  <template #icon><SvgIcon icon="mdi:tune-variant" /></template>
                  配置
                </NButton>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <div v-else class="empty-filtered">
      <SvgIcon icon="mdi:filter-off-outline" />
      <strong>没有符合筛选条件的服务</strong>
      <span>当前共 {{ services.length }} 项模型服务，{{ totalFilteredCount }} 项匹配。</span>
      <NButton size="small" secondary @click="clearFilters">清空筛选条件</NButton>
    </div>

    <!-- 右侧精细配置抽屉 -->
    <ServiceRouteDrawer
      v-model:show="drawerVisible"
      :service="activeService"
      :all-services="services"
      :ordered-services="visibleOrderedServices.length ? visibleOrderedServices : services"
      :providers="providers"
      :billing-defaults="billingDefaults"
      :can-write="canWrite"
      :dirty="dirty"
      :service-dirty="activeService ? isServiceDirty(activeService) : false"
      :saving="saving"
      :testing="testing"
      :effective-model-rate="effectiveModelRate"
      :format-rate="formatRate"
      @select-service="code => (activeServiceCode = code)"
      @update-bindings="handleDrawerUpdateBindings"
      @update-enabled="handleDrawerUpdateEnabled"
      @open-providers="
        drawerVisible = false;
        emit('openProviders');
      "
      @test-model="(pId, mId) => emit('testModel', pId, mId)"
      @save-config="emit('saveConfig')"
      @reset-service="code => emit('resetService', code)"
      @open-sync-modal="sourceCode => openSyncModal(sourceCode)"
    />

    <!-- 弹窗 1：批量同步路由链 -->
    <NModal
      v-model:show="syncModalVisible"
      preset="card"
      title="批量同步服务路由链路"
      style="width: min(600px, calc(100vw - 32px))"
    >
      <div class="modal-stack">
        <div class="modal-field">
          <label>1. 选择模板来源服务（复制其全部主备模型与顺序）</label>
          <NSelect
            :value="syncSourceCode"
            :options="syncSourceOptions"
            filterable
            placeholder="选择已配置路由的服务"
            @update:value="handleSyncSourceChange"
          />
        </div>

        <div v-if="syncSourceService" class="modal-preview-strip">
          <span class="preview-label">将同步链路：</span>
          <div class="chain-pills">
            <template v-for="(b, idx) in syncSourceService.bindings" :key="`sync-prev-${bindingPairKey(b)}`">
              <SvgIcon v-if="idx > 0" icon="mdi:chevron-right" class="chain-arrow" />
              <span class="node-pill" :class="{ 'is-primary': idx === 0 && b.enabled }">
                <em class="node-role">{{ !b.enabled ? '停' : idx === 0 ? '主' : `备${idx}` }}</em>
                <span class="node-provider">{{ resolveProviderName(b.provider_id) }}</span>
                <span class="node-sep">/</span>
                <span class="node-model">{{ resolveModelName(b.provider_id, b.model_id) }}</span>
              </span>
            </template>
          </div>
        </div>

        <div v-if="syncSourceService" class="modal-field">
          <div class="modal-field-head">
            <label>
              2. 选择目标服务（仅显示同类
              {{ syncSourceService.kind === 'image' ? '图片' : '文本' }}
              服务，已选 {{ syncTargetCodes.length }}/{{ allSyncCompatibleCodes.length }}）
            </label>
            <NButton size="tiny" text type="primary" @click="toggleAllSyncTargets">
              {{ syncTargetCodes.length === allSyncCompatibleCodes.length ? '取消全选' : '全选同类服务' }}
            </NButton>
          </div>

          <NCheckboxGroup v-model:value="syncTargetCodes">
            <div class="sync-target-list">
              <div v-for="group in syncCompatibleTargets" :key="group.domain.id" class="sync-domain-block">
                <div class="sync-domain-name">{{ group.domain.name }}</div>
                <div class="sync-domain-grid">
                  <NCheckbox v-for="svc in group.services" :key="svc.code" :value="svc.code">
                    {{ svc.name }}
                  </NCheckbox>
                </div>
              </div>
            </div>
          </NCheckboxGroup>
        </div>

        <NCheckbox v-model:checked="syncKeepTimeout">
          保留各目标服务原有/推荐的超时时间（推荐，避免把短超时同步给长文生成服务）
        </NCheckbox>
      </div>

      <template #footer>
        <div class="modal-footer">
          <span class="modal-hint">应用后仅更新当前草稿，可继续微调后统一保存生效</span>
          <NSpace>
            <NButton @click="syncModalVisible = false">取消</NButton>
            <NButton type="primary" :disabled="!syncSourceService || !syncTargetCodes.length" @click="applySyncRoute">
              同步到 {{ syncTargetCodes.length }} 项服务
            </NButton>
          </NSpace>
        </div>
      </template>
    </NModal>

    <!-- 弹窗 2：按模型/渠道批量替换 -->
    <NModal
      v-model:show="replaceModalVisible"
      preset="card"
      title="跨服务批量替换模型"
      style="width: min(600px, calc(100vw - 32px))"
    >
      <div class="modal-stack">
        <div class="modal-field">
          <label>1. 查找当前已绑定的渠道 / 模型</label>
          <NSelect
            :value="replaceFromPair"
            :options="boundModelUsageOptions"
            filterable
            placeholder="选择需要替换的模型"
            @update:value="handleReplaceFromChange"
          />
        </div>

        <div class="modal-field">
          <label>2. 替换为新渠道 / 模型</label>
          <NCascader
            :value="replaceToPair"
            :options="allEnabledModelCascaderOptions"
            :show-path="true"
            filterable
            check-strategy="child"
            placeholder="搜索并选择目标供应商 / 模型"
            @update:value="handleReplaceToChange"
          />
        </div>

        <div v-if="replaceAffectedItems.length" class="modal-field">
          <label>
            3. 受影响的服务（{{ replaceSelectedCodes.length }} / {{ replaceAffectedItems.length }} 项将执行替换）
          </label>
          <NCheckboxGroup v-model:value="replaceSelectedCodes">
            <div class="replace-list">
              <div
                v-for="item in replaceAffectedItems"
                :key="item.service.code"
                class="replace-row"
                :class="{ 'is-blocked': Boolean(item.blockedReason) }"
              >
                <NCheckbox :value="item.service.code" :disabled="Boolean(item.blockedReason)">
                  <strong>{{ item.service.name }}</strong>
                  <code style="margin-left: 6px">{{ item.service.code }}</code>
                </NCheckbox>
                <span v-if="item.blockedReason" class="replace-blocked-reason">{{ item.blockedReason }}</span>
                <span v-else class="replace-ok-tag">可替换</span>
              </div>
            </div>
          </NCheckboxGroup>
        </div>
      </div>

      <template #footer>
        <div class="modal-footer">
          <span class="modal-hint">原有优先级、超时和重试次数将完整保留</span>
          <NSpace>
            <NButton @click="replaceModalVisible = false">取消</NButton>
            <NButton
              type="primary"
              :disabled="!replaceFromPair || !replaceToPair || !replaceSelectedCodes.length"
              @click="executeBatchReplace"
            >
              执行替换（{{ replaceSelectedCodes.length }} 项）
            </NButton>
          </NSpace>
        </div>
      </template>
    </NModal>
  </div>
</template>

<style scoped>
.routing-workbench {
  --ink: var(--n-text-color, #1e293b);
  --muted: var(--n-text-color-3, #64748b);
  --line: var(--n-border-color, #e2e8f0);
  --surface: color-mix(in srgb, var(--n-color, #fff) 95%, var(--ink));
  --accent: rgb(var(--primary-500-color));
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 10px;
}

/* 领域胶囊导航 */
.domain-nav-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.domain-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--n-color, #fff);
  color: var(--ink);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s,
    color 0.15s;
}
.domain-pill:hover {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--line));
}
.domain-pill.active {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, var(--n-color, #fff));
  color: var(--accent);
  font-weight: 600;
}
.pill-count {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.domain-pill.active .pill-count {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
  color: var(--accent);
}
.pill-warn-dot,
.pill-dirty-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.pill-warn-dot {
  background: #ef4444;
}
.pill-dirty-dot {
  background: #f59e0b;
}

/* 工具栏 */
.workbench-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.toolbar-filters,
.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* 批量操作条 */
.batch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 9px 14px;
  border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--line));
  border-radius: 8px;
  background: color-mix(in srgb, var(--accent) 6%, var(--n-color, #fff));
}
.batch-bar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--accent);
  font-size: 12.5px;
}
.batch-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* 领域分组卡片 */
.domain-group-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.domain-section {
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--n-color, #fff);
  overflow: hidden;
}
.domain-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}
.domain-head-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}
.domain-toggle-btn {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-size: 17px;
  flex: 0 0 auto;
}
.domain-toggle-btn:hover {
  background: color-mix(in srgb, var(--ink) 7%, transparent);
  color: var(--ink);
}
.domain-icon {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border-radius: 8px;
  font-size: 17px;
  flex: 0 0 auto;
}
.tone-blue {
  background: rgba(59, 130, 246, 0.12);
  color: #2563eb;
}
.tone-teal {
  background: rgba(16, 185, 129, 0.12);
  color: #059669;
}
.tone-violet {
  background: rgba(139, 92, 246, 0.12);
  color: #7c3aed;
}
.tone-amber {
  background: rgba(245, 158, 11, 0.14);
  color: #d97706;
}
.tone-rose {
  background: rgba(244, 63, 94, 0.12);
  color: #e11d48;
}
.tone-slate {
  background: rgba(100, 116, 139, 0.14);
  color: #475569;
}

.domain-title-block {
  min-width: 0;
  cursor: pointer;
}
.domain-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.domain-title-row h3 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
}
.domain-count-badge {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--n-color, #fff);
  border: 1px solid var(--line);
  color: var(--muted);
  font-size: 11px;
}
.domain-health-text {
  color: #059669;
  font-size: 11.5px;
  font-weight: 500;
}
.domain-title-block small {
  display: block;
  margin-top: 2px;
  color: var(--muted);
  font-size: 11.5px;
}

/* 服务路由行 */
.service-rows {
  display: flex;
  flex-direction: column;
}
.service-row {
  display: grid;
  grid-template-columns: minmax(250px, 1.1fr) minmax(260px, 1.45fr) auto;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--line);
  cursor: pointer;
  transition: background 0.14s;
}
.service-row:last-child {
  border-bottom: 0;
}
.service-row:hover {
  background: color-mix(in srgb, var(--accent) 4%, var(--n-color, #fff));
}
.service-row.is-selected {
  background: color-mix(in srgb, var(--accent) 7%, var(--n-color, #fff));
}
.service-row.is-disabled {
  opacity: 0.72;
}
.service-row.is-dirty {
  box-shadow: inset 3px 0 0 #f59e0b;
}

.row-identity {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
.row-check {
  padding-top: 2px;
  flex: 0 0 auto;
}
.health-dot {
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 50%;
  flex: 0 0 auto;
}
.health-healthy {
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.16);
}
.health-single {
  background: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.14);
}
.health-warning {
  background: #f59e0b;
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.18);
}
.health-disabled {
  background: #cbd5e1;
}

.identity-copy {
  min-width: 0;
  flex: 1;
}
.identity-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.identity-title strong {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
}
.identity-title code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface);
  color: var(--muted);
  font-size: 10.5px;
}
.identity-desc {
  margin: 3px 0 0;
  color: var(--muted);
  font-size: 11.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 可视化主备链路 */
.row-chain {
  min-width: 0;
}
.chain-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}
.chain-arrow {
  color: var(--muted);
  font-size: 14px;
  opacity: 0.65;
  flex: 0 0 auto;
}
.node-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 220px;
  padding: 3px 8px 3px 4px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface);
  font-size: 11.5px;
  line-height: 1.3;
}
.node-pill.is-primary {
  border-color: color-mix(in srgb, #10b981 40%, var(--line));
  background: rgba(16, 185, 129, 0.06);
}
.node-pill.is-broken {
  border-color: rgba(245, 158, 11, 0.55);
  background: rgba(245, 158, 11, 0.08);
}
.node-role {
  font-style: normal;
  padding: 1px 5px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--accent) 12%, var(--n-color, #fff));
  color: var(--accent);
  font-size: 10px;
  font-weight: 700;
  flex: 0 0 auto;
}
.node-pill.is-primary .node-role {
  background: rgba(16, 185, 129, 0.16);
  color: #059669;
}
.node-provider {
  color: var(--muted);
  font-size: 11px;
  flex: 0 0 auto;
}
.node-sep {
  color: var(--muted);
  opacity: 0.45;
}
.node-model {
  color: var(--ink);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.node-extra,
.node-muted-count {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--muted);
  font-size: 10.5px;
}
.node-tooltip {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11.5px;
}

.chain-unbound {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: 1px dashed rgba(245, 158, 11, 0.55);
  border-radius: 6px;
  background: rgba(245, 158, 11, 0.06);
  color: #b45309;
  font-size: 11.5px;
}

/* 右侧指标与操作 */
.row-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  flex: 0 0 auto;
}
.row-metrics {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-variant-numeric: tabular-nums;
}
.metric-rate {
  font-size: 11.5px;
  color: var(--ink);
  font-weight: 500;
  white-space: nowrap;
}
.metric-rate.is-custom {
  color: #d97706;
  font-weight: 600;
}
.metric-timeout {
  font-size: 11px;
  color: var(--muted);
}
.row-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.empty-filtered {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 40px 16px;
  border: 1px dashed var(--line);
  border-radius: 10px;
  color: var(--muted);
}
.empty-filtered > .svg-icon {
  font-size: 28px;
}
.empty-filtered strong {
  color: var(--ink);
  font-size: 14px;
}
.empty-filtered span {
  font-size: 12px;
}

/* 弹窗样式 */
.modal-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.modal-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.modal-field > label,
.modal-field-head > label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--n-text-color, #1e293b);
}
.modal-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.modal-preview-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--n-color, #fff) 95%, var(--n-text-color, #1e293b));
  border: 1px solid var(--n-border-color, #e2e8f0);
}
.preview-label {
  font-size: 12px;
  color: var(--n-text-color-3, #64748b);
}
.sync-target-list {
  max-height: 260px;
  overflow-y: auto;
  padding: 10px 12px;
  border: 1px solid var(--n-border-color, #e2e8f0);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sync-domain-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sync-domain-name {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--n-text-color-3, #64748b);
}
.sync-domain-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
}
.replace-list {
  max-height: 240px;
  overflow-y: auto;
  border: 1px solid var(--n-border-color, #e2e8f0);
  border-radius: 8px;
}
.replace-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--n-border-color, #e2e8f0);
  font-size: 12.5px;
}
.replace-row:last-child {
  border-bottom: 0;
}
.replace-row.is-blocked {
  opacity: 0.6;
}
.replace-blocked-reason {
  color: #d97706;
  font-size: 11.5px;
}
.replace-ok-tag {
  color: #059669;
  font-size: 11.5px;
}
.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  flex-wrap: wrap;
}
.modal-hint {
  color: var(--n-text-color-3, #64748b);
  font-size: 11.5px;
}

@media (max-width: 1180px) {
  .service-row {
    grid-template-columns: 1fr;
    gap: 10px;
  }
  .row-right {
    justify-content: space-between;
    padding-top: 6px;
    border-top: 1px dashed var(--line);
  }
  .row-metrics {
    align-items: flex-start;
    flex-direction: row;
    gap: 10px;
  }
}
@media (max-width: 640px) {
  .sync-domain-grid {
    grid-template-columns: 1fr;
  }
}
</style>
