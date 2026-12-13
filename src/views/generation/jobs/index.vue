<script setup lang="ts">
import { h, onBeforeUnmount, reactive, ref, watch } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import {
  fetchContinueGenerationJob,
  fetchDeleteGenerationJob,
  fetchGenerationJobDetail,
  fetchGenerationJobFile,
  fetchGenerationJobs,
  fetchRerunGenerationJob
} from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
import { sanitizeDownloadBlob, sanitizePreviewBlob } from '@/utils/safe-url';
import type { SafePreviewKind } from '@/utils/safe-url';

defineOptions({ name: 'GenerationJobs' });

const authStore = useAuthStore();
const loading = ref(false);
const detailLoading = ref(false);
const saving = ref(false);
const items = ref<Api.Admin.GenerationJobItem[]>([]);
const total = ref(0);
const detail = ref<Api.Admin.GenerationJobItem | null>(null);
const detailVisible = ref(false);
const previewVisible = ref(false);
const previewLoading = ref(false);
const previewTitle = ref('');
const previewUrl = ref('');
const previewKind = ref<SafePreviewKind | ''>('');
const previewText = ref('');
const previewError = ref('');
const previewTarget = ref<Api.Admin.GenerationJobItem | null>(null);
const downloadingId = ref('');
let previewRequest = 0;
let previewController: AbortController | null = null;
const actionVisible = ref(false);
const actionMode = ref<'continue' | 'rerun'>('continue');
const deleteVisible = ref(false);
const target = ref<Api.Admin.GenerationJobItem | null>(null);
const formRef = ref<FormInst | null>(null);
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '', engine: '', graph_type: '' });
const form = reactive({ reason: '' });
const deleteForm = reactive({ reason: '' });

const statusLabel: Record<string, string> = {
  init: '待执行',
  queued: '待分发',
  dispatching: '分发中',
  pending: '已受理',
  running: '执行中',
  generated: '待结算保存',
  materializing: '结算保存中',
  waiting: '等待中',
  suspended: '已暂停',
  completed: '已完成',
  success: '成功',
  partial_success: '部分成功',
  failed: '失败',
  error: '异常',
  canceled: '已取消',
  cancelled: '已取消',
  tripwire: '被拦截',
  bailed: '已终止'
};
const engineLabel: Record<string, string> = { mastra: 'Mastra Workflow', python_legacy: 'Python（遗留）' };
const graphLabel: Record<string, string> = {
  thesis: '论文生成',
  presentation: 'PPT 生成',
  'defense-ppt': '答辩 PPT'
};
const engineOptions = Object.entries(engineLabel).map(([value, label]) => ({ value, label }));
const graphOptions = Object.entries(graphLabel).map(([value, label]) => ({ value, label }));
const statusOptions = Object.entries(statusLabel).map(([value, label]) => ({ value, label }));

const date = (value: string) => (value ? new Date(value).toLocaleString('zh-CN') : '-');
const number = (value: number) => new Intl.NumberFormat('zh-CN').format(value || 0);
const statusType = (value: string) =>
  (
    ({
      completed: 'success',
      success: 'success',
      partial_success: 'warning',
      failed: 'error',
      error: 'error',
      tripwire: 'error',
      bailed: 'error',
      running: 'warning',
      waiting: 'warning',
      queued: 'info',
      dispatching: 'info',
      pending: 'info',
      suspended: 'warning',
      init: 'info'
    }) as const
  )[value] || 'default';
const canRetry = () => authStore.userInfo.buttons.includes('job:retry');
const canDelete = () => authStore.userInfo.buttons.includes('job:delete');
const canPreview = (row: Api.Admin.GenerationJobItem) =>
  Boolean(row.file_id) && ['completed', 'success', 'partial_success'].includes(row.status);
const canPrepareRetry = (row: Api.Admin.GenerationJobItem) =>
  ['failed', 'error', 'canceled', 'cancelled', 'partial_success', 'tripwire', 'bailed'].includes(row.status) &&
  canRetry();
const retryActionLabel = (row: Api.Admin.GenerationJobItem | null) =>
  row?.execution_engine === 'mastra'
    ? actionMode.value === 'continue'
      ? '继续生成'
      : '从头重新生成'
    : '重新执行遗留作业';
const triggerLabel: Record<string, string> = {
  initial: '首次运行',
  admin_continue: '管理员继续生成',
  admin_rerun: '管理员重新执行',
  system_rerun: '系统重新执行'
};
const costNumber = (row: Api.Admin.GenerationCostUsage, value: number) =>
  row.model_call_count ? number(value) : '未记录';
const characterBasis = {
  model_messages: '模型消息（估算）',
  provider_payload: '供应商消息与工具定义',
  image_prompt: '图片提示词'
};
const usageColumns: DataTableColumns<Api.Admin.GenerationModelUsageItem> = [
  {
    title: '阶段 / 模型',
    key: 'service_code',
    width: 260,
    render: row =>
      h('div', { class: 'stack-cell' }, [
        h('strong', row.service_code),
        h('span', row.model),
        h('span', row.request_id)
      ])
  },
  {
    title: '调用状态',
    key: 'status',
    width: 90,
    render: row => (row.status === 'running' ? '记录中' : statusLabel[row.status] || row.status)
  },
  { title: '成本输入字符', key: 'input_characters', width: 125, render: row => number(row.input_characters) },
  { title: '成本输出字符', key: 'output_characters', width: 125, render: row => number(row.output_characters) },
  { title: '成本合计', key: 'total_characters', width: 110, render: row => number(row.total_characters) },
  {
    title: '输入 / 输出 token',
    key: 'input_tokens',
    width: 160,
    render: row => (row.tokens_reported ? `${number(row.input_tokens)} / ${number(row.output_tokens)}` : '供应商未返回')
  },
  { title: '统计口径', key: 'character_basis', width: 180, render: row => characterBasis[row.character_basis] },
  { title: '调用时间', key: 'started_at', width: 170, render: row => date(row.started_at) }
];

const assetLayerLabel: Record<string, string> = {
  outline_archetype: 'L1 提纲原型',
  section_blueprint: 'L2 章节蓝图',
  prose_exemplar: 'L3 段落范本',
  micro_component: 'L4 修辞微组件'
};

const semanticTraceColumns: DataTableColumns<Api.Admin.GenerationSemanticTraceSectionItem> = [
  {
    title: '章节',
    key: 'section_title',
    width: 210,
    render: row =>
      h('div', { class: 'stack-cell' }, [
        h('strong', row.section_number ? `${row.section_number} ${row.section_title}` : row.section_title),
        row.stage === 'literature_review'
          ? h(NTag, { size: 'small', type: 'info', bordered: false }, { default: () => '独立文献综述' })
          : h('span', row.section_id)
      ])
  },
  {
    title: '语步角色 / 证据体制',
    key: 'section_role',
    width: 175,
    render: row =>
      h('div', { class: 'stack-cell' }, [h('strong', row.section_role || '-'), h('span', row.evidence_regime || '-')])
  },
  {
    title: '命中语义资产',
    key: 'selected_slug',
    width: 245,
    render: row => {
      if (!row.selected_slug) {
        return h(NTag, { size: 'small', bordered: false }, { default: () => '通用学术规则（未绑定专属范本）' });
      }
      return h('div', { class: 'stack-cell' }, [
        h('strong', row.asset_title || row.selected_slug),
        h('span', row.selected_slug),
        row.asset_type
          ? h(
              NTag,
              { size: 'small', type: 'success', bordered: false },
              { default: () => assetLayerLabel[row.asset_type!] || row.asset_type }
            )
          : null
      ]);
    }
  },
  {
    title: '路由依据 & 反模仿门禁',
    key: 'selection_reason',
    minWidth: 230,
    render: row => {
      const guardNode =
        typeof row.imitation_guard_passed === 'boolean'
          ? h(
              NTag,
              {
                size: 'small',
                type: row.imitation_guard_passed ? (row.repaired ? 'warning' : 'success') : 'error',
                bordered: false
              },
              {
                default: () =>
                  row.imitation_guard_passed
                    ? row.repaired
                      ? `反模仿修订 ${row.repair_attempts || 1} 次后通过`
                      : '反模仿门禁通过'
                    : '反模仿门禁拦截'
              }
            )
          : null;
      return h('div', { class: 'stack-cell' }, [
        guardNode,
        h(
          'span',
          row.selection_reason || (typeof row.candidate_count === 'number' ? `候选池 ${row.candidate_count} 条` : '-')
        )
      ]);
    }
  }
];

function prettyPayload(value: string) {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

async function load() {
  loading.value = true;
  const { data } = await fetchGenerationJobs({
    page: filters.page,
    page_size: filters.page_size,
    keyword: filters.keyword.trim() || undefined,
    status: filters.status || undefined,
    engine: filters.engine || undefined,
    graph_type: filters.graph_type || undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}

async function openDetail(row: Api.Admin.GenerationJobItem) {
  detail.value = null;
  detailVisible.value = true;
  detailLoading.value = true;
  const { data } = await fetchGenerationJobDetail(row.job_id);
  if (data) detail.value = data;
  detailLoading.value = false;
}

function clearPreview() {
  previewRequest++;
  previewController?.abort();
  previewController = null;
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = '';
  previewKind.value = '';
  previewText.value = '';
  previewLoading.value = false;
}

async function generatedFile(row: Api.Admin.GenerationJobItem, kind: 'preview' | 'download', signal?: AbortSignal) {
  const { data, error } = await fetchGenerationJobFile(row.job_id, kind, signal);
  if (error) throw new Error(error.message || '文件读取失败，请稍后重试');
  if (!(data instanceof Blob)) throw new Error((data as unknown as { msg?: string })?.msg || '未返回生成文件');
  if (data.type.includes('application/json')) {
    const body = JSON.parse(await data.text()) as { msg?: string };
    throw new Error(body.msg || '文件读取失败');
  }
  return data;
}

async function openPreview(row: Api.Admin.GenerationJobItem) {
  if (!canPreview(row)) return;
  clearPreview();
  const requestId = previewRequest;
  previewController = new AbortController();
  previewTarget.value = row;
  previewTitle.value = row.file_name || '生成文件预览';
  previewError.value = '';
  previewVisible.value = true;
  previewLoading.value = true;
  try {
    const rawBlob = await generatedFile(row, 'preview', previewController.signal);
    const safe = await sanitizePreviewBlob(rawBlob);
    if (requestId === previewRequest && previewVisible.value) {
      previewKind.value = safe.kind;
      if (safe.kind === 'text') {
        previewText.value = await safe.blob.text();
      } else {
        previewUrl.value = URL.createObjectURL(safe.blob);
      }
    }
  } catch (error) {
    if (requestId === previewRequest) previewError.value = (error as Error).message;
  } finally {
    if (requestId === previewRequest) previewLoading.value = false;
  }
}

async function downloadFile(row: Api.Admin.GenerationJobItem) {
  if (downloadingId.value) return;
  downloadingId.value = row.job_id;
  try {
    const rawBlob = await generatedFile(row, 'download');
    const blob = sanitizeDownloadBlob(rawBlob);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = row.file_name || `${row.job_id}.${row.file_type || 'docx'}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    window.$message?.error((error as Error).message);
  } finally {
    downloadingId.value = '';
  }
}

watch(previewVisible, visible => {
  if (!visible) clearPreview();
});
onBeforeUnmount(clearPreview);

function openRetry(row: Api.Admin.GenerationJobItem, mode: 'continue' | 'rerun') {
  actionMode.value = mode;
  target.value = row;
  form.reason = '';
  actionVisible.value = true;
}
function openDelete(row: Api.Admin.GenerationJobItem) {
  target.value = row;
  deleteForm.reason = '';
  deleteVisible.value = true;
}
async function remove() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  const { error } = await fetchDeleteGenerationJob(target.value.job_id, deleteForm.reason.trim());
  saving.value = false;
  if (!error) {
    window.$message?.success('任务记录已删除');
    deleteVisible.value = false;
    await load();
  }
}

async function retry() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  const { data, error } = await (
    actionMode.value === 'continue' ? fetchContinueGenerationJob : fetchRerunGenerationJob
  )(target.value.job_id, form.reason.trim());
  saving.value = false;
  if (!error && data) {
    window.$message?.success(
      `${engineLabel[data.execution_engine]} 已创建新 Run ${data.external_run_id}，后台将自动分发`
    );
    actionVisible.value = false;
    await load();
  }
}

const columns: DataTableColumns<Api.Admin.GenerationJobItem> = [
  {
    title: '任务 / Run',
    key: 'job_id',
    width: 285,
    render: row =>
      h('div', { class: 'stack-cell' }, [
        h('strong', graphLabel[row.graph_type] || row.graph_type),
        h('span', `类型 · ${row.graph_type}`),
        h('span', row.job_id),
        row.external_run_id && row.external_run_id !== row.job_id ? h('span', `Run · ${row.external_run_id}`) : null
      ])
  },
  {
    title: '执行引擎',
    key: 'execution_engine',
    width: 155,
    render: row =>
      h(
        NTag,
        {
          size: 'small',
          bordered: false,
          type: row.execution_engine === 'mastra' ? 'info' : 'warning'
        },
        { default: () => engineLabel[row.execution_engine] || row.execution_engine }
      )
  },
  {
    title: '用户',
    key: 'username',
    width: 150,
    render: row => (row.nickname ? `${row.nickname}（${row.username}）` : row.username)
  },
  {
    title: '状态',
    key: 'status',
    width: 100,
    render: row =>
      h(NTag, { size: 'small', type: statusType(row.status) }, { default: () => statusLabel[row.status] || row.status })
  },
  { title: '用户计费字符', key: 'consumed_characters', width: 120, render: row => number(row.consumed_characters) },
  {
    title: '成本输入字符',
    key: 'cost_input_characters',
    width: 125,
    render: row => costNumber(row, row.cost_input_characters)
  },
  {
    title: '成本输出字符',
    key: 'cost_output_characters',
    width: 125,
    render: row => costNumber(row, row.cost_output_characters)
  },
  {
    title: '成本字符合计',
    key: 'cost_total_characters',
    width: 125,
    render: row => costNumber(row, row.cost_total_characters)
  },
  { title: '模型调用', key: 'model_call_count', width: 90, render: row => `${row.model_call_count || 0} 次` },
  { title: '重跑', key: 'rerun_count', width: 80, render: row => `${row.rerun_count} 次` },
  { title: '更新时间', key: 'updated_at', width: 170, render: row => date(row.updated_at) },
  {
    title: '操作',
    key: 'actions',
    width: 450,
    fixed: 'right',
    render: row =>
      h(
        NSpace,
        { size: 8 },
        {
          default: () => [
            h(NButton, { size: 'small', onClick: () => openDetail(row) }, { default: () => '详情' }),
            h(
              NButton,
              {
                size: 'small',
                type: 'primary',
                secondary: true,
                disabled: !canPreview(row),
                onClick: () => openPreview(row)
              },
              { default: () => '文件预览' }
            ),
            ...(row.execution_engine === 'mastra'
              ? [
                  h(
                    NButton,
                    {
                      size: 'small',
                      type: 'primary',
                      secondary: true,
                      disabled: !canRetry() || !['failed', 'error', 'canceled', 'cancelled'].includes(row.status),
                      onClick: () => openRetry(row, 'continue')
                    },
                    { default: () => '继续生成' }
                  )
                ]
              : []),
            h(
              NButton,
              {
                size: 'small',
                type: 'warning',
                secondary: true,
                disabled: !canPrepareRetry(row),
                onClick: () => openRetry(row, 'rerun')
              },
              { default: () => (row.execution_engine === 'mastra' ? '从头重新生成' : '重跑作业') }
            ),
            h(
              NButton,
              {
                size: 'small',
                type: 'error',
                secondary: true,
                disabled:
                  !canDelete() ||
                  ![
                    'completed',
                    'success',
                    'partial_success',
                    'failed',
                    'error',
                    'canceled',
                    'cancelled',
                    'tripwire',
                    'bailed'
                  ].includes(row.status),
                onClick: () => openDelete(row)
              },
              { default: () => '删除' }
            )
          ]
        }
      )
  }
];

load();
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>WORKFLOW CONTROL</p>
        <h1>内容生成</h1>
        <span>关联业务任务、执行引擎与 Run Attempt，追踪每次后台分发、执行结果和重新执行历史。</span>
      </div>
      <div class="headline">
        <strong>{{ total }}</strong>
        <span>条业务任务</span>
      </div>
    </NCard>

    <NAlert type="info" :bordered="false">
      用户计费字符来自收费流水：生成时预扣，完成后按最终文档的实际字符多退少补，不计空白字符。成本字符逐次记录模型输入与输出，包含失败和重试，用于开发侧成本核对。两者独立核算。
    </NAlert>

    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="任务 ID、Run ID、类型或用户"
          style="width: 300px"
          @keyup.enter="
            filters.page = 1;
            load();
          "
        />
        <NSelect
          v-model:value="filters.graph_type"
          clearable
          placeholder="全部内容类型"
          style="width: 150px"
          :options="graphOptions"
        />
        <NSelect
          v-model:value="filters.engine"
          clearable
          placeholder="全部执行引擎"
          style="width: 170px"
          :options="engineOptions"
        />
        <NSelect
          v-model:value="filters.status"
          clearable
          placeholder="全部状态"
          style="width: 140px"
          :options="statusOptions"
        />
        <NButton
          type="primary"
          @click="
            filters.page = 1;
            load();
          "
        >
          查询
        </NButton>
      </div>
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1855" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="load"
      />
    </NCard>

    <NDrawer v-model:show="detailVisible" width="min(960px, 100vw)">
      <NDrawerContent title="内容生成详情" closable>
        <NSpin :show="detailLoading">
          <template v-if="detail">
            <div class="run-head">
              <div>
                <span>{{ detail.job_id }}</span>
                <h2>{{ graphLabel[detail.graph_type] || detail.graph_type }}</h2>
              </div>
              <NSpace>
                <NButton size="small" type="primary" :disabled="!canPreview(detail)" @click="openPreview(detail)">
                  文件预览
                </NButton>
                <NButton
                  size="small"
                  :disabled="!canPreview(detail)"
                  :loading="downloadingId === detail.job_id"
                  @click="downloadFile(detail)"
                >
                  下载原文件
                </NButton>
                <NButton size="small" :loading="detailLoading" @click="openDetail(detail)">刷新用量</NButton>
                <NTag :type="detail.execution_engine === 'mastra' ? 'info' : 'warning'" :bordered="false">
                  {{ engineLabel[detail.execution_engine] }}
                </NTag>
              </NSpace>
            </div>
            <NDescriptions class="detail-descriptions" bordered :column="2" label-placement="top" size="small">
              <NDescriptionsItem label="状态">
                <NTag :type="statusType(detail.status)">{{ statusLabel[detail.status] || detail.status }}</NTag>
              </NDescriptionsItem>
              <NDescriptionsItem label="业务重跑次数">{{ detail.rerun_count }}</NDescriptionsItem>
              <NDescriptionsItem label="生成文件" :span="2">
                {{ detail.file_name || '暂无可预览文件' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="用户计费字符">{{ number(detail.consumed_characters) }}</NDescriptionsItem>
              <NDescriptionsItem label="模型调用次数">{{ detail.model_call_count }}</NDescriptionsItem>
              <NDescriptionsItem label="成本输入字符">
                {{ costNumber(detail, detail.cost_input_characters) }}
              </NDescriptionsItem>
              <NDescriptionsItem label="成本输出字符">
                {{ costNumber(detail, detail.cost_output_characters) }}
              </NDescriptionsItem>
              <NDescriptionsItem label="成本字符合计" :span="2">
                {{ costNumber(detail, detail.cost_total_characters) }}
              </NDescriptionsItem>
              <NDescriptionsItem label="Workflow ID" :span="2">
                {{ detail.workflow_id || '遗留 Python 作业' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="当前 Run ID" :span="2">
                {{ detail.external_run_id || detail.job_id }}
              </NDescriptionsItem>
              <NDescriptionsItem label="用户">
                {{ detail.nickname || detail.username }} · {{ detail.user_id }}
              </NDescriptionsItem>
              <NDescriptionsItem label="更新时间">{{ date(detail.updated_at) }}</NDescriptionsItem>
              <NDescriptionsItem label="开始时间">{{ date(detail.started_at) }}</NDescriptionsItem>
              <NDescriptionsItem label="完成时间">{{ date(detail.completed_at) }}</NDescriptionsItem>
              <NDescriptionsItem v-if="detail.last_error" label="最近错误" :span="2">
                <span class="error-text">{{ detail.last_error }}</span>
              </NDescriptionsItem>
            </NDescriptions>
            <NAlert v-if="detail.incomplete_model_calls" type="warning" :bordered="false" class="mt-12px">
              {{ detail.incomplete_model_calls }} 次调用尚未结束记录；显示已保存的用量，输出可能不完整。
            </NAlert>
            <p class="usage-note">
              字符按 Unicode 字符统计，包含空白、系统指令、上下文及工具定义。图片输出不折算为字符；供应商返回的 token
              在明细中展示。历史任务未采集的用量显示“未记录”。
            </p>
            <template v-if="detail.semantic_trace">
              <div class="semantic-trace-head">
                <h3 class="section-title">写作语义命中追踪</h3>
                <NSpace size="small">
                  <NTag v-if="detail.semantic_trace.discipline_code" size="small" :bordered="false" type="info">
                    学科 {{ detail.semantic_trace.discipline_code }}
                  </NTag>
                  <NTag v-if="detail.semantic_trace.skill_version" size="small" :bordered="false" type="warning">
                    L0 规范 v{{ detail.semantic_trace.skill_version }}
                  </NTag>
                  <NTag v-if="detail.semantic_trace.data_mode" size="small" :bordered="false">
                    数据模式 {{ detail.semantic_trace.data_mode }}
                  </NTag>
                  <NTag size="small" :bordered="false" type="success">
                    累计命中 {{ detail.semantic_trace.used_asset_slugs?.length || 0 }} 条语义资产
                  </NTag>
                </NSpace>
              </div>
              <NAlert v-if="detail.semantic_trace.legacy_fallback" type="info" :bordered="false" class="mb-12px">
                该任务为升级前生成的历史记录，已从运行快照自动回溯整篇命中的语义资产列表；新生成的任务将展示逐章节精确路由与反模仿门禁核验状态。
              </NAlert>
              <NSpace
                v-if="detail.semantic_trace.outline_archetypes?.length"
                size="small"
                class="mb-12px"
                style="flex-wrap: wrap"
              >
                <NTag
                  v-for="oa in detail.semantic_trace.outline_archetypes"
                  :key="oa.slug"
                  size="small"
                  type="primary"
                  :bordered="false"
                >
                  L1 提纲原型：{{ oa.title || oa.slug }}（{{ oa.slug }}）
                </NTag>
              </NSpace>
              <NDataTable
                v-if="detail.semantic_trace.sections?.length"
                :columns="semanticTraceColumns"
                :data="detail.semantic_trace.sections"
                :scroll-x="860"
                size="small"
                class="mb-16px"
                :row-key="row => row.section_id"
              />
            </template>
            <h3 class="section-title">Run 执行历史</h3>
            <div class="run-list">
              <div v-for="run in detail.runs" :key="run.run_id" class="run-item">
                <div class="run-item__head">
                  <div>
                    <strong>Attempt {{ run.attempt_no }}</strong>
                    <span>{{ triggerLabel[run.trigger_type] || run.trigger_type }} · {{ run.run_id }}</span>
                  </div>
                  <NTag size="small" :type="statusType(run.status)">{{ statusLabel[run.status] || run.status }}</NTag>
                </div>
                <NDescriptions class="detail-descriptions" :column="2" size="small" label-placement="top">
                  <NDescriptionsItem v-if="run.continue_from_run_id" label="续跑来源" :span="2">
                    {{ run.continue_from_run_id }}
                  </NDescriptionsItem>
                  <NDescriptionsItem label="分发次数">{{ run.dispatch_attempts }}</NDescriptionsItem>
                  <NDescriptionsItem label="模型调用次数">{{ run.model_call_count }}</NDescriptionsItem>
                  <NDescriptionsItem label="成本输入 / 输出字符">
                    {{ costNumber(run, run.cost_input_characters) }} / {{ costNumber(run, run.cost_output_characters) }}
                  </NDescriptionsItem>
                  <NDescriptionsItem label="成本字符合计">
                    {{ costNumber(run, run.cost_total_characters) }}
                  </NDescriptionsItem>
                  <NDescriptionsItem label="更新时间">{{ date(run.updated_at) }}</NDescriptionsItem>
                  <NDescriptionsItem label="开始时间">{{ date(run.started_at) }}</NDescriptionsItem>
                  <NDescriptionsItem label="完成时间" :span="2">{{ date(run.completed_at) }}</NDescriptionsItem>
                  <NDescriptionsItem v-if="run.last_error" label="错误" :span="2">
                    <span class="error-text">{{ run.last_error }}</span>
                  </NDescriptionsItem>
                </NDescriptions>
                <NDataTable
                  v-if="run.model_usage.length"
                  :columns="usageColumns"
                  :data="run.model_usage"
                  :scroll-x="1320"
                  size="small"
                  :row-key="row => row.request_id"
                />
              </div>
              <NEmpty v-if="detail.runs.length === 0" description="暂无 Run 记录" />
            </div>
            <h3 class="section-title">任务载荷</h3>
            <pre class="payload">{{ prettyPayload(detail.payload) }}</pre>
          </template>
        </NSpin>
      </NDrawerContent>
    </NDrawer>

    <NModal v-model:show="previewVisible" preset="card" :title="previewTitle" style="width: min(1200px, 96vw)">
      <NSpin :show="previewLoading" description="正在加载文件预览">
        <NAlert v-if="previewError" type="error" :bordered="false">{{ previewError }}</NAlert>
        <pre v-else-if="previewKind === 'text'" class="file-preview-text">{{ previewText }}</pre>
        <img
          v-else-if="previewKind === 'image' && previewUrl"
          :src="previewUrl"
          :alt="previewTitle"
          class="file-preview-image"
        />
        <iframe
          v-else-if="previewKind === 'pdf' && previewUrl"
          :src="previewUrl"
          :title="previewTitle"
          referrerpolicy="no-referrer"
          class="file-preview"
        />
        <div v-else class="preview-placeholder">正在准备预览…</div>
      </NSpin>
      <template #footer>
        <NSpace justify="end">
          <NButton
            v-if="previewTarget"
            :loading="downloadingId === previewTarget.job_id"
            @click="downloadFile(previewTarget)"
          >
            下载原文件
          </NButton>
          <NButton @click="previewVisible = false">关闭</NButton>
        </NSpace>
      </template>
    </NModal>

    <NModal v-model:show="actionVisible" preset="card" :title="retryActionLabel(target)" style="width: 560px">
      <NAlert type="warning" :bordered="false" class="mb-16px">
        <template v-if="target?.execution_engine === 'mastra'">
          <template v-if="actionMode === 'continue'">
            复用已成功的步骤和章节，只补充失败或尚未生成的内容。历史任务若缺少完整恢复记录，会停止并提示原因。
          </template>
          <template v-else>从头执行所有生成步骤，会重新调用模型并产生字符用量。</template>
          两种操作均保留原运行历史，由后台自动执行。
        </template>
        <template v-else>将保留原 Python 作业，创建新的遗留作业 ID；该能力仅用于尚未迁移到 Mastra 的任务。</template>
      </NAlert>
      <NForm ref="formRef" :model="form" label-placement="top">
        <NFormItem label="任务">{{ target?.job_id }} · {{ engineLabel[target?.execution_engine || ''] }}</NFormItem>
        <NFormItem
          label="操作原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的原因' }"
        >
          <NInput v-model:value="form.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="actionVisible = false">取消</NButton>
          <NButton type="warning" :loading="saving" @click="retry">
            {{ actionMode === 'continue' ? '确认继续生成' : '确认从头重新生成' }}
          </NButton>
        </NSpace>
      </template>
    </NModal>
    <NModal v-model:show="deleteVisible" preset="card" title="删除生成任务记录" style="width: 520px">
      <NAlert type="warning" :bordered="false" class="mb-16px">
        仅删除后台历史记录，不影响已生成文件、字符流水和执行审计；运行中的任务不能删除。
      </NAlert>
      <NForm ref="formRef" :model="deleteForm" label-placement="top">
        <NFormItem label="任务">{{ target?.job_id }}</NFormItem>
        <NFormItem
          label="操作原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的原因' }"
        >
          <NInput v-model:value="deleteForm.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="deleteVisible = false">取消</NButton>
          <NButton type="error" :loading="saving" @click="remove">确认删除</NButton>
        </NSpace>
      </template>
    </NModal>
  </NSpace>
</template>

<style scoped>
.file-preview {
  display: block;
  width: 100%;
  height: 72vh;
  border: 0;
}
.file-preview-image {
  display: block;
  max-width: 100%;
  max-height: 72vh;
  margin: 0 auto;
  object-fit: contain;
}
.file-preview-text {
  max-height: 72vh;
  overflow: auto;
  padding: 16px;
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font:
    13px/1.6 ui-monospace,
    SFMono-Regular,
    Menlo,
    monospace;
}
.preview-placeholder {
  display: grid;
  min-height: 300px;
  place-items: center;
  color: var(--n-text-color-3);
}
.detail-descriptions :deep(table) {
  table-layout: fixed;
}
.detail-descriptions :deep(th),
.detail-descriptions :deep(td) {
  overflow-wrap: anywhere;
}
.run-head {
  flex-wrap: wrap;
  gap: 12px;
}
.run-head > div,
.run-item__head > div {
  min-width: 0;
  overflow-wrap: anywhere;
}
.run-item__head > .n-tag {
  flex-shrink: 0;
}
.run-item {
  min-width: 0;
}
.page-intro :deep(.n-card__content) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 22px 24px;
}
.page-intro p {
  margin: 0 0 4px;
  color: rgb(var(--primary-500-color));
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.page-intro h1 {
  margin: 0;
  font-size: 24px;
}
.page-intro span,
.headline span {
  color: var(--n-text-color-3);
  font-size: 12px;
}
.headline {
  text-align: right;
}
.headline strong {
  display: block;
  font-size: 26px;
  font-variant-numeric: tabular-nums;
}
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}
.pagination {
  justify-content: flex-end;
  margin-top: 16px;
}
:deep(.stack-cell) {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
:deep(.stack-cell span) {
  color: var(--n-text-color-3);
  font-size: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.run-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
}
.run-head span {
  color: var(--n-text-color-3);
  font:
    11px ui-monospace,
    SFMono-Regular,
    Menlo,
    monospace;
}
.run-head h2 {
  margin: 4px 0 0;
  font-size: 20px;
}
.section-title {
  margin: 22px 0 10px;
  font-size: 14px;
}
.run-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.run-item {
  padding: 12px;
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
}
.run-item__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.run-item__head div {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.run-item__head span {
  color: var(--n-text-color-3);
  font:
    10px ui-monospace,
    SFMono-Regular,
    Menlo,
    monospace;
  word-break: break-all;
}
.payload {
  max-height: 420px;
  padding: 14px;
  overflow: auto;
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
  background: var(--n-color-modal);
  font:
    11px/1.6 ui-monospace,
    SFMono-Regular,
    Menlo,
    monospace;
  white-space: pre-wrap;
  word-break: break-all;
}
.error-text {
  color: #d03050;
  white-space: pre-wrap;
  word-break: break-word;
}
.semantic-trace-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.semantic-trace-head .section-title {
  margin-bottom: 0;
}
</style>
