<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { fetchWritingModels, fetchSaveWritingModels } from '@/service/api';
import type { WritingModelCandidate, WritingModelItem } from '@/service/api/writing-models';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'WritingModels' });
const router = useRouter();
const auth = useAuthStore();
const canWrite = computed(() => auth.userInfo.buttons.includes('config:write'));
const loading = ref(false);
const saving = ref(false);
const loaded = ref(false);
const errorMessage = ref('');
const models = ref<WritingModelItem[]>([]);
const candidates = ref<WritingModelCandidate[]>([]);
const selected = ref<string | null>(null);
const version = ref(0);
const snapshot = ref('[]');
const dirty = computed(() => JSON.stringify(models.value) !== snapshot.value);
const pair = (item: { provider_id: string; model_id: string }) => JSON.stringify([item.provider_id, item.model_id]);
const candidateMap = computed(() => new Map(candidates.value.map(item => [pair(item), item])));
const available = (item: WritingModelItem) => candidateMap.value.has(pair(item));
const visibleModels = computed(() => models.value.filter(item => item.enabled && available(item)));
const formatRate = (value: number | undefined) =>
  typeof value === 'number' ? Number(value.toFixed(4)).toString() : '—';
const rateLabel = (item: { provider_id: string; model_id: string }) => {
  const c = candidateMap.value.get(pair(item));
  if (!c) return '';
  return `入 ${formatRate(c.input_char_rate)}× · 缓 ${formatRate(c.cached_input_char_rate)}× · 出 ${formatRate(c.output_char_rate)}×`;
};
const addOptions = computed(() =>
  candidates.value
    .filter(item => !models.value.some(model => pair(model) === pair(item)))
    .map(item => ({
      label: `${item.provider_name} / ${item.model_name}（入 ${formatRate(item.input_char_rate)}× · 缓 ${formatRate(item.cached_input_char_rate)}× · 出 ${formatRate(item.output_char_rate)}×）`,
      value: pair(item)
    }))
);

function addModel() {
  const candidate = candidates.value.find(item => pair(item) === selected.value);
  if (!candidate || models.value.some(item => pair(item) === pair(candidate))) return;
  models.value.push({
    id: `writing-${crypto.randomUUID()}`,
    name: candidate.model_name,
    provider_id: candidate.provider_id,
    model_id: candidate.model_id,
    enabled: true
  });
  selected.value = null;
}

function move(index: number, offset: number) {
  const next = index + offset;
  if (next < 0 || next >= models.value.length) return;
  const item = models.value.splice(index, 1)[0];
  if (item) models.value.splice(next, 0, item);
}

async function load() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const { data, error } = await fetchWritingModels();
    if (error || !data) {
      errorMessage.value = '写作模型配置加载失败，请重试。';
      return;
    }
    models.value = data.models || [];
    candidates.value = data.candidates || [];
    version.value = data.version;
    snapshot.value = JSON.stringify(models.value);
    selected.value = null;
    loaded.value = true;
  } catch {
    errorMessage.value = '写作模型配置加载失败，请重试。';
  } finally {
    loading.value = false;
  }
}

async function save() {
  if (!canWrite.value || !loaded.value || !dirty.value) return;
  if (models.value.some(item => !item.name.trim())) {
    window.$message?.warning('请填写每个模型的展示名称');
    return;
  }
  if (models.value.some(item => item.enabled && !available(item))) {
    window.$message?.warning('请先停用不可用的展示项，或在模型服务中恢复对应绑定');
    return;
  }
  saving.value = true;
  try {
    const payload = models.value.map(item => ({ ...item, name: item.name.trim() }));
    const { error } = await fetchSaveWritingModels(payload, version.value);
    if (error) return;
    window.$message?.success('写作模型列表已保存并生效');
    await load();
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="writing-model-page">
    <header class="page-heading">
      <div>
        <h1>写作模型列表</h1>
        <p>配置 AI 写作助手下拉框中的名称、展示顺序和可选模型。</p>
      </div>
      <NButton secondary @click="router.push('/governance/model-routing')">
        <template #icon><SvgIcon icon="mdi:source-branch" /></template>
        管理模型服务
      </NButton>
    </header>

    <NAlert v-if="errorMessage" type="error" title="配置加载失败" class="mb-4">
      {{ errorMessage }}
      <NButton text type="primary" :loading="loading" @click="load">重新加载</NButton>
    </NAlert>

    <NSpin :show="loading">
      <div class="workspace">
        <section class="list-panel">
          <div class="panel-heading">
            <div>
              <h2>展示列表</h2>
              <p>从上到下即为用户看到的顺序。</p>
            </div>
            <NTag :bordered="false" size="small">{{ visibleModels.length }} 个展示中</NTag>
          </div>
          <div class="default-row">
            <SvgIcon icon="mdi:auto-fix" />
            <div class="default-copy">
              <strong>智能模型</strong>
              <span>固定在首位，按文档助手的主备模型顺序调用。</span>
            </div>
            <NTag size="small" :bordered="false">默认</NTag>
          </div>

          <div
            v-for="(item, index) in models"
            :key="item.id"
            class="model-row"
            :class="{ inactive: !item.enabled || !available(item) }"
          >
            <span class="position">{{ index + 1 }}</span>
            <div class="model-fields">
              <NInput
                v-model:value="item.name"
                :maxlength="40"
                :disabled="!canWrite || saving"
                placeholder="展示名称"
                :aria-label="`模型 ${index + 1} 展示名称`"
              />
              <span class="model-source">
                {{ candidateMap.get(pair(item))?.provider_name || item.provider_id }} / {{ item.model_id }}
                <NTag v-if="rateLabel(item)" size="tiny" :bordered="false" style="margin-left: 6px">
                  {{ rateLabel(item) }}
                </NTag>
              </span>
              <span v-if="!available(item)" class="unavailable">对应模型未启用或未绑定到文档助手，不会展示。</span>
            </div>
            <div class="row-actions">
              <NSwitch
                v-model:value="item.enabled"
                :disabled="!canWrite || saving || (!item.enabled && !available(item))"
                :aria-label="`展示 ${item.name}`"
              />
              <NButton
                quaternary
                circle
                size="small"
                :disabled="!canWrite || saving || index === 0"
                title="上移"
                @click="move(index, -1)"
              >
                <template #icon><SvgIcon icon="mdi:arrow-up" /></template>
              </NButton>
              <NButton
                quaternary
                circle
                size="small"
                :disabled="!canWrite || saving || index === models.length - 1"
                title="下移"
                @click="move(index, 1)"
              >
                <template #icon><SvgIcon icon="mdi:arrow-down" /></template>
              </NButton>
              <NButton
                quaternary
                circle
                size="small"
                :disabled="!canWrite || saving"
                title="移除展示项"
                @click="models.splice(index, 1)"
              >
                <template #icon><SvgIcon icon="mdi:close" /></template>
              </NButton>
            </div>
          </div>

          <div v-if="loaded && !models.length" class="empty-list">
            <SvgIcon icon="mdi:playlist-plus" />
            <strong>添加用户可选的写作模型</strong>
            <p>列表为空时，写作助手仅展示「智能模型」。</p>
          </div>
          <div class="add-model">
            <NSelect
              v-model:value="selected"
              :options="addOptions"
              filterable
              clearable
              :disabled="!loaded || !canWrite || saving || models.length >= 100"
              placeholder="选择供应商 / 模型"
              aria-label="添加写作模型"
            />
            <NButton
              secondary
              type="primary"
              :disabled="!selected || !canWrite || saving || models.length >= 100"
              @click="addModel"
            >
              添加模型
            </NButton>
          </div>
          <p v-if="loaded && !candidates.length" class="setup-hint">
            还没有可用模型，请先在「模型服务」中接入供应商，为「文档助手」绑定模型并保存。
          </p>
          <p v-else-if="loaded && !addOptions.length" class="setup-hint">
            已添加全部可用模型。需要更多模型时，请在「模型服务」中配置。
          </p>
        </section>

        <aside class="preview-panel">
          <div class="preview-heading">
            <SvgIcon icon="mdi:eye-outline" />
            <h2>下拉展示预览</h2>
          </div>
          <p>仅展示启用且可用的模型。</p>
          <div class="dropdown-preview">
            <div class="preview-option selected">
              <SvgIcon icon="mdi:auto-fix" />
              <span>智能模型（服务端默认）</span>
              <SvgIcon icon="mdi:check" />
            </div>
            <div v-for="item in visibleModels" :key="item.id" class="preview-option">
              <SvgIcon icon="mdi:creation" />
              <span>{{ item.name || '未填写名称' }}</span>
              <small v-if="rateLabel(item)" class="preview-rate">{{ rateLabel(item) }}</small>
            </div>
          </div>
          <div class="preview-note">
            <strong>选择后使用对应模型</strong>
            <p>用户选择具体模型时，使用关联的供应商调用；选择智能模型时，自动使用后台主备路由。</p>
          </div>
        </aside>
      </div>
    </NSpin>

    <footer class="save-bar">
      <div>
        <strong>{{ dirty ? '有未保存的更改' : '当前列表已生效' }}</strong>
        <span>保存后，用户下次打开模型下拉框即可获取最新列表。</span>
      </div>
      <NSpace>
        <NButton :disabled="saving || loading" @click="load">{{ dirty ? '放弃更改' : '刷新配置' }}</NButton>
        <NButton type="primary" :loading="saving" :disabled="!loaded || !canWrite || !dirty || loading" @click="save">
          保存并生效
        </NButton>
      </NSpace>
    </footer>
  </div>
</template>

<style scoped>
.writing-model-page {
  padding: 24px;
}
.page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 24px;
}
h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 650;
}
h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
}
p {
  margin: 6px 0 0;
  color: #858b9b;
  font-size: 13px;
  line-height: 1.7;
}
.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 20px;
  align-items: start;
}
.list-panel,
.preview-panel,
.save-bar {
  background: rgb(var(--container-bg-color));
  border: 1px solid rgba(133, 139, 155, 0.12);
  border-radius: 12px;
}
.list-panel {
  padding: 24px;
}
.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.default-row {
  display: flex;
  gap: 14px;
  align-items: center;
  padding: 16px;
  background: rgba(101, 97, 255, 0.06);
  border-radius: 8px;
  margin-bottom: 8px;
}
.default-row > .svg-icon {
  font-size: 23px;
  color: #6561ff;
}
.default-copy {
  flex: 1;
}
.default-copy span,
.model-source,
.unavailable {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #858b9b;
  overflow-wrap: anywhere;
}
.model-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 0;
  border-bottom: 1px solid rgba(133, 139, 155, 0.15);
}
.position {
  min-width: 24px;
  text-align: center;
  color: #858b9b;
  font-variant-numeric: tabular-nums;
}
.model-fields {
  flex: 1;
  min-width: 0;
}
.row-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}
.row-actions > :first-child {
  margin-right: 10px;
}
.inactive .position {
  opacity: 0.5;
}
.unavailable {
  color: #d38b24;
}
.empty-list {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 36px 12px;
}
.empty-list > .svg-icon {
  font-size: 32px;
  color: #858b9b;
  margin-bottom: 10px;
}
.add-model {
  display: flex;
  gap: 12px;
  margin-top: 20px;
}
.add-model > :first-child {
  flex: 1;
  min-width: 0;
}
.setup-hint {
  margin-top: 12px;
}
.preview-panel {
  padding: 24px 18px;
}
.preview-heading {
  display: flex;
  align-items: center;
  gap: 8px;
}
.preview-heading > .svg-icon {
  color: #858b9b;
  font-size: 18px;
}
.dropdown-preview {
  padding: 6px;
  margin-top: 22px;
  border: 1px solid rgba(133, 139, 155, 0.18);
  border-radius: 9px;
  box-shadow: 0 8px 24px rgba(25, 34, 58, 0.05);
}
.preview-option {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 10px;
  font-size: 13px;
}
.preview-option span {
  flex: 1;
  overflow-wrap: anywhere;
}
.preview-rate {
  color: #858b9b;
  font-size: 11px;
  white-space: nowrap;
}
.preview-option.selected {
  background: rgba(101, 97, 255, 0.08);
  color: #6561ff;
  border-radius: 6px;
}
.preview-note {
  margin-top: 28px;
  padding-top: 20px;
  border-top: 1px solid rgba(133, 139, 155, 0.15);
}
.preview-note strong {
  font-size: 13px;
}
.save-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-top: 20px;
  padding: 18px 24px;
}
.save-bar span {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #858b9b;
}
@media (max-width: 1100px) {
  .workspace {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 640px) {
  .writing-model-page {
    padding: 12px;
  }
  .page-heading,
  .save-bar {
    align-items: flex-start;
    flex-direction: column;
  }
  .list-panel {
    padding: 16px;
  }
  .model-row {
    flex-wrap: wrap;
  }
  .row-actions {
    margin-left: 38px;
  }
  .model-fields {
    flex-basis: calc(100% - 38px);
  }
}
</style>
